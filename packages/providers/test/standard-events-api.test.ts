import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  fetchAllStandard,
  normalizeStandardEvents,
  parseCsv,
  STD_API_PATH,
  stdApiUrl,
  stdItemToRecord,
  toRecords,
} from '../src/index.ts';
import { GATEWAY_KEY_JSON } from './fixtures/sbiz-api.ts';
import { fakeStdApi, stdApiItems } from './fixtures/std-api.ts';

const KEY = 'dummy+key/=='; // 가짜 키

describe('표준데이터 API 요청', () => {
  it('데이터셋별 경로, 쪽 크기 상한 1,000, 키는 한 번만 인코딩', () => {
    const u = stdApiUrl('event', 3, KEY, undefined, 5000);
    expect(u.startsWith(`https://api.data.go.kr/openapi/${STD_API_PATH.event}?`)).toBe(true);
    expect(u).toContain('pageNo=3');
    expect(u).toContain('numOfRows=1000');
    expect(u).toContain('type=json');
    expect(u.endsWith(`serviceKey=${encodeURIComponent(KEY)}`)).toBe(true);
    expect(stdApiUrl('festival', 1, KEY)).toContain('tn_pubr_public_cltur_fstvl_api');
  });
});

describe('API 항목 → 파일 레코드', () => {
  it('파일에서 읽은 것과 같은 정규화 결과(같은 외부 ID)', async () => {
    for (const kind of ['festival', 'event'] as const) {
      const text = readFileSync(new URL(`./fixtures/std-${kind}.sample.csv`, import.meta.url), 'utf8');
      const fromFile = await normalizeStandardEvents(kind, toRecords(parseCsv(text)).records, '2026-12-07');
      const fromApi = await normalizeStandardEvents(
        kind,
        stdApiItems(kind).map((x) => stdItemToRecord(kind, x)),
        '2026-12-07',
      );
      expect(fromApi).toEqual(fromFile);
    }
  });

  it('저장하지 않는 필드(소개 글·전화·할인·유의사항)는 레코드로 옮기지 않는다', () => {
    const rec = stdItemToRecord('event', {
      eventNm: '[가상] 행사',
      eventCo: '소개',
      phoneNumber: '000',
      dscntInfo: '할인',
      atpn: '유의',
      instt_code: '9990001',
    });
    expect(Object.values(rec)).not.toContain('소개');
    expect(Object.values(rec)).not.toContain('000');
    expect(Object.keys(rec)).not.toContain('행사내용');
    expect(rec.제공기관코드).toBe('9990001');
  });

  it('제공기관 키: 실측 insttCode·insttNm, 데이터 페이지 표기 instt_code·instt_nm 둘 다 받는다', () => {
    expect(stdItemToRecord('festival', { instt_code: '2', instt_nm: '가상군' })).toMatchObject({
      제공기관코드: '2',
      제공기관명: '가상군',
    });
    expect(stdItemToRecord('festival', { insttCode: '1', insttNm: '가상시' })).toMatchObject({
      제공기관코드: '1',
      제공기관명: '가상시',
    });
  });
});

describe('전체 조회', () => {
  const items = stdApiItems('event');

  it('여러 쪽을 끝까지 받는다', async () => {
    const api = fakeStdApi({ event: items }, 5);
    const r = await fetchAllStandard('event', { fetchText: api.fetchText, serviceKey: KEY, numOfRows: 5 });
    expect(r).toMatchObject({ ok: true, totalCount: items.length, apiCalls: Math.ceil(items.length / 5) });
    expect(r.ok && r.records).toHaveLength(items.length);
  });

  it('첫 쪽부터 데이터 없음이면 빈 데이터셋', async () => {
    const api = fakeStdApi({}, 5);
    expect(await fetchAllStandard('festival', { fetchText: api.fetchText, serviceKey: KEY })).toEqual({
      ok: true,
      records: [],
      totalCount: 0,
      apiCalls: 1,
    });
  });

  it('중간 쪽이 비거나 전체 건수가 바뀌면 INCOMPLETE(부분 스냅샷으로 쓰지 않는다)', async () => {
    const api = fakeStdApi({ event: items }, 5);
    const short = async (url: string) =>
      url.includes('pageNo=2')
        ? {
            status: 200,
            text: '{"header":{"resultCode":"00"},"body":{"items":{"item":[]},"numOfRows":5,"pageNo":2,"totalCount":13}}',
          }
        : api.fetchText(url);
    expect(await fetchAllStandard('event', { fetchText: short, serviceKey: KEY, numOfRows: 5 })).toMatchObject({
      ok: false,
      code: 'INCOMPLETE',
    });
    const changed = async (url: string) => {
      const r = await api.fetchText(url);
      return url.includes('pageNo=2')
        ? { ...r, text: r.text.replace(`"totalCount":${items.length}`, '"totalCount":99') }
        : r;
    };
    expect(await fetchAllStandard('event', { fetchText: changed, serviceKey: KEY, numOfRows: 5 })).toMatchObject({
      ok: false,
      code: 'INCOMPLETE',
    });
  });

  it('게이트웨이 오류·5xx·네트워크·쪽 수 상한', async () => {
    const gw = async () => ({ status: 403, text: GATEWAY_KEY_JSON });
    expect(await fetchAllStandard('event', { fetchText: gw, serviceKey: KEY })).toMatchObject({
      ok: false,
      code: 'GATEWAY_30',
    });
    const s5 = async () => ({ status: 502, text: '' });
    expect(await fetchAllStandard('event', { fetchText: s5, serviceKey: KEY })).toMatchObject({ code: 'HTTP_502' });
    const net = async (): Promise<{ status: number; text: string }> => {
      throw new Error('down');
    };
    expect(await fetchAllStandard('event', { fetchText: net, serviceKey: KEY })).toMatchObject({ code: 'NETWORK' });
    const api = fakeStdApi({ event: items }, 1);
    expect(
      await fetchAllStandard('event', { fetchText: api.fetchText, serviceKey: KEY, numOfRows: 1, maxPages: 3 }),
    ).toMatchObject({ ok: false, code: 'TOO_MANY_PAGES', apiCalls: 3 });
  });
});
