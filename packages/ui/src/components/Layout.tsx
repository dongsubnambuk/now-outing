import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../cx.ts';
import { IconButton } from './Button.tsx';

export function Card({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <section className={cx('now-card', className)} {...rest} />;
}

export interface SectionHeaderProps {
  title: ReactNode;
  id?: string;
  action?: ReactNode;
  level?: 2 | 3;
}

export function SectionHeader({ title, id, action, level = 2 }: SectionHeaderProps) {
  const H = level === 2 ? 'h2' : 'h3';
  return (
    <div className="now-sechead">
      <H id={id}>{title}</H>
      {action}
    </div>
  );
}

export function Wordmark() {
  return (
    <span className="now-wordmark" role="img" aria-label="NOW" translate="no">
      now
      <i aria-hidden="true" />
    </span>
  );
}

export interface TopBarProps {
  /** 뒤로가기. 없으면 로고 */
  onBack?: () => void;
  title?: ReactNode;
  /** 화면에 다른 h1이 없으면 'h1'로 바꾼다 */
  titleAs?: 'span' | 'h1';
  trailing?: ReactNode;
}

export function TopBar({ onBack, title, titleAs: TitleTag = 'span', trailing }: TopBarProps) {
  return (
    <header className={cx('now-topbar', title !== undefined && 'now-topbar--titled')}>
      {onBack ? <IconButton icon="back" label="뒤로" onClick={onBack} /> : <Wordmark />}
      {title !== undefined && <TitleTag className="now-topbar__title">{title}</TitleTag>}
      <span className="now-topbar__trailing">{trailing}</span>
    </header>
  );
}

/** 가로로 넘기는 카드 줄. 키보드로도 스크롤할 수 있게 포커스를 받는다. */
export function HScroll({ label, children }: { label: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: 가로 스크롤 영역을 키보드로 스크롤하기 위해 필요(WCAG 2.1.1)
    <section className="now-hscroll" aria-label={label} tabIndex={0}>
      {children}
    </section>
  );
}

/** 화면 제목(질문형, R2-W2). highlight는 강조색으로 표시한다. */
export function PageTitle({ children, sub, id }: { children: ReactNode; sub?: ReactNode; id?: string }) {
  return (
    <div className="now-pagetitle">
      <h1 id={id}>{children}</h1>
      {sub && <p>{sub}</p>}
    </div>
  );
}

export function Highlight({ children }: { children: ReactNode }) {
  return <b className="now-highlight">{children}</b>;
}

/** 지도 위에 겹치는 비모달 목록 시트(탐색 화면). 모달이 필요하면 BottomSheet를 쓴다. */
export function PanelSheet({ children, labelledBy }: { children: ReactNode; labelledBy?: string }) {
  return (
    <section className="now-panelsheet" aria-labelledby={labelledBy}>
      <div className="now-sheet__handle" aria-hidden="true" />
      {children}
    </section>
  );
}
