// 호스팅 Supabase 반영을 한 번에 실행한다. 사용자 PC에서 실행한다(ADR-027·028).
//   준비: `supabase login`, `supabase link --project-ref <ref>`가 끝나 있고, 저장소 루트 .env.local에 COMMERCIAL_API_KEY가 있다.
//   실행: pnpm deploy:hosted            (처음 또는 전체 반영)
//         pnpm deploy:hosted --skip-push (DB 마이그레이션은 이미 적용, 나머지만)
//         pnpm deploy:hosted --check     (1~4단계 없이 상태 진단·첫 동기화·장소 검색 확인만. 비밀을 바꾸지 않는다)
//         pnpm deploy:hosted --dry-run   (실행할 명령만 출력, 비밀은 가린다)
// 순서: 1) db push --remote  2) 함수 비밀 등록(COMMERCIAL_API_KEY, PUBLIC_STD_API_KEY, 새로 만든 EVENTS_SYNC_SECRET)
//       3) Edge Function places-nearby·events-sync 배포  4) Vault events_sync_url·events_sync_secret 등록(있으면 갱신)
//       5) 첫 동기화 호출과 결과 확인  6) (.env.local에 VITE_SUPABASE_PUBLISHABLE_KEY가 있으면) places-nearby 익명 호출 확인
// 비밀 값은 화면에 출력하지 않는다. 비밀을 담은 임시 파일은 OS 임시 폴더에 만들고 끝나면 지운다.
// 실행할 때마다 EVENTS_SYNC_SECRET을 새로 만들어 함수 비밀과 Vault를 같이 바꾼다(둘이 어긋나지 않게).
import { type StdioOptions, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const skipPush = args.has('--skip-push');
const checkOnly = args.has('--check');
const isWin = process.platform === 'win32';

/** 비밀 파일이 들어갈 수 있는 임시 폴더. process.exit는 finally를 건너뛰므로 fail에서도 지운다 */
let tmpDir: string | null = null;

function fail(msg: string): never {
  if (tmpDir) rmSync(tmpDir, { recursive: true, force: true });
  console.error(`\n[중단] ${msg}`);
  process.exit(1);
}

const commercialKey = process.env.COMMERCIAL_API_KEY?.trim();
const stdKey = process.env.PUBLIC_STD_API_KEY?.trim();
if (!commercialKey && !checkOnly) fail('.env.local에 COMMERCIAL_API_KEY가 없다');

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
  const stdio: StdioOptions = opt.capture ? ['inherit', 'pipe', 'inherit'] : 'inherit';
  // Windows는 셸로 한 줄 명령을 넘긴다(인자 배열 + shell:true는 Node DEP0190 경고). 인자는 위에서 따옴표 처리했다
  const r = isWin
    ? spawnSync(['pnpm.cmd', ...argv].join(' '), { stdio, encoding: 'utf8', shell: true })
    : spawnSync('pnpm', argv, { stdio, encoding: 'utf8' });
  return { status: r.status ?? 1, stdout: r.stdout ?? '' };
}

/**
 * --output-format json 출력. 형태가 대상에 따라 다르다(CLI 3.4.0 실측, 2026-12-07).
 * - 로컬 스택: `{boundary, rows:[…], warning}`
 * - 호스팅(--remote): 행 배열 `[…]`
 * - 실패: 오류도 표준 출력에 `{_tag:'Error', error:{code, message}}`
 */
function parseQueryOutput(stdout: string): { rows: Record<string, unknown>[]; error: string | null } {
  const unreadable = `해석할 수 없는 출력: ${stdout.trim().slice(0, 300)}`;
  const starts = [stdout.indexOf('['), stdout.indexOf('{')].filter((i) => i >= 0);
  if (starts.length === 0) return { rows: [], error: stdout.trim() ? unreadable : null };
  try {
    const j = JSON.parse(stdout.slice(Math.min(...starts))) as unknown;
    if (Array.isArray(j)) return { rows: j as Record<string, unknown>[], error: null };
    const o = j as { rows?: Record<string, unknown>[]; error?: { code?: string; message?: string } };
    if (o.error) return { rows: [], error: `${o.error.code ?? 'Error'}: ${o.error.message ?? ''}` };
    if (!Array.isArray(o.rows)) return { rows: [], error: unreadable };
    return { rows: o.rows, error: null };
  } catch {
    return { rows: [], error: `해석할 수 없는 출력: ${stdout.trim().slice(0, 300)}` };
  }
}

const tmp = mkdtempSync(join(tmpdir(), 'now-deploy-'));
tmpDir = tmp;
let sqlSeq = 0;

/**
 * SQL은 파일로 넘긴다(Windows 셸에서 따옴표·부등호·줄바꿈이 깨지지 않게). 비밀 값이 들어간 SQL은 이 함수로 돌리지 않는다.
 * 오류는 화면에 그대로 출력한다(여기서 돌리는 SQL과 결과에는 비밀 값이 없다).
 */
