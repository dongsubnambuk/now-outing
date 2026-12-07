// 표준데이터(축제·공연행사) 파일 수집: 파일 → 디코딩·CSV → 공통 수집부(@now/providers ingestStandardRecords).
// 서버 전용. service_role 클라이언트를 받는다. 키·원본 값은 로그에 남기지 않는다.
// API 일일 동기화(ADR-028)는 같은 공통 수집부를 Edge Function events-sync에서 쓴다. 이 CLI는 로컬 검증·수동 적재용이다.
import { createHash } from 'node:crypto';
import {
  decodeKoreanText,
  ingestStandardRecords,
  parseCsv,
  type RpcClient,
  STANDARD_SOURCE_CODE,
  type StandardKind,
  seoulToday,
  toRecords,
} from '@now/providers';
import type { SupabaseClient } from '@supabase/supabase-js';

export const SOURCE_CODE = STANDARD_SOURCE_CODE;
export { seoulToday };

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

export async function runStandardIngest(db: SupabaseClient, opt: IngestOptions): Promise<IngestSummary> {
  const inputSha256 = createHash('sha256').update(opt.bytes).digest('hex');
  const { text, encoding, replacementCount } = decodeKoreanText(opt.bytes);
  const { records, malformed } = toRecords(parseCsv(text));
  const r = await ingestStandardRecords(db as unknown as RpcClient, {
    kind: opt.kind,
    records,
    malformedRows: malformed,
    inputSha256,
    referenceDate: opt.referenceDate,
    completeSnapshot: opt.completeSnapshot,
    extraCounts: { replacementChars: replacementCount, encoding },
    log: (m) => console.error(m),
  });
  return {
    runId: r.runId,
    status: r.status,
    errorCode: r.errorCode,
    encoding,
    inputSha256,
    counts: { ...r.counts, replacementChars: replacementCount },
    rejectedByReason: r.rejectedByReason,
    byRegion: r.byRegion,
  };
}
