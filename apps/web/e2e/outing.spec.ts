// T08 외출방 화면 e2e(가로챈 응답). 외출 조건 → 만들기, 대기방, 초대 링크 참여·상태별 안내, 홈 재입장.
// 응답은 테스트 fixture다(test/fixtures/outing.ts). 실제 로컬 DB 흐름은 e2e-local/outing.local.spec.ts가 확인한다.
import { expect, test } from '@playwright/test';
import {
  FAKE_TOKEN,
  MINE,
  PREVIEW_OPEN,
  SID,
  SNAPSHOT_MEMBER,
  SNAPSHOT_OWNER,
  SNAPSHOT_SOLO,
} from '../test/fixtures/outing.ts';
import { dbError, fixClock, mockSupabase } from './support.ts';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
  await fixClock(page);
});

test.describe('외출 조건 → 만들기', () => {
  test('기본값 + 이름만 적고 한 번 눌러 만든다. 초대 링크가 바로 보인다', async ({ page }) => {
    const log = await mockSupabase(page, {
      rpc: { get_session_snapshot: { ...SNAPSHOT_OWNER, members: [SNAPSHOT_OWNER.members[0]] } },
    });
    await page.goto('/outing/new?at=11440');
    await expect(page.getByRole('heading', { level: 1, name: '언제까지 놀 수 있어요?' })).toBeVisible();
    // 12:00 기준 끝 시각 선택지: 14:00부터. 기본은 두 번째(15:00)
    await expect(
      page.getByRole('group', { name: '끝나는 시각' }).getByRole('button', { name: '15:00' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await page.getByLabel('같이 가는 사람에게 보이는 이름').fill('  테스트민지 ');
    await page.getByRole('button', { name: '외출방 만들기' }).click();

    await expect(page).toHaveURL(new RegExp(`/outing/${SID}$`));
    const create = log.calls.find((c) => c.name === 'create_session')?.body;
    expect(create).toMatchObject({
      p_ends_at: '2026-12-08T06:00:00.000Z',
      p_starts_at: '2026-12-08T03:00:00.000Z',
      p_max_members: 4,
      p_transport_mode: 'TRANSIT',
      p_finish_type: 'RETURN_TO_ORIGIN',
      p_nickname: '테스트민지',
      p_budget_per_person: null,
    });
    expect(String(create?.p_idempotency_key)).toMatch(/^[A-Za-z0-9_-]{32}$/);
    // 위치는 시군구 대표점(소수 자릿수가 줄어든 값)만 보낸다
    expect(Number(create?.p_origin_lat)).toBeGreaterThan(33);
    expect(log.calls.some((c) => c.name === 'create_invite')).toBe(true);
    await expect(page.getByText(`/j/${FAKE_TOKEN}`)).toBeVisible();
    // 토큰은 주소창·저장소에 남지 않는다
    expect(page.url()).not.toContain(FAKE_TOKEN);
    const stored = await page.evaluate(
      () => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }),
    );
    expect(stored).not.toContain(FAKE_TOKEN);
  });

  test('조건을 바꿔 보낸다: 혼자 · 걸어서 · 아무 데서나 · 예산 직접 · 끝 시각 직접', async ({ page }) => {
    const log = await mockSupabase(page, { rpc: { get_session_snapshot: SNAPSHOT_SOLO } });
    await page.goto('/outing/new?at=11440');
    await page.getByRole('group', { name: '인원' }).getByRole('button', { name: '혼자' }).click();
    await page.getByRole('group', { name: '이동 수단' }).getByRole('button', { name: '걸어서' }).click();
    await page.getByRole('radio', { name: '아무 데서나 끝내요' }).click();
    await page.getByRole('group', { name: '1인 예산' }).getByRole('button', { name: '직접' }).click();
    await page.getByLabel('1인 예산(원)').fill('25,000원');
    await page.getByRole('group', { name: '끝나는 시각' }).getByRole('button', { name: '직접' }).click();
    await page.getByLabel('끝나는 시각 직접 입력').fill('18:30');
    await expect(page.getByText('지금부터 6시간 30분 동안 놀아요')).toBeVisible();
    await page.getByLabel('같이 가는 사람에게 보이는 이름').fill('테스트민지');
    await page.getByRole('button', { name: '혼자 시작하기' }).click();
    await expect(page).toHaveURL(new RegExp(`/outing/${SID}$`));
    expect(log.calls.find((c) => c.name === 'create_session')?.body).toMatchObject({
      p_max_members: 1,
      p_transport_mode: 'WALK',
      p_finish_type: 'ANYWHERE',
      p_budget_per_person: 25_000,
      p_ends_at: '2026-12-08T09:30:00.000Z',
    });
    // 혼자면 초대 링크를 만들지 않는다
    expect(log.calls.some((c) => c.name === 'create_invite')).toBe(false);
    await expect(page.getByRole('button', { name: '초대 링크 보내기' })).toHaveCount(0);
  });

  test('이름이 비면 보내지 않고 이유를 알려 준다', async ({ page }) => {
    const log = await mockSupabase(page);
    await page.goto('/outing/new?at=11440');
    await page.getByLabel('같이 가는 사람에게 보이는 이름').fill('   ');
    await page.getByRole('button', { name: '외출방 만들기' }).click();
    await expect(page.getByRole('alert')).toContainText('이름을 1~20자로 적어 주세요.');
    await expect(page.getByLabel('같이 가는 사람에게 보이는 이름')).toHaveAttribute('aria-invalid', 'true');
    expect(log.calls.some((c) => c.name === 'create_session')).toBe(false);
  });

  test('연결이 끊겨 실패하면 다시 눌러도 같은 멱등 키로 보낸다', async ({ page }) => {
    let n = 0;
    const log = await mockSupabase(page, {
      rpc: {
        create_session: () => (++n === 1 ? 'offline' : { sessionId: SID, version: 0 }),
        get_session_snapshot: SNAPSHOT_OWNER,
      },
    });
    await page.goto('/outing/new?at=11440');
    await page.getByLabel('같이 가는 사람에게 보이는 이름').fill('테스트민지');
    await page.getByRole('button', { name: '외출방 만들기' }).click();
    await expect(page.getByRole('alert')).toContainText('서버에 연결하지 못했어요');
    await page.getByRole('button', { name: '외출방 만들기' }).click();
    await expect(page).toHaveURL(new RegExp(`/outing/${SID}$`));
    const keys = log.calls.filter((c) => c.name === 'create_session').map((c) => c.body.p_idempotency_key);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  test('출발 지역이 없으면 지역부터 고르게 한다', async ({ page }) => {
    await mockSupabase(page);
    await page.goto('/outing/new');
    await expect(page.getByText('출발할 지역부터 정해 주세요')).toBeVisible();
    await page.getByRole('button', { name: '출발 지역 정하기' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
  });

  test('홈의 "외출 만들기"는 같은 출발 지역으로 연다', async ({ page }) => {
    await mockSupabase(page);
    await page.goto('/?at=11440');
    await page.getByRole('link', { name: '외출 만들기' }).click();
    await expect(page).toHaveURL(/\/outing\/new\?at=11440$/);
  });
});

test.describe('초대 링크로 들어오기', () => {
  test('미리보기 → 이름 → 들어가기 → 대기방. 주소에서 토큰이 사라진다', async ({ page }) => {
    const log = await mockSupabase(page, {
      rpc: {
        preview_invite: PREVIEW_OPEN,
        join_session: { sessionId: SID, memberId: SNAPSHOT_MEMBER.me.memberId, version: 1, rejoined: false },
        get_session_snapshot: SNAPSHOT_MEMBER,
      },
    });
    await page.goto(`/j/${FAKE_TOKEN}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/테스트민지님이\s*같이 놀자고 해요/);
    await expect(page.getByText('2/4명')).toBeVisible();
    await page.getByLabel('같이 가는 사람에게 보이는 이름').fill('테스트민호');
    await page.getByRole('button', { name: '들어가기' }).click();
    await expect(page).toHaveURL(new RegExp(`/outing/${SID}$`));
    expect(log.calls.find((c) => c.name === 'join_session')?.body).toEqual({
      p_token: FAKE_TOKEN,
      p_nickname: '테스트민호',
    });
    const me = page.getByRole('list', { name: '들어온 사람' }).getByRole('listitem').filter({ hasText: '나' });
    await expect(me).toContainText('테스트민호');
    await expect(page.locator('body')).not.toContainText(FAKE_TOKEN);
  });

  test('이미 들어온 사람은 바로 대기방으로 간다(재입장)', async ({ page }) => {
    await mockSupabase(page, {
      rpc: { preview_invite: { status: 'MEMBER', sessionId: SID }, get_session_snapshot: SNAPSHOT_MEMBER },
    });
    await page.goto(`/j/${FAKE_TOKEN}`);
    await expect(page).toHaveURL(new RegExp(`/outing/${SID}$`));
    await expect(page.getByRole('button', { name: '외출방에서 나가기' })).toBeVisible();
  });

  const STATES = [
    { status: { status: 'EXPIRED' }, text: '초대 링크가 만료됐어요' },
    { status: { status: 'FULL', memberCount: 4, maxMembers: 4 }, text: '자리가 다 찼어요' },
    { status: { status: 'CLOSED' }, text: '끝났거나 취소된 외출이에요' },
    { status: { status: 'STARTED' }, text: '이미 코스를 정했어요' },
    { status: dbError('NOT_FOUND', 404), text: '초대 링크를 찾을 수 없어요' },
  ];
  for (const s of STATES) {
    test(`상태 안내: ${s.text}`, async ({ page }) => {
      await mockSupabase(page, { rpc: { preview_invite: s.status } });
      await page.goto(`/j/${FAKE_TOKEN}`);
      await expect(page.getByText(s.text)).toBeVisible();
      await expect(page.getByRole('button', { name: '들어가기' })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'NOW 둘러보기' })).toBeVisible();
    });
  }

  test('잘린 링크는 서버에 묻지 않고 안내한다', async ({ page }) => {
    const log = await mockSupabase(page);
    await page.goto('/j/e2eFakeInviteToken_0123');
    await expect(page.getByText('초대 링크를 찾을 수 없어요')).toBeVisible();
    expect(log.calls).toHaveLength(0);
    expect(log.signups).toBe(0);
  });

  test('들어가는 사이 자리가 차면 미리보기를 다시 읽어 "자리가 다 찼어요"로 바꾼다', async ({ page }) => {
    let previews = 0;
    await mockSupabase(page, {
      rpc: {
        preview_invite: () => (++previews === 1 ? PREVIEW_OPEN : { status: 'FULL', memberCount: 4, maxMembers: 4 }),
        join_session: dbError('SESSION_FULL', 409),
      },
    });
    await page.goto(`/j/${FAKE_TOKEN}`);
    await page.getByLabel('같이 가는 사람에게 보이는 이름').fill('테스트서연');
    await page.getByRole('button', { name: '들어가기' }).click();
    await expect(page.getByText('자리가 다 찼어요')).toBeVisible();
    expect(previews).toBe(2);
  });
});

test.describe('대기방', () => {
  test('방장: 들어온 사람, 남은 자리, 초대 링크 복사', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await mockSupabase(page, { rpc: { get_session_snapshot: SNAPSHOT_OWNER } });
    await page.goto(`/outing/${SID}`);
    await expect(page.getByRole('heading', { name: '4명 중 2명이 모였어요' })).toBeVisible();
    await expect(page.getByText('2자리 남았어요')).toBeVisible();
    // 새로 열면 링크는 메모리에 없다 → 새로 만든다
    await page.getByRole('button', { name: '초대 링크 만들기' }).click();
    await page.getByRole('button', { name: '복사' }).click();
    await expect(page.getByText('링크를 복사했어요.').first()).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`http://127.0.0.1:4510/j/${FAKE_TOKEN}`);
  });

  test('참여자: 나가기 → 확인 → 홈으로', async ({ page }) => {
    const log = await mockSupabase(page, {
      rpc: { get_session_snapshot: SNAPSHOT_MEMBER, leave_session: { sessionId: SID, version: 2 } },
    });
    await page.goto(`/outing/${SID}`);
    await expect(page.getByText('테스트민지님이 만든 외출방이에요.')).toBeVisible();
    await expect(page.getByRole('button', { name: '초대 링크 만들기' })).toHaveCount(0);
    await page.getByRole('button', { name: '외출방에서 나가기' }).click();
    await page.getByRole('dialog').getByRole('button', { name: '나가기' }).click();
    await expect(page).toHaveURL(/\/(\?.*)?$/);
    expect(log.calls.find((c) => c.name === 'leave_session')?.body).toEqual({
      p_session_id: SID,
      p_expected_version: 1,
    });
  });

  test('방장 취소가 버전 충돌이면 알리고 최신 상태를 다시 읽는다', async ({ page }) => {
    let reads = 0;
    await mockSupabase(page, {
      rpc: {
        get_session_snapshot: () => {
          reads += 1;
          return SNAPSHOT_OWNER;
        },
        cancel_session: dbError('VERSION_CONFLICT', 409),
      },
    });
    await page.goto(`/outing/${SID}`);
    await page.getByRole('button', { name: '외출 취소하기' }).click();
    const before = reads;
    await page.getByRole('dialog').getByRole('button', { name: '외출 취소' }).click();
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('그사이 외출방이 바뀌었어요');
    await expect.poll(() => reads).toBeGreaterThan(before);
  });

  test('취소된 외출방은 안내만 보여 준다', async ({ page }) => {
    await mockSupabase(page, { rpc: { get_session_snapshot: { ...SNAPSHOT_MEMBER, state: 'CANCELLED' } } });
    await page.goto(`/outing/${SID}`);
    await expect(page.getByText('방장이 외출을 취소했어요')).toBeVisible();
  });

  test('없거나 나간 외출방은 NOT_FOUND 안내', async ({ page }) => {
    await mockSupabase(page, { rpc: { get_session_snapshot: dbError('NOT_FOUND', 404) } });
    await page.goto(`/outing/${SID}`);
    await expect(page.getByText('외출방을 찾을 수 없어요')).toBeVisible();
  });

  test('홈에서 참여 중인 외출방으로 다시 들어간다', async ({ page }) => {
    await mockSupabase(page, { rpc: { list_my_sessions: MINE, get_session_snapshot: SNAPSHOT_MEMBER } });
    await page.goto('/?at=11440');
    await page.getByRole('link', { name: /16:30까지 외출/ }).click();
    await expect(page).toHaveURL(new RegExp(`/outing/${SID}$`));
  });
});
