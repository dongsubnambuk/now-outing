// T06c Edge Function places-nearby 핸들러 통합 테스트.
// index.ts와 같은 방식으로 실제 로컬 Supabase(인증·RPC)를 연결하고, 상가 API만 가짜(fetchText 주입)로 바꾼다.
// Deno 런타임(Deno.serve)은 여기서 실행하지 않는다. 로컬 edge runtime 컨테이너가 프록시 인증서를 믿지 않아 기동하지 못했다(PROGRESS T06c 참고).
import { placesNearbyResponse } from '@now/contracts';
import { cellOf, type OnDemandDeps, type RpcClient } from '@now/providers';
import { beforeEach, describe, expect, it } from 'vitest';
import { type HandlerDeps, handle } from '../../../supabase/functions/places-nearby/handler.ts';
import { apiItem, apiPage } from '../../providers/test/fixtures/sbiz-api.ts';
import { adminClient, clientWithAuthorization, signInAnon } from './helpers.ts';

const admin = adminClient();
const ULSAN = { lat: 35.5384, lng: 129.3114 };
const HOME = cellOf(ULSAN.lat, ULSAN.lng);

function fakeApi() {
  const urls: string[] = [];
  const fetchText: OnDemandDeps['fetchText'] = async (url) => {
    urls.push(url);
    const cy = Number(/cy=([\d.]+)/.exec(url)?.[1]);
    const cx = Number(/cx=([\d.]+)/.exec(url)?.[1]);
    const isHome = Math.abs(cy - HOME.centerLat) < 1e-6 && Math.abs(cx - HOME.centerLng) < 1e-6;
    if (!isHome || !url.includes('indsLclsCd=I2')) return { status: 200, text: apiPage([]) };
    return {
      status: 200,
      text: apiPage([
        apiItem({
          bizesId: 'MA0000000000000HND1',
          bizesNm: '[가상] 핸들러 카페',
          lat: String(ULSAN.lat),
          lon: String(ULSAN.lng),
        }),
      ]),
    };
  };
  return { urls, fetchText };
}

function deps(over: Partial<HandlerDeps> = {}): HandlerDeps {
  return {
    getUserId: async (authorization) => {
      const { data, error } = await admin.auth.getUser(authorization.replace(/^Bearer\s+/, ''));
      return error || !data.user ? null : data.user.id;
    },
    userClient: (authorization) => clientWithAuthorization(authorization) as unknown as RpcClient,
    serviceDb: admin as unknown as RpcClient,
    fetchText: fakeApi().fetchText,
    serviceKey: 'dummy-key',
    ...over,
  };
}

async function bearer(): Promise<string> {
  const s = await signInAnon();
  const { data } = await s.db.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('세션 토큰 없음');
  return `Bearer ${token}`;
}

function post(body: unknown, authorization?: string): Request {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (authorization) headers.authorization = authorization;
  return new Request('http://local/functions/v1/places-nearby', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

const VALID = { latitude: ULSAN.lat, longitude: ULSAN.lng, radiusM: 300 };

beforeEach(async () => {
  for (const t of ['place_cache_cells', 'places'] as const) {
    const { error } = await admin
      .from(t)
      .delete()
      .not(t === 'place_cache_cells' ? 'cell_id' : 'id', 'is', null);
    if (error) throw new Error(error.message);
  }
  const u1 = await admin.from('provider_api_usage').delete().gte('calls', 0);
  const u2 = await admin.from('place_cache_user_usage').delete().gte('cells', 0);
  if (u1.error || u2.error) throw new Error((u1.error ?? u2.error)?.message);
});

describe('places-nearby 핸들러', () => {
  it('로그인 사용자 요청: 캐시를 채우고 계약에 맞는 응답을 준다', async () => {
    const api = fakeApi();
    const res = await handle(post(VALID, await bearer()), deps({ fetchText: api.fetchText }));
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    const body = placesNearbyResponse.parse(await res.json());
    expect(body.coverage).toEqual({ status: 'COMPLETE', reasons: [] });
    expect(body.items.map((x) => x.name)).toEqual(['[가상] 핸들러 카페']);
    expect(api.urls.length).toBeGreaterThan(0);
    // 응답에 인증키·제공처 URL이 없다
    const raw = JSON.stringify(body);
    expect(raw).not.toContain('dummy-key');
    expect(raw).not.toContain('apis.data.go.kr/B553077');
  });

  it('키가 없으면 API를 부르지 않고 PARTIAL(PROVIDER_NOT_CONFIGURED)로 캐시만 검색한다', async () => {
    const api = fakeApi();
    const res = await handle(post(VALID, await bearer()), deps({ fetchText: api.fetchText, serviceKey: null }));
    expect(res.status).toBe(200);
    const body = placesNearbyResponse.parse(await res.json());
    expect(body.coverage).toEqual({ status: 'PARTIAL', reasons: ['PROVIDER_NOT_CONFIGURED'] });
    expect(body.items).toEqual([]);
    expect(api.urls).toEqual([]);
  });

  it('토큰이 없거나 틀리면 401, API·DB를 건드리지 않는다', async () => {
    const api = fakeApi();
    const none = await handle(post(VALID), deps({ fetchText: api.fetchText }));
    expect(none.status).toBe(401);
    const bad = await handle(post(VALID, 'Bearer not-a-token'), deps({ fetchText: api.fetchText }));
    expect(bad.status).toBe(401);
    expect(((await bad.json()) as { error: { code: string } }).error.code).toBe('UNAUTHENTICATED');
    expect(api.urls).toEqual([]);
  });

  it('입력 범위 밖(국외 좌표, 반경 초과, 알 수 없는 필드)은 422', async () => {
    const auth = await bearer();
    for (const body of [
      { ...VALID, latitude: 40 },
      { ...VALID, radiusM: 50000 },
      { ...VALID, extra: 1 },
    ]) {
      const res = await handle(post(body, auth), deps());
      expect(res.status).toBe(422);
    }
    const broken = await handle(
      new Request('http://local/x', { method: 'POST', headers: { authorization: auth }, body: '{' }),
      deps(),
    );
    expect(broken.status).toBe(422);
  });

  it('OPTIONS는 204, GET은 405', async () => {
    expect((await handle(new Request('http://local/x', { method: 'OPTIONS' }), deps())).status).toBe(204);
    expect((await handle(new Request('http://local/x'), deps())).status).toBe(405);
  });

  it('캐시 채우기가 예외로 끝나도 검색 결과와 PARTIAL을 돌려준다', async () => {
    const res = await handle(
      post(VALID, await bearer()),
      deps({
        serviceDb: {
          rpc: async () => {
            throw new Error('boom');
          },
        } as unknown as RpcClient,
      }),
    );
    expect(res.status).toBe(200);
    const body = placesNearbyResponse.parse(await res.json());
    expect(body.coverage).toEqual({ status: 'PARTIAL', reasons: ['PROVIDER_ERROR'] });
  });
});
