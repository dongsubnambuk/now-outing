// 탐색 API(T07): 행사 검색 RPC search_activities, 장소 검색 Edge Function places-nearby.
// 응답은 계약(Zod)으로 검증한다. 검증에 실패하면 화면에 보이지 않고 오류로 다룬다(확인되지 않은 값을 그리지 않는다).
import {
  type ActivitySearchResponse,
  activitySearchResponse,
  type PlacesNearbyResponse,
  placesNearbyResponse,
} from '@now/contracts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureSession } from '../../lib/supabase.ts';
import type { EventKind, PlaceKind } from './categories.ts';

export type DiscoveryErrorCode =
  | 'NOT_CONFIGURED'
  | 'NETWORK'
  | 'AUTH_FAILED'
  | 'RATE_LIMITED'
  | 'INVALID_INPUT'
  | 'INVALID_RESPONSE'
  | 'SERVER';

export class DiscoveryError extends Error {
  readonly code: DiscoveryErrorCode;
  /** TanStack Query 재시도 판단(lib/query.ts) */
  readonly retryable: boolean;
  constructor(code: DiscoveryErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'DiscoveryError';
    this.code = code;
    this.retryable = code === 'NETWORK' || code === 'RATE_LIMITED' || code === 'SERVER';
  }
}

/** 행사는 드물다(전국 진행·예정 약 180건, 2026-12). 반경을 넓게, 기간은 오늘부터 30일 */
export const EVENT_RADIUS_M = 50_000;
export const EVENT_DAYS = 30;

export interface EventQuery {
  lat: number;
  lng: number;
  /** Asia/Seoul 날짜 YYYY-MM-DD */
  from: string;
  to: string;
  kinds?: EventKind[];
  limit: number;
}

export interface PlaceQuery {
  lat: number;
  lng: number;
  radiusM: number;
  kinds?: PlaceKind[];
  limit: number;
}

async function session(sb: SupabaseClient | null): Promise<SupabaseClient> {
  if (!sb) throw new DiscoveryError('NOT_CONFIGURED');
  try {
    await ensureSession(sb);
  } catch (e) {
    throw isNetworkError(e) ? new DiscoveryError('NETWORK') : new DiscoveryError('AUTH_FAILED');
  }
  return sb;
}

function isNetworkError(e: unknown): boolean {
  if (e instanceof TypeError) return true;
  const name = (e as { name?: unknown } | null)?.name;
  return name === 'AuthRetryableFetchError' || name === 'FunctionsFetchError';
}

export async function searchEvents(sbOrNull: SupabaseClient | null, q: EventQuery): Promise<ActivitySearchResponse> {
  const sb = await session(sbOrNull);
  let res: Awaited<ReturnType<SupabaseClient['rpc']>>;
  try {
    res = await sb.rpc('search_activities', {
      p_lat: q.lat,
      p_lng: q.lng,
      p_radius_m: EVENT_RADIUS_M,
      p_from: q.from,
      p_to: q.to,
      p_categories: q.kinds && q.kinds.length > 0 ? q.kinds : null,
      p_limit: q.limit,
    });
  } catch (e) {
    throw isNetworkError(e) ? new DiscoveryError('NETWORK') : new DiscoveryError('SERVER');
  }
  if (res.error) {
    // PostgREST: 네트워크 실패는 status 0 또는 message에 fetch 실패가 담긴다
    const status = (res as { status?: number }).status ?? 0;
    if (status === 0) throw new DiscoveryError('NETWORK');
    if (res.error.message === 'UNAUTHENTICATED') throw new DiscoveryError('AUTH_FAILED');
    if (res.error.message === 'INVALID_INPUT') throw new DiscoveryError('INVALID_INPUT');
    if (status === 429) throw new DiscoveryError('RATE_LIMITED');
    throw new DiscoveryError('SERVER');
  }
  const parsed = activitySearchResponse.safeParse(res.data);
  if (!parsed.success) throw new DiscoveryError('INVALID_RESPONSE');
  return parsed.data;
}

export async function searchPlaces(sbOrNull: SupabaseClient | null, q: PlaceQuery): Promise<PlacesNearbyResponse> {
  const sb = await session(sbOrNull);
  const { data, error } = await sb.functions.invoke('places-nearby', {
    body: {
      latitude: q.lat,
      longitude: q.lng,
      radiusM: q.radiusM,
      ...(q.kinds && q.kinds.length > 0 ? { categories: q.kinds } : {}),
      limit: q.limit,
    },
  });
  if (error) {
    if (isNetworkError(error)) throw new DiscoveryError('NETWORK');
    const ctx = (error as { context?: unknown }).context;
    const status = ctx instanceof Response ? ctx.status : 0;
    let code: string | undefined;
    if (ctx instanceof Response) {
      try {
        code = ((await ctx.json()) as { error?: { code?: string } }).error?.code;
      } catch {
        code = undefined;
      }
    }
    if (status === 401 || code === 'UNAUTHENTICATED') throw new DiscoveryError('AUTH_FAILED');
    if (status === 422 || code === 'INVALID_INPUT') throw new DiscoveryError('INVALID_INPUT');
    if (status === 429 || code === 'RATE_LIMITED') throw new DiscoveryError('RATE_LIMITED');
    throw new DiscoveryError(status === 0 ? 'NETWORK' : 'SERVER');
  }
  const parsed = placesNearbyResponse.safeParse(data);
  if (!parsed.success) throw new DiscoveryError('INVALID_RESPONSE');
  return parsed.data;
}

/** 오늘(Asia/Seoul) */
export function seoulToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now);
}

/** YYYY-MM-DD + n일 */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
