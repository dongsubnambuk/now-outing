// 탐색 데이터 계층·화면 모델 단위 테스트(T07). 네트워크는 쓰지 않는다(가짜 Supabase 객체 + 테스트 fixture).
import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { addDays, DiscoveryError, searchEvents, searchPlaces, seoulToday } from '../src/features/discovery/api.ts';
import { DEFAULT_RADIUS, filterOf, widerRadius } from '../src/features/discovery/categories.ts';
import { locate, readLastArea, writeLastArea } from '../src/features/discovery/location.ts';
import { exploreSearchSchema } from '../src/features/discovery/search.ts';
import {
  eventPeriod,
  eventStatusLabel,
  eventToView,
  feePrice,
  placeToView,
  safeHttpUrl,
  seoulMonthDay,
} from '../src/features/discovery/view.ts';
import { ensureSession } from '../src/lib/supabase.ts';
import { EVENTS_FIXTURE, PLACES_FIXTURE } from './fixtures/discovery.ts';

type Fake = {
  auth: { getSession: ReturnType<typeof vi.fn>; signInAnonymously: ReturnType<typeof vi.fn> };
  rpc: ReturnType<typeof vi.fn>;
  functions: { invoke: ReturnType<typeof vi.fn> };
};

function fakeClient(over: Partial<{ rpc: unknown; invoke: unknown; session: boolean }> = {}): Fake {
  return {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: over.session === false ? null : { access_token: 't' } } })),
      signInAnonymously: vi.fn(async () => ({ error: null })),
    },
    rpc: vi.fn(async () => over.rpc ?? { data: EVENTS_FIXTURE, error: null, status: 200 }),
    functions: { invoke: vi.fn(async () => over.invoke ?? { data: PLACES_FIXTURE, error: null }) },
  };
}
const asSb = (f: Fake) => f as unknown as SupabaseClient;

const EQ = { lat: 37.555, lng: 126.917, from: '2026-12-08', to: '2027-01-07', limit: 50 };
const PQ = { lat: 37.555, lng: 126.917, radiusM: 1000, limit: 50 };

async function codeOf(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return e instanceof DiscoveryError ? { code: e.code, retryable: e.retryable } : { code: 'OTHER' };
  }
  return { code: 'NONE' };
}

describe('searchEvents', () => {
  it('설정이 없으면 NOT_CONFIGURED(재시도 안 함)', async () => {
    expect(await codeOf(searchEvents(null, EQ))).toEqual({ code: 'NOT_CONFIGURED', retryable: false });
  });

  it('RPC 인자: 반경 50km, 분류가 없으면 null', async () => {
    const f = fakeClient();
    const r = await searchEvents(asSb(f), EQ);
    expect(r.items).toHaveLength(2);
    expect(f.rpc).toHaveBeenCalledWith('search_activities', {
      p_lat: 37.555,
      p_lng: 126.917,
      p_radius_m: 50_000,
      p_from: '2026-12-08',
      p_to: '2027-01-07',
      p_categories: null,
      p_limit: 50,
    });
  });

  it('계약에 맞지 않는 응답은 화면에 넘기지 않는다', async () => {
    const bad = { ...EVENTS_FIXTURE, items: [{ ...EVENTS_FIXTURE.items[0], price: 10000 }] };
    const f = fakeClient({ rpc: { data: bad, error: null, status: 200 } });
    expect(await codeOf(searchEvents(asSb(f), EQ))).toEqual({ code: 'INVALID_RESPONSE', retryable: false });
  });

  it('오류 매핑: 네트워크(0)는 재시도, 인증·입력 오류는 재시도 안 함', async () => {
    const err = (message: string, status: number) => fakeClient({ rpc: { data: null, error: { message }, status } });
    expect(await codeOf(searchEvents(asSb(err('TypeError: Failed to fetch', 0)), EQ))).toEqual({
      code: 'NETWORK',
      retryable: true,
    });
    expect((await codeOf(searchEvents(asSb(err('UNAUTHENTICATED', 400)), EQ))).code).toBe('AUTH_FAILED');
    expect((await codeOf(searchEvents(asSb(err('INVALID_INPUT', 400)), EQ))).code).toBe('INVALID_INPUT');
    expect(await codeOf(searchEvents(asSb(err('boom', 500)), EQ))).toEqual({ code: 'SERVER', retryable: true });
  });

  it('세션이 없으면 익명 로그인 후 조회한다', async () => {
    const f = fakeClient({ session: false });
    await searchEvents(asSb(f), EQ);
    expect(f.auth.signInAnonymously).toHaveBeenCalledTimes(1);
  });

  it('익명 로그인 실패는 AUTH_FAILED', async () => {
    const f = fakeClient({ session: false });
    f.auth.signInAnonymously.mockResolvedValueOnce({ error: { name: 'AuthApiError', message: 'disabled' } });
    expect((await codeOf(searchEvents(asSb(f), EQ))).code).toBe('AUTH_FAILED');
  });
});

