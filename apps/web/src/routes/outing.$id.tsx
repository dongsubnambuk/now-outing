// 외출방 대기실(T08). 남은 시간 → 들어온 사람 → (방장) 초대 링크 → 다음 단계 안내 → 나가기/취소.
// 상태는 DB 스냅샷(get_session_snapshot)이 권위다. 실시간 구독(T09) 전까지 15초마다 다시 읽는다.
// 승인 디자인: 갤러리 Home의 TimeHero + Group의 참여자 카드·초대 카드(R2-W1, R2-G1).
import { durationLabel, seoulClock } from '@now/domain';
import {
  BottomBar,
  BottomSheet,
  Button,
  Card,
  Highlight,
  InviteLink,
  Notice,
  PageTitle,
  ParticipantList,
  Skeleton,
  StateView,
  TimeHero,
  TopBar,
} from '@now/ui';
import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, notFound, useNavigate } from '@tanstack/react-router';
import { type ReactNode, useId, useState, useSyncExternalStore } from 'react';
import { isOutingError } from '../features/outing/api.ts';
import { OutingTags, outingErrorText, useNow } from '../features/outing/common.tsx';
import { forgetInvite, inviteUrl, peekInvite, recallInvite, subscribeInvites } from '../features/outing/invite.ts';
import { outingKeys, useCreateInvite, useEndMembership, useSnapshot } from '../features/outing/queries.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute('/outing/$id')({
  beforeLoad: ({ params }) => {
    if (!UUID.test(params.id)) throw notFound();
  },
  component: Lobby,
});

function Lobby() {
  const { id } = Route.useParams();
  const q = useSnapshot(id);
  const navigate = useNavigate();

  const top = <TopBar onBack={() => navigate({ to: '/' })} title="외출방" />;
  if (!q.data) {
    let body = <Skeleton rows={3} label="외출방 불러오는 중…" />;
    if (q.fetchStatus === 'paused') body = <StateView kind="offline" description="연결되면 자동으로 다시 불러와요." />;
    else if (isOutingError(q.error, 'NOT_FOUND'))
      body = (
        <StateView
          kind="empty"
          title="외출방을 찾을 수 없어요"
          description="이미 나갔거나 없는 외출방이에요. 초대받았다면 받은 링크로 다시 들어와 주세요."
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
      <>
        {top}
        <main className="app-main">
          <h1 className="sr-only">외출방</h1>
          {body}
        </main>
      </>
    );
  }

  const s = q.data;
  if (s.state === 'CANCELLED' || s.state === 'EXPIRED' || s.state === 'COMPLETED') {
    return (
      <>
        {top}
        <main className="app-main">
          <h1 className="sr-only">외출방</h1>
          <StateView
            kind="expired"
            title={s.state === 'CANCELLED' ? '방장이 외출을 취소했어요' : '끝난 외출방이에요'}
            description="새로 놀 계획이 있으면 외출방을 다시 만들어 주세요."
            action={<HomeLink />}
          />
        </main>
      </>
    );
  }
  return <Waiting snapshot={s} top={top} />;
}

function HomeLink() {
  return (
    <Link to="/" className="now-btn now-btn--secondary now-btn--sm">
      홈으로
    </Link>
  );
}

