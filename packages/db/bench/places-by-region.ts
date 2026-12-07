// T06b 실측: 시·도청 부근 근사 기준점(공개 위치, 사용자 위치 아님)에서 반경 1km·3km 상시 장소 검색 건수와 RPC 지연.
// 실행: 로컬 스택에 상가 파일을 적재한 뒤 `node packages/db/bench/places-by-region.ts`
// 결과는 집계값만 출력한다(상호명 등 개별 값은 출력하지 않는다).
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

const RUNS = 7;
const CASES: { label: string; radius: number; categories: string[] | null }[] = [
  { label: 'all1km', radius: 1000, categories: null },
  { label: 'cafe1km', radius: 1000, categories: ['CAFE'] },
  { label: 'play3km', radius: 3000, categories: ['ENTERTAINMENT', 'SPORTS_LEISURE'] },
];

const { db } = await signInAnon();
const latencies: number[] = [];
const rows: Record<string, unknown>[] = [];
for (const [code, label, lat, lng] of POINTS) {
  const row: Record<string, unknown> = { code, label };
  for (const c of CASES) {
    let total = 0;
    let capped = false;
    for (let i = 0; i < RUNS; i++) {
      const t0 = performance.now();
      const r = await db.rpc('search_places', {
        p_lat: lat,
        p_lng: lng,
        p_radius_m: c.radius,
        p_categories: c.categories ?? undefined,
        p_limit: 50,
      });
      const ms = performance.now() - t0;
      if (r.error) throw new Error(r.error.message);
      const d = r.data as { total: number; totalCapped: boolean };
      total = d.total;
      capped = d.totalCapped;
      if (i > 0) latencies.push(ms); // 첫 호출은 워밍업
    }
    row[c.label] = capped ? `${total}+` : total;
  }
  rows.push(row);
}
latencies.sort((a, b) => a - b);
const pct = (p: number) => Math.round(latencies[Math.min(latencies.length - 1, Math.floor(p * latencies.length))] ?? 0);
console.log(JSON.stringify({ limit: 50, calls: latencies.length, p50Ms: pct(0.5), p95Ms: pct(0.95), rows }, null, 2));
