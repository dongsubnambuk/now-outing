import type { ReactNode } from 'react';
import { cx } from '../cx.ts';
import { Icon, type IconName } from './Icon.tsx';

/**
 * 장소 상태.
 * - ok: 확인된 영업/개방 정보 (예: "영업 중 · 20:00 종료")
 * - event: 기간·시간이 정해진 행사
 * - closed: 확인된 종료/휴무
 * - unknown: 확인되지 않음. 색만으로 구분하지 않도록 경고 아이콘과 글자를 함께 쓴다.
 */
export type StatusTone = 'ok' | 'event' | 'closed' | 'unknown';

export function StatusLine({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  return (
    <span className={cx('now-status', `now-status--${tone}`)}>
      {tone === 'unknown' ? <Icon name="alert" size={15} /> : <span className="now-status__dot" aria-hidden="true" />}
      {children}
    </span>
  );
}

export type NoticeTone = 'warn' | 'info' | 'fixture' | 'live';

const NOTICE_ICON: Record<NoticeTone, IconName> = { warn: 'alert', info: 'clock', fixture: 'alert', live: 'clock' };

/** 짧은 안내. 화면 상태가 바뀌어 알려야 하면 live 대신 StateView나 role=status를 쓴다. */
export function Notice({
  tone,
  icon,
  children,
  compact,
}: {
  tone: NoticeTone;
  icon?: IconName;
  children: ReactNode;
  compact?: boolean;
}) {
  return (
    <p className={cx('now-notice', `now-notice--${tone}`, compact && 'now-notice--compact')} role="note">
      <Icon name={icon ?? NOTICE_ICON[tone]} size={compact ? 14 : 16} />
      <span>{children}</span>
    </p>
  );
}

/** 예시 데이터 표시. 실제 정보처럼 보이지 않게 모든 fixture 화면에 둔다. */
export function FixtureNotice({
  children = '예시 화면이에요. 장소·영업 정보는 실제가 아니에요.',
}: {
  children?: ReactNode;
}) {
  return <Notice tone="fixture">{children}</Notice>;
}

/** 정보 출처와 기준일 */
export function SourceNote({ children }: { children: ReactNode }) {
  return (
    <p className="now-source">
      <Icon name="clock" size={16} />
      <span>{children}</span>
    </p>
  );
}

/** 진행 중 표시 */
export function LiveBadge({ children }: { children: ReactNode }) {
  return (
    <span className="now-live">
      <i aria-hidden="true" />
      {children}
    </span>
  );
}
