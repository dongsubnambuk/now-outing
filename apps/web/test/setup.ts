import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => cleanup());

// jsdom에 없는 API. 라우터 scrollRestoration이 호출한다
window.scrollTo = () => {};