describe('searchPlaces', () => {
  it('요청 본문: 분류가 있으면 넣고 없으면 뺀다', async () => {
    const f = fakeClient();
    await searchPlaces(asSb(f), PQ);
    expect(f.functions.invoke).toHaveBeenLastCalledWith('places-nearby', {
      body: { latitude: 37.555, longitude: 126.917, radiusM: 1000, limit: 50 },
    });
    await searchPlaces(asSb(f), { ...PQ, kinds: ['CAFE'] });
    expect(f.functions.invoke).toHaveBeenLastCalledWith('places-nearby', {
      body: { latitude: 37.555, longitude: 126.917, radiusM: 1000, categories: ['CAFE'], limit: 50 },
    });
  });

  it('HTTP 상태·오류 코드로 매핑한다', async () => {
    const withStatus = (status: number, code?: string) =>
      fakeClient({
        invoke: {
          data: null,
          error: {
            name: 'FunctionsHttpError',
            context: new Response(JSON.stringify({ error: { code } }), { status }),
          },
        },
      });
    expect(await codeOf(searchPlaces(asSb(withStatus(429, 'RATE_LIMITED')), PQ))).toEqual({
      code: 'RATE_LIMITED',
      retryable: true,
    });
    expect((await codeOf(searchPlaces(asSb(withStatus(401)), PQ))).code).toBe('AUTH_FAILED');
    expect((await codeOf(searchPlaces(asSb(withStatus(422, 'INVALID_INPUT')), PQ))).code).toBe('INVALID_INPUT');
    expect((await codeOf(searchPlaces(asSb(withStatus(503)), PQ))).code).toBe('SERVER');
    const offline = fakeClient({ invoke: { data: null, error: { name: 'FunctionsFetchError' } } });
    expect((await codeOf(searchPlaces(asSb(offline), PQ))).code).toBe('NETWORK');
  });

  it('영업시간·가격이 확인된 것처럼 온 응답은 거부한다', async () => {
    const lying = {
      ...PLACES_FIXTURE,
      items: [{ ...PLACES_FIXTURE.items[0], quality: { ...PLACES_FIXTURE.items[0]?.quality, hours: 'CONFIRMED' } }],
    };
    const f = fakeClient({ invoke: { data: lying, error: null } });
    expect((await codeOf(searchPlaces(asSb(f), PQ))).code).toBe('INVALID_RESPONSE');
  });
});

describe('ensureSession', () => {
  it('동시에 불러도 익명 로그인은 한 번', async () => {
    const f = fakeClient({ session: false });
    await Promise.all([ensureSession(asSb(f)), ensureSession(asSb(f)), ensureSession(asSb(f))]);
    expect(f.auth.signInAnonymously).toHaveBeenCalledTimes(1);
  });
});

