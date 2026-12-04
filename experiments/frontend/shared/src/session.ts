// 세션 이벤트 스트림(SSE). 서버 스냅샷이 권위 있는 상태다. 클라이언트는 version이 커질 때만 바꾼다.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { apiBase, fetchSession } from './api.ts';
import { benchRealtime } from './bench.ts';
import { type SessionSnapshot, sessionEventSchema } from './schema.ts';

export type StreamStatus = 'connecting' | 'open' | 'reconnecting' | 'error';

export function useSessionStream(token: string) {
  const [snapshot, setSnapshot] = useState<SessionSnapshot | null>(null);
  const [status, setStatus] = useState<StreamStatus>('connecting');
  const lastSentAt = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    let version = -1;
    const apply = (s: SessionSnapshot, sentAt: number | null) => {
      if (cancelled || s.version <= version) return;
      version = s.version;
      lastSentAt.current = sentAt;
      setSnapshot(s);
    };
    // 첫 화면은 HTTP 스냅샷, 이후는 스트림
    fetchSession(token)
      .then((s) => apply(s, null))
      .catch(() => !cancelled && setStatus('error'));

    const es = new EventSource(`${apiBase()}/api/sessions/${token}/events`);
    es.onopen = () => !cancelled && setStatus('open');
    es.onerror = () => !cancelled && setStatus(es.readyState === EventSource.CLOSED ? 'error' : 'reconnecting');
    es.onmessage = (e) => {
      const parsed = sessionEventSchema.safeParse(JSON.parse(e.data));
      if (!parsed.success) return; // 형식이 틀린 메시지는 버린다
      apply(parsed.data.snapshot, parsed.data.type === 'snapshot' ? null : parsed.data.sentAt);
    };
    return () => {
      cancelled = true;
      es.close();
    };
  }, [token]);

  useLayoutEffect(() => {
    if (snapshot && lastSentAt.current !== null) {
      benchRealtime(lastSentAt.current);
      lastSentAt.current = null;
    }
  }, [snapshot]);

  return { snapshot, status };
}
