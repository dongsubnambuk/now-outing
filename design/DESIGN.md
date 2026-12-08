# NOW 디자인 시스템

상태: **승인됨 (2026-12-04).** 라이트는 시안 C, 다크는 시안 D 스타일, 서체는 Pretendard다. D2 디자인 시스템(`packages/ui`)을 만들고 갤러리로 검증했다. production 화면(라우터·데이터 연결)은 아직 없다.

## 승인 기록

| 항목 | 내용 |
|---|---|
| 승인자 | 사용자 |
| 날짜 | 2026-12-04 |
| 원문 | "C로 가고 다크모드는 D 스타일로, Pretendard 써줘" |
| 라이트 | 시안 C '데일리 카드'. 구조(홈·탐색·공동 선택·재계산 화면 구성)는 C를 따른다 |
| 다크 | 시안 D의 색과 표면. 근검정 바탕, 라임 주요 행동, 분홍 지금·행사, 주황 경고, 주황→분홍 그라데이션 히어로. D의 구조(2열 타일, 좌우 비교)는 가져오지 않았다. 다크도 C 구조를 쓴다 |
| 서체 | Pretendard Variable 1.3.9 (OFL-1.1). npm 패키지를 번들해 셀프 호스팅한다. CDN을 쓰지 않는다 |
| 다크 모드 | MVP에 포함. 기본은 시스템 설정을 따르고 `data-theme`로 강제할 수 있다 |

## D2 디자인 시스템 (`packages/ui`)

- 위치: `packages/ui` (`@now/ui`). React 19 컴포넌트 + CSS 변수. 프레임워크 라우터·데이터 계층과 독립이다(ADR-020)
- 사용: 앱 진입점에서 `import '@now/ui/styles.css'` 한 번, 컴포넌트는 `import { Button } from '@now/ui'`
- 갤러리: `pnpm --filter @now/ui gallery` → `http://127.0.0.1:4175/?view=home|explore|group|active|states|components&theme=light|dark`. 내용은 fixture다
- 검증: `design/reviews/D2-design-system/README.md`

### 토큰

원본은 `packages/ui/src/tokens.ts` 하나다. `node packages/ui/scripts/gen-tokens.ts`로 `src/styles/tokens.css`를 만든다. 둘이 다르면 단위 테스트가 실패한다. CSS 변수 이름은 `--now-<토큰>`이다.

테마 적용 순서:
1. `:root`: 라이트
2. `:root[data-theme="dark"]`: 다크 강제
3. `@media (prefers-color-scheme: dark)`의 `:root:not([data-theme="light"])`: 시스템 다크

색 토큰(테마별, 이름은 같다):

| 토큰 | 라이트(C) | 다크(D) | 용도 |
|---|---|---|---|
| `color-bg` / `surface` / `surface-sunk` | #F2F4F6 / #FFFFFF / #F7F8FA | #0E0F12 / #17181C / #202228 | 바탕, 카드, 카드 안 칸 |
| `color-text` / `-secondary` / `-tertiary` | #191F28 / #4E5968 / #6B7684 | #F5F6F8 / #B0B8C1 / #8A919C | 본문, 보조, 3차(카드 위에서만) |
| `color-primary` / `on-primary` | #DB3B0E / #FFFFFF | #CCFF4D / #0E0F12 | 주요 CTA |
| `color-primary-text` | #C2340C | #CCFF4D | 강조 글자 |
| `color-selected` / `on-selected` | #191F28 / #FFFFFF | #F5F6F8 / #0E0F12 | 선택 칩·핀 |
| `color-ok` / `warn` / `event` / `live` | #00754F / #B8530A / #1F5FE0 / #C2340C | #CCFF4D / #FF8A3D / #FF5FA2 / #FF5FA2 | 영업 중, 경고, 행사, 진행 중 |
| `color-fixture` (+soft) | #6B4E00 on #FFF8E1 | #B0B8C1, 배경 없음(점선 테두리) | 예시 데이터 표시 |
| `color-focus` | #1F6BFF | #CCFF4D | 포커스 링 |
| `hero-bg` / `hero-text` | 흰 카드 / 본문색 | 140° #FF9A3D→#FF6B6B→#FF5FA2 / #1A0B08 | 시간 히어로 |
| `tile-*` | 카테고리별 연한 색 | 카테고리별 어두운 색 | 카테고리 오브젝트 배경 |
| `avatar-1~4` | #D23C14 / #15784F / #2F62D6 / #7F5F30 | 같음 | 참여자 아바타(흰 글자) |