function query(
  sql: string,
  label: string,
  mode: '--yes' | '--read-only',
  opt: { quiet?: boolean } = {},
): { status: number; rows: Record<string, unknown>[]; error: string | null } {
  const file = join(tmp, `q${++sqlSeq}.sql`);
  writeFileSync(file, sql, { mode: 0o600 });
  const r = supabase(['db', 'query', '--remote', mode, '--output-format', 'json', '-f', file], {
    capture: true,
    shown: ['db', 'query', '--remote', mode, `<${label}>`],
  });
  rmSync(file, { force: true });
  const out = parseQueryOutput(r.stdout);
  const error = out.error ?? (r.status !== 0 ? `종료 코드 ${r.status}` : null);
  if (error && !opt.quiet) console.log(`  오류: ${error}`);
  return { status: error ? r.status || 1 : 0, rows: out.rows, error };
}

/** 첫 동기화 호출이 안 될 때 원인을 좁힌다. 비밀 값은 읽지 않고 개수·형식·길이만 본다 */
const DIAG_SQL = `select
  (select max(version) from supabase_migrations.schema_migrations) as last_migration,
  to_regprocedure('private.invoke_events_sync()') is not null as fn_exists,
  (select pg_get_userbyid(proowner) from pg_proc where oid = to_regprocedure('private.invoke_events_sync()')) as fn_owner,
  (select string_agg(extname, ',' order by extname) from pg_extension where extname in ('pg_net', 'pg_cron')) as extensions,
  (select count(*) from vault.secrets where name in ('events_sync_url', 'events_sync_secret')) as vault_rows,
  (select count(*) from vault.decrypted_secrets where name in ('events_sync_url', 'events_sync_secret') and decrypted_secret is not null) as vault_readable,
  (select decrypted_secret ~ '^https?://[^ ]+/functions/v1/events-sync$' from vault.decrypted_secrets where name = 'events_sync_url') as url_ok,
  (select length(decrypted_secret) from vault.decrypted_secrets where name = 'events_sync_secret') as secret_len`;

function diagnose(): void {
  console.log('\n상태 진단(비밀 값은 읽지 않는다):');
  const d = query(DIAG_SQL, '상태 진단', '--yes');
  if (d.rows[0]) {
    for (const [k, v] of Object.entries(d.rows[0])) console.log(`  ${k}: ${JSON.stringify(v)}`);
  }
  // pg_cron이 없으면 cron 스키마가 없어 따로 본다
  const c = query(
    "select count(*) as cron_jobs from cron.job where jobname = 'now-events-sync'",
    'cron 일정 확인',
    '--yes',
  );
  if (c.rows[0]) console.log(`  cron_jobs: ${JSON.stringify(c.rows[0].cron_jobs)}`);
}
try {
  console.log(`대상 프로젝트: ${projectRef}${dryRun ? ' (dry-run: 명령만 출력)' : ''}`);

  if (!checkOnly) deploy();
  if (dryRun) {
    rmSync(tmp, { recursive: true, force: true });
    console.log('\n(dry-run 끝)');
    process.exit(0);
  }
  await verify();
  console.log('\n완료. 이 출력 전체를 공유해도 비밀 값은 들어 있지 않다.');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

/** 1~4단계: 마이그레이션, 함수 비밀, 함수 배포, Vault */
function deploy(): void {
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
}

/** 5~6단계: 첫 동기화와 결과 확인, places-nearby 확인 */
async function verify(): Promise<void> {
  // 5) 첫 동기화. pg_net 요청은 비동기라 실행 기록을 기다린다
  const inv = query(
    'select now()::text as t, private.invoke_events_sync() is not null as requested',
    '첫 동기화 호출',
    '--yes',
  );
  const invRow = inv.rows[0];
  if (inv.status !== 0 || invRow?.requested !== true) {
    if (inv.status === 0) console.log('  호출 함수가 요청을 만들지 않았다(Vault 비밀 없음 또는 주소 형식 오류)');
    diagnose();
    fail('동기화 호출 실패. 위 진단 결과를 공유해 주세요');
  }
  const since = String(invRow.t);
  console.log('\n동기화 결과를 기다리는 중(최대 2분)...');
  const check = `select s.code, r.status, r.error_code, r.counts->>'normalized' as saved, r.counts->>'fetchError' as fetch_error
from public.data_sync_runs r join public.data_sources s on s.id = r.source_id
where r.started_at >= '${since.replace(/'/g, '')}'::timestamptz and s.code in ('std-festival', 'std-event')
order by r.started_at`;
  let done: Record<string, unknown>[] = [];
  let lastError: string | null = null;
  for (let i = 0; i < 24; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    // 같은 오류를 24번 찍지 않는다
    const r = query(check, '실행 기록 확인', '--yes', { quiet: true });
    if (r.error && r.error !== lastError) console.log(`  오류: ${r.error}`);
    lastError = r.error;
    if (r.rows.length >= 2 && r.rows.every((x) => x.status !== 'RUNNING')) {
      done = r.rows;
      break;
    }
  }
  if (done.length === 0) {
    const last = query(
      "select status_code, left(coalesce(error_msg, ''), 200) as error_msg, left(coalesce(content::text, ''), 300) as body from net._http_response order by id desc limit 1",
      '마지막 함수 호출 응답',
      '--yes',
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
}
