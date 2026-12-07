// RFC 4180 CSV 파서(따옴표 안 쉼표·줄바꿈·"" 이스케이프 지원). experiments/data에서 검토 후 옮겼다(T06).

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let i = 0;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  while (i < src.length) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i++;
        continue;
      }
      field += c;
      i++;
      continue;
    }
    if (c === '"' && field === '') {
      quoted = true;
      i++;
    } else if (c === ',') {
      row.push(field);
      field = '';
      i++;
    } else if (c === '\r' || c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += c === '\r' && src[i + 1] === '\n' ? 2 : 1;
    } else {
      field += c;
      i++;
    }
  }
  if (quoted) throw new Error('CSV: 닫히지 않은 따옴표');
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}

/** 머리글 행을 키로 삼아 객체 배열로 바꾼다. 열 수가 다른 행은 오류 목록으로 분리한다 */
export function toRecords(rows: string[][]): { records: Record<string, string>[]; malformed: number[] } {
  const [header, ...body] = rows;
  if (!header) return { records: [], malformed: [] };
  const records: Record<string, string>[] = [];
  const malformed: number[] = [];
  body.forEach((r, idx) => {
    if (r.length !== header.length) {
      malformed.push(idx + 2);
      return;
    }
    const rec: Record<string, string> = {};
    header.forEach((h, j) => {
      rec[h.trim()] = (r[j] ?? '').trim();
    });
    records.push(rec);
  });
  return { records, malformed };
}
