import { expect, test } from '@playwright/test';

// 정적 SPA deep link: 앱 안에서 이동하지 않고 주소를 바로 열거나 새로고침해도 같은 화면이 떠야 한다(docs/04)

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
});

test('초대 링크를 바로 열고 새로고침해도 초대 화면이 뜬다', async ({ page }) => {
  const res = await page.goto('/j/e2e-token_123');
  expect(res?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1, name: '초대 링크' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: '초대 링크' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('e2e-token_123');
});

test('초대 링크 페이지는 Referer를 보내지 않는다', async ({ page }) => {
  await page.goto('/j/e2e-token_123');
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
});

test('모르는 경로는 앱의 404 화면을 보여 주고 처음으로 돌아갈 수 있다', async ({ page }) => {
  await page.goto('/x/y/z');
  await expect(page.getByText('페이지를 찾지 못했어요')).toBeVisible();
  await page.getByRole('link', { name: '처음으로' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: '어디 근처에서 놀까요?' })).toBeVisible();
});

test('390px 폭에서 가로 넘침이 없다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['/', '/j/e2e-token_123', '/x']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
