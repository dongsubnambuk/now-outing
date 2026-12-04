// T01 공용 mock API 서버. 세 앱이 같은 서버·같은 지연을 쓴다. 실데이터가 아니다.
// 실행: node experiments/frontend/server/server.ts  (PORT=4300, LATENCY_MS=100)
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { activitiesFor, DEMO_TOKEN, placesFor, REGIONS } from '../shared/src/fixture.ts';

const PORT = Number(process.env.PORT ?? 4300);
const LATENCY_MS = Number(process.env.LATENCY_MS ?? 100);
const CATS = ['walk', 'craft', 'cafe', 'play', 'event', 'karaoke'] as const;

type Participant = { id: string; name: string; host: boolean; state: 'done' | 'choosing' | 'invited' };
type Snapshot = {
  token: string;
  title: string;
  version: number;
  participants: Participant[];
  preferences: { category: (typeof CATS)[number]; count: number }[];
  courseId: string | null;
};
type Course = {
  id: string;
  token: string;
  title: string;
  stops: { placeId: string; name: string; category: string; walkSeconds: number }[];
};

const sessions = new Map<string, Snapshot>();
const streams = new Map<string, Set<ServerResponse>>();
const courses = new Map<string, Course>();
let courseSeq = 0;

function freshSession(token: string): Snapshot {
  return {
    token,
    title: '토요일 나들이 (예시)',
    version: 1,
    participants: [
      { id: 'p1', name: '나', host: true, state: 'done' },
      { id: 'p2', name: '지수', host: false, state: 'choosing' },
      { id: 'p3', name: '민호', host: false, state: 'invited' },
      { id: 'p4', name: '서연', host: false, state: 'invited' },
    ],
    preferences: [
      { category: 'craft', count: 1 },
      { category: 'walk', count: 1 },
    ],
    courseId: null,
  };
}
const getSession = (token: string) => {
  let s = sessions.get(token);
  if (!s && token.startsWith('demo-')) {
    s = freshSession(token);
    sessions.set(token, s);
  }
  return s;
};

