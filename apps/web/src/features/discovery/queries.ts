// 탐색 서버 상태(TanStack Query). 키에는 줄인 좌표만 들어간다(정확한 현재 위치를 남기지 않는다).
import type { ResolvedOrigin } from '@now/domain';
import { useQuery } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase.ts';
import { addDays, EVENT_DAYS, searchEvents, searchPlaces, seoulToday } from './api.ts';
import type { EventKind, PlaceKind } from './categories.ts';

const FIVE_MIN = 5 * 60_000;

export function useEvents(
  origin: ResolvedOrigin | null,
  opts: { kinds?: EventKind[]; limit: number; enabled?: boolean },
) {
  const today = seoulToday();
  const to = addDays(today, EVENT_DAYS);
  return useQuery({
    queryKey: ['events', origin?.lat, origin?.lng, today, opts.kinds ?? null, opts.limit],
    queryFn: () =>
      searchEvents(getSupabase(), {
        lat: origin?.lat as number,
        lng: origin?.lng as number,
        from: today,
        to,
        kinds: opts.kinds,
        limit: opts.limit,
      }),
    enabled: origin !== null && opts.enabled !== false,
    staleTime: FIVE_MIN,
  });
}

export function usePlaces(
  origin: ResolvedOrigin | null,
  opts: { radiusM: number; kinds?: PlaceKind[]; limit: number; enabled?: boolean },
) {
  return useQuery({
    queryKey: ['places', origin?.lat, origin?.lng, opts.radiusM, opts.kinds ?? null, opts.limit],
    queryFn: () =>
      searchPlaces(getSupabase(), {
        lat: origin?.lat as number,
        lng: origin?.lng as number,
        radiusM: opts.radiusM,
        kinds: opts.kinds,
        limit: opts.limit,
      }),
    enabled: origin !== null && opts.enabled !== false,
    staleTime: FIVE_MIN,
  });
}
