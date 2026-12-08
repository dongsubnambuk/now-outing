// NOW UI 갤러리. 승인 디자인(C 라이트 / D 다크)을 @now/ui 컴포넌트만으로 조립해 시각 QA를 한다.
// URL: ?view=home|explore|group|active|states|components &theme=light|dark &sheet=1
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  AvatarStack,
  AvoidNote,
  BottomBar,
  BottomSheet,
  Button,
  CATEGORY_LABEL,
  Card,
  CategoryArt,
  CategoryButton,
  CategoryGrid,
  CategoryTile,
  Chip,
  ChipGroup,
  ChoiceGroup,
  FixtureNotice,
  formatKRW,
  Highlight,
  HScroll,
  IconButton,
  InviteLink,
  LiveBadge,
  MapPin,
  Notice,
  PageTitle,
  PanelSheet,
  ParticipantList,
  PlaceCard,
  PlaceRow,
  PreferenceBars,
  ProgressSegments,
  Schedule,
  SectionHeader,
  Skeleton,
  SourceNote,
  StateView,
  StatGrid,
  StatusLine,
  Tag,
  TimeHero,
  TopBar,
} from '../src/index.ts';
import '../src/styles/index.css';
import './gallery.css';
import { avoided, liked, outing, participants, places, schedule } from './fixture.ts';

const q = new URLSearchParams(location.search);
const view = q.get('view') ?? 'home';
const theme = q.get('theme');
if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;

const go = (v: string) => {
  const n = new URLSearchParams(location.search);
  n.set('view', v);
  location.search = n.toString();
};
const copy = () => navigator.clipboard.writeText('https://now.example/j/demo');

function Home() {
  const [cat, setCat] = useState<string | null>('craft');
  return (
    <>
      <TopBar
        trailing={
          <Button variant="surface" size="sm" icon="pin" aria-label="지역 바꾸기, 현재 성수동">
            {outing.region}
          </Button>
        }
      />
      <main className="g-main">
        <FixtureNotice />
        <TimeHero
          title={outing.title}
          headingId="hero"
          startAt={outing.startAt}
          nowAt={outing.nowAt}
          endAt={outing.endAt}
          action={
            <Button variant="ghost" size="sm">
              조건 바꾸기
            </Button>
          }
        >
          <Tag icon="users">{outing.people}명</Tag>
          <Tag>1인 {formatKRW(outing.budgetPerPerson)}</Tag>
          <Tag icon="walk">도보·대중교통</Tag>
        </TimeHero>

        <SectionHeader title="뭐 하고 싶어요?" />
        <CategoryGrid label="하고 싶은 것">
          {(['walk', 'craft', 'cafe', 'play', 'event', 'all'] as const).map((c) => (
            <CategoryButton
              key={c}
              category={c}
              selected={cat === c}
              onSelectedChange={(on) => setCat(on ? c : null)}
            />
          ))}
        </CategoryGrid>

        <SectionHeader
          title="지금 갈 수 있어요"
          action={
            <a
              href="?view=explore"
              onClick={(e) => {
                e.preventDefault();
                go('explore');
              }}
            >
              지도로 보기
            </a>
          }
        />
        <HScroll label="지금 갈 수 있는 곳">
          {places.map((p) => (
            <PlaceCard key={p.id} place={p} />
          ))}
        </HScroll>

        <SectionHeader title="같이 가는 사람" />
        <Card className="g-invite" aria-label="초대">
          <AvatarStack names={['나', '지수', '민호']} extra />
          <p>
            <strong>링크 하나로 불러요</strong>앱 설치 없이 열려요
          </p>
          <Button variant="soft" size="sm" onClick={copy}>
            링크 복사
          </Button>
        </Card>
      </main>
      <BottomBar>
        <Button size="lg" block>
          21:30까지 코스 짜기
        </Button>
      </BottomBar>
    </>
  );
}

const PIN_POS: Record<string, [number, number]> = {
  walk: [72, 42],
  clay: [28, 44],
  market: [76, 68],
  arcade: [18, 70],
  book: [52, 84],
};

