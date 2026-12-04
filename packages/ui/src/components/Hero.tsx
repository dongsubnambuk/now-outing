import type { ReactNode } from 'react';
import { formatClock, formatDuration } from '../format.ts';

export interface TimeHeroProps {
  title: string;
  /** UTC ISO. 외출 시작(진행 막대 기준) */
  startAt: string;
  /** UTC ISO. 현재 시각 */
  nowAt: string;
  /** UTC ISO. 끝나는 시각 */
  endAt: string;
  /** 오른쪽 위 행동(조건 바꾸기 등) */
  action?: ReactNode;
  /** 아래 조건 태그 */
  children?: ReactNode;
  headingId?: string;
}

/**
 * 홈 히어로. "남은 시간"을 가장 크게 보여 준다(R2-W1 큰 숫자, UR04 시간 제약).
 * 라이트는 흰 카드(C), 다크는 주황→분홍 그라데이션(D). 색은 토큰이 바꾼다.
 */
export function TimeHero({ title, startAt, nowAt, endAt, action, children, headingId }: TimeHeroProps) {
  const start = Date.parse(startAt);
  const now = Date.parse(nowAt);
  const end = Date.parse(endAt);
  const remaining = Math.max(0, Math.round((end - now) / 1000));
  const progress = end > start ? Math.min(1, Math.max(0, (now - start) / (end - start))) : 1;
  const over = remaining === 0;
  return (
    <section className="now-hero" aria-labelledby={headingId}>
      <div className="now-hero__head">
        <h1 id={headingId} className="now-hero__title">
          {title}
        </h1>
        {action}
      </div>
      <p className="now-hero__big">
        {over ? (
          '끝나는 시각이 지났어요'
        ) : (
          <>
            {formatDuration(remaining)} <b>남았어요</b>
          </>
        )}
      </p>
      <p className="now-hero__until">
        지금 {formatClock(nowAt)} · <strong>{formatClock(endAt)}</strong>까지 놀 수 있어요
      </p>
      <div className="now-hero__bar" role="img" aria-label={`외출 시간 중 ${Math.round(progress * 100)}% 지남`}>
        <span style={{ width: `${Math.max(4, progress * 100)}%` }} />
      </div>
      <div className="now-hero__scale">
        <span>{formatClock(nowAt)} 지금</span>
        <span>{formatClock(endAt)} 끝</span>
      </div>
      {children && <div className="now-hero__conds">{children}</div>}
    </section>
  );
}
