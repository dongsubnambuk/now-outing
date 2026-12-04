import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => cleanup());

// jsdom 31은 <dialog>.showModal/close를 구현하지 않는다. 단위 테스트용 최소 폴리필.
// 포커스 가두기·Esc·배경 inert는 실제 브라우저(Playwright) 검증으로 확인한다.
const proto =
  typeof window === 'undefined'
    ? undefined
    : (window.HTMLElement.prototype as HTMLElement & { showModal?: () => void; close?: () => void });
if (proto && !('showModal' in document.createElement('dialog'))) {
  Object.defineProperty(proto, 'open', {
    configurable: true,
    get(this: HTMLElement) {
      return this.hasAttribute('open');
    },
  });
  proto.showModal = function (this: HTMLElement) {
    this.setAttribute('open', '');
  };
  proto.close = function (this: HTMLElement) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}
