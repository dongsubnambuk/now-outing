// 탐색(T07): 종류·거리로 거른 목록. 지도는 제공처·표시 정책이 정해지기 전이라 목록만 쓴다(ADR-029).
// 레퍼런스: R-M2(관련도·거리순, 위치 줄), R-M5('이 지역 재검색' 대신 기준 위치 바꾸기), R2-W6(행 구성), R2-N1(행 끝 원형 버튼).
// 후보가 없으면 범위를 넓힐지 사용자가 고른다(UR14). 자동으로 넓히지 않는다.
import { originToParams } from '@now/domain';
import {
  Button,
  Chip,
  ChipGroup,
  Highlight,
  Notice,
  PageTitle,
  PlaceRow,
  SectionHeader,
  Skeleton,
  SourceNote,
  StateView,
  TopBar,
} from '@now/ui';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { seoulToday } from '../features/discovery/api.ts';
import {
  DEFAULT_RADIUS,
  FILTERS,
  type FilterKey,
  filterOf,
  RADIUS_OPTIONS,
  type RadiusM,
  radiusLabel,
  widerRadius,
} from '../features/discovery/categories.ts';
import { LocationButton, QueryView } from '../features/discovery/common.tsx';
import { type Detail, DetailSheet } from '../features/discovery/DetailSheet.tsx';
import { LocationSheet } from '../features/discovery/LocationSheet.tsx';
import { useEvents, usePlaces } from '../features/discovery/queries.ts';
import { exploreSearchSchema } from '../features/discovery/search.ts';
import { CoverageNotice, PlaceSources } from '../features/discovery/sources.tsx';
import { useOrigin } from '../features/discovery/useOrigin.ts';
import { eventToView, placeToView, seoulMonthDay } from '../features/discovery/view.ts';

export const Route = createFileRoute('/explore')({
  validateSearch: exploreSearchSchema,
  component: Explore,
});

/** 전체 보기에서 위에 보여 줄 행사 수 */
const EVENTS_IN_ALL = 3;