function broadcast(token: string, type: 'join' | 'preference' | 'confirm') {
  const s = getSession(token);
  if (!s) return;
  s.version += 1;
  const msg = `id: ${s.version}\ndata: ${JSON.stringify({ type, sentAt: Date.now(), snapshot: s })}\n\n`;
  for (const res of streams.get(token) ?? []) res.write(msg);
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'content-type,last-event-id',
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function json(res: ServerResponse, status: number, body: unknown) {
  if (LATENCY_MS > 0) await sleep(LATENCY_MS);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  let raw = '';
  for await (const c of req) raw += c;
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return null;
  }
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  const parts = url.pathname.split('/').filter(Boolean);
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    return res.end();
  }
  if (parts[0] !== 'api') return json(res, 404, { error: 'not_found' });

  // GET /api/regions
  if (req.method === 'GET' && parts[1] === 'regions' && parts.length === 2) {
    return json(res, 200, { regions: REGIONS, source: 'fixture' });
  }
  // GET /api/regions/:id/(places|activities)
  if (req.method === 'GET' && parts[1] === 'regions' && parts.length === 4) {
    const region = REGIONS.find((r) => r.id === parts[2]);
    if (!region) return json(res, 404, { error: 'region_not_found' });
    const places = parts[3] === 'places' ? placesFor(region) : parts[3] === 'activities' ? activitiesFor(region) : null;
    if (!places) return json(res, 404, { error: 'not_found' });
    return json(res, 200, { region, places, source: 'fixture' });
  }
  // GET /api/sessions/:token, /events
  if (req.method === 'GET' && parts[1] === 'sessions') {
    const token = parts[2] ?? '';
    const s = getSession(token);
    if (!s) return json(res, 404, { error: 'session_not_found' });
    if (parts[3] !== 'events') return json(res, 200, s);
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      connection: 'keep-alive',
      ...CORS,
    });
    // 재접속하면 Last-Event-ID와 상관없이 현재 스냅샷을 보낸다(서버가 권위)
    res.write(
      `retry: 300\nid: ${s.version}\ndata: ${JSON.stringify({ type: 'snapshot', sentAt: Date.now(), snapshot: s })}\n\n`,
    );
    const set = streams.get(token) ?? new Set();
    set.add(res);
    streams.set(token, set);
    req.on('close', () => set.delete(res));
    return;
  }
  // POST /api/courses {token} — 세션당 하나(멱등)
  if (req.method === 'POST' && parts[1] === 'courses' && parts.length === 2) {
    const body = (await readBody(req)) as { token?: unknown } | null;
    const token = typeof body?.token === 'string' ? body.token : '';
    const s = getSession(token);
    if (!s) return json(res, 400, { error: 'invalid_token' });
    if (s.courseId) return json(res, 200, courses.get(s.courseId));
    const top = [...s.preferences].sort((a, b) => b.count - a.count).slice(0, 3);
    const pool = activitiesFor(REGIONS[0] as (typeof REGIONS)[number]);
    const stops = top
      .map((p) => pool.find((x) => x.category === p.category))
      .filter((x) => x !== undefined)
      .map((x) => ({ placeId: x.id, name: x.name, category: x.category, walkSeconds: x.walkSeconds }));
    const course: Course = { id: `c-${++courseSeq}`, token, title: '모인 취향으로 만든 코스 (예시)', stops };
    courses.set(course.id, course);
    s.courseId = course.id;
    broadcast(token, 'confirm');
    return json(res, 201, course);
  }
  if (req.method === 'GET' && parts[1] === 'courses' && parts[2]) {
    const c = courses.get(parts[2]);
    return c ? json(res, 200, c) : json(res, 404, { error: 'course_not_found' });
  }

  // ── 테스트 전용 제어 ──
  if (req.method === 'POST' && parts[1] === 'test') {
    if (parts[2] === 'reset') {
      for (const set of streams.values()) for (const r of set) r.end();
      sessions.clear();
      streams.clear();
      courses.clear();
      courseSeq = 0;
      res.writeHead(204, CORS);
      return res.end();
    }
    const token = parts[3] ?? '';
    const s = getSession(token);
    if (parts[2] !== 'sessions' || !s) return json(res, 404, { error: 'not_found' });
    const action = parts[4];
    if (action === 'script') {
      // 4명 입장·선호 변경 시나리오
      for (const p of s.participants) {
        if (p.state === 'invited') {
          p.state = 'choosing';
          broadcast(token, 'join');
          await sleep(50);
        }
      }
      for (const [i, p] of s.participants.entries()) {
        if (p.state !== 'done') {
          p.state = 'done';
          const cat = CATS[i % CATS.length] as (typeof CATS)[number];
          const pref = s.preferences.find((x) => x.category === cat);
          if (pref) pref.count += 1;
          else s.preferences.push({ category: cat, count: 1 });
          broadcast(token, 'preference');
          await sleep(50);
        }
      }
      res.writeHead(204, CORS);
      return res.end();
    }
    if (action === 'burst') {
      const n = Math.min(Number(url.searchParams.get('n') ?? 20), 500);
      const interval = Math.max(Number(url.searchParams.get('interval') ?? 50), 5);
      res.writeHead(202, CORS);
      res.end();
      for (let i = 0; i < n; i++) {
        const pref = s.preferences[i % s.preferences.length];
        if (pref) pref.count = (pref.count % 4) + 1;
        broadcast(token, 'preference');
        await sleep(interval);
      }
      return;
    }
    if (action === 'drop') {
      for (const r of streams.get(token) ?? []) r.end();
      streams.get(token)?.clear();
      res.writeHead(204, CORS);
      return res.end();
    }
    return json(res, 404, { error: 'not_found' });
  }
  return json(res, 404, { error: 'not_found' });
}).listen(PORT, '127.0.0.1', () => {
  console.log(`mock api http://127.0.0.1:${PORT} latency=${LATENCY_MS}ms (fixture)`);
});

export { DEMO_TOKEN };
