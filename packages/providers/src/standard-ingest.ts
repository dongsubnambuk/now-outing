// 표준데이터(축제·공연행사) 수집 공통부: 정규화 → ingest_begin → ingest_upsert(배치) → ingest_quarantine → ingest_finish.
// 파일 CLI(scripts/ingest/src/run.ts)와 API 동기화(standard-events-sync.ts, Edge Function events-sync)가 같이 쓴다.
// 브라우저·Node·Deno 공통(웹 표준만). service_role 클라이언트를 받는다. 원본 값·키는 로그에 남기지 않는다.
import {
  MAPPING_VERSION,
  type NormalizedActivity,
  normalizeStandardEvents,
  type StandardKind,
  sha256Hex,
} from './standard-events.ts';
import type { RpcClient } from './stores-on-demand.ts';

export const STANDARD_SOURCE_CODE: Record<StandardKind, string> = { festival: 'std-festival', event: 'std-event' };

const UPSERT_BATCH = 500;
const QUARANTINE_BATCH = 2000;

export interface StandardIngestInput {
  kind: StandardKind;
  /** 국문 열 이름 레코드(파일 머리글과 같은 키) */
  records: readonly Record<string, string>[];
  /** 열 수가 맞지 않아 읽지 못한 행 번호(파일만) */
  malformedRows?: readonly number[];
  inputSha256: string;
  /** Asia/Seoul 날짜. 이날 전에 끝난 행사는 저장하지 않는다 */
  referenceDate: string;
  /** 출처 전체 스냅샷이면 true. true일 때만 이번에 안 보인 행사를 비활성한다 */
  completeSnapshot: boolean;
  /** data_sync_runs.counts에 함께 남길 값(인코딩, API 호출 수 등). 키·URL은 넣지 않는다 */
  extraCounts?: Record<string, unknown>;
  log?: (msg: string) => void;
}

export interface StandardIngestResult {
  runId: string;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  errorCode: string | null;
  counts: {
    rows: number;
    malformedRows: number;
    normalized: number;
    rejected: number;
    skippedEnded: number;
    inserted: number;
    updated: number;
    seen: number;
    missingActive: number;
    deactivatedMissing: number;
    deactivatedEnded: number;
  };
  rejectedByReason: Record<string, number>;
  byRegion: Record<string, number>;
}

async function rpc<T>(db: RpcClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const r = await db.rpc(fn, args);
  if (r.error) throw new Error(`${fn} 실패: ${r.error.message}`);
  return r.data as T;
}

export async function ingestStandardRecords(db: RpcClient, opt: StandardIngestInput): Promise<StandardIngestResult> {
  const malformed = opt.malformedRows ?? [];
  const norm = await normalizeStandardEvents(opt.kind, opt.records, opt.referenceDate);

  const runId = await rpc<string>(db, 'ingest_begin', {
    p_source_code: STANDARD_SOURCE_CODE[opt.kind],
    p_input_sha256: opt.inputSha256,
    p_reference_date: opt.referenceDate,
    p_mapping_version: MAPPING_VERSION,
  });

  let inserted = 0;
  let updated = 0;
  let status: StandardIngestResult['status'] = 'SUCCESS';
  try {
    for (let i = 0; i < norm.activities.length; i += UPSERT_BATCH) {
      const batch: NormalizedActivity[] = norm.activities.slice(i, i + UPSERT_BATCH);
      const r = await rpc<{ inserted: number; updated: number }>(db, 'ingest_upsert', {
        p_run_id: runId,
        p_activities: batch,
      });
      inserted += r.inserted;
      updated += r.updated;
    }
    const quarantine = [
      ...malformed.map((row) => ({ row, reason: 'MALFORMED_ROW', field: null })),
      ...norm.rejected.map((x) => ({ row: x.row, reason: x.reason, field: x.field, externalId: x.externalId ?? null })),
    ];
    for (let i = 0; i < quarantine.length; i += QUARANTINE_BATCH) {
      await rpc(db, 'ingest_quarantine', { p_run_id: runId, p_items: quarantine.slice(i, i + QUARANTINE_BATCH) });
    }
  } catch (e) {
    // 일부 배치만 들어간 실행을 성공으로 기록하지 않는다. 비활성 처리도 하지 않는다
    status = inserted + updated > 0 ? 'PARTIAL' : 'FAILED';
    opt.log?.(`[ingest] ${e instanceof Error ? e.message : String(e)}`);
  }

  const rejectedByReason: Record<string, number> = {};
  for (const x of norm.rejected) rejectedByReason[x.reason] = (rejectedByReason[x.reason] ?? 0) + 1;
  if (malformed.length) rejectedByReason.MALFORMED_ROW = malformed.length;
  const byRegion: Record<string, number> = {};
  for (const a of norm.activities) {
    const k = a.venue.regionCode ?? 'unknown';
    byRegion[k] = (byRegion[k] ?? 0) + 1;
  }

  const baseCounts = {
    rows: opt.records.length + malformed.length,
    malformedRows: malformed.length,
    normalized: norm.activities.length,
    rejected: norm.rejected.length,
    skippedEnded: norm.skippedEnded,
    inserted,
    updated,
  };
  const fin = await rpc<{
    status: StandardIngestResult['status'];
    errorCode: string | null;
    seen: number;
    missingActive: number;
    deactivatedMissing: number;
    deactivatedEnded: number;
  }>(db, 'ingest_finish', {
    p_run_id: runId,
    p_status: status,
    p_counts: { ...baseCounts, ...opt.extraCounts, rejectedByReason },
    p_complete_snapshot: opt.completeSnapshot,
  });

  return {
    runId,
    status: fin.status,
    errorCode: fin.errorCode,
    counts: {
      ...baseCounts,
      seen: fin.seen,
      missingActive: fin.missingActive,
      deactivatedMissing: fin.deactivatedMissing,
      deactivatedEnded: fin.deactivatedEnded,
    },
    rejectedByReason,
    byRegion,
  };
}

/** 원천을 받지 못한 실행도 기록한다(빈 입력 해시, FAILED). 기존 행사는 건드리지 않는다 */
export async function recordFailedStandardRun(
  db: RpcClient,
  kind: StandardKind,
  referenceDate: string,
  counts: Record<string, unknown>,
): Promise<{ runId: string; status: string; errorCode: string | null }> {
  const runId = await rpc<string>(db, 'ingest_begin', {
    p_source_code: STANDARD_SOURCE_CODE[kind],
    p_input_sha256: await sha256Hex(''),
    p_reference_date: referenceDate,
    p_mapping_version: MAPPING_VERSION,
  });
  const fin = await rpc<{ status: string; errorCode: string | null }>(db, 'ingest_finish', {
    p_run_id: runId,
    p_status: 'FAILED',
    p_counts: counts,
    p_complete_snapshot: false,
  });
  return { runId, status: fin.status, errorCode: fin.errorCode };
}
