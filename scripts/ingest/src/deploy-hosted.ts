// 호스팅 Supabase 반영을 한 번에 실행한다. 사용자 PC에서 실행한다(ADR-027·028).
//   준비: `supabase login`, `supabase link --project-ref <ref>`가 끝나 있고, 저장소 루트 .env.local에 COMMERCIAL_API_KEY가 있다.
//   실행: pnpm deploy:hosted            (처음 또는 전체 반영)
//         pnpm deploy:hosted --skip-push (DB 마이그레이션은 이미 적용, 나머지만)
//         pnpm deploy:hosted --dry-run   (실행할 명령만 출력, 비밀은 가린다)
// 순서: 1) db push --remote  2) 함수 비밀 등록(COMMERCIAL_API_KEY, PUBLIC_STD_API_KEY, 새로 만든 EVENTS_SYNC_SECRET)
//       3) Edge Function places-nearby·events-sync 배포  4) Vault events_sync_url·events_sync_secret 등록(있으면 갱신)
//       5) 첫 동기화 호출과 결과 확인  6) (.env.local에 VITE_SUPABASE_PUBLISHABLE_KEY가 있으면) places-nearby 익명 호출 확인
// 비밀 값은 화면에 출력하지 않는다. 비밀을 담은 임시 파일은 OS 임시 폴더에 만들고 끝나면 지운다.
// 실행할 때마다 EVENTS_SYNC_SECRET을 새로 만들어 함수 비밀과 Vault를 같이 바꾼다(둘이 어긋나지 않게).
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const skipPush = args.has('--skip-push');
const isWin = process.platform === 'win32';

function fail(msg: string): never {
  console.error(`\n[중단] ${msg}`);
  process.exit(1);
}

const commercialKey = process.env.COMMERCIAL_API_KEY?.trim();
const stdKey = process.env.PUBLIC_STD_API_KEY?.trim();
if (!commercialKey) fail('.env.local에 COMMERCIAL_API_KEY가 없다');

const refFile = join('supabase', '.temp', 'project-ref');
const projectRef = existsSync(refFile) ? readFileSync(refFile, 'utf8').trim() : '';
if (!/^[a-z0-9]{20}$/.test(projectRef))
  fail('연결된 프로젝트가 없다. 먼저 `pnpm exec supabase link --project-ref <ref>`');
const projectUrl = `https://${projectRef}.supabase.co`;

/** Windows에서는 pnpm.cmd를 셸로 실행해야 한다. 공백이 있는 인자는 따옴표로 감싼다 */
function supabase(
  cmd: string[],
  opt: { capture?: boolean; shown?: string[] } = {},
): { status: number; stdout: string } {
  console.log(`\n$ supabase ${(opt.shown ?? cmd).join(' ')}`);
  if (dryRun) return { status: 0, stdout: '' };
  const argv = ['exec', 'supabase', ...cmd].map((a) => (isWin && /\s/.test(a) ? `"${a}"` : a));
  const r = spawnSync(isWin ? 'pnpm.cmd' : 'pnpm', argv, {
    stdio: opt.capture ? ['inherit', 'pipe', 'inherit'] : 'inherit',
    encoding: 'utf8',
    shell: isWin,
  });
  return { status: r.status ?? 1, stdout: r.stdout ?? '' };
}

function rowsOf(stdout: string): Record<string, unknown>[] {
  const start = stdout.indexOf('{');
  if (start < 0) return [];
  try {
    const j = JSON.parse(stdout.slice(start)) as { rows?: Record<string, unknown>[] };
    return Array.isArray(j.rows) ? j.rows : [];
  } catch {
    return [];
  }
}

const tmp = mkdtempSync(join(tmpdir(), 'now-deploy-'));
let sqlSeq = 0;