정확한 값은 `tokens.ts`를 본다. 대비는 단위 테스트가 확인한다: 글자/배경 14쌍 × 2테마 4.5:1 이상, 라이트 연한 배경 5쌍, 다크 히어로 그라데이션 3지점, 아바타 4색 × 2테마.

공통 토큰:

| 묶음 | 값 |
|---|---|
| 서체 | `font-sans`: 'Pretendard Variable', Pretendard, 시스템 한글 폰트 순 |
| 글자 | `text-display`, `title1~3`, `heading`, `body`, `body-strong`, `label`, `caption` (font 단축 속성) |
| 간격 | `space-1~10`(4px 단위), `gutter` 16px |
| 모서리 | sm 8, md 12, control 16, tile 20, card 24, sheet 28, pill |
| 크기 | `touch-min` 44, `control-md` 48, `control-lg` 56, `content-max` 480 |
| 모션 | `ease-out` cubic-bezier(0.23,1,0.32,1), `ease-drawer` cubic-bezier(0.32,0.72,0,1), 누름 160ms·scale 0.97, 색 150ms, 시트 열림 320ms·닫힘 240ms |

### 모션 규칙 (Emil 스킬 적용)

- 누를 수 있는 요소는 `:active`에서 scale 0.97, 160ms ease-out
- hover는 `(hover: hover) and (pointer: fine)`에서만 쓴다. 터치에서 hover가 남지 않는다
- 바텀시트는 `@starting-style` + `transition`으로 아래에서 올라온다. 중간에 닫아도 자연스럽게 되돌아간다(keyframes 아님)
- 하루 여러 번 쓰는 키보드 동작(방향키 라디오, 칩 토글)에는 이동 모션을 넣지 않는다
- `prefers-reduced-motion: reduce`에서는 투명도만 바뀐다
- transform과 opacity만 애니메이션한다. `transition: all`은 쓰지 않는다

### 컴포넌트

| 컴포넌트 | 상태·접근성 |
|---|---|
| `Button` (primary/secondary/soft/ghost/surface, lg/md/sm) | disabled, loading(aria-busy + 스피너), 개수 배지. 최소 44×44 |
| `IconButton` | label 필수(aria-label) |
| `BottomBar` | 하단 고정 CTA, safe-area 반영 |
| `Chip` / `ChipGroup` / `Tag` | aria-pressed 토글, role=group. Tag는 읽기 전용 |
| `ChoiceGroup` / `StatGrid` | radiogroup, roving tabindex, 방향키 순환. 미선택(null) 허용 |
| `TimeHero` | 남은 시간·진행 막대. 끝 시각이 지나면 "끝나는 시각이 지났어요" |
| `BottomSheet` | 네이티브 `dialog.showModal()`. 포커스 가두기, 배경 inert, Esc, 딤 클릭, 열 때 제목 포커스, 닫을 때 원래 위치로 포커스 복귀 |
| `PlaceCard` / `PlaceRow` / `AddToggle` / `MapPin` / `CategoryGrid` | 영업 상태(ok/event/closed/unknown), 미확인 가격은 "가격 미확인", 이동 수단·초 단위 시간 |
| `ParticipantList` / `Avatar(Stack)` / `ProgressSegments` | 참여자 상태 문구, 초대 대기 점선 |
| `Schedule` / `PreferenceBars` / `AvoidNote` / `InviteLink` | aria-current="step", 집계만 표시, 복사 결과 role=status |
| `StateView` / `Skeleton` | empty, error, offline, permission, expired, reconnecting. 오류·오프라인은 role=alert |
| `Notice` / `FixtureNotice` / `SourceNote` / `LiveBadge` / `StatusLine` | 예시 데이터와 출처·기준일 표시 |
| `TopBar` / `SectionHeader` / `PageTitle` / `HScroll` / `Card` | 제목 h1 선택(`titleAs`), 가로 스크롤은 키보드로 스크롤 가능 |

