import { describe, expect, it } from 'vitest';
import {
  cleanNickname,
  durationLabel,
  endTimeOptions,
  type OutingDraft,
  parseClock,
  resolveClock,
  seoulClock,
  validateOutingDraft,
} from '../src/index.ts';

// 2026-12-08 18:20 KST = 09:20 UTC
const NOW = new Date('2026-12-08T09:20:00Z');

describe('Asia/Seoul 시계', () => {
  it('UTC 시각을 KST 시계로 보여 준다', () => {
    expect(seoulClock(NOW)).toBe('18:20');
    expect(seoulClock(new Date('2026-12-08T15:05:00Z'))).toBe('00:05');
  });

  it('HH:MM 형식만 받는다', () => {
    expect(parseClock('21:30')).toEqual({ h: 21, m: 30 });
    expect(parseClock('24:00')).toBeNull();
    expect(parseClock('9:00')).toBeNull();
    expect(parseClock('12:60')).toBeNull();
  });

  it('지금 이후 처음 오는 시각으로 푼다', () => {
    expect(resolveClock('21:30', NOW)?.toISOString()).toBe('2026-12-08T12:30:00.000Z');
    // 이미 지난 시각은 다음 날(KST 자정 넘김)
    expect(resolveClock('17:00', NOW)?.toISOString()).toBe('2026-12-09T08:00:00.000Z');
    expect(resolveClock('01:00', NOW)?.toISOString()).toBe('2026-12-08T16:00:00.000Z');
    // 같은 분은 오늘로 본다(초는 버림)
    expect(resolveClock('18:20', new Date('2026-12-08T09:20:40Z'))?.toISOString()).toBe('2026-12-08T09:20:00.000Z');
    expect(resolveClock('25:00', NOW)).toBeNull();
  });

  it('KST 자정 직전에도 날짜를 맞게 넘긴다', () => {
    const late = new Date('2026-12-08T14:50:00Z'); // 23:50 KST
    expect(resolveClock('23:55', late)?.toISOString()).toBe('2026-12-08T14:55:00.000Z');
    expect(resolveClock('02:00', late)?.toISOString()).toBe('2026-12-08T17:00:00.000Z');
  });
});

describe('끝 시각 선택지', () => {
  it('지금+2시간을 올림한 정각부터 1시간 간격', () => {
    expect(endTimeOptions(NOW).map(seoulClock)).toEqual(['21:00', '22:00', '23:00', '00:00', '01:00']);
  });

  it('정각이면 그대로 2시간 뒤부터', () => {
    expect(endTimeOptions(new Date('2026-12-08T09:00:00Z'), 2).map(seoulClock)).toEqual(['20:00', '21:00']);
  });
});

describe('표시', () => {
  it('남은 시간', () => {
    expect(durationLabel(NOW, new Date('2026-12-08T12:00:00Z'))).toBe('2시간 40분');
    expect(durationLabel(NOW, new Date('2026-12-08T10:20:00Z'))).toBe('1시간');
    expect(durationLabel(NOW, new Date('2026-12-08T10:05:00Z'))).toBe('45분');
    expect(durationLabel(NOW, new Date('2026-12-08T09:00:00Z'))).toBe('0분');
  });
});

describe('닉네임', () => {
  it('앞뒤 공백을 지우고 1~20자', () => {
    expect(cleanNickname('  민지 ')).toBe('민지');
    expect(cleanNickname('   ')).toBeNull();
    expect(cleanNickname('가'.repeat(20))).toBe('가'.repeat(20));
    expect(cleanNickname('가'.repeat(21))).toBeNull();
  });

  it('제어 문자는 받지 않는다(DB clean_nickname과 같은 규칙)', () => {
    expect(cleanNickname('민\n지')).toBeNull();
    expect(cleanNickname('민\u0000지')).toBeNull();
  });

  it('이모지는 한 글자로 센다', () => {
    expect(cleanNickname('🙂'.repeat(20))).toBe('🙂'.repeat(20));
  });
});

describe('외출 조건 확인', () => {
  const ok: OutingDraft = {
    startsAt: NOW,
    endsAt: new Date('2026-12-08T12:00:00Z'),
    maxMembers: 4,
    nickname: '민지',
    budgetPerPerson: 30_000,
  };

  it('정상 조건은 문제가 없다', () => {
    expect(validateOutingDraft(ok, NOW)).toEqual([]);
    expect(validateOutingDraft({ ...ok, budgetPerPerson: null, maxMembers: 1 }, NOW)).toEqual([]);
  });

  it('끝 시각이 지났거나 시작보다 앞서면 막는다', () => {
    expect(validateOutingDraft({ ...ok, endsAt: new Date('2026-12-08T09:00:00Z') }, NOW)).toEqual(['END_PASSED']);
    expect(
      validateOutingDraft(
        { ...ok, startsAt: new Date('2026-12-08T13:00:00Z'), endsAt: new Date('2026-12-08T12:00:00Z') },
        NOW,
      ),
    ).toEqual(['END_BEFORE_START']);
  });

  it('24시간을 넘기면 막는다', () => {
    expect(validateOutingDraft({ ...ok, endsAt: new Date('2026-12-09T09:21:00Z') }, NOW)).toEqual(['TOO_LONG']);
    expect(validateOutingDraft({ ...ok, endsAt: new Date('2026-12-09T09:20:00Z') }, NOW)).toEqual([]);
  });

  it('인원·예산·닉네임', () => {
    expect(validateOutingDraft({ ...ok, maxMembers: 7, budgetPerPerson: -1, nickname: '' }, NOW)).toEqual([
      'NICKNAME',
      'MEMBERS',
      'BUDGET',
    ]);
    expect(validateOutingDraft({ ...ok, maxMembers: 2.5, budgetPerPerson: 1_000_001 }, NOW)).toEqual([
      'MEMBERS',
      'BUDGET',
    ]);
  });
});
