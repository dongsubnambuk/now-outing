// e2e 네트워크 가로채기. 앱은 가짜 주소(https://e2e.supabase.test)로 빌드된다(playwright.config.ts).
// 이 주소로 가는 요청만 테스트 fixture로 답한다. 실서버·실데이터를 쓰지 않는다.

import type { ActivitySearchResponse, PlacesNearbyResponse } from '@now/contracts';
import type { Page, Route } from '@playwright/test';
import { EVENTS_FIXTURE, PLACES_FIXTURE } from '../test/fixtures/discovery.ts';
import { INVITE, SID } from '../test/fixtures/outing.ts';

export const SUPABASE = 'https://e2e.supabase.test';

type Reply<T> = T | { status: number; body: unknown } | 'offline';

export interface MockOptions {
  events?: Reply<ActivitySearchResponse>;
  places?:
    | Reply<PlacesNearbyResponse>
    | ((body: { radiusM: number; categories?: string[] }) => Reply<PlacesNearbyResponse>);
  /**
   * 외출방 RPC(T08) 응답. 이름 → 응답. 함수면 요청 본문을 받아 응답을 고른다.
   * 기본값: list_my_sessions는 빈 목록, create_session·create_invite는 fixture, 나머지는 404(가로채지 않음)
   */
  rpc?: Record<string, Reply<unknown> | ((body: Record<string, unknown>) => Reply<unknown>)>;
}

export interface MockLog {
  rpc: Record<string, unknown>[];
  /** 외출방 RPC 호출 기록(이름, 본문) */
  calls: { name: string; body: Record<string, unknown> }[];
  places: { radiusM: number; categories?: string[]; latitude: number; longitude: number }[];
  signups: number;
}

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
};

async function reply(route: Route, r: Reply<unknown>) {
  if (r === 'offline') return route.abort('internetdisconnected');
  if (r && typeof r === 'object' && 'status' in r && 'body' in r && typeof r.status === 'number') {
    return route.fulfill({
      status: r.status,
      headers: cors,
      contentType: 'application/json',
      body: JSON.stringify(r.body),
    });
  }
  return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(r) });
}

export async function mockSupabase(page: Page, opt: MockOptions = {}): Promise<MockLog> {
  const log: MockLog = { rpc: [], calls: [], places: [], signups: 0 };
  const rpcDefaults: NonNullable<MockOptions['rpc']> = {
    list_my_sessions: { items: [] },
    create_session: { sessionId: SID, version: 0 },
    create_invite: INVITE,
  };
  await page.route(`${SUPABASE}/**`, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const path = new URL(req.url()).pathname;

    if (path === '/auth/v1/signup') {
      log.signups += 1;
      const now = Math.floor(Date.now() / 1000);
      return reply(route, {
        access_token: 'e2e-access-token',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: now + 3600,
        refresh_token: 'e2e-refresh-token',
        user: {
          id: '00000000-0000-4000-8000-0000000000e2',
          aud: 'authenticated',
          role: 'authenticated',
          is_anonymous: true,
          app_metadata: {},
          user_metadata: {},
          created_at: new Date().toISOString(),
        },
      });
    }
    if (path === '/rest/v1/rpc/search_activities') {
      log.rpc.push(req.postDataJSON() as Record<string, unknown>);
      return reply(route, opt.events ?? EVENTS_FIXTURE);
    }
    const rpcName = path.startsWith('/rest/v1/rpc/') ? path.slice('/rest/v1/rpc/'.length) : null;
    if (rpcName) {
      const handler = opt.rpc?.[rpcName] ?? rpcDefaults[rpcName];
      if (handler !== undefined) {
        const body = (req.postDataJSON() ?? {}) as Record<string, unknown>;
        log.calls.push({ name: rpcName, body });
        return reply(route, typeof handler === 'function' ? handler(body) : handler);
      }
    }
    if (path === '/functions/v1/places-nearby') {
      const body = req.postDataJSON() as MockLog['places'][number];
      log.places.push(body);
      const p = opt.places ?? PLACES_FIXTURE;
      const r = typeof p === 'function' ? p(body) : p;
      // 분류 필터를 흉내 낸다
      if (r !== 'offline' && 'items' in r && body.categories) {
        const items = r.items.filter((i) => body.categories?.includes(i.categoryCode));
        return reply(route, { ...r, items, total: items.length });
      }
      return reply(route, r);
    }
    return route.fulfill({ status: 404, headers: cors, body: `e2e: 가로채지 않은 요청 ${path}` });
  });
  return log;
}

/** 화면 캡처·날짜 문구를 고정한다(2026-12-08 12:00 KST) */
export async function fixClock(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-08T03:00:00Z'));
}

/** DB 함수 실패 응답(PostgREST: SQLSTATE PTnnn → HTTP nnn, message = 오류 코드) */
export function dbError(code: string, status: number) {
  return { status, body: { code: `PT${status}`, message: code, details: null, hint: null } };
}
