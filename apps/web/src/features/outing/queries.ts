// 외출방 서버 상태(TanStack Query). 실시간 구독은 T09에서 붙인다. 그 전까지 대기방은 짧게 다시 읽는다.
import { type SessionSnapshot, TERMINAL_STATES } from '@now/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase.ts';
import {
  type CreateOutingInput,
  cancelOuting,
  createInvite,
  createOuting,
  getSnapshot,
  isOutingError,
  joinOuting,
  leaveOuting,
  listMySessions,
  previewInvite,
} from './api.ts';
import { rememberInvite } from './invite.ts';

/** 실시간 연결 전 임시 갱신 주기 */
export const LOBBY_POLL_MS = 15_000;

export const outingKeys = {
  snapshot: (id: string) => ['outing', id] as const,
  mine: ['outing', 'mine'] as const,
};

export function useSnapshot(sessionId: string) {
  return useQuery({
    queryKey: outingKeys.snapshot(sessionId),
    queryFn: () => getSnapshot(getSupabase(), sessionId),
    staleTime: 5_000,
    refetchInterval: (q) => {
      const s = q.state.data as SessionSnapshot | undefined;
      if (q.state.error || (s && TERMINAL_STATES.has(s.state))) return false;
      return LOBBY_POLL_MS;
    },
  });
}

export function useMySessions(enabled = true) {
  return useQuery({
    queryKey: outingKeys.mine,
    queryFn: () => listMySessions(getSupabase()),
    enabled,
    staleTime: 15_000,
  });
}

/** 토큰은 캐시 키에 넣지 않는다(쿼리 캐시 도구에 남지 않게). 화면 하나에서만 쓰고 바로 버린다 */
export function useInvitePreview(token: string) {
  return useQuery({
    queryKey: ['invite-preview'],
    queryFn: () => previewInvite(getSupabase(), token),
    staleTime: 0,
    gcTime: 0,
  });
}

export function useCreateOuting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ input, key }: { input: CreateOutingInput; key: string }) => {
      const sb = getSupabase();
      const created = await createOuting(sb, input, key);
      // 혼자 가는 외출방은 초대 링크가 없다(DB가 INVALID_STATE로 막는다)
      if (input.maxMembers > 1) {
        try {
          rememberInvite(created.sessionId, await createInvite(sb, created.sessionId));
        } catch {
          // 외출방은 이미 생겼다. 대기방에서 '초대 링크 만들기'로 다시 시도한다
        }
      }
      return created;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: outingKeys.mine }),
  });
}

export function useCreateInvite(sessionId: string) {
  return useMutation({
    mutationFn: () => createInvite(getSupabase(), sessionId),
    onSuccess: (inv) => rememberInvite(sessionId, inv),
  });
}

export function useJoinOuting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ token, nickname }: { token: string; nickname: string }) =>
      joinOuting(getSupabase(), token, nickname),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: outingKeys.snapshot(r.sessionId) });
      qc.invalidateQueries({ queryKey: outingKeys.mine });
    },
  });
}

/** 나가기·취소. 버전 충돌이면 최신 상태를 다시 읽고 사용자가 다시 고르게 한다 */
export function useEndMembership(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ action, version }: { action: 'leave' | 'cancel'; version: number }) =>
      action === 'leave'
        ? leaveOuting(getSupabase(), sessionId, version)
        : cancelOuting(getSupabase(), sessionId, version),
    onSettled: (_d, e) => {
      qc.invalidateQueries({ queryKey: outingKeys.mine });
      if (!e || isOutingError(e, 'VERSION_CONFLICT', 'INVALID_STATE')) {
        qc.invalidateQueries({ queryKey: outingKeys.snapshot(sessionId) });
      }
    },
  });
}
