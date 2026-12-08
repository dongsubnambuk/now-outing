import { describe, expect, it } from 'vitest';
import {
  coarse,
  getSigungu,
  hereOrigin,
  inKorea,
  originToParams,
  parseOrigin,
  resolveOrigin,
  SIDO_LIST,
  SIGUNGU_DATA_AS_OF,
  SIGUNGU_LIST,
  sameOrigin,
  searchSigungu,
  sigunguOfSido,
} from '../src/index.ts';

describe('시군구 데이터', () => {
  it('16개 시도마다 시군구가 있고 코드가 겹치지 않는다', () => {
    expect(SIDO_LIST).toHaveLength(16);
    for (const s of SIDO_LIST) expect(sigunguOfSido(s.code).length).toBeGreaterThan(0);
    expect(new Set(SIGUNGU_LIST.map((s) => s.code)).size).toBe(SIGUNGU_LIST.length);
    expect(SIGUNGU_DATA_AS_OF).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('대표 좌표는 서비스 범위 안이고 시도 코드와 맞는다', () => {
    for (const s of SIGUNGU_LIST) {
      expect(inKorea(s.lat, s.lng), s.label).toBe(true);
      expect(s.code.startsWith(s.sidoCode)).toBe(true);
      expect(s.stores).toBeGreaterThan(0);
    }
  });

  it('같은 이름(중구)은 시도를 붙여 구분한다', () => {
    const jung = SIGUNGU_LIST.filter((s) => s.name === '중구').map((s) => s.label);
    expect(jung.length).toBeGreaterThan(1);
    expect(new Set(jung).size).toBe(jung.length);
    expect(jung).toContain('서울 중구');
  });

  it('시도와 이름이 같으면 한 번만 쓴다(세종)', () => {
    expect(sigunguOfSido('36').map((s) => s.label)).toEqual(['세종']);
  });
});

describe('searchSigungu', () => {
  it('공백·시도 접두어·접미어 생략을 허용한다', () => {
    expect(searchSigungu('마포구')[0]?.label).toBe('서울 마포구');
    expect(searchSigungu('서울 중구')[0]?.label).toBe('서울 중구');
    expect(searchSigungu('부산중구')[0]?.label).toBe('부산 중구');
    expect(searchSigungu('해운대')[0]?.label).toBe('부산 해운대구');
    expect(searchSigungu('수원').every((s) => s.name.startsWith('수원시'))).toBe(true);
  });

  it('빈 검색어는 빈 결과', () => {
    expect(searchSigungu('  ')).toEqual([]);
  });

  it('시도 이름만 치면 그 시도 시군구가 나온다', () => {
    const r = searchSigungu('제주');
    expect(r.map((s) => s.label)).toEqual(expect.arrayContaining(['제주 제주시', '제주 서귀포시']));
  });
});

describe('기준 위치 URL 상태', () => {
  it('시군구 코드를 왕복한다', () => {
    const o = parseOrigin({ at: '11440' });
    expect(o).toEqual({ kind: 'area', code: '11440' });
    expect(originToParams(o as never)).toEqual({ at: '11440' });
    const r = resolveOrigin(o);
    expect(r?.label).toBe('서울 마포구');
    expect(r?.basis).toBe('AREA_HUB');
    expect(r?.lat).toBe(getSigungu('11440')?.lat);
  });

  it('현재 위치는 소수 3자리로 줄인다', () => {
    const o = hereOrigin(37.566535, 126.977969);
    expect(o).toEqual({ kind: 'here', lat: 37.567, lng: 126.978 });
    expect(originToParams(o as never)).toEqual({ near: '37.567,126.978' });
    expect(parseOrigin({ near: '37.566535,126.977969' })).toEqual(o);
    expect(coarse(-0.0004)).toBe(-0);
  });

  it('잘못된 값·범위 밖은 null', () => {
    expect(parseOrigin({ at: '99999' })).toBeNull();
    expect(parseOrigin({ at: '1144' })).toBeNull();
    expect(parseOrigin({ near: '40.7,-74.0' })).toBeNull();
    expect(parseOrigin({ near: 'abc' })).toBeNull();
    expect(parseOrigin({ near: '37.5,127.0,1' })).toBeNull();
    expect(parseOrigin({})).toBeNull();
    expect(hereOrigin(35.68, 139.69)).toBeNull();
    expect(resolveOrigin(null)).toBeNull();
  });

  it('at이 우선한다', () => {
    expect(parseOrigin({ at: '11440', near: '35.1,129.0' })).toEqual({ kind: 'area', code: '11440' });
  });

  it('sameOrigin', () => {
    expect(sameOrigin({ kind: 'area', code: '11440' }, { kind: 'area', code: '11440' })).toBe(true);
    expect(sameOrigin({ kind: 'area', code: '11440' }, { kind: 'here', lat: 1, lng: 1 })).toBe(false);
    expect(sameOrigin(null, null)).toBe(true);
  });
});
