// 표준데이터 API(전국문화축제 15013104, 전국공연행사정보 15013106) 실키 점검. 사용자 PC에서 실행한다(ADR-028).
//   1) 공공데이터포털에서 두 API를 활용신청한다(자동승인).
//   2) 저장소 루트 .env.local에 PUBLIC_STD_API_KEY=<포털 Decoding 키>를 넣는다.
//      없으면 COMMERCIAL_API_KEY를 쓴다(포털 인증키는 계정 단위라 같은 값일 수 있다).
//   3) pnpm probe:std          데이터셋마다 1쪽(3건)만 받아 응답 구조(키 이름·자료형), 결과 코드, 전체 건수, 정규화 결과를 출력(호출 2회)
//      pnpm probe:std --all    전국 전체를 받아 동기화와 같은 정규화 결과 건수만 출력(호출 약 13회). DB에는 쓰지 않는다
// 출력하지 않는 것: 인증키, 요청 URL, 행사 이름·주소 같은 값.
import {
  fetchAllStandard,
  isCalendarDate,
  normalizeStandardEvents,
  parseRadiusResponse,
  type StandardKind,
  seoulToday,
  stdApiUrl,
  stdItemToRecord,
} from '@now/providers';

const key = (process.env.PUBLIC_STD_API_KEY || process.env.COMMERCIAL_API_KEY)?.trim();
if (!key) {
  console.error('PUBLIC_STD_API_KEY(또는 COMMERCIAL_API_KEY)가 없다. 저장소 루트 .env.local에 넣고 다시 실행한다.');
  process.exit(2);
}

function shape(v: unknown, depth = 0): unknown {
  if (depth > 5) return '…';
  if (Array.isArray(v)) return v.length === 0 ? '[0]' : [`[${v.length}]`, shape(v[0], depth + 1)];
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, shape(x, depth + 1)]));
  }
  return v === null ? 'null' : typeof v;
}

function scrub(s: string): string {
  return s
    .split(key as string)
    .join('<KEY>')
    .split(encodeURIComponent(key as string))
    .join('<KEY>');
}

const today = seoulToday();

if (process.argv.includes('--all')) {
  for (const kind of ['festival', 'event'] as StandardKind[]) {
    const started = Date.now();
    const r = await fetchAllStandard(kind, {
      serviceKey: key,
      fetchText: async (u) => {
        const res = await fetch(u, { signal: AbortSignal.timeout(30_000) });
        return { status: res.status, text: await res.text() };
      },
    });
    const sec = ((Date.now() - started) / 1000).toFixed(1);
    if (!r.ok) {
      console.log(`${kind}: 조회 실패 ${r.code} (호출 ${r.apiCalls}회, ${sec}초)`);
      continue;
    }
    const norm = await normalizeStandardEvents(kind, r.records, today);
    const reasons: Record<string, number> = {};
    for (const x of norm.rejected) reasons[x.reason] = (reasons[x.reason] ?? 0) + 1;
    const regions: Record<string, number> = {};
    for (const a of norm.activities)
      regions[a.venue.regionCode ?? '??'] = (regions[a.venue.regionCode ?? '??'] ?? 0) + 1;
    console.log(
      `${kind}: 전체 ${r.totalCount}, 받음 ${r.records.length}, 호출 ${r.apiCalls}회, ${sec}초 → 저장 ${norm.activities.length}, ` +
        `끝난 행사 ${norm.skippedEnded}, 격리 ${JSON.stringify(reasons)}, 시도별 ${JSON.stringify(regions)}`,
    );
  }
  process.exit(0);
}

for (const kind of ['festival', 'event'] as StandardKind[]) {
  console.log(`\n== ${kind === 'festival' ? '전국문화축제' : '전국공연행사'} 1쪽 3건`);
  let status = 0;
  let contentType = '';
  let text = '';
  try {
    const res = await fetch(stdApiUrl(kind, 1, key, undefined, 3), { signal: AbortSignal.timeout(20_000) });
    status = res.status;
    contentType = res.headers.get('content-type') ?? '';
    text = await res.text();
  } catch (e) {
    console.log(`네트워크 오류: ${scrub(e instanceof Error ? e.name : 'unknown')}`);
    continue;
  }
  console.log(`HTTP ${status} ${contentType}`);
  try {
    console.log(`구조: ${scrub(JSON.stringify(shape(JSON.parse(text))))}`);
  } catch {
    console.log(`JSON 아님. 앞부분 구조: ${scrub(text.slice(0, 200).replace(/>[^<]{1,200}</g, '>…<'))}`);
  }
  const page = parseRadiusResponse(text);
  if ('kind' in page) {
    console.log(`해석: ${page.kind}${'code' in page ? ` code=${page.code} msg=${scrub(page.message)}` : ''}`);
    continue;
  }
  console.log(
    `해석: OK resultCode=${page.resultCode} totalCount=${page.totalCount} → 전체 조회 ${Math.ceil(page.totalCount / 1000)}회`,
  );
  console.log(`항목 키: ${Object.keys(page.items[0] ?? {}).join(', ')}`);
  const records = page.items.map((x) => stdItemToRecord(kind, x));
  const dateCol = kind === 'festival' ? '축제시작일자' : '행사시작일자';
  console.log(
    `날짜 형식(YYYY-MM-DD): ${records.map((r) => (isCalendarDate(r[dateCol] ?? '') ? 'OK' : 'NG')).join(',')}`,
  );
  const norm = await normalizeStandardEvents(kind, records, today);
  const reasons: Record<string, number> = {};
  for (const r of norm.rejected) reasons[r.reason] = (reasons[r.reason] ?? 0) + 1;
  console.log(
    `정규화(기준일 ${today}): 저장 ${norm.activities.length}, 끝난 행사 ${norm.skippedEnded}, 격리 ${JSON.stringify(reasons)}`,
  );
}
