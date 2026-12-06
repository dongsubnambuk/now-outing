import type { ReactNode } from 'react';
import { cx } from '../cx.ts';
import { Icon, type IconName } from './Icon.tsx';

export type StateKind = 'empty' | 'error' | 'offline' | 'permission' | 'expired' | 'reconnecting';

const DEFAULTS: Record<
  StateKind,
  { icon: IconName; title: string; description: string; live: 'polite' | 'assertive' }
> = {
  empty: {
    icon: 'search',
    title: '조건에 맞는 곳이 없어요',
    description: '이동 시간이나 종류를 넓혀 보세요.',
    live: 'polite',
  },
  error: {
    icon: 'alert',
    title: '정보를 불러오지 못했어요',
    description: '잠시 후 다시 시도해 주세요. 입력한 내용은 그대로 있어요.',
    live: 'assertive',
  },
  offline: {
    icon: 'wifiOff',
    title: '인터넷 연결이 끊겼어요',
    description: '연결되면 자동으로 다시 불러와요. 마지막으로 받은 코스는 계속 볼 수 있어요.',
    live: 'assertive',
  },
  permission: {
    icon: 'locationOff',
    title: '위치 권한이 없어도 괜찮아요',
    description: '출발 장소를 직접 고르면 같은 방식으로 찾아 드려요.',
    live: 'polite',
  },
  expired: {
    icon: 'clock',
    title: '초대 링크가 만료됐어요',
    description: '방장에게 새 링크를 받아 주세요.',
    live: 'polite',
  },
  reconnecting: {
    icon: 'refresh',
    title: '다시 연결하는 중이에요…',
    description: '다른 사람의 변경 사항은 연결되면 반영돼요.',
    live: 'polite',
  },
};

export interface StateViewProps {
  kind: StateKind;
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}

/** 빈 상태·오류·오프라인·권한 거부·만료·재접속. 문구는 다음 행동을 알려 준다. */
export function StateView({ kind, title, description, action, compact }: StateViewProps) {
  const d = DEFAULTS[kind];
  return (
    <div
      className={cx('now-state', `now-state--${kind}`, compact && 'now-state--compact')}
      role={d.live === 'assertive' ? 'alert' : 'status'}
    >
      <span className="now-state__icon">
        <Icon name={d.icon} size={compact ? 20 : 28} />
      </span>
      <div>
        <p className="now-state__title">{title ?? d.title}</p>
        <p className="now-state__desc">{description ?? d.description}</p>
      </div>
      {action && <div className="now-state__action">{action}</div>}
    </div>
  );
}

/** 불러오는 중. 모양만 보여 주고, 화면 낭독기에는 한 번만 알린다. */
export function Skeleton({ rows = 3, label = '불러오는 중…' }: { rows?: number; label?: string }) {
  return (
    <div className="now-skeleton" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 고정 길이 자리표시
        <div key={i} className="now-skeleton__row" aria-hidden="true">
          <span className="now-skeleton__tile" />
          <span className="now-skeleton__lines">
            <span />
            <span />
          </span>
        </div>
      ))}
    </div>
  );
}
