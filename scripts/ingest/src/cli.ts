// 사용:
//   node scripts/ingest/src/cli.ts <festival|event> <csv> [--reference-date YYYY-MM-DD] [--partial-snapshot] [--local]
//   node scripts/ingest/src/cli.ts stores <zip 또는 csv...> --data-as-of YYYY-MM-DD [--partial-snapshot] [--local]
// 접속 정보는 환경 변수 SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY(서버 비밀). --local이면 실행 중인 로컬 스택에서 읽는다.
// 운영(호스팅) DB에 쓰는 실행은 사용자 승인 후에만 한다(CLAUDE.md). 키와 원본 값은 출력하지 않는다.
import { execFileSync, spawn } from 'node:child_process';
import { createReadStream, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { Readable } from 'node:stream';
import { createClient } from '@supabase/supabase-js';
import { runStandardIngest, seoulToday } from './run.ts';
import { runStoreIngest, type StoreInput } from './stores.ts';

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

/** zip이면 안의 CSV마다 `unzip -p`로 스트림을 연다(압축을 디스크에 풀지 않는다) */
function storeInputs(paths: string[]): StoreInput[] {
  return paths.flatMap((p): StoreInput[] => {
    if (!p.toLowerCase().endsWith('.zip')) return [{ label: basename(p), open: () => createReadStream(p) }];
    const entries = execFileSync('unzip', ['-Z1', p], { encoding: 'utf8' })
      .split('\n')
      .filter((e) => e.toLowerCase().endsWith('.csv'))
      .sort();
    if (!entries.length) throw new Error(`${p}: CSV가 없다`);
    return entries.map((e) => ({
      label: e,
      open: (): Readable => spawn('unzip', ['-p', p, e], { stdio: ['ignore', 'pipe', 'inherit'] }).stdout,
    }));
  });
}

async function main() {
  const args = process.argv.slice(2);
  const kind = args[0];
  const flag = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? (args[i + 1] ?? '') : undefined;
  };
  const positional = args
    .slice(1)
    .filter((a, i, all) => !a.startsWith('--') && !['--reference-date', '--data-as-of'].includes(all[i - 1] ?? ''));
  if (!['festival', 'event', 'stores'].includes(kind ?? '') || positional.length === 0) {
    console.error('사용: cli.ts <festival|event> <csv> [--reference-date D] [--partial-snapshot] [--local]');
    console.error('      cli.ts stores <zip|csv...> --data-as-of D [--partial-snapshot] [--local]');
    process.exit(2);
  }
  const referenceDate = flag('--reference-date') ?? seoulToday();
  const conn = args.includes('--local')
    ? localStack()
    : { url: process.env.SUPABASE_URL ?? '', key: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '' };
  if (!conn.url || !conn.key) {
    console.error('SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY 환경 변수가 필요하다(또는 --local)');
    process.exit(2);
  }
  const db = createClient(conn.url, conn.key, { auth: { persistSession: false, autoRefreshToken: false } });
  const completeSnapshot = !args.includes('--partial-snapshot');

  if (kind === 'stores') {
    const dataAsOf = flag('--data-as-of');
    if (!dataAsOf) {
      console.error('stores는 --data-as-of(원천 파일 기준일)가 필요하다');
      process.exit(2);
    }
    const started = Date.now();
    const summary = await runStoreIngest(db, {
      inputs: storeInputs(positional),
      dataAsOf,
      referenceDate,
      completeSnapshot,
      onProgress: (m) => console.error(`[ingest:stores] ${m}`),
    });
    const elapsedSec = Math.round((Date.now() - started) / 1000);
    console.log(JSON.stringify({ target: new URL(conn.url).host, referenceDate, elapsedSec, ...summary }, null, 2));
    process.exit(summary.status === 'SUCCESS' ? 0 : 1);
  }

  const summary = await runStandardIngest(db, {
    kind: kind as 'festival' | 'event',
    bytes: readFileSync(positional[0] as string),
    referenceDate,
    completeSnapshot,
  });
  console.log(JSON.stringify({ target: new URL(conn.url).host, referenceDate, ...summary }, null, 2));
  process.exit(summary.status === 'SUCCESS' ? 0 : 1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
