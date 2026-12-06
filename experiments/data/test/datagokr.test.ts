import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backoffMs, parseResponse, redact } from '../src/datagokr.ts';

// 2026-12-04 키 없이 호출했을 때 실제 받은 본문(HTTP 401)
const KEY_NULL = {
  OpenAPI_ServiceResponse: {
    cmmMsgHeader: { errMsg: 'SERVICE_KEY_IS_NULL', returnAuthMsg: '서비스 접근거부', returnReasonCode: '20' },
  },
};
// 2026-12-04 임의 키로 호출했을 때 실제 받은 본문(HTTP 403)
const KEY_UNREGISTERED = {
  OpenAPI_ServiceResponse: {
    cmmMsgHeader: {
      errMsg: 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR',
      returnAuthMsg: '등록되지 않은 서비스키',
      returnReasonCode: '30',
    },
  },
};

test('게이트웨이 오류 봉투를 auth 실패로 분류한다', () => {
  assert.deepEqual(parseResponse(KEY_NULL), {
    ok: false,
    code: '20',
    message: 'SERVICE_KEY_IS_NULL',
    action: 'auth',
  });
  const r = parseResponse(KEY_UNREGISTERED);
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.action, 'auth');
});

test('TourAPI 성공 봉투(매뉴얼 v4.4 예시 형태)를 읽는다', () => {
  const r = parseResponse({
    response: {
      header: { resultCode: '0000', resultMsg: 'OK' },
      body: {
        items: { item: [{ contentid: '127974', title: '을숙도 공원' }] },
        numOfRows: 1,
        pageNo: 1,
        totalCount: 3,
      },
    },
  });
  assert.deepEqual(r, { ok: true, totalCount: 3, items: [{ contentid: '127974', title: '을숙도 공원' }] });
});

test('item이 하나면 객체, 0건이면 빈 문자열로 와도 배열로 정규화한다', () => {
  const one = parseResponse({
    response: { header: { resultCode: '0000' }, body: { items: { item: { contentid: '1' } }, totalCount: 1 } },
  });
  assert.deepEqual(one.ok && one.items, [{ contentid: '1' }]);
  const none = parseResponse({ response: { header: { resultCode: '0000' }, body: { items: '', totalCount: 0 } } });
  assert.deepEqual(none, { ok: true, totalCount: 0, items: [] });
});

test('상가 API 형태(response 래퍼 없음)와 결과 코드별 처리', () => {
  const ok = parseResponse({ header: { resultCode: '00' }, body: { items: [{ bizesId: 'A' }], totalCount: 10 } });
  assert.equal(ok.ok && ok.totalCount, 10);
  const quota = parseResponse({ header: { resultCode: '22', resultMsg: 'LIMITED' } });
  assert.equal(!quota.ok && quota.action, 'quota');
  const empty = parseResponse({ header: { resultCode: '03', resultMsg: 'NODATA_ERROR' } });
  assert.equal(!empty.ok && empty.action, 'empty');
  const unknown = parseResponse({ header: { resultCode: '99' } });
  assert.equal(!unknown.ok && unknown.action, 'contract', '모르는 코드는 재시도하지 않는다');
});

test('형식이 다르면 contract 실패', () => {
  for (const bad of [null, 'x', {}, { response: { header: { resultCode: '0000' } } }]) {
    const r = parseResponse(bad);
    assert.equal(r.ok, false);
    assert.equal(!r.ok && r.action, 'contract');
  }
  const badTotal = parseResponse({ response: { header: { resultCode: '0000' }, body: { totalCount: -1 } } });
  assert.equal(badTotal.ok, false);
});

test('redact는 serviceKey 값을 지운다(대소문자 무관)', () => {
  const u = new URL('https://apis.data.go.kr/x?serviceKey=SECRET&ServiceKey=S2&pageNo=1');
  const s = redact(u);
  assert.ok(!s.includes('SECRET') && !s.includes('S2'));
  assert.ok(s.includes('pageNo=1'));
});

test('backoffMs는 상한을 넘지 않는다', () => {
  assert.equal(
    backoffMs(0, () => 0.999),
    499,
  );
  assert.equal(
    backoffMs(10, () => 0.999),
    7992,
  );
  assert.equal(
    backoffMs(3, () => 0),
    0,
  );
});
