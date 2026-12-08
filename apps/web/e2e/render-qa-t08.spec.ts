// T08 렌더 QA(외출 조건·대기방·초대 참여·홈 재입장). NOW_RENDER_QA=1일 때만 돌고 design/reviews/T08에 캡처·보고서를 쓴다.
// 화면 데이터는 테스트 fixture다(test/fixtures/outing.ts). 실제 외출방·사람이 아니다.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import {
  FAKE_TOKEN,
  MINE,
  PREVIEW_OPEN,
  SID,
  SNAPSHOT_MEMBER,
  SNAPSHOT_OWNER,
  SNAPSHOT_SOLO,
} from '../test/fixtures/outing.ts';
import { audit, open } from './qa.ts';
import { dbError, type MockOptions, mockSupabase } from './support.ts';

const OUT = new URL('../../../design/reviews/T08/', import.meta.url);

test.skip(!process.env.NOW_RENDER_QA, 'NOW_RENDER_QA=1일 때만 실행');

interface Scene {
  name: string;
  url: string;
  mock?: MockOptions;
  act?: (page: Page) => Promise<void>;
  full?: boolean;
}

const toBottom = async (p: Page) => {
  await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await p.waitForTimeout(200);
};

const SCENES: Scene[] = [
  { name: 'new', url: '/outing/new?at=11440' },
  {
    name: 'new-custom',
    url: '/outing/new?at=11440',
    full: true,
    act: async (p) => {
      await p.getByRole('group', { name: '끝나는 시각' }).getByRole('button', { name: '직접' }).click();
      await p.getByLabel('끝나는 시각 직접 입력').fill('18:30');
      await p.getByRole('group', { name: '시작 시각' }).getByRole('button', { name: '나중에' }).click();
      await p.getByRole('group', { name: '1인 예산' }).getByRole('button', { name: '직접' }).click();
      await p.getByLabel('1인 예산(원)').fill('25000');
    },
  },
  {
    name: 'new-invalid',
    url: '/outing/new?at=11440',
    act: async (p) => {
      await p.getByLabel('같이 가는 사람에게 보이는 이름').fill(' ');
      await p.getByRole('button', { name: '외출방 만들기' }).click();
      await p.getByRole('alert').first().waitFor();
      await toBottom(p);
    },
  },
  { name: 'new-nolocation', url: '/outing/new' },
  {
    name: 'lobby-owner',
    url: `/outing/${SID}`,
    mock: { rpc: { get_session_snapshot: SNAPSHOT_OWNER } },
    act: async (p) => {
      await p.getByRole('button', { name: '초대 링크 만들기' }).click();
      await p.locator('.now-invite').waitFor();
    },
  },
  {
    name: 'lobby-owner-end',
    url: `/outing/${SID}`,
    mock: { rpc: { get_session_snapshot: SNAPSHOT_OWNER } },
    act: toBottom,
  },
  { name: 'lobby-member', url: `/outing/${SID}`, mock: { rpc: { get_session_snapshot: SNAPSHOT_MEMBER } }, full: true },
  { name: 'lobby-solo', url: `/outing/${SID}`, mock: { rpc: { get_session_snapshot: SNAPSHOT_SOLO } }, full: true },
  {
    name: 'lobby-cancel-sheet',
    url: `/outing/${SID}`,
    mock: { rpc: { get_session_snapshot: SNAPSHOT_OWNER, cancel_session: dbError('VERSION_CONFLICT', 409) } },
    act: async (p) => {
      await p.getByRole('button', { name: '외출 취소하기' }).click();
      await p.getByRole('dialog').getByRole('button', { name: '외출 취소' }).click();
      await p.getByRole('dialog').getByRole('alert').waitFor();
      await p.waitForTimeout(400);
    },
  },
  {
    name: 'lobby-cancelled',
    url: `/outing/${SID}`,
    mock: { rpc: { get_session_snapshot: { ...SNAPSHOT_MEMBER, state: 'CANCELLED' } } },
  },
  { name: 'lobby-notfound', url: `/outing/${SID}`, mock: { rpc: { get_session_snapshot: dbError('NOT_FOUND', 404) } } },
  { name: 'join-open', url: `/j/${FAKE_TOKEN}`, mock: { rpc: { preview_invite: PREVIEW_OPEN } } },
  { name: 'join-expired', url: `/j/${FAKE_TOKEN}`, mock: { rpc: { preview_invite: { status: 'EXPIRED' } } } },
  {
    name: 'join-full',
    url: `/j/${FAKE_TOKEN}`,
    mock: { rpc: { preview_invite: { status: 'FULL', memberCount: 4, maxMembers: 4 } } },
  },
  { name: 'join-closed', url: `/j/${FAKE_TOKEN}`, mock: { rpc: { preview_invite: { status: 'CLOSED' } } } },
  { name: 'join-badlink', url: '/j/e2eFakeInviteToken_0123' },
  { name: 'home-active', url: '/?at=11440', mock: { rpc: { list_my_sessions: MINE } } },
];

