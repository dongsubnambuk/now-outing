// 초대 링크로 들어오기(T08). 미리보기(preview_invite) → 상태별 안내 → 이름 입력 → 참여(join_session) → 대기방.
// 토큰은 화면·로그·저장소에 남기지 않는다. 들어가면 주소를 /outing/<id>로 바꿔(replace) 기록에서도 지운다.
// 미리보기는 위치·참여자 이름을 주지 않는다. 링크만 가진 사람에게 보이는 것은 방장 이름·시간·인원뿐이다.
import { cleanNickname, durationLabel, NICKNAME_MAX, seoulClock } from '@now/domain';
import { BottomBar, Button, Card, Notice, PageTitle, Skeleton, StateView, StatGrid, TopBar } from '@now/ui';
import { createFileRoute, Link, notFound, useNavigate } from '@tanstack/react-router';
import { useEffect, useId, useState } from 'react';
import { isOutingError } from '../features/outing/api.ts';
import { outingErrorText } from '../features/outing/common.tsx';
import { readNickname, writeNickname } from '../features/outing/invite.ts';
import { useInvitePreview, useJoinOuting } from '../features/outing/queries.ts';

/** URL 안전 문자만. 형식이 맞지 않으면 앱 404 */
const TOKEN_CHARS = /^[A-Za-z0-9_-]{1,256}$/;
/** 발급 토큰 형식(32바이트 base64url). 메신저에서 잘린 링크는 서버에 묻지 않고 안내한다 */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export const Route = createFileRoute('/j/$token')({
  beforeLoad: ({ params }) => {
    if (!TOKEN_CHARS.test(params.token)) throw notFound();
  },
  component: Invite,
});

function Invite() {
  const { token } = Route.useParams();
  return (
    <>
      <TopBar title="초대" />
      {TOKEN.test(token) ? <Preview token={token} /> : <BadLink />}
    </>
  );
}

function BadLink() {
  return (
    <main className="app-main">
      <h1 className="sr-only">초대 링크</h1>
      <StateView
        kind="error"
        title="초대 링크를 찾을 수 없어요"
        description="주소가 중간에 잘렸을 수 있어요. 받은 링크 전체를 다시 열어 주세요."
        action={<HomeLink />}
      />
    </main>
  );
}

function HomeLink() {
  return (
    <Link to="/" className="now-btn now-btn--secondary now-btn--sm">
      NOW 둘러보기
    </Link>
  );
}

function Preview({ token }: { token: string }) {
  const q = useInvitePreview(token);
  const navigate = useNavigate();
  const p = q.data;

  // 이미 들어온 사람은 바로 대기방으로(재입장)
  useEffect(() => {
    if (p?.status === 'MEMBER') navigate({ to: '/outing/$id', params: { id: p.sessionId }, replace: true });
  }, [p, navigate]);

  if (!p) {
    let body = <Skeleton rows={2} label="초대 확인 중…" />;
    if (q.fetchStatus === 'paused') body = <StateView kind="offline" description="연결되면 자동으로 다시 확인해요." />;
    else if (isOutingError(q.error, 'NOT_FOUND'))
      body = (
        <StateView
          kind="error"
          title="초대 링크를 찾을 수 없어요"
          description="주소가 잘렸거나 잘못된 링크예요. 방장에게 링크를 다시 받아 주세요."
          action={<HomeLink />}
        />
      );
    else if (q.isError)
      body = (
        <StateView
          kind="error"
          description={outingErrorText(q.error)}
          action={
            <Button variant="secondary" size="sm" icon="refresh" loading={q.isFetching} onClick={() => q.refetch()}>
              다시 시도
            </Button>
          }
        />
      );
    return (
      <main className="app-main">
        <h1 className="sr-only">초대 링크</h1>
        {body}
      </main>
    );
  }

  switch (p.status) {
    case 'MEMBER':
      return (
        <main className="app-main">
          <h1 className="sr-only">초대 링크</h1>
          <Skeleton rows={2} label="외출방으로 이동 중…" />
        </main>
      );
    case 'OPEN':
      return <JoinForm token={token} preview={p} onStale={() => q.refetch()} />;
    default:
      return (
        <main className="app-main">
          <h1 className="sr-only">초대 링크</h1>
          <Closed status={p.status} maxMembers={p.status === 'FULL' ? p.maxMembers : null} />
        </main>
      );
  }
}

