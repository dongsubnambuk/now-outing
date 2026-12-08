// 외출 조건 정하기(T08). 출발 위치 → 끝나는 시각 → 인원 → 이동 → 끝내는 곳 → 예산 → 내 이름 → 외출방 만들기.
// 기본값을 미리 채워 이름만 확인하고 한 번 누르면 만들 수 있다(모바일 1~2번 조작, CLAUDE.md).
// 승인 디자인 C/D: 연회색 바탕 + 흰 카드, 질문형 제목(R2-W2), 하단 고정 주요 행동 하나.
// 위치는 시군구 대표점 또는 약 100m로 줄인 현재 위치만 보낸다(정확한 위치 저장 안 함).
import {
  BUDGET_MAX,
  BUDGET_OPTIONS,
  cleanNickname,
  durationLabel,
  endTimeOptions,
  NICKNAME_MAX,
  type OutingIssue,
  resolveClock,
  seoulClock,
  validateOutingDraft,
} from '@now/domain';
import { BottomBar, Button, Card, Chip, ChipGroup, ChoiceGroup, formatKRW, Notice, PageTitle, TopBar } from '@now/ui';
import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router';
import { type ReactNode, useId, useMemo, useRef, useState } from 'react';
import { LocationButton } from '../features/discovery/common.tsx';
import { LocationSheet } from '../features/discovery/LocationSheet.tsx';
import { originSearchSchema } from '../features/discovery/search.ts';
import { useOrigin } from '../features/discovery/useOrigin.ts';
import { idempotencyKeys, type OutingFinish, type OutingTransport } from '../features/outing/api.ts';
import { FINISH_LABEL, outingErrorText, TRANSPORT_LABEL, useNow } from '../features/outing/common.tsx';
import { readNickname, writeNickname } from '../features/outing/invite.ts';
import { useCreateOuting } from '../features/outing/queries.ts';

export const Route = createFileRoute('/outing/new')({
  validateSearch: originSearchSchema,
  component: NewOuting,
});

const MEMBER_OPTIONS = [1, 2, 3, 4, 5, 6] as const;
const TRANSPORTS: OutingTransport[] = ['WALK', 'TRANSIT', 'CAR'];
const FINISHES: OutingFinish[] = ['RETURN_TO_ORIGIN', 'ANYWHERE'];

const ISSUE_TEXT: Record<OutingIssue, string> = {
  NICKNAME: `이름을 1~${NICKNAME_MAX}자로 적어 주세요.`,
  MEMBERS: '인원을 골라 주세요.',
  BUDGET: `예산은 ${formatKRW(BUDGET_MAX)} 이하 숫자로 적어 주세요.`,
  END_PASSED: '끝나는 시각이 이미 지났어요. 다시 골라 주세요.',
  END_BEFORE_START: '끝나는 시각을 시작 시각보다 뒤로 골라 주세요.',
  TOO_LONG: '외출은 24시간 안으로 정해 주세요.',
};

type EndPick = { kind: 'option'; index: number } | { kind: 'custom'; clock: string };
type BudgetPick = { kind: 'preset'; value: number | null } | { kind: 'custom'; text: string };

