import type { ReactNode } from 'react';
import { cx } from '../cx.ts';
import { Icon } from './Icon.tsx';

export type ParticipantState = 'joined' | 'done' | 'choosing' | 'invited';

export const PARTICIPANT_STATE_LABEL: Record<ParticipantState, string> = {
  joined: '들어왔어요',
  done: '선택 완료',
  choosing: '고르는 중',
  invited: '아직 안 열어봄',
};

/** 아바타 색. 이름에서 고정적으로 고른다(사진·개인정보 사용 안 함). */
const AVATAR_TONES = 4;
function toneOf(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return h % AVATAR_TONES;
}

export function Avatar({ name, state, size = 40 }: { name: string; state?: ParticipantState; size?: number }) {
  return (
    <span
      className={cx('now-avatar', `now-avatar--t${toneOf(name)}`, state === 'invited' && 'now-avatar--invited')}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      aria-hidden="true"
    >
      {Array.from(name)[0]}
    </span>
  );
}

export function AvatarStack({ names, extra }: { names: string[]; extra?: boolean }) {
  return (
    <span className="now-avatars" aria-hidden="true">
      {names.map((n) => (
        <Avatar key={n} name={n} size={36} />
      ))}
      {extra && <span className="now-avatar now-avatar--add">+</span>}
    </span>
  );
}

export interface ParticipantView {
  id: string;
  name: string;
  host?: boolean;
  /** 지금 보고 있는 사람 본인 */
  me?: boolean;
  state: ParticipantState;
}

export function ParticipantList({
  participants,
  label = '참여자',
  renderAction,
}: {
  participants: ParticipantView[];
  label?: string;
  /** 상태 대신 보여 줄 행동(예: 미열람 → 다시 보내기) */
  renderAction?: (p: ParticipantView) => ReactNode;
}) {
  return (
    <ul className="now-people" aria-label={label}>
      {participants.map((p) => {
        const action = renderAction?.(p);
        return (
          <li key={p.id}>
            <Avatar name={p.name} state={p.state} />
            <span className="now-people__name">
              {p.name}
              {p.me && <small>나</small>}
              {p.host && <small>방장</small>}
            </span>
            {action ?? (
              <span className={cx('now-people__state', `now-people__state--${p.state}`)}>
                {p.state === 'done' && <Icon name="check" size={16} />}
                {PARTICIPANT_STATE_LABEL[p.state]}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** n명 중 m명 완료 막대 */
export function ProgressSegments({ total, done, label }: { total: number; done: number; label?: string }) {
  return (
    <div className="now-segments" role="img" aria-label={label ?? `${total}명 중 ${done}명 완료`}>
      {Array.from({ length: total }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 고정 길이 장식 막대
        <span key={i} className={i < done ? 'is-on' : undefined} />
      ))}
    </div>
  );
}
