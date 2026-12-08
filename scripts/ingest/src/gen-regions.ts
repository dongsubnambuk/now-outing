// 지역 직접 선택용 시군구 목록과 대표 좌표를 만든다(T07, ADR-029). 결과: packages/domain/src/regions.data.ts
//   실행: pnpm gen:regions <상가(상권)정보 zip 또는 CSV 경로...> --as-of 2026-09-30
// 근거 데이터: 소상공인시장진흥공단 상가(상권)정보 파일(공공데이터포털 15083033, 이용허락범위 "제한 없음").
// 대표 좌표: NOW 허용 업종(ADR-026 STORE_CLASS_MAP) 업소만 센다. 약 1km 격자에서 주변 3×3칸 업소 수가 가장 많은
//   칸을 고르고, 그 3×3칸 업소 좌표의 평균을 쓴다. 시군구에서 카페·음식점·놀거리가 가장 몰린 곳이다.
//   행정 중심(시청·군청)이나 면적 중심이 아니다. 화면에는 "상가가 가장 많은 곳 기준"으로 표시한다.
// 원본 행·상호는 결과에 넣지 않는다. 시군구 코드·이름·좌표(소수 5자리, 약 1m)·업소 수만 쓴다.
import { execFileSync, spawn } from 'node:child_process';
import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import type { Readable } from 'node:stream';
import { isRejectedStore, normalizeStoreRecord, parseCsv, SIDO } from '@now/providers';

const OUT = 'packages/domain/src/regions.data.ts';
/** 격자 한 칸(도). 위도 0.009°≈1km, 경도 0.011°≈1km(위도 36° 근처) */
const CELL_LAT = 0.009;
const CELL_LNG = 0.011;

const argv = process.argv.slice(2);
const asOfIdx = argv.indexOf('--as-of');
const asOf = asOfIdx >= 0 ? argv[asOfIdx + 1] : undefined;
const paths = argv.filter((a, i) => a !== '--as-of' && i !== asOfIdx + 1);
if (!asOf || !/^\d{4}-\d{2}-\d{2}$/.test(asOf) || paths.length === 0) {
  console.error('사용법: pnpm gen:regions <zip|csv...> --as-of YYYY-MM-DD');
  process.exit(1);
}

function inputs(p: string): { label: string; open: () => Readable }[] {
  if (!p.endsWith('.zip')) return [{ label: p, open: () => createReadStream(p) }];
  return execFileSync('unzip', ['-Z1', p], { encoding: 'utf8' })
    .split('\n')
    .filter((e) => e.toLowerCase().endsWith('.csv'))
    .map((e) => ({
      label: e,
      open: () => spawn('unzip', ['-p', p, e], { stdio: ['ignore', 'pipe', 'inherit'] }).stdout,
    }));
}

interface Acc {
  code: string;
  name: string;
  sido: string;
  lats: number[];
  lngs: number[];
}
const byCode = new Map<string, Acc>();
const names = new Map<string, Set<string>>();
let rows = 0;
let kept = 0;
const seen = new Set<string>();

for (const input of paths.flatMap(inputs)) {
  const lines = createInterface({ input: input.open(), crlfDelay: Number.POSITIVE_INFINITY });
  let header: string[] | null = null;
  for await (const raw of lines) {
    const line = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
    if (!line) continue;
    const cells = parseCsv(line)[0];
    if (!cells) continue;
    if (!header) {
      header = cells;
      for (const c of ['시군구코드', '시군구명', '시도코드']) {
        if (!header.includes(c)) throw new Error(`${input.label}: 열 없음 ${c}`);
      }
      continue;
    }
    if (cells.length !== header.length) continue;
    rows++;
    const rec: Record<string, string> = {};
    header.forEach((h, i) => {
      rec[h] = cells[i] ?? '';
    });
    const n = normalizeStoreRecord(rec, rows, seen);
    if (n === 'SKIPPED' || isRejectedStore(n)) continue;
    const code = (rec.시군구코드 ?? '').trim();
    const name = (rec.시군구명 ?? '').trim();
    if (!/^\d{5}$/.test(code) || !name || code.slice(0, 2) !== n.regionCode) continue;
    kept++;
    let a = byCode.get(code);
    if (!a) {
      a = { code, name, sido: n.regionCode, lats: [], lngs: [] };
      byCode.set(code, a);
    }
    a.lats.push(n.latitude);
    a.lngs.push(n.longitude);
    const ns = names.get(code) ?? new Set<string>();
    ns.add(name);
    names.set(code, ns);
  }
  console.error(`${input.label}: 누적 ${rows.toLocaleString()}행, 허용 ${kept.toLocaleString()}곳`);
}

