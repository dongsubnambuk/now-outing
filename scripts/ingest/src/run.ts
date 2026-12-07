// 표준데이터(축제·공연행사) 수집 실행: 파일 → 정규화·검증 → 수집 RPC(upsert·격리·종료).
// 서버 전용. service_role 클라이언트를 받는다. 키·원본 값은 로그에 남기지 않는다.
import { createHash } from 'node:crypto';
import {
  decodeKoreanText,
  MAPPING_VERSION,
  type NormalizedActivity,
  normalizeStandardEvents,
  parseCsv,
  type StandardKind,
  toRecords,
} from '@now/providers';
import type { SupabaseClient } from '@supabase/supabase-js';

export const SOURCE_CODE: Record<StandardKind, string> = { festival: 'std-festival', event: 'std-event' };

const BATCH = 500;

export interface IngestOptions {
  kind: StandardKind;
  bytes: Uint8Array;
  /** Asia/Seoul 날짜. 이날 전에 끝난 행사는 저장하지 않는다 */
  referenceDate: string;
  /** 파일이 출처 전체 스냅샷이면 true. true일 때만 이번에 안 보인 행사를 비활성한다 */
  completeSnapshot: boolean;
}

export interface IngestSummary {
  runId: string;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  errorCode: string | null;
  encoding: string;
  inputSha256: string;
  counts: {
    rows: number;
    malformedRows: number;
    /** EUC-KR로도 읽을 수 없어 U+FFFD로 바뀐 글자 수(파일 전체) */
    replacementChars: number;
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

/** 오늘 날짜(Asia/Seoul) */
export function seoulToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now);
}

function unwrap<T>(r: { data: T | null; error: { message: string; details?: string } | null }, step: string): T {
  if (r.error) throw new Error(`${step} 실패: ${r.error.message}${r.error.details ? ` (${r.error.details})` : ''}`);
  return r.data as T;
}

export async function runStandardIngest(db: SupabaseClient, opt: IngestOptions): Promise<IngestSummary> {
  const inputSha256 = createHash('sha256').update(opt.bytes).digest('hex');
  const { text, encoding, replacementCount } = decodeKoreanText(opt.bytes);
  const { records, malformed } = toRecords(parseCsv(text));
  const norm = await normalizeStandardEvents(opt.kind, records, opt.referenceDate);

  const runId = unwrap(
    await db.rpc('ingest_begin', {
      p_source_code: SOURCE_CODE[opt.kind],
      p_input_sha256: inputSha256,
      p_reference_date: opt.referenceDate,
      p_mapping_version: MAPPING_VERSION,
    }),
    'ingest_begin',
  ) as string;

  let inserted = 0;
  let updated = 0;
  let status: IngestSummary['status'] = 'SUCCESS';
  let failure: string | null = null;

  try {
    for (let i = 0; i < norm.activities.length; i += BATCH) {
      const batch: NormalizedActivity[] = norm.activities.slice(i, i + BATCH);
      const r = unwrap(await db.rpc('ingest_upsert', { p_run_id: runId, p_activities: batch }), 'ingest_upsert') as {
        inserted: number;
        updated: number;
      };
      inserted += r.inserted;
      updated += r.updated;
    }
    const quarantine = [
      ...malformed.map((row) => ({ row, reason: 'MALFORMED_ROW', field: null })),
      ...norm.rejected.map((x) => ({ row: x.row, reason: x.reason, field: x.field, externalId: x.externalId ?? null })),
    ];
    for (let i = 0; i < quarantine.length; i += 2000) {
      unwrap(
        await db.rpc('ingest_quarantine', { p_run_id: runId, p_items: quarantine.slice(i, i + 2000) }),
        'ingest_quarantine',
      );
    }
  } catch (e) {
    // 일부 배치만 들어간 실행을 성공으로 기록하지 않는다. 비활성 처리도 하지 않는다
    status = inserted + updated > 0 ? 'PARTIAL' : 'FAILED';
    failure = e instanceof Error ? e.message : String(e);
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
    rows: records.length + malformed.length,
    malformedRows: malformed.length,
    replacementChars: replacementCount,
    normalized: norm.activities.length,
    rejected: norm.rejected.length,
    skippedEnded: norm.skippedEnded,
    inserted,
    updated,
  };
  const fin = unwrap(
    await db.rpc('ingest_finish', {
      p_run_id: runId,
      p_status: status,
      p_counts: { ...baseCounts, rejectedByReason, encoding },
      p_complete_snapshot: opt.completeSnapshot,
    }),
    'ingest_finish',
  ) as {
    status: IngestSummary['status'];
    errorCode: string | null;
    seen: number;
    missingActive: number;
    deactivatedMissing: number;
    deactivatedEnded: number;
  };
  if (failure) console.error(`[ingest] ${failure}`);

  return {
    runId,
    status: fin.status,
    errorCode: fin.errorCode,
    encoding,
    inputSha256,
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
