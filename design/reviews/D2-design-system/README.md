# D2 디자인 시스템 검증 (packages/ui 갤러리)

기준일 2026-12-04. 승인 방향은 라이트 C '데일리 카드', 다크 D '나이트 팝', 서체 Pretendard다(DESIGN.md).

## 대상과 환경

- 대상: `packages/ui` 갤러리 6화면(home, explore, group, active, states, components) × 라이트/다크
- 화면 내용은 **fixture**다. 장소·영업·가격·이동 시간은 예시이고 실제 정보가 아니다. 지도는 SVG 자리표시이고 지도 SDK가 아니다
- 브라우저: Playwright 사전 설치 Chromium 158.0.8127.36, headless. locale ko-KR, timezone Asia/Seoul
- 뷰포트: 320×640, 360×800, 390×844@2x, 768×1024, 1440×900. 768 미만은 isMobile·hasTouch를 켰다
- 실제 기기(iOS Safari, Android Chrome)는 **검증하지 않았다**

## 실행 명령

```bash
pnpm install --frozen-lockfile
```

```bash
pnpm -r typecheck && pnpm lint && pnpm -r test
```

```bash
pnpm --filter @now/ui build
```

```bash
node packages/ui/gallery/qa.cjs design/reviews/D2-design-system
```

```bash
.claude/skills/impeccable/scripts/impeccable detect --json packages/ui/src packages/ui/gallery
```

URL 검사는 `dist-gallery`를 로컬 정적 서버로 띄운 뒤 `impeccable detect --json --viewport 390x844 "http://127.0.0.1:<port>/?view=<v>&theme=<t>"`를 12번 실행했다.

## 결과

| 검사 | 결과 | 근거 |
|---|---|---|
| 타입체크 (`tsc` 7.0.2 strict) | 통과 | 명령 출력 |
| Biome 2.6.8 lint+format | 오류 0, 경고 0, info 1(설정 필드 `recommended` 사용 중단 예고) | 명령 출력 |
| Vitest 단위 테스트 | 54/54 통과 | 형식 함수, 토큰 drift·대비, 컴포넌트 상호작용·jsdom axe |
| 갤러리 빌드 (Vite 8.3.8) | 성공. CSS 82.1kB(gzip 22.2kB), JS 262.0kB(gzip 81.6kB), Pretendard woff2 subset 번들 | 명령 출력 |
| 렌더 60건(6화면×2테마×5뷰포트) | 가로 넘침 0, 44px 미만 터치 대상 0, 콘솔 오류 0, Pretendard 로드 60/60 | `qa-report.json` |
| axe-core 4.14.0 (390, 12건, wcag2a/aa/21aa/22aa/best-practice) | 위반 0 | `qa-report.json` |
| 상호작용 19항목 × 2테마 | 38/38 통과 | `qa-report.json` `interactions` |
| Impeccable detect (파일, 정규식) | 0건 | `impeccable-detect.json` |
| Impeccable detect (URL 12건, 렌더된 DOM) | advisory 2건(갤러리 '상태 모음' 화면 flat-type-hierarchy, 라이트·다크). 수용 | `impeccable-detect-url.json` |
| Web Design Guidelines (규칙 스냅샷 434b7f91) | 수정 2종(로딩 문구 `…` 3곳, 워드마크 `translate="no"`), 예외 기록 4건 | 아래 |

### 상호작용 항목 (라이트·다크 각각)

1. 재계산 시트가 이름 있는 dialog로 열린다.
2. 열린 뒤 포커스가 시트 제목(h2)에 있다.
3. 제목에 포커스 링이 없다.
4. 선택 전에는 확정 버튼이 비활성이다.
5. 방향키로 라디오 선택이 이동한다.
6. 선택 후에는 확정 버튼이 활성이다.
7. Tab 8번을 눌러도 시트 밖으로 나가지 않는다.
8. Esc로 닫힌다.
9. 닫힌 뒤 여는 버튼으로 포커스가 돌아온다.
10. 딤 클릭으로 닫힌다.
11. 담기 토글에 aria-pressed가 반영된다.
12. CTA 숫자가 2에서 3으로 바뀐다.
13. 필터 칩이 선택된다.
14. 지도 핀이 선택된다.
15. 홈 카테고리가 선택된다.
16. 탐색으로 갔다가 브라우저 뒤로가기로 홈에 돌아온다.
17. 클립보드 권한을 허용하면 복사 성공 안내가 나오고 실제 클립보드에 링크가 들어간다.
18. 클립보드 쓰기를 거부하면 직접 복사 안내가 나온다.
19. reduced-motion에서 시트에 transform이 없다.

