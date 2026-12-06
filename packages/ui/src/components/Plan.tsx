import { useEffect, useRef, useState } from 'react';
import { cx } from '../cx.ts';
import { CategoryArt, type CategoryKey, CategoryTile } from './CategoryArt.tsx';
import { Icon } from './Icon.tsx';

export type StepState = 'done' | 'current' | 'next' | 'later';

export interface ScheduleStep {
  id: string;
  /** "15:55" 형식(표시 시각, Asia/Seoul) */
  startLabel: string;
  endLabel: string;
  name: string;
  /** "도보 11분" */
  travelLabel: string;
  state: StepState;
}

const STEP_STATE_LABEL: Record<StepState, string> = { done: '끝남', current: '지금', next: '다음', later: '예정' };

/** 진행 화면 시간표(R2-G2 시간대별 스케줄, R-P1) */
export function Schedule({ steps, label = '코스 시간표' }: { steps: ScheduleStep[]; label?: string }) {
  return (
    <ol className="now-schedule" aria-label={label}>
      {steps.map((s) => (
        <li key={s.id} className={`is-${s.state}`} aria-current={s.state === 'current' ? 'step' : undefined}>
          <span className="now-schedule__time">{s.startLabel}</span>
          <span className="now-schedule__rail" aria-hidden="true">
            <span className="now-schedule__dot">{s.state === 'done' && <Icon name="check" size={10} />}</span>
          </span>
          <div>
            <p className="now-schedule__name">
              {s.name}
              <span className="now-sr"> ({STEP_STATE_LABEL[s.state]})</span>
            </p>
            <p className="now-schedule__meta">
              {s.travelLabel} · {s.endLabel} 끝
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export interface PreferenceItem {
  category: CategoryKey;
  label: string;
  count: number;
}

/** 모인 취향 집계. 개인별 선택은 받지 않는다(집계만 표시). */
export function PreferenceBars({ items, base }: { items: PreferenceItem[]; base: number }) {
  return (
    <ul className="now-prefs">
      {items.map((it) => (
        <li key={it.category}>
          <CategoryTile category={it.category} size={40} artSize={34} radius="md" />
          <span className="now-prefs__label">{it.label}</span>
          <span className="now-prefs__track" role="img" aria-label={`${base}명 중 ${it.count}명`}>
            <span style={{ width: `${base > 0 ? (it.count / base) * 100 : 0}%` }} />
          </span>
          <span className="now-prefs__count">{it.count}명</span>
        </li>
      ))}
    </ul>
  );
}

export function AvoidNote({ category, label, count }: PreferenceItem) {
  return (
    <p className="now-avoid">
      <span className="now-avoid__art">
        <CategoryArt category={category} size={32} />
      </span>
      <span>
        {label}는 {count}명이 빼고 싶어 해요. 코스에서 뺄게요.
      </span>
    </p>
  );
}

export interface InviteLinkProps {
  url: string;
  expiresLabel: string;
  /** 클립보드 쓰기. 실패하면 reject → 오류 안내 */
  onCopy: () => Promise<void>;
  onShowQr?: () => void;
}

/** 초대 링크 + QR. 복사 결과는 role=status로 알린다. */
export function InviteLink({ url, expiresLabel, onCopy, onShowQr }: InviteLinkProps) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    clearTimeout(timer.current);
    try {
      await onCopy();
      setState('copied');
    } catch {
      setState('failed');
    }
    timer.current = setTimeout(() => setState('idle'), 2500);
  };

  return (
    <div className="now-invite">
      <div className="now-invite__row">
        <span className="now-invite__url">{url}</span>
        <button type="button" className={cx('now-invite__copy', state === 'copied' && 'is-done')} onClick={copy}>
          <Icon name={state === 'copied' ? 'check' : 'link'} size={18} />
          {state === 'copied' ? '복사됨' : '복사'}
        </button>
        {onShowQr && (
          <button type="button" className="now-invite__qr" aria-label="QR 코드 보기" onClick={onShowQr}>
            <Icon name="qr" size={22} />
          </button>
        )}
      </div>
      <p className="now-invite__meta" role="status" aria-live="polite">
        {state === 'copied'
          ? '링크를 복사했어요. 메신저에 붙여 넣어 보내 주세요.'
          : state === 'failed'
            ? '복사하지 못했어요. 링크를 길게 눌러 직접 복사해 주세요.'
            : `${expiresLabel} 뒤에 링크가 만료돼요`}
      </p>
    </div>
  );
}
