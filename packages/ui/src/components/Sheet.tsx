import { type ReactNode, useEffect, useId, useRef } from 'react';

export interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** 제목 위 짧은 상태 표시(예: 지연 경고) */
  eyebrow?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
}

/**
 * 모달 바텀시트. 네이티브 <dialog>.showModal()을 쓴다.
 * - 포커스 가두기, 배경 inert, Esc 닫기는 브라우저가 처리한다.
 * - 배경(딤) 클릭으로 닫는다.
 * - 닫히면 열기 전 포커스 위치로 돌려준다.
 * - 열림/닫힘 모션은 CSS(@starting-style). reduced-motion이면 투명도만 바뀐다.
 */
export function BottomSheet({ open, onOpenChange, title, description, eyebrow, children, footer }: BottomSheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      d.showModal();
      // 브라우저 기본은 스크롤 패널에 포커스를 줘 링이 시트 전체를 감싼다. 제목에서 시작해 스크린리더가 제목부터 읽게 한다.
      titleRef.current?.focus({ preventScroll: true });
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onClose = () => {
      onOpenChange(false);
      returnTo.current?.focus();
      returnTo.current = null;
    };
    d.addEventListener('close', onClose);
    return () => d.removeEventListener('close', onClose);
  }, [onOpenChange]);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: 딤 클릭 닫기의 키보드 대응은 네이티브 dialog의 Esc가 맡는다
    <dialog
      ref={ref}
      className="now-sheet"
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClick={(e) => {
        // 딤 영역(=dialog 자신) 클릭만 닫는다. 내부 클릭은 무시.
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      <div className="now-sheet__panel">
        <div className="now-sheet__handle" aria-hidden="true" />
        {eyebrow}
        <h2 id={titleId} ref={titleRef} tabIndex={-1} className="now-sheet__title">
          {title}
        </h2>
        {description && (
          <p id={descId} className="now-sheet__desc">
            {description}
          </p>
        )}
        {children}
        {footer && <div className="now-sheet__footer">{footer}</div>}
      </div>
    </dialog>
  );
}
