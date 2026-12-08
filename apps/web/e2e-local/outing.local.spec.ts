// T08 실제 로컬 Supabase e2e. 브라우저 컨텍스트 = 서로 다른 익명 사용자(각자 저장소·세션).
// 방장이 만들고 → 링크로 친구 둘이 들어오고 → 정원이 차고 → 재입장 → 나가기 → 방장 취소까지 실제 DB로 확인한다.
import { type Browser, devices, expect, type Page, test } from '@playwright/test';

const { defaultBrowserType: _ignored, ...PIXEL } = devices['Pixel 7'];

async function person(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ ...PIXEL, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => {
    throw e;
  });
  return page;
}

async function join(page: Page, url: string, name: string) {
  await page.goto(url);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/테스트민지님이\s*같이 놀자고 해요/);
  await page.getByLabel('같이 가는 사람에게 보이는 이름').fill(name);
  await page.getByRole('button', { name: '들어가기' }).click();
  await expect(page).toHaveURL(/\/outing\/[0-9a-f-]{36}$/);
}

test('두 사람 이상: 만들기 → 초대 → 참여 → 정원 → 재입장 → 나가기 → 취소', async ({ browser }) => {
  const owner = await person(browser);
  await owner.goto('/outing/new?at=11440');
  await owner.getByRole('group', { name: '인원' }).getByRole('button', { name: '3명' }).click();
  await owner.getByLabel('같이 가는 사람에게 보이는 이름').fill('테스트민지');
  await owner.getByRole('button', { name: '외출방 만들기' }).click();
  await expect(owner).toHaveURL(/\/outing\/[0-9a-f-]{36}$/);
  const lobbyPath = new URL(owner.url()).pathname;
  await expect(owner.getByRole('heading', { name: '3명 중 1명이 모였어요' })).toBeVisible();

  const inviteUrl = (await owner.locator('.now-invite__url').textContent())?.trim() ?? '';
  expect(inviteUrl).toMatch(/\/j\/[A-Za-z0-9_-]{43}$/);

  // 친구 1: 링크로 들어온다. 주소에서 토큰이 사라진다
  const friend = await person(browser);
  await join(friend, inviteUrl, '테스트민호');
  expect(new URL(friend.url()).pathname).toBe(lobbyPath);
  const people = friend.getByRole('list', { name: '들어온 사람' });
  await expect(people.getByRole('listitem')).toHaveCount(2);
  await expect(people.getByRole('listitem').filter({ hasText: '테스트민호' })).toContainText('나');

  // 방장 화면: 다시 읽으면(실시간은 T09) 친구가 보인다
  await owner.reload();
  await expect(owner.getByRole('heading', { name: '3명 중 2명이 모였어요' })).toBeVisible();

  // 친구 1이 링크를 다시 열면 바로 대기방(재입장, 중복 참여 없음)
  await friend.goto(inviteUrl);
  await expect(friend).toHaveURL(new RegExp(`${lobbyPath}$`));
  await expect(friend.getByRole('heading', { name: '3명 중 2명이 모였어요' })).toBeVisible();

  // 친구 2로 정원이 찬다. 친구 3은 "자리가 다 찼어요"
  const friend2 = await person(browser);
  await join(friend2, inviteUrl, '테스트서연');
  await expect(friend2.getByRole('heading', { name: '3명 중 3명이 모였어요' })).toBeVisible();
  const late = await person(browser);
  await late.goto(inviteUrl);
  await expect(late.getByText('자리가 다 찼어요')).toBeVisible();

  // 홈: 참여 중인 외출방에서 다시 들어간다
  await friend.goto('/?at=11440');
  await friend.getByRole('link', { name: /까지 외출/ }).click();
  await expect(friend).toHaveURL(new RegExp(`${lobbyPath}$`));

  // 친구 1이 나가면 자리가 생기고, 홈 목록에서 빠진다
  await friend.getByRole('button', { name: '외출방에서 나가기' }).click();
  await friend.getByRole('dialog').getByRole('button', { name: '나가기' }).click();
  await expect(friend).toHaveURL(/\/(\?.*)?$/);
  await expect(friend.getByRole('link', { name: /까지 외출/ })).toHaveCount(0);
  await late.reload();
  await expect(late.getByRole('button', { name: '들어가기' })).toBeVisible();

  // 방장이 취소하면 남은 사람은 취소 안내, 링크는 막힌다
  await owner.reload();
  await owner.getByRole('button', { name: '외출 취소하기' }).click();
  await owner.getByRole('dialog').getByRole('button', { name: '외출 취소' }).click();
  await expect(owner.getByText('방장이 외출을 취소했어요')).toBeVisible();
  await friend2.reload();
  await expect(friend2.getByText('방장이 외출을 취소했어요')).toBeVisible();
  await late.reload();
  await expect(late.getByText('끝났거나 취소된 외출이에요')).toBeVisible();
});

test('혼자: 초대 링크 없이 바로 시작', async ({ browser }) => {
  const me = await person(browser);
  await me.goto('/outing/new?at=26440');
  await me.getByRole('group', { name: '인원' }).getByRole('button', { name: '혼자' }).click();
  await me.getByLabel('같이 가는 사람에게 보이는 이름').fill('테스트혼자');
  await me.getByRole('button', { name: '혼자 시작하기' }).click();
  await expect(me).toHaveURL(/\/outing\/[0-9a-f-]{36}$/);
  await expect(me.getByRole('heading', { name: '지금 외출 중' })).toBeVisible();
  await expect(me.getByRole('button', { name: '초대 링크 보내기' })).toHaveCount(0);
  await expect(me.locator('.now-invite')).toHaveCount(0);
});

test('남의 외출방 주소를 직접 열면 찾을 수 없다(멤버만 조회)', async ({ browser }) => {
  const owner = await person(browser);
  await owner.goto('/outing/new?at=11440');
  await owner.getByLabel('같이 가는 사람에게 보이는 이름').fill('테스트민지');
  await owner.getByRole('button', { name: '외출방 만들기' }).click();
  await expect(owner).toHaveURL(/\/outing\/[0-9a-f-]{36}$/);
  const stranger = await person(browser);
  await stranger.goto(new URL(owner.url()).pathname);
  await expect(stranger.getByText('외출방을 찾을 수 없어요')).toBeVisible();
});
