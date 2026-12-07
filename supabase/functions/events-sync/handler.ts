// events-sync 요청 처리(ADR-028). 런타임 의존(Deno·supabase-js)은 index.ts가 주입한다.
// 호출자: pg_cron → private.invoke_events_sync() → pg_net POST(Authorization: Bearer <EVENTS_SYNC_SECRET>).
// 흐름: 호출 비밀 확인 → 축제·공연행사 순서로 전국 전체 조회·수집 → 출처별 결과 요약.
// 응답·로그에 인증키·제공처 URL·호출 비밀을 남기지 않는다.
import {
  type RpcClient,
  type StandardSyncResult,
  seoulToday,
  syncStandardEvents,
} from '../../../packages/providers/src/index.ts';

export interface SyncHandlerDeps {
  /** 호출 비밀. 32자 미만이면 설정 안 된 것으로 본다 */
  syncSecret: string | null;
  serviceDb: RpcClient;
  fetchText: (url: string) => Promise<{ status: number; text: string }>;
  /** 공공데이터포털 인증키 */
  serviceKey: string | null;
  baseUrl?: string;
  numOfRows?: number;
  now?: () => Date;
  log?: (msg: string) => void;
}

const MIN_SECRET = 32;

/** 길이가 같을 때 끝까지 비교한다(앞부분 일치로 시간이 달라지지 않게) */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json(status: number, body: unknown): Response {
  return Response.json(body, { status });
}

/** 결과 요약(행사 값·키 없이 건수와 상태만) */
function summarize(r: StandardSyncResult) {
  if (r.status === 'SKIPPED') return r;
  if ('fetchError' in r) return r;
  return {
    kind: r.kind,
    status: r.status,
    errorCode: r.errorCode,
    runId: r.runId,
    apiCalls: r.apiCalls,
    totalCount: r.totalCount,
    counts: r.counts,
  };
}

export async function handle(req: Request, deps: SyncHandlerDeps): Promise<Response> {
  const requestId = crypto.randomUUID();
  if (req.method !== 'POST') return json(405, { error: { code: 'INVALID_INPUT', message: 'POST만 받는다', requestId } });
  if (!deps.syncSecret || deps.syncSecret.length < MIN_SECRET) {
    return json(503, { error: { code: 'NOT_CONFIGURED', message: '호출 비밀 미설정', requestId } });
  }
  const auth = req.headers.get('authorization') ?? '';
  const token = /^Bearer\s+(\S+)$/.exec(auth)?.[1] ?? '';
  if (!safeEqual(token, deps.syncSecret)) {
    return json(401, { error: { code: 'UNAUTHENTICATED', message: '호출 비밀 불일치', requestId } });
  }

  const referenceDate = seoulToday(deps.now?.() ?? new Date());
  const results = [];
  for (const kind of ['festival', 'event'] as const) {
    try {
      const r = await syncStandardEvents(kind, {
        db: deps.serviceDb,
        fetchText: deps.fetchText,
        serviceKey: deps.serviceKey,
        baseUrl: deps.baseUrl,
        numOfRows: deps.numOfRows,
        referenceDate,
        log: deps.log,
      });
      results.push(summarize(r));
    } catch (e) {
      // DB 오류 등. 다음 데이터셋은 계속 처리한다
      deps.log?.(`[events-sync] ${requestId} ${kind} 오류: ${e instanceof Error ? e.message : String(e)}`);
      results.push({ kind, status: 'FAILED', error: 'INTERNAL' });
    }
  }
  return json(200, { requestId, referenceDate, results });
}
