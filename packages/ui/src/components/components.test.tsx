import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button.tsx';
import { Chip } from './Chip.tsx';
import { ChoiceGroup } from './Choice.tsx';
import { TimeHero } from './Hero.tsx';
import { ParticipantList } from './People.tsx';
import { PlaceRow, type PlaceView } from './Place.tsx';
import { InviteLink, Schedule } from './Plan.tsx';
import { BottomSheet } from './Sheet.tsx';
import { StateView } from './StateView.tsx';
import { StatusLine } from './Status.tsx';

const arcade: PlaceView = {
  id: 'arcade',
  name: '레트로 오락실',
  category: 'play',
  travel: { mode: 'walk', seconds: 540 },
  status: { tone: 'unknown', label: '운영시간 미확인' },
  price: { kind: 'unknown' },
};

function ChipHarness() {
  const [on, setOn] = useState(false);
  return (
    <Chip selected={on} onSelectedChange={setOn}>
      체험
    </Chip>
  );
}

function ChoiceHarness({ initial = null }: { initial?: 'keep' | 'change' | null }) {
  const [v, setV] = useState<'keep' | 'change' | null>(initial);
  return (
    <ChoiceGroup
      label="남은 코스"
      value={v}
      onChange={setV}
      options={[
        { value: 'keep', label: '그대로 진행' },
        { value: 'change', label: '서점 카페 빼기' },
      ]}
    />
  );
}

function SheetHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        비교 열기
      </button>
      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        title="남은 코스, 어떻게 할까요?"
        description="바꾸기 전에 비교해 보세요."
      >
        <button type="button" onClick={() => setOpen(false)}>
          닫기
        </button>
      </BottomSheet>
    </>
  );
}

