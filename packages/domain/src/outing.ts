// 외출 조건(T08). 외출방을 만들기 전에 화면에서 쓰는 시간 계산과 입력 확인.
// 최종 판단은 DB create_session이 한다(ends > now, ends - starts ≤ 24h, 인원 1..6, 닉네임 1..20자).
// 여기서는 같은 규칙을 미리 확인해 서버 왕복 없이 안내한다. 규칙이 다르면 서버가 이긴다.
//
// 시각은 UTC Date로 다룬다. 사용자에게 보이는 시계는 Asia/Seoul(UTC+9, 1988년 이후 서머타임 없음).

const KST_OFFSET_MS = 9 * 3_600_000;
const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

/** 외출방 최대 길이(DB와 같다) */
export const MAX_OUTING_MS = 24 * HOUR_MS;
/** 끝 시각 선택지: 지금부터 최소 이만큼 뒤의 정각부터 */
export const END_OPTION_MIN_LEAD_MS = 2 * HOUR_MS;
export const NICKNAME_MAX = 20;
export const MEMBER_RANGE = { min: 1, max: 6 } as const;

/** 1인 예산 선택지(KRW). null은 '정하지 않음' */
export const BUDGET_OPTIONS: readonly (number | null)[] = [null, 10_000, 20_000, 30_000, 50_000];
/** 직접 입력 상한. 이보다 크면 입력 실수로 본다 */
export const BUDGET_MAX = 1_000_000;

/** Asia/Seoul 시계 'HH:MM' */
export function seoulClock(at: Date): string {
  const k = new Date(at.getTime() + KST_OFFSET_MS);
  return `${String(k.getUTCHours()).padStart(2, '0')}:${String(k.getUTCMinutes()).padStart(2, '0')}`;
}

/** 'HH:MM' 형식 확인. 00:00~23:59 */
export function parseClock(s: string): { h: number; m: number } | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(s);
  return m ? { h: Number(m[1]), m: Number(m[2]) } : null;
}

/**
 * after 이후 처음 오는 Asia/Seoul 'HH:MM' 시각. 같은 분이면 다음 날로 넘기지 않는다(초 단위는 버림).
 * 형식이 틀리면 null.
 */
export function resolveClock(hhmm: string, after: Date): Date | null {
  const c = parseClock(hhmm);
  if (!c) return null;
  const k = new Date(after.getTime() + KST_OFFSET_MS);
  const sameDay = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate(), c.h, c.m) - KST_OFFSET_MS;
  const floorAfter = Math.floor(after.getTime() / MINUTE_MS) * MINUTE_MS;
  return new Date(sameDay >= floorAfter ? sameDay : sameDay + 24 * HOUR_MS);
}

/** 끝 시각 선택지: (지금 + 2시간)을 올림한 정각부터 1시간 간격 count개 */
export function endTimeOptions(now: Date, count = 5): Date[] {
  const first = Math.ceil((now.getTime() + END_OPTION_MIN_LEAD_MS) / HOUR_MS) * HOUR_MS;
  return Array.from({ length: count }, (_, i) => new Date(first + i * HOUR_MS));
}

/** '2시간 40분', '45분'. 음수는 0분 */
export function durationLabel(from: Date, to: Date): string {
  const total = Math.max(0, Math.round((to.getTime() - from.getTime()) / MINUTE_MS));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}분`;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

/** 닉네임 정리. 앞뒤 공백을 지우고 1~20자, 제어 문자 없음. 아니면 null */
export function cleanNickname(s: string): string | null {
  const v = s.trim();
  const len = [...v].length;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: DB clean_nickname의 [[:cntrl:]]와 같은 규칙
  if (len < 1 || len > NICKNAME_MAX || /[\u0000-\u001f\u007f]/.test(v)) return null;
  return v;
}

export type OutingIssue = 'NICKNAME' | 'MEMBERS' | 'BUDGET' | 'END_PASSED' | 'END_BEFORE_START' | 'TOO_LONG';

export interface OutingDraft {
  startsAt: Date;
  endsAt: Date;
  maxMembers: number;
  nickname: string;
  budgetPerPerson: number | null;
}

/** 서버에 보내기 전에 확인할 문제 목록. 비어 있으면 보낼 수 있다 */
export function validateOutingDraft(d: OutingDraft, now: Date): OutingIssue[] {
  const issues: OutingIssue[] = [];
  if (cleanNickname(d.nickname) === null) issues.push('NICKNAME');
  if (!Number.isInteger(d.maxMembers) || d.maxMembers < MEMBER_RANGE.min || d.maxMembers > MEMBER_RANGE.max) {
    issues.push('MEMBERS');
  }
  if (
    d.budgetPerPerson !== null &&
    (!Number.isInteger(d.budgetPerPerson) || d.budgetPerPerson < 0 || d.budgetPerPerson > BUDGET_MAX)
  ) {
    issues.push('BUDGET');
  }
  const s = d.startsAt.getTime();
  const e = d.endsAt.getTime();
  if (e <= now.getTime()) issues.push('END_PASSED');
  else if (e <= s) issues.push('END_BEFORE_START');
  else if (e - s > MAX_OUTING_MS) issues.push('TOO_LONG');
  return issues;
}