형식 함수(`format.ts`): `formatKRW`(정수만), `formatPrice`(무료/미확인/약), `formatClock`(Asia/Seoul), `formatDuration`·`formatTravel`(초 입력). 확인되지 않은 값을 만들지 않도록 `Price`는 `unknown` 상태를 가진다.

shadcn 컴포넌트는 쓰지 않았다. 바텀시트는 vaul 대신 네이티브 dialog로 만들었다(ADR-020).

---

## T07 확장 (홈·탐색, 2026-12-08)

승인 방향(C 라이트·D 다크·Pretendard)은 그대로 두고 아래만 더했다. 검증 `design/reviews/T07/README.md`.

| 추가 | 내용 | 레퍼런스 |
|---|---|---|
| 카테고리 아트 5종 | 음식점(그릇), 빵·디저트(도넛), 술집(맥주잔), 운동·레저(볼링), 공연·행사(티켓). 기존 아트와 같은 3D 질감 SVG. 사진은 쓰지 않는다(사용권 미확인) | R2-W1 카테고리 아이콘 격자 |
| 타일 색 5쌍 | food `#FFE8DE`/`#2F1E18`, dessert `#FCE7EF`/`#2D1B24`, pub `#E7EDF7`/`#1B212C`, sports `#E2F3EF`/`#162826`, show `#EEE8FB`/`#221D30`(라이트/다크). `tokens.ts`에서 생성 | — |
| `formatDistance` | '직선 350m', '직선 1.2km', '직선 13km'. 이동 시간 대신 쓴다 | — |
| 유료 가격 | `{kind:'paid'}` → '유료 · 금액 확인 필요'. 금액을 만들지 않는다 | — |
| 행 전체 누르기 | `PlaceCard`·`PlaceRow`에 `onOpen`. 이름 버튼을 늘려(`now-stretch`) 카드 전체를 누를 수 있게 하고 포커스 링은 카드 테두리에 | R2-W6 정보 행 |
| 4열 카테고리 격자 | `now-catgrid--4`, 링크(`a.now-catbtn`) 지원 | R2-W1, R-H3 |
| 앱 화면 규칙(`apps/web/src/styles/app.css`) | 목록은 흰 카드 안(`.rows`). 회색 바탕 위 설명 글자는 secondary 색. 넓은 화면에서는 480px 한 단으로 가운데. 하단 고정 버튼이 있으면 아래 여백을 버튼 높이만큼 | R2-W1 |

화면별 레퍼런스

| 화면 | 쓴 것 | 레퍼런스 |
|---|---|---|
| 홈 위치 없음 | 질문형 제목 "어디 근처에서 놀까요?", 위치 쓰는 이유를 먼저 설명한 뒤 버튼 | R2-W2, R-M1(위치 없음 상태를 숨기지 않음) |
| 홈 | 상단 오른쪽 지역 버튼, "뭐 하고 싶어요?" + 지역명 부제, 카테고리 격자, 가로 카드 줄 | R-H4(헤더에서 지역 바꾸기), R-H3(지역 우선 프레이밍), R2-W1 |
| 탐색 | "{지역} 근처 {종류}" 제목(해석한 조건을 문장으로), 종류·반경 칩, 흰 카드 목록 | R-M1, R-M2, R2-W6 |
| 지역 시트 | 바텀시트, 현재 위치 버튼, 시·군·구 검색, 시·도 칩 + 3열 격자 | R2-W3, R-H4 |
| 상세 시트 | 항목·값 표, 미확인 값은 경고 색 '확인 필요', 출처·기준일 | R2-W3, R-M1(영업 상태 표시를 미확인으로 대체) |

채택하지 않은 것: 지도·'이 지역 재검색'(R-M5, 지도 BLOCKED), 행 하단 행동 버튼 4분할(R-M2, 후보 담기는 T08 이후).

## T08 확장 (외출 만들기·대기방·초대 참여, 2026-12-08)

승인 방향과 갤러리 구조(Home의 TimeHero, Group의 참여자 카드·초대 카드)를 그대로 썼다. 새 시각 요소는 만들지 않았다. 검증 `design/reviews/T08/README.md`.