function Closed({
  status,
  maxMembers,
}: {
  status: 'EXPIRED' | 'FULL' | 'CLOSED' | 'STARTED';
  maxMembers: number | null;
}) {
  if (status === 'EXPIRED') return <StateView kind="expired" action={<HomeLink />} />;
  if (status === 'FULL')
    return (
      <StateView
        kind="empty"
        title="자리가 다 찼어요"
        description={`최대 ${maxMembers ?? ''}명이 모두 들어왔어요. 자리를 늘릴 수 있는지 방장에게 물어봐 주세요.`}
        action={<HomeLink />}
      />
    );
  if (status === 'STARTED')
    return (
      <StateView
        kind="expired"
        title="이미 코스를 정했어요"
        description="이 외출방은 새로 들어올 수 없는 단계예요. 방장에게 물어봐 주세요."
        action={<HomeLink />}
      />
    );
  return (
    <StateView
      kind="expired"
      title="끝났거나 취소된 외출이에요"
      description="새로 놀 계획이 있으면 외출방을 직접 만들어 보세요."
      action={<HomeLink />}
    />
  );
}

function JoinForm({
  token,
  preview,
  onStale,
}: {
  token: string;
  preview: Extract<NonNullable<ReturnType<typeof useInvitePreview>['data']>, { status: 'OPEN' }>;
  onStale: () => void;
}) {
  const navigate = useNavigate();
  const join = useJoinOuting();
  const [nickname, setNickname] = useState(readNickname);
  const [touched, setTouched] = useState(false);
  const nameId = useId();
  const valid = cleanNickname(nickname) !== null;
  const starts = new Date(preview.startsAt);
  const ends = new Date(preview.endsAt);

  const submit = () => {
    setTouched(true);
    const name = cleanNickname(nickname);
    if (!name) return;
    writeNickname(name);
    join.mutate(
      { token, nickname: name },
      {
        onSuccess: (r) => navigate({ to: '/outing/$id', params: { id: r.sessionId }, replace: true }),
        // 그사이 만료·정원 초과·상태 변경이면 미리보기를 다시 읽어 해당 안내로 바꾼다
        onError: (e) => {
          if (isOutingError(e, 'SESSION_FULL', 'INVITE_EXPIRED', 'INVALID_STATE', 'NOT_FOUND')) onStale();
        },
      },
    );
  };

  return (
    <>
      <main className="app-main app-main--bar">
        <PageTitle sub="앱 설치나 가입 없이 바로 들어가요.">
          {preview.ownerNickname ? `${preview.ownerNickname}님이\n같이 놀자고 해요` : '같이 놀자는\n초대가 왔어요'}
        </PageTitle>
        <Card aria-label="외출 정보">
          <StatGrid
            items={[
              { label: '시작', value: seoulClock(starts) },
              { label: '끝', value: seoulClock(ends), sub: durationLabel(starts, ends) },
              { label: '인원', value: `${preview.memberCount}/${preview.maxMembers}명` },
            ]}
          />
        </Card>
        <Card className="form-card" aria-labelledby={nameId}>
          <h2 id={nameId}>내 이름</h2>
          <label className="field">
            <span className="field__label">같이 가는 사람에게 보이는 이름</span>
            <input
              type="text"
              className="field__input"
              autoComplete="nickname"
              maxLength={NICKNAME_MAX}
              placeholder="예: 민호"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submit();
              }}
              aria-invalid={(touched && !valid) || undefined}
            />
            <span className="field__hint">{NICKNAME_MAX}자까지 · 이 기기에 기억해 둬요</span>
          </label>
        </Card>
        <Notice tone="info" icon="lock">
          출발 위치와 다른 사람 이름은 들어간 뒤에 보여요. 참여 기록은 이 기기 브라우저에만 남아요.
        </Notice>
        {touched && !valid && (
          <div role="alert">
            <Notice tone="warn" compact>
              이름을 1~{NICKNAME_MAX}자로 적어 주세요.
            </Notice>
          </div>
        )}
        {join.isError && !isOutingError(join.error, 'SESSION_FULL', 'INVITE_EXPIRED', 'INVALID_STATE', 'NOT_FOUND') && (
          <div role="alert">
            <Notice tone="warn">{outingErrorText(join.error)}</Notice>
          </div>
        )}
      </main>
      <BottomBar
        note={`${seoulClock(ends)}까지 · 초대 링크 ${durationLabel(new Date(), new Date(preview.inviteExpiresAt))} 남음`}
      >
        <Button size="lg" block loading={join.isPending} onClick={submit}>
          들어가기
        </Button>
      </BottomBar>
    </>
  );
}