const VIEWPORTS = [
  { w: 320, h: 640 },
  { w: 360, h: 800 },
  { w: 390, h: 844 },
  { w: 768, h: 1024 },
  { w: 1440, h: 900 },
];
const ALL_WIDTH_SCENES = new Set(['new', 'lobby-owner', 'join-open', 'home-active']);

for (const theme of ['light', 'dark'] as const) {
  for (const vp of VIEWPORTS) {
    for (const s of SCENES) {
      if (vp.w !== 390 && !ALL_WIDTH_SCENES.has(s.name)) continue;
      test(`${s.name} ${theme} ${vp.w}`, async ({ browser }) => {
        const { context, page } = await open(browser, theme, vp.w, vp.h);
        await mockSupabase(page, s.mock);
        await page.goto(s.url);
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => document.fonts.ready);
        if (s.act) await s.act(page);
        // 칩 색 전환(transition)이 끝난 뒤 대비를 잰다
        await page.waitForTimeout(300);
        const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        const axe = await audit(page);
        mkdirSync(OUT, { recursive: true });
        const file = `${s.name}-${theme}-${vp.w}.png`;
        await page.screenshot({ path: new URL(file, OUT).pathname, fullPage: Boolean(s.full) });
        appendFileSync(
          new URL('qa-report.jsonl', OUT),
          `${JSON.stringify({ scene: s.name, theme, width: vp.w, overflowPx, axe, file })}\n`,
        );
        await context.close();
        expect(overflowPx, '가로 넘침').toBeLessThanOrEqual(0);
        expect(axe, 'axe 위반').toEqual([]);
      });
    }
  }
}

test('키보드: 조건 화면을 탭으로 지나며 칩·라디오·입력·만들기 버튼에 포커스가 보인다', async ({ browser }) => {
  const { context, page } = await open(browser, 'light', 390, 844);
  await mockSupabase(page, { rpc: { get_session_snapshot: SNAPSHOT_OWNER } });
  await page.goto('/outing/new?at=11440');
  await page.getByRole('heading', { level: 1 }).waitFor();
  const visited: string[] = [];
  let reachedCreate = false;
  for (let i = 0; i < 40 && !reachedCreate; i++) {
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      const after = getComputedStyle(el, '::after');
      return {
        name: (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '')
          .trim()
          .slice(0, 30),
        tag: el.tagName,
        role: el.getAttribute('role') ?? '',
        ring: cs.outlineStyle !== 'none' || after.outlineStyle !== 'none' || cs.boxShadow !== 'none',
      };
    });
    if (!f) continue;
    visited.push(`${f.tag}${f.role ? `[${f.role}]` : ''}:${f.name}${f.ring ? '' : ' (포커스 표시 없음)'}`);
    if (f.role === 'radio') {
      // 라디오 묶음: 방향키로 고른다
      await page.keyboard.press('ArrowDown');
      visited.push(`  ↓ 선택: ${await page.evaluate(() => document.activeElement?.textContent?.trim() ?? '')}`);
    }
    if (f.tag === 'INPUT' && f.name.includes('민지')) await page.keyboard.type('테스트민지');
    if (f.name === '외출방 만들기') reachedCreate = true;
  }
  mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: new URL('keyboard-new-light-390.png', OUT).pathname });
  if (reachedCreate) {
    await page.keyboard.press('Enter');
    await page.waitForURL(new RegExp(`/outing/${SID}$`));
    visited.push(`Enter → ${new URL(page.url()).pathname}`);
  }
  writeFileSync(new URL('keyboard.txt', OUT), `${visited.join('\n')}\n`);
  await context.close();
  expect(reachedCreate).toBe(true);
  expect(visited.filter((v) => v.includes('포커스 표시 없음'))).toEqual([]);
});
