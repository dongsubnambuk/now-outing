// 상가(상권)정보 수집 실행: CSV 스트림(시도별 파일 여러 개) → 행 단위 정규화 → ingest_place_upsert 배치 → 종료.
// 전국 파일은 압축 해제 시 약 1.5GB라 한 번에 메모리에 올리지 않는다. 서버 전용. 키·원본 값은 로그에 남기지 않는다.
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import type { Readable } from 'node:stream';
import {
  isRejectedStore,
  type NormalizedStore,
  normalizeStoreRecord,
  parseCsv,
  STORES_MAPPING_VERSION,
  type StoreRejected,
} from '@now/providers';
import type { SupabaseClient } from '@supabase/supabase-js';

export const STORES_SOURCE_CODE = 'sbiz-stores';
const BATCH = 2000;
const REQUIRED = ['상가업소번호', '상호명', '상권업종소분류코드', '시도코드', '경도', '위도'];

export interface StoreInput {
  /** 로그용 이름(시도 파일명 등) */
  label: string;
  open: () => Readable;
}

export interface StoreIngestOptions {
  inputs: StoreInput[];
  /** 원천 파일 기준일(예: 파일명 20260930 → 2026-09-30) */
  dataAsOf: string;
  /** 실행일(Asia/Seoul) */
  referenceDate: string;
  completeSnapshot: boolean;
  /** 진행 로그(선택) */
  onProgress?: (msg: string) => void;
}

export interface StoreIngestSummary {
  runId: string;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  errorCode: string | null;
  inputSha256: string;
  counts: {
    rows: number;
    malformedRows: number;
    skippedClass: number;
    normalized: number;
    rejected: number;
    inserted: number;
    updated: number;
    seen: number;
    missingActive: number;
    deactivatedMissing: number;
  };
  rejectedByReason: Record<string, number>;
  byCategory: Record<string, number>;
  byRegion: Record<string, number>;
}

function unwrap<T>(r: { data: T | null; error: { message: string; details?: string } | null }, step: string): T {
  if (r.error) throw new Error(`${step} 실패: ${r.error.message}${r.error.details ? ` (${r.error.details})` : ''}`);
  return r.data as T;
}