function NewOuting() {
  const search = Route.useSearch();
  const { origin, resolved, setOrigin } = useOrigin(search, '/outing/new');
  const navigate = useNavigate();
  const router = useRouter();
  const now = useNow();
  const ids = { end: useId(), people: useId(), move: useId(), finish: useId(), budget: useId(), name: useId() };

  const [sheet, setSheet] = useState(false);
  const [startClock, setStartClock] = useState<string | null>(null); // null = 지금
  const [end, setEnd] = useState<EndPick>({ kind: 'option', index: 1 });
  const [members, setMembers] = useState(4);
  const [transport, setTransport] = useState<OutingTransport>('TRANSIT');
  const [finish, setFinish] = useState<OutingFinish>('RETURN_TO_ORIGIN');
  const [budget, setBudget] = useState<BudgetPick>({ kind: 'preset', value: null });
  const [nickname, setNickname] = useState(readNickname);
  const [showIssues, setShowIssues] = useState(false);
  const keys = useRef(idempotencyKeys()).current;
  const create = useCreateOuting();

  const startsAt = useMemo(
    () => (startClock === null ? now : (resolveClock(startClock, now) ?? now)),
    [startClock, now],
  );
  const options = useMemo(() => endTimeOptions(now), [now]);
  const endsAt =
    end.kind === 'option' ? (options[end.index] ?? null) : end.clock ? resolveClock(end.clock, startsAt) : null;
  const budgetValue =
    budget.kind === 'preset' ? budget.value : budget.text.trim() === '' ? Number.NaN : Number(budget.text);

  const issues = endsAt
    ? validateOutingDraft(
        { startsAt, endsAt, maxMembers: members, nickname, budgetPerPerson: budgetValue as number | null },
        now,
      )
    : (['END_PASSED'] as OutingIssue[]);
  const visibleIssues = showIssues ? issues : [];

  const submit = () => {
    if (!resolved) {
      setSheet(true);
      return;
    }
    setShowIssues(true);
    if (issues.length > 0 || !endsAt) return;
    const name = cleanNickname(nickname) as string;
    writeNickname(name);
    const prepared = keys(
      {
        origin: { lat: resolved.lat, lng: resolved.lng },
        startsAt,
        endsAt,
        transportMode: transport,
        finishType: finish,
        maxMembers: members,
        nickname: name,
        budgetPerPerson: budgetValue as number | null,
      },
      { startIsNow: startClock === null },
    );
    create.mutate(prepared, {
      onSuccess: ({ sessionId }) => navigate({ to: '/outing/$id', params: { id: sessionId }, replace: true }),
    });
  };

  const solo = members === 1;
  const summary = endsAt
    ? `${seoulClock(endsAt)}까지 · ${durationLabel(startsAt, endsAt)}`
    : '끝나는 시각을 골라 주세요';

  return (
    <>
      <TopBar
        onBack={() => (router.history.length > 1 ? router.history.back() : navigate({ to: '/', search }))}
        title="외출 만들기"
        trailing={<LocationButton label={resolved?.label ?? null} onClick={() => setSheet(true)} />}
      />
      <main className="app-main app-main--bar">
        <PageTitle sub={resolved ? `${resolved.label}에서 출발해요` : '출발할 지역부터 정해 주세요'}>
          언제까지 놀 수 있어요?
        </PageTitle>

        <Card className="form-card" aria-labelledby={ids.end}>
          <h2 id={ids.end}>끝나는 시각</h2>
          <ChipGroup label="끝나는 시각">
            {options.map((o, i) => (
              <Chip
                key={o.toISOString()}
                selected={end.kind === 'option' && end.index === i}
                onSelectedChange={() => setEnd({ kind: 'option', index: i })}
              >
                {seoulClock(o)}
              </Chip>
            ))}
            <Chip
              selected={end.kind === 'custom'}
              onSelectedChange={() => setEnd({ kind: 'custom', clock: end.kind === 'custom' ? end.clock : '' })}
            >
              직접
            </Chip>
          </ChipGroup>
          {end.kind === 'custom' && (
            <Field label="끝나는 시각 직접 입력">
              <input
                type="time"
                className="field__input"
                value={end.clock}
                onChange={(e) => setEnd({ kind: 'custom', clock: e.target.value })}
              />
            </Field>
          )}
          <div className="form-card__row">
            <span>시작</span>
            <ChipGroup label="시작 시각">
              <Chip selected={startClock === null} onSelectedChange={() => setStartClock(null)}>
                지금
              </Chip>
              <Chip
                selected={startClock !== null}
                onSelectedChange={() => setStartClock(startClock ?? seoulClock(new Date(now.getTime() + 3_600_000)))}
              >
                나중에
              </Chip>
            </ChipGroup>
          </div>
          {startClock !== null && (
            <Field label="시작 시각">
              <input
                type="time"
                className="field__input"
                value={startClock}
                onChange={(e) => setStartClock(e.target.value || startClock)}
              />
            </Field>
          )}
          <p className="form-card__hint" aria-live="polite">
            {endsAt
              ? `${startClock === null ? '지금' : seoulClock(startsAt)}부터 ${durationLabel(startsAt, endsAt)} 동안 놀아요`
              : '시각을 입력해 주세요'}
          </p>
        </Card>

        <Card className="form-card" aria-labelledby={ids.people}>
          <h2 id={ids.people}>몇 명이 가요?</h2>
          <ChipGroup label="인원">
            {MEMBER_OPTIONS.map((n) => (
              <Chip key={n} selected={members === n} onSelectedChange={() => setMembers(n)}>
                {n === 1 ? '혼자' : `${n}명`}
              </Chip>
            ))}
          </ChipGroup>
          <p className="form-card__hint">
            {solo ? '혼자 가면 초대 링크 없이 바로 시작해요.' : '나를 포함한 최대 인원이에요. 링크로 불러요.'}
          </p>
        </Card>

        <Card className="form-card" aria-labelledby={ids.move}>
          <h2 id={ids.move}>어떻게 다녀요?</h2>
          <ChipGroup label="이동 수단">
            {TRANSPORTS.map((t) => (
              <Chip key={t} selected={transport === t} onSelectedChange={() => setTransport(t)}>
                {TRANSPORT_LABEL[t]}
              </Chip>
            ))}
          </ChipGroup>
        </Card>

        <Card className="form-card" aria-labelledby={ids.finish}>
          <h2 id={ids.finish}>어디서 끝내요?</h2>
          <ChoiceGroup
            labelledBy={ids.finish}
            value={finish}
            onChange={setFinish}
            options={FINISHES.map((f) => ({ value: f, label: FINISH_LABEL[f] }))}
          />
        </Card>

        <Card className="form-card" aria-labelledby={ids.budget}>
          <h2 id={ids.budget}>1인 예산</h2>
          <ChipGroup label="1인 예산">
            {BUDGET_OPTIONS.map((v) => (
              <Chip
                key={String(v)}
                selected={budget.kind === 'preset' && budget.value === v}
                onSelectedChange={() => setBudget({ kind: 'preset', value: v })}
              >
                {v === null ? '안 정함' : `${v / 10_000}만원`}
              </Chip>
            ))}
            <Chip
              selected={budget.kind === 'custom'}
              onSelectedChange={() => setBudget({ kind: 'custom', text: budget.kind === 'custom' ? budget.text : '' })}
            >
              직접
            </Chip>
          </ChipGroup>
          {budget.kind === 'custom' && (
            <Field label="1인 예산(원)">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                className="field__input"
                placeholder="예: 25000"
                value={budget.text}
                onChange={(e) => setBudget({ kind: 'custom', text: e.target.value.replace(/[^0-9]/g, '').slice(0, 7) })}
              />
            </Field>
          )}
        </Card>

        <Card className="form-card" aria-labelledby={ids.name}>
          <h2 id={ids.name}>내 이름</h2>
          <Field label="같이 가는 사람에게 보이는 이름" hint={`${NICKNAME_MAX}자까지 · 이 기기에 기억해 둬요`}>
            <input
              type="text"
              className="field__input"
              autoComplete="nickname"
              maxLength={NICKNAME_MAX}
              placeholder="예: 민지"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              aria-invalid={visibleIssues.includes('NICKNAME') || undefined}
            />
          </Field>
        </Card>

        {visibleIssues.length > 0 && (
          <div role="alert" className="form-issues">
            {visibleIssues.map((i) => (
              <Notice key={i} tone="warn" compact>
                {ISSUE_TEXT[i]}
              </Notice>
            ))}
          </div>
        )}
        {create.isError && (
          <div role="alert">
            <Notice tone="warn">{outingErrorText(create.error)}</Notice>
          </div>
        )}
      </main>
      <BottomBar note={summary}>
        <Button size="lg" block loading={create.isPending} onClick={submit}>
          {!resolved ? '출발 지역 정하기' : solo ? '혼자 시작하기' : '외출방 만들기'}
        </Button>
      </BottomBar>
      <LocationSheet open={sheet} onOpenChange={setSheet} current={origin} onPick={setOrigin} />
    </>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: children 안의 입력 요소를 감싼다
    <label className="field">
      <span className="field__label">{label}</span>
      {children}
      {hint && <span className="field__hint">{hint}</span>}
    </label>
  );
}
