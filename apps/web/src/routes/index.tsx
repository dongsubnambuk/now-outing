// 홈(T07): 기준 위치 정하기 → 하고 싶은 것 → 가까운 축제·공연 → 가까운 곳 → 둘러보기.
// 승인 디자인 C(라이트)/D(다크) 구조를 따른다. 외출 조건은 /outing/new에서 정한다(T08).
// 참여 중인 외출방이 있으면 맨 위에 보여 다시 들어갈 수 있게 한다(list_my_sessions, ADR-030).
// 레퍼런스: R-H3(검색 다음 카테고리), R-H4(지역 헤더), R2-W1(연회색 바탕 + 흰 카드), R2-W2(질문형 제목), R-M1·R-M2(위치 없음 상태).
import { originToParams, type SearchOrigin } from '@now/domain';
import {
  BottomBar,
  Button,
  Card,
  CategoryArt,
  HScroll,
  Notice,
  PageTitle,
  PlaceCard,
  SectionHeader,
  Skeleton,
  SourceNote,
  StateView,
  TopBar,
} from '@now/ui';
import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { useState } from 'react';
import { seoulToday } from '../features/discovery/api.ts';
import { DEFAULT_RADIUS, FILTERS, radiusLabel } from '../features/discovery/categories.ts';
import { LocationButton, QueryView } from '../features/discovery/common.tsx';
import { type Detail, DetailSheet } from '../features/discovery/DetailSheet.tsx';
import { LocationSheet } from '../features/discovery/LocationSheet.tsx';
import { LOCATE_MESSAGE, type LocateFailure, locate, readLastArea } from '../features/discovery/location.ts';
import { useEvents, usePlaces } from '../features/discovery/queries.ts';
import { originSearchSchema } from '../features/discovery/search.ts';
import { CoverageNotice, PlaceSources } from '../features/discovery/sources.tsx';
import { useOrigin } from '../features/discovery/useOrigin.ts';
import { eventToView, placeToView, seoulMonthDay } from '../features/discovery/view.ts';
import { ActiveOutings } from '../features/outing/ActiveOutings.tsx';

export const Route = createFileRoute('/')({
  validateSearch: originSearchSchema,
  beforeLoad: ({ search }) => {
    // 위치가 없으면 이 기기에서 마지막으로 고른 지역으로 연다(현재 위치는 기억하지 않는다)
    if (!search.at && !search.near) {
      const last = readLastArea();
      if (last) throw redirect({ to: '/', search: { at: last }, replace: true });
    }
  },
  component: Home,
});

const HOME_ITEMS = 8;

function Home() {
  const search = Route.useSearch();
  const { origin, resolved, setOrigin } = useOrigin(search, '/');
  const [sheet, setSheet] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const today = seoulToday();

  return (
    <>
      <TopBar trailing={<LocationButton label={resolved?.label ?? null} onClick={() => setSheet(true)} />} />
      <main className={resolved ? 'app-main app-main--bar' : 'app-main'}>
        <ActiveOutings />
        {resolved ? (
          <Discover resolved={resolved} today={today} onOpen={setDetail} />
        ) : (
          <NoLocation onPickArea={() => setSheet(true)} onHere={setOrigin} />
        )}
      </main>
      {resolved && (
        <BottomBar>
          <Link
            to="/explore"
            search={originToParams(resolved.origin)}
            className="now-btn now-btn--secondary now-btn--lg"
          >
            둘러보기
          </Link>
          <Link
            to="/outing/new"
            search={originToParams(resolved.origin)}
            className="now-btn now-btn--primary now-btn--lg"
          >
            외출 만들기
          </Link>
        </BottomBar>
      )}
      <LocationSheet open={sheet} onOpenChange={setSheet} current={origin} onPick={setOrigin} />
      <DetailSheet detail={detail} today={today} onClose={() => setDetail(null)} />
    </>
  );
}

