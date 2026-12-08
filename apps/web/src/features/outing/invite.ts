// 초대 링크는 메모리에만 둔다(저장소·URL 기록·로그에 남기지 않는다).
// 새로고침하면 사라지고, 방장은 대기방에서 새 링크를 만든다(외출방당 유효 링크 최대 10개, DB가 제한).

export interface InviteMemo {
  token: string;
  expiresAt: string;
}

const memo = new Map<string, InviteMemo>();
const listeners = new Set<() => void>();
const notify = () => {
  for (const l of listeners) l();
};

export function rememberInvite(sessionId: string, inv: InviteMemo): void {
  memo.set(sessionId, inv);
  notify();
}

/** 화면 여러 곳(초대 카드·하단 공유 버튼)이 같은 링크를 보게 한다 */
export function subscribeInvites(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function peekInvite(sessionId: string): InviteMemo | undefined {
  return memo.get(sessionId);
}

/** 만료된 링크는 없는 것으로 본다(렌더 중에 부르므로 저장소는 바꾸지 않는다) */
export function recallInvite(sessionId: string, now = Date.now()): InviteMemo | null {
  const inv = memo.get(sessionId);
  return inv && Date.parse(inv.expiresAt) > now ? inv : null;
}

export function forgetInvite(sessionId: string): void {
  if (memo.delete(sessionId)) notify();
}

/** 공유용 절대 URL. 경로 /j/<token> */
export function inviteUrl(token: string, origin: string): string {
  return new URL(`/j/${token}`, origin).toString();
}

// 닉네임은 다음 외출방에서 다시 쓰도록 이 기기에만 남긴다(서버 프로필과 별개).
const NICK_KEY = 'now.nickname';

export function readNickname(): string {
  try {
    return localStorage.getItem(NICK_KEY) ?? '';
  } catch {
    return '';
  }
}

export function writeNickname(v: string): void {
  try {
    localStorage.setItem(NICK_KEY, v);
  } catch {
    // 저장소를 못 쓰면 다음에 다시 입력한다
  }
}
