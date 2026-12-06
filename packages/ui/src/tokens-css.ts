import { shared, themes } from './tokens.ts';

const block = (selector: string, entries: Record<string, string>, extra = ''): string =>
  `${selector} {\n${extra}${Object.entries(entries)
    .map(([k, v]) => `  --now-${k}: ${v};`)
    .join('\n')}\n}\n`;

/** tokens.ts → tokens.css 본문. 다크는 data-theme="dark" 또는 시스템 설정(명시적 light 제외)으로 켠다. */
export function renderTokensCss(): string {
  const dark = block(':root[data-theme="dark"]', themes.dark, '  color-scheme: dark;\n');
  const darkAuto = block(':root:not([data-theme="light"])', themes.dark, '  color-scheme: dark;\n')
    .trimEnd()
    .split('\n')
    .map((l) => `  ${l}`)
    .join('\n');
  return [
    '/* 생성 파일: packages/ui/scripts/gen-tokens.ts. 직접 수정하지 말고 src/tokens.ts를 고친다. */\n',
    block(':root', { ...shared, ...themes.light }, '  color-scheme: light;\n'),
    dark,
    `@media (prefers-color-scheme: dark) {\n${darkAuto}\n}\n`,
  ].join('\n');
}