| 추가 | 내용 | 레퍼런스 |
|---|---|---|
| `ParticipantState` 'joined' | '들어왔어요'(보조 글자 색). 취향 고르기(T09) 전 대기방 상태 | 갤러리 Group |
| `ParticipantView.me` | 이름 옆 '나' 배지. 배지는 줄바꿈하지 않는다(320px에서 '방/장'으로 깨지던 것 수정) | — |
| `BottomBar` note | 자체 흰(다크: 표면색) 알약 바탕 + 카드 그림자. 아래로 스크롤된 카드 글자와 겹쳐도 읽힌다 | — |
| 입력칸(`.field`, `app.css`) | 위치 시트 검색칸과 같은 모양(48px, 16px 글자, 잘못된 값은 경고 색 테두리) | — |
| 조건 카드(`.form-card`) | 흰 카드 안 질문형 제목 + 칩 한 줄(넘치면 가로 스크롤) + 한 줄 설명 | R2-W2 질문형 제목 |

화면별

| 화면 | 쓴 것 |
|---|---|
| 외출 만들기 `/outing/new` | "언제까지 놀 수 있어요?" + 출발 지역 부제. 끝나는 시각(정각 칩 5개 + 직접), 시작(지금/나중에), 인원(혼자~6명), 이동, 끝내는 곳(라디오 카드), 1인 예산, 내 이름. 기본값이 채워져 있어 이름만 확인하고 한 번 누르면 된다. 하단: "외출방 만들기"/"혼자 시작하기" + 요약 알약 |
| 대기방 `/outing/$id` | TimeHero(남은 시간·조건 태그) → "4명 중 2명이 모였어요" → 참여자 카드 → (방장) 초대 카드 → 다음 단계(준비 중 안내) → 나가기/취소(확인 시트). 방장 하단: "초대 링크 보내기"(공유 시트, 없으면 복사) |
| 초대 참여 `/j/$token` | "○○님이 같이 놀자고 해요" + 시작·끝·인원 통계 + 내 이름 + "들어가기". 만료·정원·종료·진행·없는 링크·잘린 링크는 각각 다른 안내 |
| 홈 | 맨 위 "참여 중인 외출방" 흰 카드 목록. 하단은 "둘러보기"(보조) + "외출 만들기"(주) |

---

## (승인) D1-2 디자인 방향 비교 — C/D

A/B 반려 후 사용자가 지정한 레퍼런스 4곳(uibowl, wwit, notefolio, GDWEB)을 조사했다(REFERENCES.md R2). A/B는 정보 구조는 맞았지만 표면이 와이어프레임 수준이었다. 국내 상용 앱은 연회색 배경 + 흰 카드 + 큰 숫자 + 질감 있는 아이콘으로 위계를 만든다(R2-W1). C/D는 이 결론을 반영했다.

- 실행: `prototypes/d1-directions-v2/{c-daily,d-night}/index.html?s=home|explore|group|active`
- 렌더 스크린샷: `design/reviews/D1-2-directions/compare-C.png`, `compare-D.png`(390×844 @2x), 화면별 320/768 PNG
- 자동 점검: `design/reviews/D1-2-directions/README.md` (넘침 0, 44px 미만 0, axe 0, Impeccable 0)
- 콘텐츠: A/B와 같은 fixture. 장소·영업 정보는 예시다.

### 공통 (C/D 모두)

| 결정 | 근거 |
|---|---|
| 장소 썸네일 = 직접 그린 3D 느낌 카테고리 오브젝트(나무, 도자기, 커피잔, 조이스틱, 천막, 마이크) + 카테고리 색 타일 | R2-W1 배민·쿠팡·카카오T 3D 아이콘. 실제 사진은 사용권 확인 전이라 쓰지 않는다(docs/14) |
| 질문형 큰 제목("뭐 하고 싶어요?", "남은 코스, 어떻게 할까요?") | R2-W2, R2-G2 |
| 큰 숫자 히어로(남은 시간 또는 끝나는 시각, 제출 인원) | R2-W1 토스·캐시워크, R2-N2 |
| 하단 전폭 CTA 하나 | R2-W2, R2-W3 |
| 재계산은 딤 바텀시트 + 두 선택지 비교 + 방장 확정 | R2-W3, R-P4, docs/02 |
| A/B 공통 원칙 유지: 설치 유도 없음, 끝나는 시각 표시, 미확인 정보 노출, 출처·기준일, 취향은 집계만 | R-H*, R-M4, R-G3 |
| `word-break: keep-all`, tabular-nums, 44px 터치 | 한글 줄바꿈, WCAG 2.2 |