/** SQL은 파일로 넘긴다(Windows 셸에서 따옴표·부등호·줄바꿈이 깨지지 않게) */
function query(
  sql: string,
  label: string,
  mode: '--yes' | '--read-only',
): { status: number; rows: Record<string, unknown>[] } {
  const file = join(tmp, `q${++sqlSeq}.sql`);
  writeFileSync(file, sql, { mode: 0o600 });
  const r = supabase(['db', 'query', '--remote', mode, '--output-format', 'json', '-f', file], {
    capture: true,
    shown: ['db', 'query', '--remote', mode, `<${label}>`],
  });
  rmSync(file, { force: true });
  return { status: r.status, rows: rowsOf(r.stdout) };
}
try {
  console.log(`대상 프로젝트: ${projectRef}${dryRun ? ' (dry-run: 명령만 출력)' : ''}`);

  // 1) 마이그레이션
  if (!skipPush) {
    if (supabase(['db', 'push', '--remote']).status !== 0) fail('db push 실패');
  }

  // 2) 함수 비밀
  const syncSecret = randomBytes(32).toString('hex');
  const secretsFile = join(tmp, 'secrets.env');
  const lines = [`COMMERCIAL_API_KEY=${commercialKey}`, `EVENTS_SYNC_SECRET=${syncSecret}`];
  if (stdKey) lines.push(`PUBLIC_STD_API_KEY=${stdKey}`);
  writeFileSync(secretsFile, `${lines.join('\n')}\n`, { mode: 0o600 });
  if (
    supabase(['secrets', 'set', '--remote', '--env-file', secretsFile], {
      shown: ['secrets', 'set', '--remote', '--env-file', '<임시 파일: COMMERCIAL_API_KEY, EVENTS_SYNC_SECRET 등>'],
    }).status !== 0
  ) {
    fail('secrets set 실패');
  }
  rmSync(secretsFile, { force: true });

  // 3) 함수 배포. 사용자 JWT 검사는 함수 안에서 한다(config.jsonc와 같은 설정)
  for (const fn of ['places-nearby', 'events-sync']) {
    if (supabase(['functions', 'deploy', fn, '--remote', '--use-api', '--no-verify-jwt']).status !== 0) {
      fail(`${fn} 배포 실패`);
    }
  }

  // 4) Vault(cron이 읽는 주소·호출 비밀). 값은 16진수·고정 주소라 따옴표 문제가 없다
  const vaultFile = join(tmp, 'vault.sql');
  const url = `${projectUrl}/functions/v1/events-sync`;
  writeFileSync(
    vaultFile,
    `do $$
declare v_id uuid;
begin
  select id into v_id from vault.secrets where name = 'events_sync_url';
  if v_id is null then perform vault.create_secret('${url}', 'events_sync_url');
  else perform vault.update_secret(v_id, '${url}'); end if;
  select id into v_id from vault.secrets where name = 'events_sync_secret';
  if v_id is null then perform vault.create_secret('${syncSecret}', 'events_sync_secret');
  else perform vault.update_secret(v_id, '${syncSecret}'); end if;
end $$;
`,
    { mode: 0o600 },
  );
  if (
    supabase(['db', 'query', '--remote', '--yes', '-f', vaultFile], {
      shown: ['db', 'query', '--remote', '--yes', '-f', '<임시 파일: Vault 등록>'],
    }).status !== 0
  ) {
    fail('Vault 등록 실패');
  }
  rmSync(vaultFile, { force: true });
  if (dryRun) {
    console.log('\n(dry-run 끝)');
    process.exit(0);
  }

  // 5) 첫 동기화. pg_net 요청은 비동기라 실행 기록을 기다린다
  const inv = query(
    'select now()::text as t, private.invoke_events_sync() is not null as requested',
    '첫 동기화 호출',
    '--yes',
  );
  const invRow = inv.rows[0];
  if (inv.status !== 0 || invRow?.requested !== true) fail('동기화 호출 실패(Vault 값을 확인)');
  const since = String(invRow.t);
  console.log('\n동기화 결과를 기다리는 중(최대 2분)...');
  const check = `select s.code, r.status, r.error_code, r.counts->>'normalized' as saved, r.counts->>'fetchError' as fetch_error
from public.data_sync_runs r join public.data_sources s on s.id = r.source_id
where r.started_at >= '${since.replace(/'/g, '')}'::timestamptz and s.code in ('std-festival', 'std-event')
order by r.started_at`;
  let done: Record<string, unknown>[] = [];
  for (let i = 0; i < 24; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const rows = query(check, '실행 기록 확인', '--read-only').rows;
    if (rows.length >= 2 && rows.every((x) => x.status !== 'RUNNING')) {
      done = rows;
      break;
    }
  }
  if (done.length === 0) {
    const last = query(
      "select status_code, left(coalesce(error_msg, ''), 200) as error_msg from net._http_response order by id desc limit 1",
      '마지막 함수 호출 응답',
      '--read-only',
    );
    console.log(`마지막 함수 호출 응답: ${JSON.stringify(last.rows[0] ?? null)}`);
    fail('2분 안에 동기화 기록이 끝나지 않았다');
  }
  console.log('\n동기화 결과:');
  for (const x of done) {
    console.log(
      `  ${x.code}: ${x.status}${x.error_code ? ` (${x.error_code})` : ''} 저장 ${x.saved ?? '-'}${x.fetch_error ? ` 조회 오류 ${x.fetch_error}` : ''}`,
    );
  }

  // 6) places-nearby 확인(선택). 익명 사용자 하나가 생긴다
  const anon = process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!anon) {
    console.log('\nplaces-nearby 확인은 건너뜀(.env.local에 VITE_SUPABASE_PUBLISHABLE_KEY 없음)');
  } else {
    const signup = await fetch(`${projectUrl}/auth/v1/signup`, {
      method: 'POST',
      headers: { apikey: anon, 'content-type': 'application/json' },
      body: '{}',
    });
    const token = ((await signup.json()) as { access_token?: string }).access_token;
    if (!token) {
      console.log(`\nplaces-nearby 확인 실패: 익명 로그인 HTTP ${signup.status}`);
    } else {
      const res = await fetch(`${projectUrl}/functions/v1/places-nearby`, {
        method: 'POST',
        headers: { apikey: anon, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ latitude: 37.5665, longitude: 126.978, radiusM: 300, limit: 5 }),
      });
      const body = (await res.json()) as {
        items?: unknown[];
        total?: number;
        coverage?: unknown;
        error?: { code: string };
      };
      console.log(
        `\nplaces-nearby(서울시청 300m): HTTP ${res.status}, 장소 ${body.total ?? '-'}곳, 응답 ${body.items?.length ?? 0}건, coverage ${JSON.stringify(body.coverage ?? body.error ?? null)}`,
      );
    }
  }
  console.log('\n완료. 이 출력 전체를 공유해도 비밀 값은 들어 있지 않다.');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