describe('Button', () => {
  it('loading이면 누를 수 없고 aria-busy를 켠다', async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        코스 만들기
      </Button>,
    );
    const b = screen.getByRole('button', { name: '코스 만들기' });
    expect(b).toBeDisabled();
    expect(b).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(b);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('Chip', () => {
  it('aria-pressed로 켜고 끈다', async () => {
    render(<ChipHarness />);
    const c = screen.getByRole('button', { name: '체험' });
    expect(c).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(c);
    expect(c).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('ChoiceGroup', () => {
  it('선택 전에는 첫 항목만 Tab으로 들어갈 수 있다', () => {
    render(<ChoiceHarness />);
    const [a, b] = screen.getAllByRole('radio');
    expect(a).toHaveAttribute('tabindex', '0');
    expect(b).toHaveAttribute('tabindex', '-1');
    expect(a).toHaveAttribute('aria-checked', 'false');
  });

  it('방향키로 이동하면서 선택하고, 끝에서 처음으로 돌아간다', async () => {
    render(<ChoiceHarness />);
    const user = userEvent.setup();
    await user.tab();
    const [a, b] = screen.getAllByRole('radio');
    expect(a).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(b).toHaveFocus();
    expect(b).toHaveAttribute('aria-checked', 'true');
    expect(b).toHaveAttribute('tabindex', '0');
    await user.keyboard('{ArrowDown}');
    expect(a).toHaveFocus();
    expect(a).toHaveAttribute('aria-checked', 'true');
  });
});

describe('StatusLine / PlaceRow', () => {
  it('미확인 상태와 가격을 글자로 보여 준다', () => {
    render(<PlaceRow place={arcade} added={false} />);
    expect(screen.getByText('운영시간 미확인')).toBeInTheDocument();
    expect(screen.getByText(/가격 미확인/)).toBeInTheDocument();
    expect(screen.getByText(/도보 9분/)).toBeInTheDocument();
  });

  it('담기 버튼은 장소 이름이 들어간 라벨과 눌림 상태를 가진다', () => {
    render(<PlaceRow place={arcade} added />);
    expect(screen.getByRole('button', { name: '레트로 오락실 코스에 담기' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('경로가 없으면 직선거리를 쓰고, onOpen이면 이름이 행 전체 버튼이 된다(T07)', async () => {
    const onOpen = vi.fn();
    const cafe: PlaceView = {
      id: 'c',
      name: '골목 카페',
      category: 'cafe',
      distanceM: 1249,
      status: { tone: 'unknown', label: '영업시간 미확인' },
      price: { kind: 'unknown' },
    };
    const { container } = render(<PlaceRow place={cafe} onOpen={onOpen} />);
    expect(screen.getByText(/직선 1\.2km/)).toBeInTheDocument();
    expect(screen.queryByText(/도보/)).toBeNull();
    expect(screen.queryByRole('button', { name: /코스에 담기/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: '골목 카페' }));
    expect(onOpen).toHaveBeenCalledOnce();
    const r = await axe.run(container);
    expect(r.violations).toEqual([]);
  });

  it('unknown 외 상태는 점 표시를 쓴다', () => {
    const { container } = render(<StatusLine tone="ok">영업 중 · 20:00 종료</StatusLine>);
    expect(container.querySelector('.now-status__dot')).not.toBeNull();
  });
});

describe('TimeHero', () => {
  it('남은 시간과 끝나는 시각을 Asia/Seoul로 보여 준다', () => {
    render(
      <TimeHero
        title="토요일 성수 나들이"
        headingId="h"
        startAt="2026-12-05T05:20:00Z"
        nowAt="2026-12-05T05:20:00Z"
        endAt="2026-12-05T12:30:00Z"
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: '토요일 성수 나들이' })).toBeInTheDocument();
    expect(screen.getByText(/7시간 10분/)).toBeInTheDocument();
    expect(screen.getByText(/14:20/, { selector: '.now-hero__until' })).toHaveTextContent(
      '지금 14:20 · 21:30까지 놀 수 있어요',
    );
  });

  it('끝나는 시각이 지나면 음수 시간을 보여 주지 않는다', () => {
    render(
      <TimeHero title="t" startAt="2026-12-05T05:00:00Z" nowAt="2026-12-05T13:00:00Z" endAt="2026-12-05T12:30:00Z" />,
    );
    expect(screen.getByText('끝나는 시각이 지났어요')).toBeInTheDocument();
  });
});

describe('ParticipantList', () => {
  it('상태를 글자로 표시하고, 행동이 있으면 행동으로 바꾼다', () => {
    render(
      <ParticipantList
        participants={[
          { id: '1', name: '나', host: true, state: 'done' },
          { id: '2', name: '민호', state: 'choosing' },
          { id: '3', name: '서연', state: 'invited' },
        ]}
        renderAction={(p) => (p.state === 'invited' ? <button type="button">다시 보내기</button> : null)}
      />,
    );
    const list = screen.getByRole('list', { name: '참여자' });
    expect(within(list).getByText('선택 완료')).toBeInTheDocument();
    expect(within(list).getByText('고르는 중')).toBeInTheDocument();
    expect(within(list).getByRole('button', { name: '다시 보내기' })).toBeInTheDocument();
    expect(within(list).getByText('방장')).toBeInTheDocument();
  });

  it('대기방: 들어온 사람과 본인 표시', () => {
    render(
      <ParticipantList
        participants={[
          { id: '1', name: '민지', host: true, me: true, state: 'joined' },
          { id: '2', name: '민호', state: 'joined' },
        ]}
      />,
    );
    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('민지나방장들어왔어요');
    expect(items[1]).toHaveTextContent('민호들어왔어요');
  });
});

describe('Schedule', () => {
  it('현재 단계를 aria-current로 표시한다', () => {
    render(
      <Schedule
        steps={[
          {
            id: 'a',
            startLabel: '14:40',
            endLabel: '15:40',
            name: '숲길 산책 코스',
            travelLabel: '도보 6분',
            state: 'done',
          },
          {
            id: 'b',
            startLabel: '15:55',
            endLabel: '17:25',
            name: '도자기 원데이 공방',
            travelLabel: '도보 11분',
            state: 'current',
          },
        ]}
      />,
    );
    const items = screen.getAllByRole('listitem');
    expect(items[1]).toHaveAttribute('aria-current', 'step');
    expect(items[0]).not.toHaveAttribute('aria-current');
  });
});

describe('InviteLink', () => {
  it('복사 성공을 status로 알린다', async () => {
    const onCopy = vi.fn().mockResolvedValue(undefined);
    render(<InviteLink url="now.example/j/abc" expiresLabel="23시간" onCopy={onCopy} />);
    expect(screen.getByRole('status')).toHaveTextContent('23시간 뒤에 링크가 만료돼요');
    await userEvent.click(screen.getByRole('button', { name: '복사' }));
    expect(onCopy).toHaveBeenCalledOnce();
    expect(screen.getByRole('status')).toHaveTextContent('링크를 복사했어요');
  });

  it('복사 실패 시 직접 복사 방법을 알려 준다', async () => {
    render(<InviteLink url="x" expiresLabel="1시간" onCopy={() => Promise.reject(new Error('denied'))} />);
    await userEvent.click(screen.getByRole('button', { name: '복사' }));
    expect(screen.getByRole('status')).toHaveTextContent('직접 복사');
  });
});

describe('BottomSheet', () => {
  it('열면 이름이 붙은 dialog가 되고, 닫으면 여는 버튼으로 포커스가 돌아간다', async () => {
    const user = userEvent.setup();
    render(<SheetHarness />);
    const opener = screen.getByRole('button', { name: '비교 열기' });
    await user.click(opener);
    const dlg = screen.getByRole('dialog', { name: '남은 코스, 어떻게 할까요?' });
    expect(dlg).toHaveAttribute('open');
    expect(dlg).toHaveAccessibleDescription('바꾸기 전에 비교해 보세요.');
    expect(within(dlg).getByRole('heading', { name: '남은 코스, 어떻게 할까요?' })).toHaveFocus();
    await user.click(within(dlg).getByRole('button', { name: '닫기' }));
    expect(dlg).not.toHaveAttribute('open');
    expect(opener).toHaveFocus();
  });
});

describe('StateView', () => {
  it('오류·오프라인은 alert, 나머지는 status로 알린다', () => {
    const { rerender } = render(<StateView kind="offline" />);
    expect(screen.getByRole('alert')).toHaveTextContent('인터넷 연결이 끊겼어요');
    rerender(<StateView kind="permission" />);
    expect(screen.getByRole('status')).toHaveTextContent('위치 권한이 없어도 괜찮아요');
  });
});

describe('axe (jsdom, 색 대비 제외)', () => {
  it('조합 화면에 위반이 없다', async () => {
    const { container } = render(
      <main>
        <h1>탐색</h1>
        <PlaceRow place={arcade} added={false} headingLevel={2} />
        <ChoiceGroup label="선택" value={null} onChange={() => {}} options={[{ value: 'a', label: '가' }]} />
        <StateView kind="empty" />
      </main>,
    );
    const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});