function Waiting({
  snapshot: s,
  top,
}: {
  snapshot: NonNullable<ReturnType<typeof useSnapshot>['data']>;
  top: ReactNode;
}) {
  const now = useNow();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const isOwner = s.me.role === 'OWNER';
  const solo = s.maxMembers === 1;
  const owner = s.members.find((m) => m.role === 'OWNER');
  const left = s.maxMembers - s.members.length;
  const ids = { people: useId(), invite: useId(), next: useId() };
  const [confirm, setConfirm] = useState(false);
  const end = useEndMembership(s.sessionId);
  const started = Date.parse(s.startsAt) <= now.getTime();

  const doEnd = () => {
    const action = isOwner ? 'cancel' : 'leave';
    end.mutate(
      { action, version: s.version },
      {
        onSuccess: () => {
          setConfirm(false);
          forgetInvite(s.sessionId);
          if (action === 'leave') {
            qc.removeQueries({ queryKey: outingKeys.snapshot(s.sessionId) });
            navigate({ to: '/', replace: true });
          }
        },
      },
    );
  };

  return (
    <>
      {top}
      <main className={isOwner && !solo ? 'app-main app-main--bar' : 'app-main'}>
        <TimeHero
          title={started ? '지금 외출 중' : `${seoulClock(new Date(s.startsAt))}에 시작해요`}
          headingId="lobby-hero"
          startAt={s.startsAt}
          nowAt={now.toISOString()}
          endAt={s.endsAt}
        >
          <OutingTags
            maxMembers={s.maxMembers}
            budgetPerPerson={s.budgetPerPerson}
            transportMode={s.transportMode}
            finishType={s.finishType}
          />
        </TimeHero>

        {!solo && (
          <>
            <PageTitle id={ids.people} sub={left > 0 ? `${left}자리 남았어요` : '자리가 다 찼어요'}>
              {s.maxMembers}명 중 <Highlight>{s.members.length}명</Highlight>이 모였어요
            </PageTitle>
            <Card aria-labelledby={ids.people}>
              <ParticipantList
                label="들어온 사람"
                participants={s.members.map((m) => ({
                  id: m.memberId,
                  name: m.nickname,
                  host: m.role === 'OWNER',
                  me: m.memberId === s.me.memberId,
                  state: 'joined',
                }))}
              />
            </Card>
          </>
        )}

        {isOwner && !solo && left > 0 && <InviteCard sessionId={s.sessionId} headingId={ids.invite} now={now} />}

        <Card aria-labelledby={ids.next} className="form-card">
          <h2 id={ids.next}>다음 단계</h2>
          <Notice tone="info">
            {solo
              ? '코스 추천은 아직 준비 중이에요. 지금은 둘러보기에서 근처 축제·가게를 찾아볼 수 있어요.'
              : '각자 취향 고르기와 코스 추천은 아직 준비 중이에요. 지금은 사람 모으기까지 할 수 있어요.'}
          </Notice>
          {!isOwner && owner && <p className="form-card__hint">{owner.nickname}님이 만든 외출방이에요.</p>}
        </Card>

        <div className="lobby-end">
          <Button variant="ghost" size="sm" onClick={() => setConfirm(true)}>
            {isOwner ? '외출 취소하기' : '외출방에서 나가기'}
          </Button>
        </div>
      </main>
      {isOwner && !solo && left > 0 && <ShareBar sessionId={s.sessionId} endsAt={s.endsAt} />}
      <BottomSheet
        open={confirm}
        onOpenChange={(o) => {
          setConfirm(o);
          if (!o) end.reset();
        }}
        title={isOwner ? '외출을 취소할까요?' : '외출방에서 나갈까요?'}
        description={
          isOwner
            ? '들어온 사람 모두에게 취소된 외출방으로 보여요. 초대 링크도 바로 막혀요.'
            : '다시 들어오려면 초대 링크가 필요해요.'
        }
        footer={
          <Button size="lg" block loading={end.isPending} onClick={doEnd}>
            {isOwner ? '외출 취소' : '나가기'}
          </Button>
        }
      >
        {end.isError && (
          <div role="alert">
            <Notice tone="warn">{outingErrorText(end.error)}</Notice>
          </div>
        )}
      </BottomSheet>
    </>
  );
}

/** 방장: 초대 링크. 링크는 이 화면 메모리에만 있다. 새로고침하면 새로 만든다 */
function InviteCard({ sessionId, headingId, now }: { sessionId: string; headingId: string; now: Date }) {
  const make = useCreateInvite(sessionId);
  // 하단 공유 버튼이 만든 링크도 바로 보이게 메모리 저장소를 구독한다
  useSyncExternalStore(subscribeInvites, () => peekInvite(sessionId));
  const inv = recallInvite(sessionId, now.getTime());
  return (
    <Card aria-labelledby={headingId} className="form-card">
      <h2 id={headingId}>같이 갈 사람 부르기</h2>
      {inv ? (
        <InviteLink
          url={inviteUrl(inv.token, window.location.origin)}
          expiresLabel={durationLabel(now, new Date(inv.expiresAt))}
          onCopy={() => navigator.clipboard.writeText(inviteUrl(inv.token, window.location.origin))}
        />
      ) : (
        <>
          <p className="form-card__hint">링크를 받은 사람은 앱 설치나 가입 없이 바로 들어와요.</p>
          <Button variant="soft" icon="link" loading={make.isPending} onClick={() => make.mutate()}>
            초대 링크 만들기
          </Button>
        </>
      )}
      {make.isError && (
        <div role="alert">
          <Notice tone="warn">{outingErrorText(make.error)}</Notice>
        </div>
      )}
    </Card>
  );
}

/** 하단 주요 행동: 공유 시트(지원하면) 또는 복사 */
function ShareBar({ sessionId, endsAt }: { sessionId: string; endsAt: string }) {
  const make = useCreateInvite(sessionId);
  const [msg, setMsg] = useState<string | null>(null);
  const share = async () => {
    setMsg(null);
    let inv = recallInvite(sessionId);
    if (!inv) {
      try {
        inv = await make.mutateAsync();
      } catch {
        setMsg('링크를 만들지 못했어요. 다시 눌러 주세요.');
        return;
      }
    }
    const url = inviteUrl(inv.token, window.location.origin);
    const text = `${seoulClock(new Date(endsAt))}까지 같이 놀아요. 링크로 들어와요.`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'NOW 외출방', text, url });
        return;
      } catch (e) {
        if ((e as { name?: string }).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setMsg('링크를 복사했어요. 메신저에 붙여 넣어 보내 주세요.');
    } catch {
      setMsg('복사하지 못했어요. 위의 링크를 길게 눌러 직접 복사해 주세요.');
    }
  };
  return (
    <>
      <BottomBar note={msg ?? undefined}>
        <Button size="lg" block icon="link" loading={make.isPending} onClick={share}>
          초대 링크 보내기
        </Button>
      </BottomBar>
      <p className="sr-only" role="status" aria-live="polite">
        {msg}
      </p>
    </>
  );
}
