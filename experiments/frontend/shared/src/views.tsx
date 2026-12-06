// 세 프레임워크가 똑같이 쓰는 화면. 라우팅·데이터 선로딩만 각 앱이 맡는다.
import {
  Button,
  CATEGORY_LABEL,
  Card,
  Chip,
  ChipGroup,
  FixtureNotice,
  formatPrice,
  formatTravel,
  PageTitle,
  ParticipantList,
  PlaceRow,
  type PlaceView,
  PreferenceBars,
  ProgressSegments,
  SectionHeader,
  Skeleton,
  StateView,
  TopBar,
} from '@now/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useId, useLayoutEffect, useMemo, useState } from 'react';
import { activitiesQuery, courseQuery, createCourse, placesQuery, regionsQuery } from './api.ts';
import { benchEndAfterPaint, benchStart } from './bench.ts';
import { DEMO_TOKEN } from './fixture.ts';
import { type RegionSearch, useNav } from './nav.tsx';
import type { Category, Place } from './schema.ts';
import { useSessionStream } from './session.ts';

const FIXTURE_LABEL = 'T01 프레임워크 비교 실험 화면이에요. 장소·영업·가격은 모두 예시예요.';
const CATS: Category[] = ['walk', 'craft', 'cafe', 'play', 'event', 'karaoke'];

const STATUS: Record<Place['status'], PlaceView['status']> = {
  open: { tone: 'ok', label: '영업 중(예시)' },
  closed: { tone: 'closed', label: '오늘 휴무(예시)' },
  unknown: { tone: 'unknown', label: '운영시간 미확인' },
};

function toView(p: Place): PlaceView {
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    travel: { mode: 'walk', seconds: p.walkSeconds },
    status: STATUS[p.status],
    price: p.price,
  };
}