### 시안 C · 데일리 카드 (라이트)

토스·카카오T 계열의 생활 앱 문법. 낮 외출과 처음 쓰는 사람에게 익숙하다.

- **서명 요소**: 히어로 카드의 "7시간 10분 / 남았어요"(42px)와 지금→끝 진행 막대. 3×2 카테고리 오브젝트 격자.
- **구조**: 홈은 히어로 → 카테고리 → 가로 장소 카드 → 초대. 탐색은 지도 위 흰 시트 + 행 목록(행 끝 원형 담기 버튼, R2-N1). 재계산은 세로 라디오 카드 2장.
- **색**: 연회색 바탕, 흰 카드. 브랜드 "토마토"는 CTA와 강조에만 쓴다.

| 토큰 | 값 | 대비 |
|---|---|---|
| bg / surface / sunk | #F2F4F6 / #FFFFFF / #F7F8FA | |
| ink / ink2 / ink3 | #191F28 / #4E5968 / #6B7684 | 흰 배경 16.8 / 7.3 / 4.62 (ink3는 흰 배경에서만) |
| tomato / tomato-ink / tomato-deep | #FF5A36(장식) / #DB3B0E(CTA, 흰 글자 4.52) / #C2340C(연한 배경 위 글자) | |
| ok / warn / event | #00754F on #E8F7F0 (5.19) / #B8530A on #FFF4E8 (4.52) / #1F6BFF | |
| radius | 카드 24, 컨트롤 16, 시트 28 | |

- 장점: 국내 사용자에게 가장 익숙하다. 정보가 많아도 정돈되어 보인다. 링크로 들어온 참여자도 바로 이해한다.
- 위험: 국내 금융·생활 앱과 인상이 비슷해 브랜드 개성이 약할 수 있다. 개성은 오브젝트 일러스트와 토마토 색에 기댄다.

### 시안 D · 나이트 팝 (다크)

POP!KON·CLOG 계열의 다크 + 네온. 저녁·야간 외출 맥락에 맞춘다.

- **서명 요소**: 주황→분홍 그라데이션 히어로의 "21:30"(76px)과 원형 화살표 버튼(R2-N1). 끝나는 시각 원형 선택 줄. 공동 선택의 거대한 "2/4"(R2-N2).
- **구조**: 홈은 히어로 → 시각 원형 선택 → 조건 3열 통계 → 2열 장소 타일. 탐색은 목록 우선 2열 타일 + 지도 미리보기(목록/지도 전환). 재계산은 두 안을 **좌우 열로 나란히** 비교한다.
- **색**: 거의 검정 바탕. 라임은 확정·주요 행동, 분홍은 지금·행사, 주황은 경고.

