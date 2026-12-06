// T03 실호출 표본 조사. 인증키가 있을 때만 실행한다. 원본 응답은 저장하지 않고 건수·채움률·지연만 남긴다.
// 사용: TOUR_API_KEY=<Decoding 키> COMMERCIAL_API_KEY=<Decoding 키> node src/live-sample.ts results/t03-live.json
// 키는 쿼리 파라미터로만 보내고, 로그·결과에는 redact()한 URL만 남긴다.
// 호출량(개발계정 기준): ldongCode2 1, areaBasedList2 96, detailIntro2 최대 192, storeListInDong 32.
// TourAPI 개발계정은 오퍼레이션별 일 1,000건, 상가 API 개발계정은 일 10,000건이다.
import { writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { backoffMs, type Parsed, parseResponse, redact } from './datagokr.ts';
import { SIDO, SIDO_AS_OF } from './regions.ts';

const TOUR = 'https://apis.data.go.kr/B551011/KorService2';
const SBIZ = 'https://apis.data.go.kr/B553077/api/open/sdsc2';
const PACE_MS = 300;
const MAX_ATTEMPTS = 4;

/** 관광타입별 소개정보(detailIntro2) 운영시간·휴무·요금 필드명(매뉴얼 v4.4) */
const INTRO_FIELDS: Record<string, { label: string; hours: string; rest: string; fee?: string }> = {
  '12': { label: '관광지', hours: 'usetime', rest: 'restdate' },
  '14': { label: '문화시설', hours: 'usetimeculture', rest: 'restdateculture', fee: 'usefee' },
  '28': { label: '레포츠', hours: 'usetimeleports', rest: 'restdateleports', fee: 'usefeeleports' },
  '39': { label: '음식점', hours: 'opentimefood', rest: 'restdatefood' },
};
const LIST_TYPES = ['12', '14', '15', '28', '38', '39'];
const DETAIL_PER_TYPE = 3;
/** 상가 업종 대분류: R1 예술·스포츠·여가, I2 음식점(활용가이드 260805) */
const SBIZ_CLASSES = ['R1', 'I2'];

const tourKey = process.env.TOUR_API_KEY;
const sbizKey = process.env.COMMERCIAL_API_KEY;
const out = process.argv[2];
if (!out) {
  console.error('사용: node src/live-sample.ts <out.json>');
  process.exit(2);
}
if (!tourKey && !sbizKey) {
  console.error('BLOCKED: TOUR_API_KEY, COMMERCIAL_API_KEY가 없다. 실호출을 하지 않는다');
  process.exit(3);
}

const latency = new Map<string, number[]>();
const failures: { op: string; url: string; code: string; action: string }[] = [];
let calls = 0;

async function call(op: string, url: URL): Promise<Parsed> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    await sleep(PACE_MS);
    calls++;
    const t0 = performance.now();
    let parsed: Parsed;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      const text = await res.text();
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        json = undefined;
      }
      parsed =
        json === undefined
          ? {
              ok: false,
              code: `HTTP${res.status}`,
              message: '비JSON 응답',
              action: res.status >= 500 ? 'retry' : 'contract',
            }
          : parseResponse(json);
    } catch {
      parsed = { ok: false, code: 'NETWORK', message: '연결 실패 또는 시간 초과', action: 'retry' };
    }
    const ms = performance.now() - t0;
    latency.set(op, [...(latency.get(op) ?? []), ms]);
    if (parsed.ok || parsed.action === 'empty') return parsed;
    if (parsed.action === 'retry' || parsed.action === 'throttle') {
      await sleep(backoffMs(attempt + (parsed.action === 'throttle' ? 2 : 0)));
      continue;
    }
    failures.push({ op, url: redact(url), code: parsed.code, action: parsed.action });
    if (parsed.action === 'quota' || parsed.action === 'auth')
      throw new Error(`중단: ${op} ${parsed.code} ${parsed.action}`);
    return parsed;
  }
  failures.push({ op, url: redact(url), code: 'RETRY_EXHAUSTED', action: 'retry' });
  return { ok: false, code: 'RETRY_EXHAUSTED', message: '', action: 'retry' };
}

function tourUrl(op: string, params: Record<string, string>): URL {
  const u = new URL(`${TOUR}/${op}`);
  u.search = new URLSearchParams({
    serviceKey: tourKey ?? '',
    MobileOS: 'ETC',
    MobileApp: 'NOW',
    _type: 'json',
    ...params,
  }).toString();
  return u;
}