export function HomeView() {
  const { Link } = useNav();
  const regions = useQuery(regionsQuery());
  return (
    <>
      <TopBar />
      <main className="x-main">
        <FixtureNotice>{FIXTURE_LABEL}</FixtureNotice>
        <PageTitle sub="지역을 고르면 지금 갈 수 있는 곳을 보여 줘요.">어디서 놀까요?</PageTitle>
        <SectionHeader title="지역" />
        {regions.isPending && <Skeleton rows={3} label="지역 불러오는 중…" />}
        {regions.isError && <StateView kind="error" compact />}
        {regions.data && (
          <ul className="x-regions">
            {regions.data.map((r) => (
              <li key={r.id}>
                <Link href={`/r/${r.id}`} className="x-region">
                  {r.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <SectionHeader title="초대받았나요?" />
        <Link href={`/j/${DEMO_TOKEN}`} className="x-region">
          예시 초대 링크 열기
        </Link>
      </main>
    </>
  );
}

function MapStub({ places, match }: { places: Place[]; match: (p: Place) => boolean }) {
  const box = useMemo(() => {
    const lats = places.map((p) => p.lat);
    const lngs = places.map((p) => p.lng);
    return {
      minLat: Math.min(...lats),
      maxLat: Math.max(...lats),
      minLng: Math.min(...lngs),
      maxLng: Math.max(...lngs),
    };
  }, [places]);
  const shown = places.filter(match).length;
  return (
    <div className="x-map">
      <svg
        viewBox="0 0 400 260"
        role="img"
        aria-label={`지도 자리표시(실제 지도 아님). 장소 ${places.length}곳 중 ${shown}곳 강조`}
      >
        <rect width="400" height="260" className="x-map__bg" />
        {places.map((p) => {
          const x = 10 + ((p.lng - box.minLng) / (box.maxLng - box.minLng || 1)) * 380;
          const y = 10 + (1 - (p.lat - box.minLat) / (box.maxLat - box.minLat || 1)) * 240;
          return (
            <circle key={p.id} cx={x} cy={y} r={match(p) ? 5 : 3} className={match(p) ? 'x-pin is-on' : 'x-pin'} />
          );
        })}
      </svg>
      <span className="x-map__label">지도 자리표시 · 마커 {places.length}개</span>
    </div>
  );
}

export function RegionView({
  region,
  search,
  onSearchChange,
}: {
  region: string;
  search: RegionSearch;
  /** URL 검색값을 바꾼다(history replace). 프레임워크가 구현 */
  onSearchChange: (next: RegionSearch) => void;
}) {
  const { Link, back } = useNav();
  const places = useQuery(placesQuery(region));
  const activities = useQuery(activitiesQuery(region));
  const [added, setAdded] = useState<Set<string>>(() => new Set());
  const qid = useId();
  const cat = CATS.includes(search.cat as Category) ? (search.cat as Category) : undefined;
  const q = search.q ?? '';
  const match = (p: Place) => (!cat || p.category === cat) && (!q || p.name.includes(q));

  // biome-ignore lint/correctness/useExhaustiveDependencies: 필터 값이 바뀐 커밋마다 계측을 끝낸다(값을 읽지 않아도 의존성이 맞다)
  useLayoutEffect(() => {
    benchEndAfterPaint('filter');
  }, [cat, q]);

  if (places.isError || activities.isError) {
    return <StateView kind="error" description="지역 정보를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요." />;
  }
  const list = activities.data?.places.filter(match) ?? [];
  const setCat = (next: Category | undefined) => {
    benchStart('filter');
    onSearchChange({ cat: next, q: q || undefined });
  };

  return (
    <>
      <TopBar onBack={back} title={places.data?.region.name ?? '지역'} titleAs="h1" />
      <main className="x-main">
        <FixtureNotice>{FIXTURE_LABEL}</FixtureNotice>
        {places.data ? (
          <MapStub places={places.data.places} match={match} />
        ) : (
          <Skeleton rows={1} label="지도 불러오는 중…" />
        )}
        <ChipGroup label="종류">
          <Chip selected={!cat} onSelectedChange={() => setCat(undefined)}>
            전체
          </Chip>
          {CATS.map((c) => (
            <Chip key={c} selected={cat === c} onSelectedChange={(on) => setCat(on ? c : undefined)}>
              {CATEGORY_LABEL[c]}
            </Chip>
          ))}
        </ChipGroup>
        <label className="x-search" htmlFor={qid}>
          <span>이름으로 찾기</span>
          <input
            id={qid}
            type="search"
            name="q"
            autoComplete="off"
            value={q}
            placeholder="예: 장소 012…"
            onChange={(e) => onSearchChange({ cat, q: e.target.value || undefined })}
          />
        </label>
        <SectionHeader
          title={`갈 수 있는 곳 ${list.length}`}
          action={<Link href={`/j/${DEMO_TOKEN}`}>같이 정하기</Link>}
        />
        {activities.isPending ? (
          <Skeleton rows={4} label="장소 불러오는 중…" />
        ) : list.length === 0 ? (
          <StateView kind="empty" compact />
        ) : (
          <ul className="x-list" aria-label="장소 목록">
            {list.map((p) => (
              <li key={p.id}>
                <PlaceRow
                  place={toView(p)}
                  added={added.has(p.id)}
                  onToggle={() =>
                    setAdded((s) => {
                      const n = new Set(s);
                      if (!n.delete(p.id)) n.add(p.id);
                      return n;
                    })
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}

export function SessionView({ token }: { token: string }) {
  const { navigate, back, Link } = useNav();
  const { snapshot, status } = useSessionStream(token);
  const create = useMutation({ mutationFn: () => createCourse(token), onSuccess: (c) => navigate(`/c/${c.id}`) });

  if (!snapshot) {
    return status === 'error' ? (
      <StateView kind="expired" />
    ) : (
      <main className="x-main">
        <Skeleton rows={3} label="세션 불러오는 중…" />
      </main>
    );
  }
  const done = snapshot.participants.filter((p) => p.state === 'done').length;
  return (
    <>
      <TopBar onBack={back} title={snapshot.title} titleAs="h1" />
      <main className="x-main">
        <FixtureNotice>{FIXTURE_LABEL}</FixtureNotice>
        {status === 'reconnecting' && <StateView kind="reconnecting" compact />}
        <p className="x-count" data-testid="session-version">
          {snapshot.participants.length}명 중 {done}명 골랐어요 · v{snapshot.version}
        </p>
        <ProgressSegments total={snapshot.participants.length} done={done} />
        <Card aria-label="참여자">
          <ParticipantList participants={snapshot.participants} />
        </Card>
        <Card aria-labelledby="pref-h">
          <h2 id="pref-h" className="x-h2">
            지금까지 모인 취향
          </h2>
          <PreferenceBars
            base={Math.max(done, 1)}
            items={snapshot.preferences.map((p) => ({
              category: p.category,
              label: CATEGORY_LABEL[p.category],
              count: p.count,
            }))}
          />
        </Card>
        {snapshot.courseId ? (
          <Link href={`/c/${snapshot.courseId}`} className="x-region">
            확정된 코스 보기
          </Link>
        ) : (
          <Button block loading={create.isPending} onClick={() => create.mutate()}>
            모인 취향으로 코스 만들기
          </Button>
        )}
        {create.isError && <StateView kind="error" compact description="코스를 만들지 못했어요. 다시 눌러 주세요." />}
      </main>
    </>
  );
}

export function CourseView({ id }: { id: string }) {
  const { back, Link } = useNav();
  const course = useQuery(courseQuery(id));
  if (course.isError) return <StateView kind="error" description="코스를 찾지 못했어요." />;
  if (!course.data) {
    return (
      <main className="x-main">
        <Skeleton rows={3} label="코스 불러오는 중…" />
      </main>
    );
  }
  return (
    <>
      <TopBar onBack={back} title="만든 코스" titleAs="h1" />
      <main className="x-main">
        <FixtureNotice>{FIXTURE_LABEL}</FixtureNotice>
        <PageTitle sub="이동 시간은 예시 값이에요. 실제 경로 계산이 아니에요.">{course.data.title}</PageTitle>
        <ol className="x-stops" aria-label="코스 순서">
          {course.data.stops.map((s) => (
            <li key={s.placeId}>
              <strong>{s.name}</strong>
              <span>
                {CATEGORY_LABEL[s.category]} · {formatTravel('walk', s.walkSeconds)} ·{' '}
                {formatPrice({ kind: 'unknown' })}
              </span>
            </li>
          ))}
        </ol>
        <Link href={`/j/${course.data.token}`} className="x-region">
          세션으로 돌아가기
        </Link>
      </main>
    </>
  );
}
