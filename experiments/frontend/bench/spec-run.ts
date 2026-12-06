// 빌드된 세 앱을 각자 띄우고 spec을 돌린다(한 번에 하나만 띄워 서로 간섭하지 않게)
import { execFileSync } from 'node:child_process';
import { type AppName, startServer, stopProc } from './lib.ts';

for (const app of ['vite', 'start', 'next'] as AppName[]) {
  const p = await startServer(app, 'prod');
  try {
    execFileSync('node', ['spec.ts', app], { stdio: 'inherit', cwd: new URL('.', import.meta.url) });
  } finally {
    stopProc(p);
    await new Promise((r) => setTimeout(r, 500));
  }
}
