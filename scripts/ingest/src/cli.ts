// 사용: node scripts/ingest/src/cli.ts <festival|event> <csv 경로> [--reference-date YYYY-MM-DD] [--partial-snapshot] [--local]
// 접속 정보는 환경 변수 SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY(서버 비밀). --local이면 실행 중인 로컬 스택에서 읽는다.
// 운영(호스팅) DB에 쓰는 실행은 사용자 승인 후에만 한다(CLAUDE.md). 키와 원본 값은 출력하지 않는다.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { runStandardIngest, seoulToday } from './run.ts';

function localStack(): { url: string; key: string } {
  const out = execFileSync('pnpm', ['exec', 'supabase', 'status', '-o', 'env'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const env = Object.fromEntries(
    out
      .split('\n')
      .map((l) => /^([A-Z_]+)="?(.*?)"?$/.exec(l.trim()))
      .filter((m): m is RegExpExecArray => m !== null)
      .map((m) => [m[1], m[2]]),
  );
  const url = env.API_URL;
  const key = env.SECRET_KEY ?? env.SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('로컬 Supabase 스택이 없다. pnpm db:start');
  if (!/^http:\/\/127\.0\.0\.1:/.test(url)) throw new Error('--local인데 로컬 주소가 아니다');
  return { url, key };
}

async function main() {
  const args = process.argv.slice(2);
  const [kind, file] = args;
  if ((kind !== 'festival' && kind !== 'event') || !file) {
    console.error('사용: cli.ts <festival|event> <csv> [--reference-date YYYY-MM-DD] [--partial-snapshot] [--local]');
    process.exit(2);
  }
  const refIdx = args.indexOf('--reference-date');
  const referenceDate = refIdx >= 0 ? (args[refIdx + 1] ?? '') : seoulToday();
  const conn = args.includes('--local')
    ? localStack()
    : { url: process.env.SUPABASE_URL ?? '', key: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '' };
  if (!conn.url || !conn.key) {
    console.error('SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY 환경 변수가 필요하다(또는 --local)');
    process.exit(2);
  }
  const db = createClient(conn.url, conn.key, { auth: { persistSession: false, autoRefreshToken: false } });
  const summary = await runStandardIngest(db, {
    kind,
    bytes: readFileSync(file),
    referenceDate,
    completeSnapshot: !args.includes('--partial-snapshot'),
  });
  console.log(JSON.stringify({ target: new URL(conn.url).host, referenceDate, ...summary }, null, 2));
  process.exit(summary.status === 'SUCCESS' ? 0 : 1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