function Explore() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { origin, resolved, setOrigin } = useOrigin(search, '/explore');
  const [sheet, setSheet] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const today = seoulToday();
  const cat: FilterKey = search.cat ?? 'all';
  const radius: RadiusM = search.r ?? DEFAULT_RADIUS;
  const filter = filterOf(cat);
  const showEvents = cat === 'all' || cat === 'event';
  const showPlaces = cat !== 'event';

  const events = useEvents(resolved, { limit: 50, enabled: showEvents });
  const places = usePlaces(resolved, {
    radiusM: radius,
    kinds: filter.place ? [filter.place] : undefined,
    limit: 50,
    enabled: showPlaces,
  });

  const setSearch = (patch: { cat?: FilterKey; r?: RadiusM }) =>
    navigate({
      to: '/explore',
      search: (prev) => ({
        ...prev,
        ...('cat' in patch ? { cat: patch.cat === 'all' ? undefined : patch.cat } : {}),
        ...('r' in patch ? { r: patch.r === DEFAULT_RADIUS ? undefined : patch.r } : {}),
      }),
      replace: true,
    });

  return (
    <>
      <TopBar
        onBack={() => navigate({ to: '/', search: origin ? originToParams(origin) : {} })}
        trailing={<LocationButton label={resolved?.label ?? null} onClick={() => setSheet(true)} />}
      />
      <main className="app-main">
        {!resolved ? (
          <>
            <PageTitle>어디 근처를 볼까요?</PageTitle>
            <StateView
              kind="permission"
              title="기준 위치가 없어요"
              description="현재 위치를 쓰거나 지역을 고르면 근처를 찾아 드려요."
              action={
                <Button variant="secondary" size="sm" icon="pin" onClick={() => setSheet(true)}>
                  위치 정하기
                </Button>
              }
            />
          </>
        ) : (
          <>
            <PageTitle
              sub={
                resolved.basis === 'AREA_HUB'
                  ? '가게가 가장 많이 모인 곳에서 잰 직선거리예요.'
                  : '현재 위치(약 100m 단위)에서 잰 직선거리예요.'
              }
            >
              {resolved.label} 근처 <Highlight>{filter.label}</Highlight>
            </PageTitle>

            <ChipGroup label="종류">
              {FILTERS.map((f) => (
                <Chip key={f.key} selected={cat === f.key} onSelectedChange={() => setSearch({ cat: f.key })}>
                  {f.label}
                </Chip>
              ))}
            </ChipGroup>

            {showEvents && (
              <section aria-labelledby="ev-h" className="sec">
                <SectionHeader
                  id="ev-h"
                  title="축제·공연"
                  action={
                    cat === 'all' && events.data && events.data.items.length > EVENTS_IN_ALL ? (
                      <Link to="/explore" search={(prev) => ({ ...prev, cat: 'event' })} replace className="sec-more">
                        {events.data.items.length}건 모두 보기
                      </Link>
                    ) : undefined
                  }
                />
                <p className="sec-cap">반경 50km · 오늘부터 30일 · 가까운 순</p>
                <QueryView
                  q={events}
                  loading={<Skeleton rows={cat === 'event' ? 4 : 2} label="축제·공연 불러오는 중…" />}
                >
                  {(d) =>
                    d.items.length === 0 ? (
                      <StateView
                        kind="empty"
                        compact
                        title="30일 안에 열리는 축제·공연이 없어요"
                        description="다른 지역을 골라 보세요."
                      />
                    ) : (
                      <div className="rows">
                        {(cat === 'all' ? d.items.slice(0, EVENTS_IN_ALL) : d.items).map((e) => (
                          <PlaceRow
                            key={e.activityId}
                            place={eventToView(e, today)}
                            onOpen={() => setDetail({ kind: 'event', item: e })}
                          />
                        ))}
                        {d.sources[0]?.lastSuccessAt && (
                          <SourceNote>
                            공공데이터포털 전국문화축제·전국공연행사정보 표준데이터 ·{' '}
                            {seoulMonthDay(d.sources[0].lastSuccessAt)} 수집. 바뀔 수 있으니 가기 전에 확인해 주세요.
                          </SourceNote>
                        )}
                      </div>
                    )
                  }
                </QueryView>
              </section>
            )}

            {showPlaces && (
              <section aria-labelledby="pl-h" className="sec">
                <SectionHeader id="pl-h" title={cat === 'all' ? '가게' : filter.label} />
                <ChipGroup label="거리">
                  {RADIUS_OPTIONS.map((r) => (
                    <Chip key={r} selected={radius === r} onSelectedChange={() => setSearch({ r })}>
                      {radiusLabel(r)} 안
                    </Chip>
                  ))}
                </ChipGroup>
                <QueryView q={places} loading={<Skeleton rows={4} label="가게 불러오는 중…" />}>
                  {(d) => (
                    <>
                      <CoverageNotice coverage={d.coverage} />
                      {d.items.length === 0 ? (
                        <EmptyPlaces radius={radius} onWiden={(r) => setSearch({ r })} />
                      ) : (
                        <div className="rows">
                          <p className="sec-cap" aria-live="polite">
                            {d.totalCapped ? '1,000곳 넘게' : `${d.total.toLocaleString('ko-KR')}곳`} 중 가까운{' '}
                            {d.items.length}곳
                          </p>
                          {d.items.map((p) => (
                            <PlaceRow
                              key={p.placeId}
                              place={placeToView(p)}
                              onOpen={() => setDetail({ kind: 'place', item: p })}
                            />
                          ))}
                          {d.truncated && (
                            <Notice tone="info" compact>
                              가까운 {d.items.length}곳까지만 보여요. 종류를 고르면 더 좁혀 볼 수 있어요.
                            </Notice>
                          )}
                        </div>
                      )}
                      <PlaceSources sources={d.sources} />
                    </>
                  )}
                </QueryView>
              </section>
            )}
          </>
        )}
      </main>
      <LocationSheet open={sheet} onOpenChange={setSheet} current={origin} onPick={setOrigin} />
      <DetailSheet detail={detail} today={today} onClose={() => setDetail(null)} />
    </>
  );
}

function EmptyPlaces({ radius, onWiden }: { radius: RadiusM; onWiden: (r: RadiusM) => void }) {
  const wider = widerRadius(radius);
  return (
    <StateView
      kind="empty"
      title={`${radiusLabel(radius)} 안에서 찾은 곳이 없어요`}
      description={wider ? '범위를 넓혀 볼까요?' : '다른 종류나 지역을 골라 보세요.'}
      action={
        wider ? (
          <Button variant="secondary" size="sm" onClick={() => onWiden(wider)}>
            {radiusLabel(wider)} 안에서 찾기
          </Button>
        ) : undefined
      }
    />
  );
}
