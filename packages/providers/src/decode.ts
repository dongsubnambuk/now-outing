// 공공데이터포털 파일은 CP949(EUC-KR)로 내려오는 경우가 많다. UTF-8로 먼저 엄격하게 읽고 실패하면 EUC-KR로 읽는다.
// EUC-KR에도 없는 바이트는 U+FFFD로 바뀐다. 개수를 돌려주고, 저장 필드에 U+FFFD가 있는 행은 정규화에서 격리한다.

export const REPLACEMENT_CHAR = '�';

export function decodeKoreanText(bytes: Uint8Array): {
  text: string;
  encoding: 'utf-8' | 'euc-kr';
  replacementCount: number;
} {
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'utf-8', replacementCount: 0 };
  } catch {
    const text = new TextDecoder('euc-kr').decode(bytes);
    return { text, encoding: 'euc-kr', replacementCount: text.split(REPLACEMENT_CHAR).length - 1 };
  }
}