describe('날짜(Asia/Seoul)', () => {
  it('UTC 15시 이후는 서울 다음 날', () => {
    expect(seoulToday(new Date('2026-12-07T14:59:00Z'))).toBe('2026-12-07');
    expect(seoulToday(new Date('2026-12-07T15:00:00Z'))).toBe('2026-12-08');
  });
  it('addDays는 월·연을 넘긴다', () => {
    expect(addDays('2026-12-08', 30)).toBe('2027-01-07');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
  it('수집 시각은 서울 날짜로 보여 준다', () => {
    expect(seoulMonthDay('2026-12-07T18:17:00Z')).toBe('12월 8일');
  });
});

describe('화면 모델', () => {
  it('행사 상태 문구', () => {
    expect(eventStatusLabel('2026-12-09', '2026-12-10', '2026-12-08')).toBe('내일 시작');
    expect(eventStatusLabel('2026-12-20', '2026-12-20', '2026-12-08')).toBe('12월 20일 시작');
    expect(eventStatusLabel('2026-12-01', '2026-12-08', '2026-12-08')).toBe('오늘까지');
    expect(eventStatusLabel('2026-12-01', '2026-12-31', '2026-12-08')).toBe('12월 31일까지');
    expect(eventPeriod('2026-12-20', '2026-12-20')).toBe('12월 20일');
    expect(eventPeriod('2026-12-01', '2026-12-31')).toBe('12월 1일 ~ 12월 31일');
  });

  it('요금: 유료/무료 외에는 미확인. MIXED를 무료로 보이지 않는다', () => {
    expect(feePrice('FREE')).toEqual({ kind: 'free' });
    expect(feePrice('PAID')).toEqual({ kind: 'paid' });
    expect(feePrice('MIXED')).toEqual({ kind: 'unknown' });
    expect(feePrice('UNKNOWN')).toEqual({ kind: 'unknown' });
  });

  it('행사 카드: 거리·장소명·아트', () => {
    const v = eventToView(EVENTS_FIXTURE.items[1] as (typeof EVENTS_FIXTURE.items)[number], '2026-12-08');
    expect(v).toMatchObject({ category: 'show', kindLabel: '공연·행사', subtitle: '테스트 소극장', distanceM: 12_400 });
    expect(v.travel).toBeUndefined();
  });

  it('가게 카드: 영업시간·가격은 항상 미확인, 이동 시간 없음', () => {
    const v = placeToView(PLACES_FIXTURE.items[0] as (typeof PLACES_FIXTURE.items)[number]);
    expect(v.status).toEqual({ tone: 'unknown', label: '영업시간 미확인' });
    expect(v.price).toEqual({ kind: 'unknown' });
    expect(v.travel).toBeUndefined();
    expect(v.kindLabel).toBe('카페');
  });

  it('http(s) 주소만 링크로 연다', () => {
    expect(safeHttpUrl('https://example.org/a')).toBe('https://example.org/a');
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('not a url')).toBeNull();
    expect(safeHttpUrl(null)).toBeNull();
  });
});

describe('주소 파라미터·분류', () => {
  it('잘못된 값은 버리고 기본 화면으로 연다', () => {
    expect(exploreSearchSchema.parse({ cat: 'nope', r: 750, at: '11440' })).toEqual({ at: '11440' });
    expect(exploreSearchSchema.parse({ cat: 'cafe', r: 2000 })).toEqual({ cat: 'cafe', r: 2000 });
  });
  it('반경 넓히기는 한 단계씩, 3km에서 멈춘다', () => {
    expect(widerRadius(DEFAULT_RADIUS)).toBe(2000);
    expect(widerRadius(3000)).toBeNull();
  });
  it('행사 필터는 장소를 찾지 않는다', () => {
    expect(filterOf('event').place).toBeUndefined();
    expect(filterOf('event').eventsOnly).toBe(true);
  });
});

describe('현재 위치', () => {
  const geo = (impl: Geolocation['getCurrentPosition']) => ({ getCurrentPosition: impl }) as unknown as Geolocation;

  it('좌표는 약 100m(소수 3자리)로 줄인다', async () => {
    const r = await locate(geo((ok) => ok({ coords: { latitude: 37.556789, longitude: 126.923456 } } as never)));
    expect(r).toEqual({ ok: true, origin: { kind: 'here', lat: 37.557, lng: 126.923 } });
  });
  it('권한 거부·시간 초과·국외', async () => {
    expect(await locate(geo((_, err) => err?.({ code: 1 } as never)))).toEqual({ ok: false, reason: 'DENIED' });
    expect(await locate(geo((_, err) => err?.({ code: 3 } as never)))).toEqual({ ok: false, reason: 'TIMEOUT' });
    expect(await locate(geo((ok) => ok({ coords: { latitude: 35.68, longitude: 139.76 } } as never)))).toEqual({
      ok: false,
      reason: 'OUTSIDE',
    });
    expect(await locate(undefined)).toEqual({ ok: false, reason: 'UNSUPPORTED' });
  });

  it('마지막 지역은 유효한 시군구 코드만 읽는다', () => {
    localStorage.clear();
    expect(readLastArea()).toBeNull();
    writeLastArea('11440');
    expect(readLastArea()).toBe('11440');
    localStorage.setItem('now.lastArea', '99999');
    expect(readLastArea()).toBeNull();
    localStorage.clear();
  });
});