function MapStub({ children }: { children: React.ReactNode }) {
  return (
    <div className="g-map">
      <svg className="g-map__svg" viewBox="0 0 420 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="420" height="380" className="g-map__bg" />
        {Array.from({ length: 36 }, (_, k) => {
          const x = k % 6;
          const y = Math.floor(k / 6);
          if ((x === 3 && y === 1) || (x === 4 && y === 1) || (x === 3 && y === 2)) return null;
          return (
            <rect
              key={`b${x}-${y}`}
              x={x * 70 + 8 + (y % 2) * 14}
              y={y * 62 + 6}
              width="52"
              height="44"
              rx="6"
              className="g-map__block"
            />
          );
        })}
        <path d="M218 64h126v112h-60v-48h-66Z" className="g-map__park" />
        <path d="M-10 318c90-26 160 22 250-4s140-30 190-14v90H-10Z" className="g-map__water" />
        <path d="M-10 118 430 96M-10 238 430 216M120 -10 104 390M290 -10 312 390" className="g-map__main" />
        <path d="M-10 54h440M-10 176h440M190 -10v400M40 -10v400M370 -10v400" className="g-map__road" />
      </svg>
      <span className="g-map__label">지도 자리표시(실제 지도 아님)</span>
      {children}
    </div>
  );
}

