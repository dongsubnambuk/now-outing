// 구현 복잡도: 앱 셸 코드(공용 화면 제외) 파일·줄 수, 설정 파일, 직접·전체 의존성 수
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const SKIP = new Set(['node_modules', 'dist', '.next', '.tanstack', 'routeTree.gen.ts', 'next-env.d.ts']);
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    if (SKIP.has(n)) return [];
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const out: Record<string, unknown> = {};
for (const app of ['vite', 'start', 'next']) {
  const dir = `${ROOT}${app}`;
  const files = walk(dir).filter((f) => /\.(tsx?|css|html)$/.test(f) && !f.endsWith('package.json'));
  const lines = files.reduce(
    (a, f) =>
      a +
      readFileSync(f, 'utf8')
        .split('\n')
        .filter((l) => l.trim()).length,
    0,
  );
  const pkg = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8'));
  const list = JSON.parse(
    execFileSync('pnpm', ['list', '--prod', '--depth', 'Infinity', '--json'], {
      cwd: dir,
      maxBuffer: 1 << 28,
    }).toString(),
  );
  const seen = new Set<string>();
  const visit = (deps: Record<string, { version: string; dependencies?: object }> | undefined) => {
    for (const [n, d] of Object.entries(deps ?? {})) {
      const k = `${n}@${d.version}`;
      if (seen.has(k)) continue;
      seen.add(k);
      visit(d.dependencies as typeof deps);
    }
  };
  visit(list[0]?.dependencies);
  out[app] = {
    shellFiles: files.length,
    shellNonEmptyLines: lines,
    files: files.map((f) => f.slice(dir.length + 1)),
    directDeps: Object.keys(pkg.dependencies ?? {}).length,
    directDevDeps: Object.keys(pkg.devDependencies ?? {}).length,
    prodPackagesTransitive: seen.size,
  };
}
writeFileSync(
  new URL('./results/complexity.json', import.meta.url),
  JSON.stringify({ date: new Date().toISOString(), out }, null, 1),
);
for (const [a, v] of Object.entries(out)) {
  const { files, ...rest } = v as { files: string[] };
  console.log(a, JSON.stringify(rest));
}
