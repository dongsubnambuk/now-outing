// 상가 OpenAPI(storeListInRadius) 실키 점검. 사용자 PC에서 실행한다(ADR-027).
//   1) 저장소 루트에 .env.local을 만들고 한 줄 `COMMERCIAL_API_KEY=<포털 Decoding 키>`를 넣는다(.gitignore 대상).
//   2) pnpm probe:sbiz
// 하는 일: 서울시청 반경 300m 음식(I2) 5건, 바다 위 좌표 1건(데이터 없음 응답 확인)을 호출하고
//          응답 구조(키 이름·자료형), 결과 코드, 정규화 결과 건수만 출력한다.
// 출력하지 않는 것: 인증키, 요청 URL, 업소 이름·주소 같은 값. 결과를 채팅에 붙여도 키가 새지 않게 한다.
// 호출 수: 2회(개발계정 일 10,000회 한도).
import { isRejectedStore, normalizeApiItem, parseRadiusResponse, radiusUrl, stdrYmToDate } from '@now/providers';

const key = process.env.COMMERCIAL_API_KEY?.trim();
if (!key) {
  console.error('COMMERCIAL_API_KEY가 없다. 저장소 루트 .env.local에 넣고 다시 실행한다(값을 채팅에 붙이지 않는다).');
  process.exit(2);
}

/** 값 없이 구조만: 객체는 키, 배열은 길이와 첫 원소 구조 */
function shape(v: unknown, depth = 0): unknown {
  if (depth > 4) return '…';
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

const CASES = [
  { label: '서울시청 반경 300m, 음식(I2), 5건', lat: 37.5665, lng: 126.978, radiusM: 300, rows: 5 },
  { label: '바다 위(서해) 반경 100m, 데이터 없음 기대', lat: 35.0, lng: 125.0, radiusM: 100, rows: 5 },
];

for (const c of CASES) {
  console.log(`\n== ${c.label}`);
  let status = 0;
  let contentType = '';
  let text = '';
  try {
    const res = await fetch(
      radiusUrl({ lat: c.lat, lng: c.lng, radiusM: c.radiusM, largeClass: 'I2', pageNo: 1, numOfRows: c.rows }, key),
      { signal: AbortSignal.timeout(15_000) },
    );
    status = res.status;
    contentType = res.headers.get('content-type') ?? '';
    text = await res.text();
  } catch (e) {
    console.log(`네트워크 오류: ${scrub(e instanceof Error ? e.name : 'unknown')}`);
    continue;
  }
  console.log(`HTTP ${status} ${contentType}`);
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    console.log(`JSON 아님. 앞부분 구조: ${scrub(text.slice(0, 200).replace(/>[^<]{1,200}</g, '>…<'))}`);
  }
  if (json !== null) console.log(`구조: ${scrub(JSON.stringify(shape(json)))}`);
  const page = parseRadiusResponse(text);
  if ('kind' in page) {
    console.log(`해석: ${page.kind}${'code' in page ? ` code=${page.code} msg=${scrub(page.message)}` : ''}`);
    continue;
  }
  console.log(
    `해석: OK resultCode=${page.resultCode} totalCount=${page.totalCount} stdrYm=${page.stdrYm} → dataAsOf=${stdrYmToDate(page.stdrYm)}`,
  );
  console.log(`항목 키: ${Object.keys(page.items[0] ?? {}).join(', ')}`);
  const seen = new Set<string>();
  const counts: Record<string, number> = {};
  page.items.forEach((item, i) => {
    const r = normalizeApiItem(item, i, seen);
    const k =
      r === 'SKIPPED' ? 'SKIPPED(허용 목록 밖)' : isRejectedStore(r) ? `REJECTED:${r.reason}` : `OK:${r.category}`;
    counts[k] = (counts[k] ?? 0) + 1;
  });
  console.log(`정규화: ${JSON.stringify(counts)}`);
}