const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? Math.round(s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)] ?? 0) : null;
};
const filled = (v: unknown) => typeof v === 'string' && v.trim() !== '';

const result: Record<string, unknown> = {
  generatedAt: new Date().toISOString(),
  sidoTableAsOf: SIDO_AS_OF,
  note: '실호출 집계. 원본 응답·장소명은 저장하지 않았다',
};
let complete = true;

try {
  if (tourKey) {
    // 1) 법정동 시도 코드: 통합 반영 여부와 코드 확인
    const ld = await call('ldongCode2', tourUrl('ldongCode2', { numOfRows: '100', pageNo: '1', lDongListYn: 'N' }));
    const tourSido = ld.ok ? ld.items.map((i) => ({ code: String(i.code ?? ''), name: String(i.name ?? '') })) : [];
    result.tourSido = tourSido;

    // 2) 시도 × 관광타입 건수, 3) 소개정보 운영시간·휴무·요금 채움률
    const counts: Record<string, Record<string, number | null>> = {};
    const intro: Record<string, Record<string, { sampled: number; hours: number; rest: number; fee: number }>> = {};
    for (const s of tourSido) {
      counts[s.name] = {};
      intro[s.name] = {};
      for (const type of LIST_TYPES) {
        const rows = INTRO_FIELDS[type] ? String(DETAIL_PER_TYPE) : '1';
        const r = await call(
          'areaBasedList2',
          tourUrl('areaBasedList2', {
            numOfRows: rows,
            pageNo: '1',
            arrange: 'C',
            contentTypeId: type,
            lDongRegnCd: s.code,
          }),
        );
        const bucket = counts[s.name] as Record<string, number | null>;
        bucket[type] = r.ok ? r.totalCount : r.action === 'empty' ? 0 : null;
        if (!r.ok) {
          if (r.action !== 'empty') complete = false;
          continue;
        }
        const f = INTRO_FIELDS[type];
        if (!f) continue;
        const agg = { sampled: 0, hours: 0, rest: 0, fee: 0 };
        for (const item of r.items) {
          const d = await call(
            'detailIntro2',
            tourUrl('detailIntro2', { contentId: String(item.contentid ?? ''), contentTypeId: type }),
          );
          if (!d.ok || !d.items[0]) {
            complete = false;
            continue;
          }
          const x = d.items[0];
          agg.sampled++;
          if (filled(x[f.hours])) agg.hours++;
          if (filled(x[f.rest])) agg.rest++;
          if (f.fee && filled(x[f.fee])) agg.fee++;
        }
        (intro[s.name] as Record<string, typeof agg>)[f.label] = agg;
      }
    }
    result.tourCounts = counts;
    result.tourIntroFill = intro;
  } else {
    result.tour = 'BLOCKED: TOUR_API_KEY 없음';
    complete = false;
  }

  if (sbizKey) {
    const sbiz: Record<string, Record<string, number | null>> = {};
    for (const s of SIDO) {
      sbiz[s.name] = {};
      for (const cls of SBIZ_CLASSES) {
        const u = new URL(`${SBIZ}/storeListInDong`);
        u.search = new URLSearchParams({
          serviceKey: sbizKey,
          type: 'json',
          divId: 'ctprvnCd',
          key: s.code,
          indsLclsCd: cls,
          numOfRows: '1',
          pageNo: '1',
        }).toString();
        const r = await call('storeListInDong', u);
        (sbiz[s.name] as Record<string, number | null>)[cls] = r.ok ? r.totalCount : r.action === 'empty' ? 0 : null;
        if (!r.ok && r.action !== 'empty') complete = false;
      }
    }
    result.sbizCounts = sbiz;
  } else {
    result.sbiz = 'BLOCKED: COMMERCIAL_API_KEY 없음';
    complete = false;
  }
} catch (e) {
  complete = false;
  result.aborted = (e as Error).message;
}

result.complete = complete;
result.calls = calls;
result.failures = failures;
result.latencyMs = Object.fromEntries(
  [...latency].map(([op, xs]) => [op, { n: xs.length, p50: pct(xs, 50), p95: pct(xs, 95) }]),
);
writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
console.log(`calls=${calls} complete=${complete} failures=${failures.length} → ${out}`);
