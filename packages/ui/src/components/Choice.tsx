import { type KeyboardEvent, type ReactNode, useRef } from 'react';
import { cx } from '../cx.ts';
import { Icon } from './Icon.tsx';

export interface ChoiceOption<V extends string> {
  value: V;
  label: ReactNode;
  /** 카드 안 상세(StatGrid 등) */
  content?: ReactNode;
  disabled?: boolean;
}

export interface ChoiceGroupProps<V extends string> {
  options: ChoiceOption<V>[];
  /** 아무것도 고르지 않은 상태(null)를 허용한다. 확정 버튼은 값이 있을 때만 켠다. */
  value: V | null;
  onChange: (value: V) => void;
  labelledBy?: string;
  label?: string;
  layout?: 'stack' | 'columns';
}

/**
 * 큰 라디오 카드(R2-W2). WAI-ARIA radio group 패턴:
 * Tab으로 그룹에 들어오고, 방향키로 이동하며 선택한다.
 */
export function ChoiceGroup<V extends string>({
  options,
  value,
  onChange,
  labelledBy,
  label,
  layout = 'stack',
}: ChoiceGroupProps<V>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
  const selectedIndex = options.findIndex((o) => o.value === value);
  const tabIndexOwner = selectedIndex >= 0 ? selectedIndex : (enabled[0] ?? -1);

  const move = (from: number, dir: 1 | -1) => {
    const pos = enabled.indexOf(from);
    const next = enabled[(pos + dir + enabled.length) % enabled.length];
    if (next === undefined) return;
    const opt = options[next];
    if (!opt) return;
    onChange(opt.value);
    refs.current[next]?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      move(i, 1);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      move(i, -1);
    }
  };

  return (
    <div
      className={cx('now-choices', `now-choices--${layout}`)}
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
    >
      {options.map((o, i) => {
        const checked = o.value === value;
        return (
          // biome-ignore lint/a11y/useSemanticElements: 카드 안에 dl 등 블록 콘텐츠가 들어가 <label>+<input>으로 만들 수 없다. ARIA radio 패턴으로 구현
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            disabled={o.disabled}
            tabIndex={i === tabIndexOwner ? 0 : -1}
            className="now-choice"
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            <span className="now-choice__head">
              <span className="now-choice__radio" aria-hidden="true">
                {checked && <Icon name="check" size={14} />}
              </span>
              {o.label}
            </span>
            {o.content}
          </button>
        );
      })}
    </div>
  );
}

export interface StatItem {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  tone?: 'ok' | 'warn';
}

/** 비교용 숫자 묶음(끝나는 시각 / 여유 / 1인 비용) */
export function StatGrid({ items }: { items: StatItem[] }) {
  return (
    <dl className="now-stats">
      {items.map((s, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 순서 고정 표시용
        <div key={i}>
          <dt>{s.label}</dt>
          <dd className={s.tone ? `is-${s.tone}` : undefined}>
            {s.value}
            {s.sub && <small>{s.sub}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
