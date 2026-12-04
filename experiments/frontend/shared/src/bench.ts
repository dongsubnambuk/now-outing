// 측정용 계측. window.__nowBench에 값을 쌓고 Playwright가 읽는다.
// "다음 페인트"는 rAF 뒤 setTimeout(0)으로 근사한다(INP가 아니다. docs/03).

type BenchStore = { filter: number[]; realtime: number[]; pending: Record<string, number> };

function store(): BenchStore | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { __nowBench?: BenchStore };
  w.__nowBench ??= { filter: [], realtime: [], pending: {} };
  return w.__nowBench;
}

export function benchStart(name: string) {
  const s = store();
  if (s) s.pending[name] = performance.now();
}

/** 커밋 직후(useLayoutEffect 등)에서 부른다. 다음 페인트 시점까지의 시간을 기록 */
export function benchEndAfterPaint(name: 'filter') {
  const s = store();
  const t0 = s?.pending[name];
  if (!s || t0 === undefined) return;
  delete s.pending[name];
  requestAnimationFrame(() => setTimeout(() => s.filter.push(performance.now() - t0), 0));
}

/** 서버가 보낸 시각(sentAt, epoch ms)부터 다음 페인트까지 */
export function benchRealtime(sentAt: number) {
  const s = store();
  if (!s) return;
  requestAnimationFrame(() =>
    setTimeout(() => s.realtime.push(performance.timeOrigin + performance.now() - sentAt), 0),
  );
}
