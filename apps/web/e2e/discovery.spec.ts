// T07 홈·탐색·지역 선택 e2e. 네트워크는 가로채 테스트 fixture로 답한다(e2e/support.ts). 실데이터가 아니다.
import { expect, test } from '@playwright/test';
import { EMPTY_EVENTS, EMPTY_PLACES, PLACES_FIXTURE } from '../test/fixtures/discovery.ts';
import { fixClock, mockSupabase } from './support.ts';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
  await fixClock(page);
});

const H1 = (name: string | RegExp) => ({ level: 1 as const, name });

test('현재 위치 허용: 약 100m로 줄인 좌표로 찾고, 위치는 기억하지 않는다', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 37.556789, longitude: 126.923456 });
  const log = await mockSupabase(page);

  await page.goto('/');
  await expect(page.getByRole('heading', H1('어디 근처에서 놀까요?'))).toBeVisible();
  await page.getByRole('button', { name: '현재 위치로 찾기' }).click();

  await expect(page).toHaveURL(/\/\?near=37\.557%2C126\.923$/);
  await expect(page.getByRole('heading', H1('뭐 하고 싶어요?'))).toBeVisible();
  await expect(page.getByText('테스트 겨울 빛 축제')).toBeVisible();
  await expect(page.getByText('테스트 로스터리')).toBeVisible();
  // 영업시간·가격은 원천에 없으므로 미확인으로만 보인다
  await expect(page.getByText('영업시간 미확인').first()).toBeVisible();

  expect(log.signups).toBe(1);
  expect(log.places[0]).toMatchObject({ latitude: 37.557, longitude: 126.923, radiusM: 1000 });
  expect(log.rpc[0]).toMatchObject({ p_lat: 37.557, p_lng: 126.923, p_radius_m: 50_000, p_from: '2026-12-08' });
  expect(await page.evaluate(() => localStorage.getItem('now.lastArea'))).toBeNull();
});

test('위치 거부: 이유를 알리고 지역을 직접 고르면 그 지역으로 찾고 다음에 다시 연다', async ({ page }) => {
  // 권한을 주지 않으면 Chromium은 PERMISSION_DENIED로 답한다
  const log = await mockSupabase(page);
  await page.goto('/');
  await page.getByRole('button', { name: '현재 위치로 찾기' }).click();
  await expect(page.getByText('위치 권한이 꺼져 있어요').first()).toBeVisible();
  expect(log.places).toHaveLength(0);

  await page.getByRole('button', { name: '지역 고르기' }).click();
  const sheet = page.getByRole('dialog', { name: '어디 근처에서 찾을까요?' });
  await expect(sheet).toBeVisible();
  await sheet.getByLabel('지역 직접 고르기').fill('마포');
  await sheet.getByRole('button', { name: '서울 마포구' }).click();

  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/\/\?at=11440$/);
  await expect(page.getByText('서울 마포구 근처', { exact: true })).toBeVisible();
  await expect(page.getByText('서울 마포구에서 가게가 가장 많이 모인 곳을 기준으로 거리를 쟀어요.')).toBeVisible();

  await page.goto('/');
  await expect(page).toHaveURL(/\/\?at=11440$/);
});

test('지역 시트: 시·도를 고르면 그 시·군·구가 보이고 Esc로 닫힌다', async ({ page }) => {
  await mockSupabase(page);
  await page.goto('/');
  await page.getByRole('button', { name: '지역 직접 고르기' }).click();
  const sheet = page.getByRole('dialog', { name: '어디 근처에서 찾을까요?' });
  await sheet.getByRole('button', { name: '부산', exact: true }).click();
  await expect(sheet.getByRole('button', { name: '해운대구' })).toBeVisible();
  await sheet.getByLabel('지역 직접 고르기').fill('없는지역이름');
  await expect(sheet.getByText("'없는지역이름'에 맞는 시·군·구가 없어요.")).toBeVisible();
  // 검색칸에서 Esc는 먼저 글자를 지우고(브라우저 기본), 한 번 더 누르면 시트가 닫힌다
  await page.keyboard.press('Escape');
  await expect(sheet.getByLabel('지역 직접 고르기')).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
});

