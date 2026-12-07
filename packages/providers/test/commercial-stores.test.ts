import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  isRejectedStore,
  type NormalizedStore,
  normalizeStoreRecord,
  parseCsv,
  REPLACEMENT_CHAR,
  STORE_CLASS_MAP,
  type StoreRejected,
  toRecords,
} from '../src/index.ts';

function run() {
  const text = readFileSync(new URL('./fixtures/sbiz-stores.sample.csv', import.meta.url), 'utf8');
  const { records, malformed } = toRecords(parseCsv(text));
  expect(malformed).toEqual([]);
  const seen = new Set<string>();
  const stores: NormalizedStore[] = [];
  const rejected: StoreRejected[] = [];
  let skipped = 0;
  records.forEach((r, i) => {
    const x = normalizeStoreRecord(r, i + 2, seen);
    if (x === 'SKIPPED') skipped++;
    else if (isRejectedStore(x)) rejected.push(x);
    else stores.push(x);
  });
  return { stores, rejected, skipped };
}

describe('상가 정규화(가상 fixture)', () => {
  it('허용 업종 5건 저장, 제외 업종 2건 건너뜀, 문제 행 5건 격리', () => {
    const { stores, rejected, skipped } = run();
    expect(stores.map((s) => [s.name, s.category])).toEqual([
      ['[가상] 광장 카페', 'CAFE'],
      ['[가상] 국밥집 시청점', 'RESTAURANT'],
      ['[가상] 동네 노래방', 'ENTERTAINMENT'],
      ['[가상] 볼링장', 'SPORTS_LEISURE'],
      ['[가상] 요리주점', 'PUB'],
    ]);
    // 구내식당·유흥주점은 저장하지 않고 격리도 하지 않는다
    expect(skipped).toBe(2);
    expect(rejected.map((x) => [x.row, x.reason])).toEqual([
      [7, 'COORD_SWAPPED'],
      [8, 'MISSING_NAME'],
      [9, 'DUPLICATE'],
      [12, 'COORD_MISSING'],
      [13, 'UNKNOWN_REGION'],
    ]);
  });

  it('사실 필드만 담는다(운영시간·가격·전화번호 필드가 없다)', () => {
    const [cafe] = run().stores;
    expect(cafe).toEqual({
      externalId: 'MA0000000000000001',
      name: '[가상] 광장 카페',
      category: 'CAFE',
      classCode: 'I21201',
      className: '카페',
      address: '울산광역시 남구 가상로 1',
      latitude: 35.539,
      longitude: 129.311,
      regionCode: '31',
      floor: '1',
    });
  });

  it('통합 시도 코드(12)를 그대로 쓴다', () => {
    const pub = run().stores.find((s) => s.category === 'PUB');
    expect(pub?.regionCode).toBe('12');
  });

  it('저장 필드에 깨진 글자가 있으면 격리', () => {
    const r = {
      상가업소번호: 'MA0000000000000099',
      상호명: `[가상] 깨진${REPLACEMENT_CHAR}상호`,
      상권업종소분류코드: 'I21201',
      시도코드: '11',
      위도: '37.5',
      경도: '127.0',
    };
    expect(normalizeStoreRecord(r, 2, new Set())).toMatchObject({ reason: 'ENCODING_ERROR', field: '상호명' });
  });

  it('허용 목록에 구내식당·유흥주점·헬스장·비디오방은 없다', () => {
    for (const code of ['I20701', 'I21101', 'I21102', 'R10307', 'R10402', 'R10202', 'R10410']) {
      expect(STORE_CLASS_MAP[code]).toBeUndefined();
    }
  });
});