| 토큰 | 값 | 대비 |
|---|---|---|
| bg / s1 / s2 / line | #0E0F12 / #17181C / #202228 / #2C2F36 | |
| ink / ink2 / ink3 | #F5F6F8 / #B0B8C1 / #8A919C | s1 위 — / 8.85 / 5.58 |
| lime (+ on-lime #0E0F12) | #CCFF4D | 16.4 |
| pink / orange | #FF5FA2 / #FF8A3D | s1 위 6.26 / 7.56 |
| hero | 140° #FF9A3D → #FF6B6B → #FF5FA2, 글자 #1A0B08 | |
| radius | 카드 28, 타일 24, CTA pill, 시트 32 | |

- 장점: 인상이 강하고 국내 생활 앱과 확실히 다르다. 야간·실외 화면 밝기 부담이 적다. 큰 숫자가 시간 제약을 강하게 보여 준다.
- 위험: 낮 시간·밝은 실외에서는 가독성이 C보다 떨어질 수 있다. 라이트 모드를 따로 만들어야 한다(작업량 증가). 네온 라임은 콘셉트 작업 문법이라 출시 앱 근거가 약하다(R2-N은 콘셉트 작업).

### 승인 요청 항목 (당시)

1. 방향: C / D / 혼합(예: C 구조 + D의 시각 원형 선택·좌우 비교, 또는 C 라이트 + D를 다크 모드로).
2. 서체: OS 기본 스택 유지 또는 Pretendard(OFL-1.1) 셀프 호스팅.
3. 다크 모드 MVP 포함 여부(D 선택 시 사실상 포함).

결과: **승인 (2026-12-04, 사용자)**. C 라이트 + D 스타일 다크 + Pretendard. 위 '승인 기록' 참고

---

## (반려) D1 디자인 방향 비교 — A/B

2026-12-04 사용자 반려. 기록 보존용으로 남긴다. 반려 원인 분석은 REFERENCES.md R2 결론 참고.

두 시안은 같은 fixture(`prototypes/d1-directions/shared/fixture.js`, 예시 데이터)로 홈, 탐색, 공동 선택, 진행·재계산 4개 화면을 렌더링했다. 격리 프로토타입이며 production 코드가 아니다.

- 실행: `prototypes/d1-directions/{a-timetable,b-onething}/index.html?s=home|explore|group|active`
- 실제 렌더 스크린샷: `design/reviews/D1-directions/compare-A.png`, `compare-B.png`(390×844 @2x), 화면별 PNG, 320px PNG
- 자동 점검 결과: `design/reviews/D1-directions/README.md`

### 공통 (두 시안 모두 레퍼런스 근거로 적용)

| 결정 | 근거 |
|---|---|
| 앱 설치·로그인 유도 모달 없음 | R-H1, R-H4, R-M1, R-M3에서 첫 화면이 막히는 문제 관찰 |
| 위치 권한이 없으면 "직접 고름"을 정상 상태로 표시 | R-M1 "위치데이터 없음", R-M2 |
| 모든 장소 행에 "영업 중 · 20:00 종료"처럼 끝나는 시각 표시. 미확인은 회색 + 경고 아이콘 | R-M4, UR04, UR17 |
| 가격 미확인을 숨기지 않고 합계에도 "+ 미확인 1곳"으로 남김 | CLAUDE.md "확인되지 않은 가격 생성 금지" |
| 정보 출처와 기준일 한 줄(예: 공공데이터 · 11월 기준) | UR17 |
| 취향은 집계만 공개, 기피는 별도 표시하고 코스에서 제외 | R-G3 숨김 투표, docs/02 |
| 링크 + QR 동시 제공, 참여자별 상태(선택 완료/고르는 중/미열람) | R-G6, R-G1 |
| 진행 중 변경은 자동 반영하지 않음. 두 안의 끝나는 시각, 21:30까지 여유, 1인 비용을 비교하고 방장이 확정 | R-P4, R-P2와 반대 결정, docs/02 |
| 지도 핀에 장소명 대신 이동 시간(분) | R-M3, R-C1 |
| 서체: OS 기본 한글 서체 스택(Apple SD Gothic Neo → Noto Sans KR). 숫자는 tabular-nums | 폰트 다운로드 금지(docs/14). Pretendard 도입은 별도 승인 항목 |
| 아이콘: 직접 그린 24px stroke 1.75 SVG. 이모지 사용 안 함 | Impeccable craft-floor |

### 시안 A · 시간표

외출을 시간표로 다룬다. 남은 시간과 끝나는 시각이 화면 구조의 축이다.

- **서명 요소**: 홈의 시간 띠(지금 → 21:30 눈금)와 진행 화면의 세로 시간 레일. 왼쪽에 시각, 오른쪽에 활동이 오고 빨간 "지금" 선이 지나간다. 근거: R-P1 Arrive/Leave, R-C1 구간 막대, 교통 시간표.
- **구조**: 조건 입력을 "출발 보드" 한 장에 모아 한 화면에서 끝낸다. 목록은 왼쪽 열에 이동 시간(큰 숫자), 행 하단에 담기·길찾기 액션을 둔다(R-M2).
- **색**: 밝은 중성 배경, 검정 잉크 버튼. 색은 상태에만 쓴다(초록=확정·영업 중, 갈색=지연·경고, 파랑=행사·경로, 빨강=지금).

| 토큰 | 값 | 대비 |
|---|---|---|
| bg / surface | #f3f4f1 / #ffffff | ink 16.1:1 |
| ink / ink-2 / ink-3 | #15181b / #4b5259 / #6a7178 | 흰 배경 17.8 / 7.9 / 4.95 |
| go / warn / now / route | #0a7148 / #8f4b00 / #c8231b / #2852b8 | 흰 배경 6.0 / 6.6 / 5.7 / 7.0 |
| radius | 행 10px, 시트 16px, 칩 pill | |

- 장점: 정보 밀도가 높아 한 화면에서 판단할 수 있다. 시간 제약(UR04)이 가장 잘 드러난다. 데스크톱 2단 확장이 쉽다.
- 위험: 처음 쓰는 사람에게는 표처럼 딱딱하게 느껴질 수 있다. 브랜드 개성은 시간 띠 하나에 의존한다.

### 시안 B · 한 번에 하나

화면마다 질문 하나, 엄지 영역의 큰 버튼 하나로 진행한다. 솔잎색 상단 블록과 햇살색 강조로 야외 산책의 분위기를 낸다.

- **서명 요소**: 상단 솔잎 블록의 큰 질문("오늘 21:30까지 뭐 하고 놀까요?", 시각은 탭해서 바꿀 수 있는 토큰). 참여자 얼굴 스택(점선=미열람).
- **구조**: 조건을 4단계 질문으로 나누고, 답한 항목은 칩으로 쌓는다(R-G5 3단계 흐름). 탐색은 지도 전면 + 옆으로 넘기는 큰 카드(R-M3)로 하고, 목록 버튼으로 대체 경로를 둔다. 진행 화면은 "지금 하는 중" 카드 하나가 중심이고, 재계산은 라디오 카드 2장 중 하나를 고르는 방식이다.
- **색**: 솔잎 #143f35를 넓은 면에 쓰고, 햇살 #f2c54a는 선택·지금·주요 행동에만 쓴다.

| 토큰 | 값 | 대비 |
|---|---|---|
| pine / pine-2 / mint | #143f35 / #1f5547 / #e4f0e8 | 흰 글자 11.7:1, mint 위 pine 10.0 |
| sun | #f2c54a | pine 위 7.2, sun 위 ink 10.2 |
| ink / ink-2 / ink-3 | #182019 / #4a554e / #66716a | 흰 배경 — / 7.8 / 5.1 |
| warn | #934500 on #fdf0e0 | 6.05 |
| radius | 카드 20px, 컨트롤 14px, 하단 시트 28px | |

- 장점: 처음 쓰는 사람도 따라가기 쉽고 한 손 조작에 강하다. 브랜드 인상이 뚜렷하다. 링크로 들어온 참여자(앱 미설치)에게 친절하다.
- 위험: 단계가 늘어 조건 입력 탭 수가 많아진다("1~2번 조작" 원칙과 충돌 가능). 넓은 색면은 실내·야간에 무거울 수 있다. 정보 비교(코스 3개)에는 A보다 약하다.

### (당시) 승인 요청 항목

1. 방향 선택: A / B / 혼합(예: A의 시간 레일과 비교표 + B의 공동 선택 화면과 색).
2. 서체: OS 기본 스택 유지 또는 Pretendard(OFL-1.1) 셀프 호스팅 도입.
3. 다크 모드: MVP 포함 여부(야간 외출 맥락).

결과: **반려 (2026-12-04, 사용자 "디자인 다 별로")**

## UI UX Pro Max 활용 기록

- `search.py "mobile group outing planner map consumer" --design-system`: Aurora UI, 스크롤 스토리텔링, Roboto, 오렌지/틸을 제안했다. **불채택**. 랜딩 페이지 지향이고 AI 기본값 패턴(그라데이션)이다.
- `--domain ux`: 채택한 규칙은 `inputmode`, `overscroll-behavior: contain`, 터치 간격 8px 이상, 비동기 상태는 `role=status` + `aria-atomic`, 다단계 진행 표시(B의 "질문 3 / 4").
- `--domain color "outdoor navigation transit high contrast"`: slate/blue 계열 범용 팔레트. **불채택**. 고대비 원칙만 반영했다.

## D2에서 확정할 것 → 완료

위 'D2 디자인 시스템'에 반영했다. 시안의 하드코딩 날짜·숫자는 `format.ts`(Intl)로 바꿨다. 지역 선택·조건 보드 컴포넌트는 production 화면 단계에서 만든다(아직 없음).