## 수정 이력

| 발견 | 원인 | 수정 |
|---|---|---|
| states·components 화면 axe `page-has-heading-one` | TopBar 제목이 span | `TopBar`에 `titleAs="h1"` 옵션 추가 |
| ghost 버튼 "글자" 32×48 | `.now-btn`에 최소 폭 없음 | `min-width: var(--now-touch-min)` |
| 복사 안내 검사 실패 | 검사 스크립트가 비동기 결과를 기다리지 않음 | 권한 허용/거부 두 경우로 나누고 결과 문구를 기다림 |
| 시트를 열면 시트 전체에 파란(다크는 라임) 포커스 링 | Chromium이 스크롤 패널에 첫 포커스를 줌 | 열 때 제목(`tabIndex=-1`)에 포커스. 단위 테스트 추가 |
| `onKeyDown={undefined}`로 lint를 피하던 코드 | 편법 | 제거하고 사유를 적은 biome-ignore로 바꿈(Esc는 네이티브 dialog가 처리) |
| Impeccable URL: 아바타 흰 글자 3.9:1 | 아바타 색이 토큰 밖 하드코딩 | `avatar-1~4` 토큰 추가(최저 4.78:1), 대비 테스트 추가 |
| Impeccable URL: 초대 대기 아바타 4.3:1 | text-tertiary on sunk | text-secondary로 변경 |
| WDG: 로딩 문구 끝 `…` 없음 | — | "불러오는 중…", "다시 연결하는 중이에요…" |
| WDG: 워드마크 자동 번역 | — | `translate="no"` |
| QA 스크립트 lint 경고 5건 | — | Biome 수정 적용 |

## Web Design Guidelines 예외 기록

| 규칙 | 판단 |
|---|---|
| `outline: none` 금지 | `.now-sheet__title:focus`만 해당한다. 프로그램으로 포커스를 주는 비조작 제목이다. 첫 Tab부터 컨트롤에 링이 보인다 |
| skip link | 디자인 시스템이 아니라 앱 셸(라우터 레이아웃) 책임이다. production 셸 작업 때 넣는다 |
| 중요 폰트 preload | Pretendard dynamic subset은 unicode-range 파일 92개로 나뉜다. 어떤 파일이 필요한지는 화면 글자에 따라 달라 preload 대상을 고를 수 없다. `font-display: swap`은 원본 CSS에 있다 |
| Title Case, 2인칭 | 영어 규칙이다. 한국어 문구는 해요체와 구체적 버튼 이름("이걸로 바꾸기")으로 대신한다 |

## 남은 항목

- 실제 기기: iOS Safari(`@starting-style`, `dialog` 모션, safe-area), Android Chrome 확인 필요
- 데스크톱 레이아웃: 지금은 480px 한 열 가운데 정렬이다(home-*-1440.png). 넓은 화면 배치는 production 화면 단계에서 정한다
- Impeccable `critique`/`audit` 전체 리뷰와 실제 사용자 테스트는 production 화면 단계에서 한다
- 갤러리 `theme-color` meta는 시스템 테마를 따른다. `?theme=`로 강제한 경우와 다를 수 있다(갤러리 한정)

## 파일

- `*-390.png`(390×844@2x), `*-320.png`, `home-*-768.png`, `home-*-1440.png`, `interaction-active-closed-*.png`
- 360 뷰포트와 768·1440의 나머지 화면은 용량 때문에 PNG를 저장하지 않았다. 검사 결과는 `qa-report.json`에 모두 있다