function Explore() {
  const [added, setAdded] = useState<Set<string>>(new Set(['walk', 'clay']));
  const [filter, setFilter] = useState('전체');
  const [sel, setSel] = useState('clay');
  const toggle = (id: string) =>
    setAdded((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  return (
    <>
      <main>
        <MapStub>
          <div className="g-map__top">
            <IconButton icon="back" label="뒤로" variant="surface" onClick={() => go('home')} />
            <Button variant="surface" icon="pin" className="g-map__search">
              {outing.start} · 15분 안
            </Button>
          </div>
          <span className="g-map__me" style={{ left: '44%', top: '60%' }} aria-hidden="true" />
          {places.map((p) => {
            const [x, y] = PIN_POS[p.id] ?? [50, 50];
            if (!p.travel) return null;
            return (
              <span key={p.id} className="g-map__pin" style={{ left: `${x}%`, top: `${y}%` }}>
                <MapPin place={{ ...p, travel: p.travel }} selected={sel === p.id} onSelect={() => setSel(p.id)} />
              </span>
            );
          })}
        </MapStub>
        <PanelSheet labelledBy="eh">
          <FixtureNotice />
          <div className="g-sheethead">
            <h1 id="eh">
              갈 수 있는 곳 <Highlight>{places.length}</Highlight>
            </h1>
            <Button variant="ghost" size="sm">
              가까운 순
            </Button>
          </div>
          <ChipGroup label="종류">
            {['전체', '산책', '체험', '카페', '놀거리', '행사'].map((l) => (
              <Chip key={l} selected={filter === l} onSelectedChange={() => setFilter(l)}>
                {l}
              </Chip>
            ))}
          </ChipGroup>
          {places.map((p) => (
            <PlaceRow key={p.id} place={p} added={added.has(p.id)} onToggle={() => toggle(p.id)} headingLevel={2} />
          ))}
          <SourceNote>
            공공데이터·상가정보 기준(10~11월). 실시간 정보가 아니에요. 가기 전에 한 번 더 확인해 주세요.
          </SourceNote>
        </PanelSheet>
      </main>
      <BottomBar>
        <Button size="lg" block count={added.size} disabled={added.size === 0}>
          담은 곳으로 코스 만들기
        </Button>
      </BottomBar>
    </>
  );
}

function Group() {
  const submitted = participants.filter((p) => p.state === 'done').length;
  return (
    <>
      <TopBar onBack={() => go('home')} title={outing.title} />
      <main className="g-main">
        <FixtureNotice />
        <PageTitle sub="2명은 아직 고르는 중이에요. 지금 만들어도 다 모이면 다시 계산할 수 있어요.">
          {participants.length}명 중 <Highlight>{submitted}명</Highlight>이{'\n'}골랐어요
        </PageTitle>
        <div className="g-gap">
          <ProgressSegments total={participants.length} done={submitted} />
        </div>
        <Card aria-label="참여자 목록">
          <ParticipantList
            participants={participants}
            renderAction={(p) =>
              p.state === 'invited' ? (
                <Button variant="soft" size="sm">
                  다시 보내기
                </Button>
              ) : null
            }
          />
        </Card>
        <Card aria-labelledby="pf" className="g-stack">
          <h2 id="pf">지금까지 모인 취향</h2>
          <p className="g-sub">제출한 {submitted}명 기준 · 복수 선택</p>
          <PreferenceBars items={liked} base={submitted} />
          <AvoidNote {...avoided} />
          <Notice tone="info" icon="lock">
            누가 무엇을 골랐는지는 보이지 않아요. 모인 숫자만 보여요.
          </Notice>
        </Card>
        <Card aria-labelledby="iv" className="g-stack">
          <h2 id="iv">아직 안 온 사람 부르기</h2>
          <InviteLink url="now.example/j/••••" expiresLabel="23시간" onCopy={copy} onShowQr={() => {}} />
        </Card>
      </main>
      <BottomBar>
        <Button size="lg" block>
          모인 취향으로 코스 만들기
        </Button>
      </BottomBar>
    </>
  );
}

function Active() {
  const [open, setOpen] = useState(q.get('sheet') === '1');
  const [choice, setChoice] = useState<'keep' | 'change' | null>(q.get('sheet') === '1' ? 'change' : null);
  return (
    <>
      <TopBar trailing={<span className="g-clock">지금 17:05</span>} />
      <main className="g-main">
        <h1 className="now-sr">진행 중인 코스</h1>
        <LiveBadge>진행 중 · 코스 A</LiveBadge>
        <FixtureNotice />
        <Card aria-label="지금 하는 일">
          <div className="g-now">
            <CategoryTile category="craft" size={88} artSize={70} />
            <div>
              <p className="g-sub">지금 하는 중</p>
              <h2 className="g-now__name">도자기 원데이 공방</h2>
              <p className="g-sub">15:55–17:25 예정</p>
            </div>
          </div>
          <div className="g-gap">
            <Notice tone="warn" icon="clock">
              25분 늦게 끝날 것 같아요
            </Notice>
          </div>
          <Button variant="secondary" block onClick={() => setOpen(true)}>
            남은 코스 다시 맞추기
          </Button>
        </Card>
        <Card aria-label="코스 시간표">
          <Schedule steps={schedule} />
        </Card>
      </main>
      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        eyebrow={
          <Notice tone="warn" compact>
            공방이 25분 늦게 끝날 것 같아요
          </Notice>
        }
        title={'남은 코스,\n어떻게 할까요?'}
        description="지금 계획: 20:30 끝 · 21:30까지 여유 45분"
        footer={
          <>
            <Notice tone="info" icon="lock" compact>
              방장이 확정하기 전에는 코스가 바뀌지 않아요
            </Notice>
            <div className="now-bottombar__row g-gap">
              <Button variant="secondary" size="lg" onClick={() => setOpen(false)}>
                닫기
              </Button>
              <Button size="lg" disabled={choice === null}>
                {choice === null ? '하나를 골라 주세요' : '이걸로 바꾸기'}
              </Button>
            </div>
          </>
        }
      >
        <ChoiceGroup
          label="남은 코스 선택"
          value={choice}
          onChange={setChoice}
          options={[
            {
              value: 'keep',
              label: '그대로 진행',
              content: (
                <>
                  <StatGrid
                    items={[
                      { label: '끝나는 시각', value: '20:55' },
                      { label: '21:30까지', value: '20분', tone: 'warn' },
                      { label: '1인 비용', value: '25,000원', sub: '+ 미확인 1곳' },
                    ]}
                  />
                  <p>21:30까지 여유가 20분뿐이에요</p>
                </>
              ),
            },
            {
              value: 'change',
              label: '서점 카페 빼기',
              content: (
                <StatGrid
                  items={[
                    { label: '끝나는 시각', value: '19:30' },
                    { label: '21:30까지', value: '1시간 45분', tone: 'ok' },
                    { label: '1인 비용', value: '25,000원', sub: '미확인 없음' },
                  ]}
                />
              ),
            },
          ]}
        />
      </BottomSheet>
    </>
  );
}

function States() {
  return (
    <>
      <TopBar onBack={() => go('home')} title="상태 모음" titleAs="h1" />
      <main className="g-main g-stack">
        <FixtureNotice>상태 화면 예시예요. 실제 데이터가 아니에요.</FixtureNotice>
        <Card aria-labelledby="st-loading">
          <h2 id="st-loading">불러오는 중</h2>
          <Skeleton rows={2} label="갈 수 있는 곳 불러오는 중…" />
        </Card>
        <Card aria-label="빈 결과">
          <StateView
            kind="empty"
            action={
              <Button variant="secondary" size="sm">
                조건 넓히기
              </Button>
            }
          />
        </Card>
        <Card aria-label="오류">
          <StateView
            kind="error"
            action={
              <Button size="sm" icon="refresh">
                다시 시도
              </Button>
            }
          />
        </Card>
        <Card aria-label="위치 권한 없음">
          <StateView
            kind="permission"
            action={
              <Button variant="soft" size="sm">
                출발 장소 고르기
              </Button>
            }
          />
        </Card>
        <Card aria-label="만료">
          <StateView kind="expired" />
        </Card>
        <Card aria-labelledby="st-banner" className="g-stack">
          <h2 id="st-banner">진행 중 배너</h2>
          <StateView kind="offline" compact />
          <StateView
            kind="reconnecting"
            compact
            action={
              <Button variant="ghost" size="sm">
                새로고침
              </Button>
            }
          />
        </Card>
        <Card aria-labelledby="st-btn" className="g-stack">
          <h2 id="st-btn">버튼 상태</h2>
          <Button block>기본</Button>
          <Button block loading>
            코스 계산 중
          </Button>
          <Button block disabled>
            하나를 골라 주세요
          </Button>
        </Card>
      </main>
    </>
  );
}

function Components() {
  const [c, setC] = useState(true);
  const [choice, setChoice] = useState<'a' | 'b' | null>('b');
  const setTheme = (t: 'light' | 'dark') => {
    const n = new URLSearchParams(location.search);
    n.set('theme', t);
    location.search = n.toString();
  };
  return (
    <>
      <TopBar
        title="컴포넌트"
        titleAs="h1"
        onBack={() => go('home')}
        trailing={
          <IconButton
            icon={document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon'}
            label="테마 바꾸기"
            onClick={() => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')}
          />
        }
      />
      <main className="g-main g-stack">
        <Card aria-labelledby="c-btn" className="g-stack">
          <h2 id="c-btn">버튼</h2>
          <div className="g-row">
            <Button>주요</Button>
            <Button variant="secondary">보조</Button>
            <Button variant="soft">연한</Button>
            <Button variant="surface" icon="pin">
              표면
            </Button>
            <Button variant="ghost">글자</Button>
            <IconButton icon="qr" label="QR" variant="outline" />
          </div>
        </Card>
        <Card aria-labelledby="c-chip" className="g-stack">
          <h2 id="c-chip">칩 · 태그</h2>
          <ChipGroup label="예시 칩">
            <Chip selected={c} onSelectedChange={setC}>
              체험
            </Chip>
            <Chip selected={!c} onSelectedChange={(v) => setC(!v)}>
              카페
            </Chip>
          </ChipGroup>
          <div className="g-row">
            <Tag icon="users">4명</Tag>
            <Tag>1인 30,000원</Tag>
          </div>
        </Card>
        <Card aria-labelledby="c-st" className="g-stack">
          <h2 id="c-st">상태 표시</h2>
          <StatusLine tone="ok">영업 중 · 20:00 종료</StatusLine>
          <StatusLine tone="event">오늘 18:00–22:00</StatusLine>
          <StatusLine tone="closed">오늘 휴무</StatusLine>
          <StatusLine tone="unknown">운영시간 미확인</StatusLine>
          <Notice tone="warn">예약 필요 여부 확인 필요</Notice>
          <Notice tone="live">진행 중 변경 1건</Notice>
          <LiveBadge>진행 중 · 코스 A</LiveBadge>
        </Card>
        <Card aria-labelledby="c-art" className="g-stack">
          <h2 id="c-art">카테고리 일러스트</h2>
          <div className="g-row">
            {(['walk', 'craft', 'cafe', 'play', 'event', 'karaoke', 'all'] as const).map((k) => (
              <span key={k} className="g-art">
                <CategoryTile category={k} size={64} />
                {CATEGORY_LABEL[k]}
              </span>
            ))}
          </div>
          <CategoryArt category="walk" size={40} label="산책 일러스트" />
        </Card>
        <Card aria-labelledby="c-choice" className="g-stack">
          <h2 id="c-choice">선택 카드 (좌우 배치)</h2>
          <ChoiceGroup
            label="좌우 비교 예시"
            layout="columns"
            value={choice}
            onChange={setChoice}
            options={[
              { value: 'a', label: '그대로', content: <StatGrid items={[{ label: '끝', value: '20:55' }]} /> },
              {
                value: 'b',
                label: '빼기',
                content: <StatGrid items={[{ label: '끝', value: '19:30', tone: 'ok' }]} />,
              },
            ]}
          />
        </Card>
      </main>
    </>
  );
}

const VIEWS: Record<string, () => React.JSX.Element> = {
  home: Home,
  explore: Explore,
  group: Group,
  active: Active,
  states: States,
  components: Components,
};
const View = VIEWS[view] ?? Home;
const titles: Record<string, string> = {
  home: '홈',
  explore: '탐색',
  group: '같이 고르기',
  active: '진행',
  states: '상태',
  components: '컴포넌트',
};
document.title = `NOW UI 갤러리 · ${titles[view] ?? '홈'}`;

const root = document.getElementById('root');
if (root)
  createRoot(root).render(
    <StrictMode>
      <View />
    </StrictMode>,
  );
