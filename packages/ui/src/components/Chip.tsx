import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from '../cx.ts';
import { Icon, type IconName } from './Icon.tsx';

export interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  selected: boolean;
  onSelectedChange?: (next: boolean) => void;
}

/** 켜고 끄는 필터 칩. aria-pressed로 상태를 알린다. */
export function Chip({ selected, onSelectedChange, className, children, type = 'button', ...rest }: ChipProps) {
  return (
    <button
      type={type}
      className={cx('now-chip', className)}
      aria-pressed={selected}
      onClick={() => onSelectedChange?.(!selected)}
      {...rest}
    >
      {children}
    </button>
  );
}

/** 칩 묶음. 넘치면 가로 스크롤(좌우 여백까지 확장). */
export function ChipGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: 토글 버튼 묶음. fieldset은 legend와 기본 스타일이 필요해 role=group + aria-label을 쓴다
    <div className="now-chipgroup" role="group" aria-label={label}>
      {children}
    </div>
  );
}

/** 읽기 전용 조건 표시(4명, 1인 30,000원 등) */
export function Tag({ icon, children }: { icon?: IconName; children: ReactNode }) {
  return (
    <span className="now-tag">
      {icon && <Icon name={icon} size={16} />}
      {children}
    </span>
  );
}
