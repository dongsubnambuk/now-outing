// T06 실측: 시·도청 부근 근사 기준점(공개 위치, 사용자 위치 아님)에서 반경 30km·30일 검색 건수와 RPC 지연.
// 실행: 로컬 스택에 표준데이터를 적재한 뒤 `node packages/db/bench/search-by-region.ts 2026-12-07`
// 결과는 집계값만 출력한다.
import { signInAnon } from '../test/helpers.ts';

const POINTS: [string, string, number, number][] = [
  ['11', '서울시청', 37.5663, 126.9779],
  ['12', '옛 광주시청', 35.1601, 126.8514],
  ['12', '옛 전남도청', 34.8161, 126.4629],
  ['26', '부산시청', 35.1798, 129.075],
  ['27', '대구시청', 35.8714, 128.6014],
  ['28', '인천시청', 37.4563, 126.7052],
  ['30', '대전시청', 36.3504, 127.3845],
  ['31', '울산시청', 35.5384, 129.3114],
  ['36', '세종시청', 36.48, 127.289],
  ['41', '경기도청', 37.275, 127.0094],
  ['43', '충북도청', 36.6357, 127.4917],
  ['44', '충남도청', 36.6588, 126.6728],
  ['47', '경북도청', 36.576, 128.5056],
  ['48', '경남도청', 35.2383, 128.6924],
  ['50', '제주도청', 33.489, 126.4983],
  ['51', '강원도청', 37.8853, 127.7298],
  ['52', '전북도청', 35.8204, 127.1088],
];

const from = process.argv[2] ?? '2026-12-07';
const to = new Date(Date.parse(`${from}T00:00:00Z`) + 30 * 86_400_000).toISOString().slice(0, 10);
const RUNS = 7;

const { db } = await signInAnon();
const latencies: number[] = [];
const rows: Record<string, unknown>[] = [];
for (const [code, label, lat, lng] of POINTS) {
  let total = 0;
  const own: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    const t0 = performance.now();
    const r = await db.rpc('search_activities', {
      p_lat: lat,
      p_lng: lng,
      p_radius_m: 30000,
      p_from: from,
      p_to: to,
      p_limit: 100,
    });
    const ms = performance.now() - t0;
    if (r.error) throw new Error(r.error.message);
    total = (r.data as { total: number }).total;
    if (i > 0) own.push(ms); // 첫 호출은 워밍업
  }
  latencies.push(...own);
  rows.push({
    code,
    label,
    total30km30d: total,
    medianMs: Math.round(own.sort((a, b) => a - b)[Math.floor(own.length / 2)] ?? 0),
  });
}
latencies.sort((a, b) => a - b);
const pct = (p: number) => Math.round(latencies[Math.min(latencies.length - 1, Math.floor(p * latencies.length))] ?? 0);
console.log(
  JSON.stringify(
    { from, to, radiusM: 30000, calls: latencies.length, p50Ms: pct(0.5), p95Ms: pct(0.95), rows },
    null,
    2,
  ),
);
