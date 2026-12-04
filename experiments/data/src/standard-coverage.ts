// 사용: node src/standard-coverage.ts <festival|event> <공공데이터포털에서 받은 CSV 경로> <기준일 YYYY-MM-DD> [결과 JSON 경로]
// 입력 CSV는 포털 다운로드 원본(CP949)을 그대로 쓴다. 원본은 저장소에 커밋하지 않는다. 결과에는 집계값만 남긴다.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { type Kind, summarize } from './coverage.ts';
import { parseCsv, toRecords } from './csv.ts';
import { SIDO_AS_OF } from './regions.ts';

const [kindArg, file, referenceDate, out] = process.argv.slice(2);
if ((kindArg !== 'festival' && kindArg !== 'event') || !file || !referenceDate) {
  console.error('사용: node src/standard-coverage.ts <festival|event> <csv> <YYYY-MM-DD> [out.json]');
  process.exit(2);
}
const kind: Kind = kindArg;
const bytes = readFileSync(file);
let text: string;
try {
  text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
} catch {
  text = new TextDecoder('euc-kr').decode(bytes);
}
const { records, malformed } = toRecords(parseCsv(text));
const report = summarize(kind, records, referenceDate, malformed.length);
const result = {
  source: {
    dataset: kind === 'festival' ? '전국문화축제표준데이터' : '전국공연행사정보표준데이터',
    url:
      kind === 'festival'
        ? 'https://www.data.go.kr/data/15013104/standard.do'
        : 'https://www.data.go.kr/data/15013106/standard.do',
    retrieval: '공공데이터포털 파일 다운로드(CSV). API 키 불필요',
    sha256: createHash('sha256').update(bytes).digest('hex'),
    bytes: bytes.length,
  },
  sidoTableAsOf: SIDO_AS_OF,
  ...report,
};
const json = `${JSON.stringify(result, null, 2)}\n`;
if (out) writeFileSync(out, json);
else process.stdout.write(json);