function NoLocation({ onPickArea, onHere }: { onPickArea: () => void; onHere: (o: SearchOrigin) => void }) {
  const [locating, setLocating] = useState(false);
  const [failure, setFailure] = useState<LocateFailure | null>(null);
  const locateHere = async () => {
    setFailure(null);
    setLocating(true);
    const r = await locate();
    setLocating(false);
    if (r.ok) onHere(r.origin);
    else setFailure(r.reason);
  };
  return (
    <>
      <PageTitle sub="근처 축제·공연과 카페·음식점·놀거리를 찾아 드려요.">어디 근처에서 놀까요?</PageTitle>
      <Card className="start" aria-labelledby="start-title">
        <div className="start__art" aria-hidden="true">
          <CategoryArt category="event" size={64} />
          <CategoryArt category="cafe" size={56} />
          <CategoryArt category="play" size={56} />
        </div>
        <h2 id="start-title" className="start__title">
          기준 위치를 정해 주세요
        </h2>
        <p className="start__desc">위치는 주변을 찾을 때만 써요. 약 100m 단위로 줄여 쓰고 저장하지 않아요.</p>
        <div className="start__actions">
          <Button icon="locate" size="lg" block loading={locating} onClick={locateHere}>
            {locating ? '위치 찾는 중…' : '현재 위치로 찾기'}
          </Button>
          <Button variant="secondary" size="lg" block onClick={onPickArea}>
            지역 직접 고르기
          </Button>
        </div>
      </Card>
      {failure && (
        <StateView
          kind="permission"
          compact
          title={failure === 'DENIED' ? '위치 권한이 꺼져 있어요' : '현재 위치를 쓰지 못했어요'}
          description={LOCATE_MESSAGE[failure]}
          action={
            <Button variant="secondary" size="sm" onClick={onPickArea}>
              지역 고르기
            </Button>
          }
        />
      )}
    </>
  );
}

function Discover({
  resolved,
  today,
  onOpen,
}: {
  resolved: NonNullable<ReturnType<typeof useOrigin>['resolved']>;
  today: string;
  onOpen: (d: Detail) => void;
}) {
  const events = useEvents(resolved, { limit: 50 });
  const places = usePlaces(resolved, { radiusM: DEFAULT_RADIUS, limit: 50 });
  const near = originToParams(resolved.origin);

  return (
    <>
      <PageTitle sub={`${resolved.label} 근처`}>뭐 하고 싶어요?</PageTitle>
      <nav aria-label="종류별로 둘러보기">
        <ul className="now-catgrid now-catgrid--4 catlinks">
          {FILTERS.map((f) => (
            <li key={f.key}>
              <Link to="/explore" search={{ ...near, cat: f.key === 'all' ? undefined : f.key }} className="now-catbtn">
                <CategoryArt category={f.art} size={44} />
                {f.short}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <SectionHeader
        title="가까운 축제·공연"
        action={
          <Link to="/explore" search={{ ...near, cat: 'event' }} className="sec-more">
            더 보기
          </Link>
        }
      />
      <QueryView q={events} compact loading={<Skeleton rows={1} label="축제·공연 불러오는 중…" />}>
        {(d) =>
          d.items.length === 0 ? (
            <StateView
              kind="empty"
              compact
              title="30일 안에 열리는 축제·공연이 없어요"
              description="반경 50km 안을 찾았어요."
            />
          ) : (
            <>
              <p className="sec-cap">반경 50km · 오늘부터 30일 · 가까운 순</p>
              <HScroll label="가까운 축제·공연">
                {d.items.slice(0, HOME_ITEMS).map((e) => (
                  <PlaceCard
                    key={e.activityId}
                    place={eventToView(e, today)}
                    onOpen={() => onOpen({ kind: 'event', item: e })}
                  />
                ))}
              </HScroll>
            </>
          )
        }
      </QueryView>

      <SectionHeader
        title={`${radiusLabel(DEFAULT_RADIUS)} 안 가게`}
        action={
          <Link to="/explore" search={near} className="sec-more">
            더 보기
          </Link>
        }
      />
      <QueryView q={places} compact loading={<Skeleton rows={1} label="가게 불러오는 중…" />}>
        {(d) => (
          <>
            <CoverageNotice coverage={d.coverage} />
            {d.items.length === 0 ? (
              <StateView
                kind="empty"
                compact
                title={`${radiusLabel(DEFAULT_RADIUS)} 안에 찾은 가게가 없어요`}
                description="둘러보기에서 범위를 넓혀 보세요."
              />
            ) : (
              <>
                <p className="sec-cap">카페·음식점·술집·놀거리·운동/레저 · 가까운 순</p>
                <HScroll label="가까운 가게">
                  {d.items.slice(0, HOME_ITEMS).map((p) => (
                    <PlaceCard
                      key={p.placeId}
                      place={placeToView(p)}
                      onOpen={() => onOpen({ kind: 'place', item: p })}
                    />
                  ))}
                </HScroll>
              </>
            )}
            <PlaceSources sources={d.sources} />
          </>
        )}
      </QueryView>
      {events.data && events.data.items.length > 0 && events.data.sources[0]?.lastSuccessAt && (
        <SourceNote>
          축제·공연: 공공데이터포털 표준데이터 · {seoulMonthDay(events.data.sources[0].lastSuccessAt)} 수집. 바뀔 수
          있으니 가기 전에 확인해 주세요.
        </SourceNote>
      )}
      {resolved.basis === 'AREA_HUB' && (
        <Notice tone="info" compact>
          {resolved.label}에서 가게가 가장 많이 모인 곳을 기준으로 거리를 쟀어요.
        </Notice>
      )}
    </>
  );
}
