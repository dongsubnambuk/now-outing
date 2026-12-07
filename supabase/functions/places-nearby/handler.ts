// places-nearby 요청 처리(ADR-027). 런타임 의존(Deno·supabase-js)은 index.ts가 주입한다.
// 흐름: 사용자 확인 → 입력 검증 → 검색 지역 캐시 채우기(필요한 셀만 상가 API) → search_places(사용자 권한) → coverage를 붙여 응답.
// 응답·로그에 인증키·제공처 URL·검색 좌표를 남기지 않는다.
import { placeSearchResponse, placesNearbyRequest } from '../../../packages/contracts/src/place-search.ts';
import { ensureAreaCached, type OnDemandDeps, type RpcClient } from '../../../packages/providers/src/index.ts';

export interface HandlerDeps {
  /** 요청의 Authorization 헤더로 사용자 ID를 확인한다. 실패하면 null */
  getUserId: (authorization: string) => Promise<string | null>;
  /** 사용자 권한 클라이언트(search_places는 auth.uid()를 확인한다) */
  userClient: (authorization: string) => RpcClient;
  /** service_role 클라이언트(캐시 RPC 전용) */
  serviceDb: RpcClient;
  fetchText: OnDemandDeps['fetchText'];
  serviceKey: string | null;
  baseUrl?: string;
  config?: OnDemandDeps['config'];
  log?: (msg: string) => void;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function errorResponse(status: number, code: string, message: string, requestId: string): Response {
  return Response.json({ error: { code, message, requestId } }, { status, headers: CORS });
}

export async function handle(req: Request, deps: HandlerDeps): Promise<Response> {
  const requestId = crypto.randomUUID();
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return errorResponse(405, 'INVALID_INPUT', 'POST만 받는다', requestId);

  const authorization = req.headers.get('authorization') ?? '';
  if (!/^Bearer\s+\S+$/.test(authorization)) {
    return errorResponse(401, 'UNAUTHENTICATED', '로그인이 필요하다', requestId);
  }
  const userId = await deps.getUserId(authorization);
  if (!userId) return errorResponse(401, 'UNAUTHENTICATED', '로그인이 필요하다', requestId);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse(422, 'INVALID_INPUT', '요청 형식 오류', requestId);
  }
  const input = placesNearbyRequest.safeParse(body);
  if (!input.success) return errorResponse(422, 'INVALID_INPUT', '요청 값 오류', requestId);
  const q = input.data;

  const coverage = await ensureAreaCached(
    { lat: q.latitude, lng: q.longitude, radiusM: q.radiusM, userId },
    {
      db: deps.serviceDb,
      fetchText: deps.fetchText,
      serviceKey: deps.serviceKey,
      baseUrl: deps.baseUrl,
      config: deps.config,
      log: deps.log,
    },
  ).catch((e) => {
    // 캐시 채우기가 통째로 실패해도 이미 있는 캐시는 보여 준다
    deps.log?.(`[places-nearby] ${requestId} 캐시 오류: ${e instanceof Error ? e.message : String(e)}`);
    return { status: 'PARTIAL' as const, reasons: ['PROVIDER_ERROR' as const], cells: 0, fetchedCells: 0, apiCalls: 0 };
  });

  const r = await deps.userClient(authorization).rpc('search_places', {
    p_lat: q.latitude,
    p_lng: q.longitude,
    p_radius_m: q.radiusM,
    p_categories: q.categories ?? null,
    p_limit: q.limit ?? 50,
  });
  if (r.error) {
    deps.log?.(`[places-nearby] ${requestId} 검색 오류: ${r.error.message}`);
    const code = r.error.message === 'UNAUTHENTICATED' ? 'UNAUTHENTICATED' : 'INVALID_INPUT';
    return errorResponse(code === 'UNAUTHENTICATED' ? 401 : 422, code, '검색 실패', requestId);
  }
  const parsed = placeSearchResponse.safeParse(r.data);
  if (!parsed.success) {
    deps.log?.(`[places-nearby] ${requestId} 응답 형식 오류`);
    return errorResponse(502, 'PROVIDER_ERROR', '검색 응답 형식 오류', requestId);
  }
  deps.log?.(
    `[places-nearby] ${requestId} cells=${coverage.cells} fetched=${coverage.fetchedCells} calls=${coverage.apiCalls} status=${coverage.status}`,
  );
  return Response.json(
    { ...parsed.data, coverage: { status: coverage.status, reasons: coverage.reasons } },
    { headers: CORS },
  );
}