// 같은 코드에 이름이 여럿이면 원천 이상이다. 멈추고 사람이 본다
for (const [code, ns] of names) {
  if (ns.size > 1) throw new Error(`시군구 코드 ${code}의 이름이 여럿: ${[...ns].join(', ')}`);
}

function hub(a: Acc): { lat: number; lng: number } {
  const counts = new Map<string, number>();
  const key = (y: number, x: number) => `${y}:${x}`;
  for (let i = 0; i < a.lats.length; i++) {
    const k = key(Math.floor((a.lats[i] as number) / CELL_LAT), Math.floor((a.lngs[i] as number) / CELL_LNG));
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  let best: [number, number] = [0, 0];
  let bestN = -1;
  for (const k of counts.keys()) {
    const [y, x] = k.split(':').map(Number) as [number, number];
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) n += counts.get(key(y + dy, x + dx)) ?? 0;
    // 동점이면 키 순서로 정한다(같은 입력이면 같은 결과)
    if (n > bestN || (n === bestN && k < key(...best))) {
      bestN = n;
      best = [y, x];
    }
  }
  let sy = 0;
  let sx = 0;
  let m = 0;
  for (let i = 0; i < a.lats.length; i++) {
    const y = Math.floor((a.lats[i] as number) / CELL_LAT);
    const x = Math.floor((a.lngs[i] as number) / CELL_LNG);
    if (Math.abs(y - best[0]) <= 1 && Math.abs(x - best[1]) <= 1) {
      sy += a.lats[i] as number;
      sx += a.lngs[i] as number;
      m++;
    }
  }
  return { lat: sy / m, lng: sx / m };
}

const sidoCodes = new Set(SIDO.map((s) => s.code));
const out = [...byCode.values()]
  .sort((x, y) => x.code.localeCompare(y.code))
  .map((a) => {
    if (!sidoCodes.has(a.sido as never)) throw new Error(`알 수 없는 시도 코드 ${a.sido}`);
    const h = hub(a);
    return {
      code: a.code,
      name: a.name,
      lat: Number(h.lat.toFixed(5)),
      lng: Number(h.lng.toFixed(5)),
      stores: a.lats.length,
    };
  });

const missingSido = SIDO.filter((s) => !out.some((r) => r.code.startsWith(s.code)));
if (missingSido.length > 0) throw new Error(`시군구가 없는 시도: ${missingSido.map((s) => s.name).join(', ')}`);

const body = out
  .map((r) => `  ['${r.code}', '${r.name.replace(/'/g, '')}', ${r.lat}, ${r.lng}, ${r.stores}],`)
  .join('\n');
writeFileSync(
  OUT,
  `// 생성 파일. 직접 고치지 않는다: pnpm gen:regions (scripts/ingest/src/gen-regions.ts)
// 출처: 소상공인시장진흥공단 상가(상권)정보 파일(공공데이터포털 15083033, 이용허락범위 "제한 없음"), 기준일 ${asOf}.
// 좌표는 시군구에서 NOW 허용 업소(카페·음식점·놀거리 등)가 가장 몰린 곳이다. 행정 중심이 아니다.
// [시군구 코드, 시군구 이름, 위도, 경도, 허용 업소 수]

export const SIGUNGU_AS_OF = '${asOf}';

export const SIGUNGU_ROWS: readonly (readonly [string, string, number, number, number])[] = [
${body}
];
`,
);
console.error(`시군구 ${out.length}곳 → ${OUT}`);
