// 사용: node scripts/gen-tokens.ts (Node 22.18+ 타입 제거 기본 지원)
import { writeFileSync } from 'node:fs';
import { renderTokensCss } from '../src/tokens-css.ts';

const out = new URL('../src/styles/tokens.css', import.meta.url);
writeFileSync(out, renderTokensCss());
console.log(`wrote ${out.pathname}`);
