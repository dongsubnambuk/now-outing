import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from '../cx.ts';
import { Icon, type IconName } from './Icon.tsx';

export type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'surface';
export type ButtonSize = 'lg' | 'md' | 'sm';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  /** 진행 중이면 누를 수 없고 aria-busy를 켠다. 라벨은 유지한다(레이아웃 흔들림 방지). */
  loading?: boolean;
  icon?: IconName;
  /** 오른쪽 숫자 배지(예: 담은 곳 2) */
  count?: number;
}

export function Button({
  variant = 'primary',
  size = 'md',
  block,
  loading,
  icon,
  count,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx('now-btn', `now-btn--${variant}`, `now-btn--${size}`, block && 'now-btn--block', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="now-spinner" aria-hidden="true" /> : icon && <Icon name={icon} size={18} />}
      <span>{children}</span>
      {count !== undefined && <span className="now-btn__count">{count}</span>}
    </button>
  );
}

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: IconName;
  /** 화면 낭독기용 이름. 필수. */
  label: string;
  variant?: 'plain' | 'surface' | 'outline';
  pressed?: boolean;
}

export function IconButton({
  icon,
  label,
  variant = 'plain',
  pressed,
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={cx('now-iconbtn', `now-iconbtn--${variant}`, className)}
      aria-label={label}
      aria-pressed={pressed}
      {...rest}
    >
      <Icon name={icon} size={22} />
    </button>
  );
}

/** 화면 하단 고정 행동 영역. 한 화면에 주요 행동은 하나만 둔다. */
export function BottomBar({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <footer className="now-bottombar">
      {note && <p className="now-bottombar__note">{note}</p>}
      <div className="now-bottombar__row">{children}</div>
    </footer>
  );
}