export async function runStoreIngest(db: SupabaseClient, opt: StoreIngestOptions): Promise<StoreIngestSummary> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(opt.dataAsOf)) throw new Error(`기준일 형식 오류: ${opt.dataAsOf}`);
  // ingest_begin에 입력 해시가 필요하다. 그래서 먼저 한 번 읽어 해시만 계산하고, 정규화할 때 다시 연다
  const hash = createHash('sha256');
  for (const input of opt.inputs) for await (const chunk of input.open()) hash.update(chunk as Buffer);
  const inputSha256 = hash.digest('hex');

  const runId = unwrap(
    await db.rpc('ingest_begin', {
      p_source_code: STORES_SOURCE_CODE,
      p_input_sha256: inputSha256,
      p_reference_date: opt.referenceDate,
      p_mapping_version: STORES_MAPPING_VERSION,
    }),
    'ingest_begin',
  ) as string;

  const seen = new Set<string>();
  const rejected: StoreRejected[] = [];
  const malformed: number[] = [];
  const byCategory: Record<string, number> = {};
  const byRegion: Record<string, number> = {};
  let rows = 0;
  let skippedClass = 0;
  let normalized = 0;
  let inserted = 0;
  let updated = 0;
  let status: StoreIngestSummary['status'] = 'SUCCESS';
  let failure: string | null = null;
  let batch: NormalizedStore[] = [];

  const flush = async () => {
    if (!batch.length) return;
    const r = unwrap(
      await db.rpc('ingest_place_upsert', { p_run_id: runId, p_places: batch, p_data_as_of: opt.dataAsOf }),
      'ingest_place_upsert',
    ) as { inserted: number; updated: number };
    inserted += r.inserted;
    updated += r.updated;
    batch = [];
  };

  try {
    for (const input of opt.inputs) {
      let header: string[] | null = null;
      const lines = createInterface({ input: input.open().setEncoding('utf8'), crlfDelay: Number.POSITIVE_INFINITY });
      for await (const raw of lines) {
        const line = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
        if (!line.trim()) continue;
        if (!header) {
          header = parseCsv(line)[0] ?? [];
          const missing = REQUIRED.filter((c) => !header?.includes(c));
          if (missing.length) throw new Error(`${input.label}: 필수 열 없음(${missing.join(', ')})`);
          continue;
        }
        rows++;
        // 전역 행 번호(파일 머리글 제외, 1부터). 격리 기록에는 행 번호·사유·열 이름만 남긴다
        let cells: string[] | undefined;
        try {
          cells = parseCsv(line)[0];
        } catch {
          cells = undefined;
        }
        if (!cells || cells.length !== header.length) {
          malformed.push(rows);
          continue;
        }
        const rec: Record<string, string> = {};
        header.forEach((h, i) => {
          rec[h] = cells?.[i] ?? '';
        });
        const x = normalizeStoreRecord(rec, rows, seen);
        if (x === 'SKIPPED') {
          skippedClass++;
          continue;
        }
        if (isRejectedStore(x)) {
          rejected.push(x);
          continue;
        }
        normalized++;
        byCategory[x.category] = (byCategory[x.category] ?? 0) + 1;
        byRegion[x.regionCode] = (byRegion[x.regionCode] ?? 0) + 1;
        batch.push(x);
        if (batch.length >= BATCH) {
          await flush();
          if (normalized % 100_000 < BATCH) opt.onProgress?.(`${input.label}: 누적 ${normalized}건`);
        }
      }
      opt.onProgress?.(`${input.label} 완료(누적 행 ${rows})`);
    }
    await flush();
    const quarantine = [
      ...malformed.map((row) => ({ row, reason: 'MALFORMED_ROW', field: null, externalId: null })),
      ...rejected.map((x) => ({ row: x.row, reason: x.reason, field: x.field, externalId: x.externalId ?? null })),
    ];
    for (let i = 0; i < quarantine.length; i += 5000) {
      unwrap(
        await db.rpc('ingest_quarantine', { p_run_id: runId, p_items: quarantine.slice(i, i + 5000) }),
        'ingest_quarantine',
      );
    }
  } catch (e) {
    status = inserted + updated > 0 ? 'PARTIAL' : 'FAILED';
    failure = e instanceof Error ? e.message : String(e);
  }

  const rejectedByReason: Record<string, number> = {};
  for (const x of rejected) rejectedByReason[x.reason] = (rejectedByReason[x.reason] ?? 0) + 1;
  if (malformed.length) rejectedByReason.MALFORMED_ROW = malformed.length;

  const baseCounts = {
    rows,
    malformedRows: malformed.length,
    skippedClass,
    normalized,
    rejected: rejected.length,
    inserted,
    updated,
  };
  const fin = unwrap(
    await db.rpc('ingest_finish', {
      p_run_id: runId,
      p_status: status,
      p_counts: { ...baseCounts, rejectedByReason, byCategory, dataAsOf: opt.dataAsOf },
      p_complete_snapshot: opt.completeSnapshot,
    }),
    'ingest_finish',
  ) as {
    status: StoreIngestSummary['status'];
    errorCode: string | null;
    seen: number;
    missingActive: number;
    deactivatedMissing: number;
  };
  if (failure) console.error(`[ingest:stores] ${failure}`);

  return {
    runId,
    status: fin.status,
    errorCode: fin.errorCode,
    inputSha256,
    counts: {
      ...baseCounts,
      seen: fin.seen,
      missingActive: fin.missingActive,
      deactivatedMissing: fin.deactivatedMissing,
    },
    rejectedByReason,
    byCategory,
    byRegion,
  };
}