test('상세 시트: 확인되지 않은 정보는 확인 필요로, 거리는 직선거리로 보인다', async ({ page }) => {
  await mockSupabase(page);
  await page.goto('/?at=11440');
  await page.getByRole('button', { name: /테스트 로스터리/ }).click();
  const sheet = page.getByRole('dialog', { name: '테스트 로스터리' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText(/직선 120m/)).toBeVisible();
  await expect(sheet.getByText(/9월 30일 기준에 영업 중으로 등록된 곳/)).toBeVisible();
  await expect(sheet.getByText(/확인 필요|미확인/).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  await page.getByRole('button', { name: /테스트 겨울 빛 축제/ }).click();
  const ev = page.getByRole('dialog', { name: '테스트 겨울 빛 축제' });
  await expect(ev.getByText('18:00 시작 (원천 표기)')).toBeVisible();
  await expect(ev.getByText('(길찾기 거리 아님)', { exact: false })).toBeVisible();
  const out = ev.getByRole('link', { name: /홈페이지/ });
  await expect(out).toHaveAttribute('rel', /noopener/);
});

test('탐색: 종류·반경을 바꾸면 주소와 요청이 같이 바뀐다', async ({ page }) => {
  const log = await mockSupabase(page);
  await page.goto('/?at=11440');
  await page.getByRole('link', { name: '카페' }).click();
  await expect(page).toHaveURL(/\/explore\?at=11440&cat=cafe$/);
  await expect(page.getByRole('heading', H1(/서울 마포구 근처\s*카페/))).toBeVisible();
  await expect(page.getByText('테스트 로스터리')).toBeVisible();
  await expect(page.getByText('테스트 국수집')).toHaveCount(0);
  expect(log.places.at(-1)).toMatchObject({ categories: ['CAFE'], radiusM: 1000 });

  await page.getByRole('button', { name: '2km 안' }).click();
  await expect(page).toHaveURL(/r=2000/);
  await expect.poll(() => log.places.at(-1)?.radiusM).toBe(2000);

  // 새로고침해도 같은 조건
  await page.reload();
  await expect(page.getByRole('button', { name: '2km 안' })).toHaveAttribute('aria-pressed', 'true');
});

test('빈 결과: 범위를 자동으로 넓히지 않고 넓히기를 제안한다', async ({ page }) => {
  const log = await mockSupabase(page, {
    events: EMPTY_EVENTS,
    places: (b) => (b.radiusM <= 1000 ? EMPTY_PLACES : PLACES_FIXTURE),
  });
  await page.goto('/explore?at=51770');
  await expect(page.getByText('1km 안에서 찾은 곳이 없어요')).toBeVisible();
  await expect(page.getByText('30일 안에 열리는 축제·공연이 없어요')).toBeVisible();
  expect(log.places.every((p) => p.radiusM === 1000)).toBe(true);

  await page.getByRole('button', { name: '2km 안에서 찾기' }).click();
  await expect(page).toHaveURL(/r=2000/);
  await expect(page.getByText('테스트 로스터리')).toBeVisible();
});

test('서버 오류: 다시 시도로 복구한다', async ({ page }) => {
  let fail = true;
  await mockSupabase(page, {
    places: () => (fail ? { status: 503, body: { error: { code: 'INTERNAL' } } } : PLACES_FIXTURE),
  });
  await page.goto('/explore?at=11440&cat=food');
  // 재시도 가능한 오류는 자동으로 한 번 더 시도한 뒤 오류를 보여 준다
  await expect(page.getByText('정보를 불러오지 못했어요')).toBeVisible({ timeout: 15_000 });
  const retry = page.getByRole('button', { name: '다시 시도' });
  await expect(retry).toBeVisible();
  fail = false;
  await retry.click();
  await expect(page.getByText('테스트 국수집')).toBeVisible();
});

test('계약에 맞지 않는 응답은 그리지 않는다', async ({ page }) => {
  await mockSupabase(page, {
    places: { status: 200, body: { ...PLACES_FIXTURE, items: [{ ...PLACES_FIXTURE.items[0], openNow: true }] } },
  });
  await page.goto('/explore?at=11440&cat=cafe');
  await expect(page.getByText('받은 정보를 확인하지 못했어요')).toBeVisible();
  await expect(page.getByText('테스트 로스터리')).toHaveCount(0);
});

test('오프라인: 멈췄다가 연결되면 다시 불러온다', async ({ page, context }) => {
  await mockSupabase(page);
  await page.goto('/');
  // 화면 코드를 다 받은 뒤 끊는다(받기 전에 끊기면 라우터가 새로고침을 시도한다)
  await expect(page.getByRole('heading', H1('어디 근처에서 놀까요?'))).toBeVisible();
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  await page.getByRole('button', { name: '지역 직접 고르기' }).click();
  const sheet = page.getByRole('dialog', { name: '어디 근처에서 찾을까요?' });
  await sheet.getByLabel('지역 직접 고르기').fill('마포');
  await sheet.getByRole('button', { name: '서울 마포구' }).click();
  await expect(page.getByText('인터넷 연결이 끊겼어요').first()).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText('테스트 로스터리')).toBeVisible();
});
