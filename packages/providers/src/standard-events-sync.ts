// 표준데이터 API 일일 동기화(ADR-028): 전국 전체 조회 → 파일과 같은 정규화·수집 RPC → 끝난 행사·사라진 행사 비활성.
// Edge Function events-sync(cron)와 테스트가 쓴다. 키·URL은 로그·결과에 남기지 않는다.

import { type StandardKind, sha256Hex } from './standard-events.ts';
import { fetchAllStandard, type StdFetchDeps } from './standard-events-api.ts';
import { ingestStandardRecords, recordFailedStandardRun, type StandardIngestResult } from './standard-ingest.ts';
import type { RpcClient } from './stores-on-demand.ts';

/** 오늘 날짜(Asia/Seoul, YYYY-MM-DD) */
export function seoulToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now);
}

export interface StandardSyncDeps {
  db: RpcClient;
  fetchText: StdFetchDeps['fetchText'];
  serviceKey: string | null;
  baseUrl?: string;
  /** Asia/Seoul 날짜(YYYY-MM-DD) */
  referenceDate: string;
  numOfRows?: number;
  log?: (msg: string) => void;
}

export type StandardSyncResult =
  | { kind: StandardKind; status: 'SKIPPED'; reason: 'PROVIDER_NOT_CONFIGURED' }
  | { kind: StandardKind; status: 'FAILED'; runId: string; fetchError: string; apiCalls: number }
  | ({ kind: StandardKind; apiCalls: number; totalCount: number } & StandardIngestResult);

export async function syncStandardEvents(kind: StandardKind, deps: StandardSyncDeps): Promise<StandardSyncResult> {
  if (!deps.serviceKey) return { kind, status: 'SKIPPED', reason: 'PROVIDER_NOT_CONFIGURED' };
  const fetched = await fetchAllStandard(kind, {
    fetchText: deps.fetchText,
    serviceKey: deps.serviceKey,
    baseUrl: deps.baseUrl,
    numOfRows: deps.numOfRows,
  });
  if (!fetched.ok) {
    // 받다가 실패하면 기존 행사를 그대로 두고 실패 실행만 남긴다
    const run = await recordFailedStandardRun(deps.db, kind, deps.referenceDate, {
      via: 'API',
      fetchError: fetched.code,
      apiCalls: fetched.apiCalls,
    });
    deps.log?.(`[events-sync] ${kind} 조회 실패 ${fetched.code} calls=${fetched.apiCalls}`);
    return { kind, status: 'FAILED', runId: run.runId, fetchError: fetched.code, apiCalls: fetched.apiCalls };
  }
  // 입력 해시: 받은 레코드(저장 대상 열만) 전체. 같은 내용이면 같은 해시
  const inputSha256 = await sha256Hex(JSON.stringify(fetched.records));
  const result = await ingestStandardRecords(deps.db, {
    kind,
    records: fetched.records,
    inputSha256,
    referenceDate: deps.referenceDate,
    completeSnapshot: true,
    extraCounts: { via: 'API', apiCalls: fetched.apiCalls, totalCount: fetched.totalCount },
    log: deps.log,
  });
  deps.log?.(
    `[events-sync] ${kind} ${result.status} total=${fetched.totalCount} saved=${result.counts.normalized} ` +
      `ins=${result.counts.inserted} upd=${result.counts.updated} calls=${fetched.apiCalls}`,
  );
  return { kind, apiCalls: fetched.apiCalls, totalCount: fetched.totalCount, ...result };
}
