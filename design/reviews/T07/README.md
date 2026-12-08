# T07 홈·탐색·지역 선택 렌더 검증

기준일은 2026-12-08이다. 승인된 방향은 라이트 C '데일리 카드', 다크 D '나이트 팝', 서체 Pretendard다(DESIGN.md).

## 대상과 환경

- 대상: `apps/web` 빌드 결과물(`vite build` → `vite preview`)의 11개 장면 × 라이트/다크.
  - 장면: home-start, home, home-end, explore-all, explore-cafe, sheet-location, sheet-event, sheet-place, empty, error, gps-denied.
- 화면 데이터는 **테스트 fixture**다(`apps/web/test/fixtures/discovery.ts`).
  - 이름에 모두 '테스트'를 붙였다. 실제 가게·행사·수집 시각이 아니다.
  - 네트워크는 Playwright가 가짜 주소(`https://e2e.supabase.test`)에서 가로챈다. 실제 서버로는 요청이 나가지 않는다.
- 브라우저: Playwright 사전 설치 Chromium 158.0.8127.36, headless.
  - locale ko-KR, timezone Asia/Seoul, 시계는 2026-12-08 12:00 KST로 고정했다.
  - reduced-motion을 켰다(시트 애니메이션 중간 프레임을 피하려고).
- 뷰포트: 모든 장면은 390×844로, 핵심 5장면(home-start, home, home-end, explore-all, sheet-location)은 320×640, 360×800, 768×1024, 1440×900에서도 캡처했다.
  - 모두 deviceScaleFactor 2로 찍었다. 768 미만은 isMobile·hasTouch를 켰다.
- 실제 기기(iOS Safari, Android Chrome)는 **검증하지 않았다**.

## 실행 명령

```bash
NOW_RENDER_QA=1 pnpm --filter @now/web exec playwright test --trace off e2e/render-qa.spec.ts
```

원격 컨테이너에서는 `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`을 붙였다. 캡처, `qa-report.jsonl`, `keyboard.txt`가 이 폴더에 쓰인다.

```bash
.claude/skills/impeccable/scripts/impeccable detect --json apps/web/src
```

## 결과

| 검사 | 결과 | 근거 |
|---|---|---|
| 가로 넘침 | 62건 모두 0px | `qa-report.jsonl`의 overflowPx |
| axe-core 4.14.0 | 62건 모두 위반 0 | `qa-report.jsonl`의 axe |
| 키보드 | 위치 버튼 → 종류 바로가기 8개 → 더 보기 → 가로 목록 → 행사 카드 순서로 닿았다. Enter로 상세가 열렸고, Esc로 닫으면 포커스가 카드로 돌아왔다. 모든 정지점에 포커스 표시가 있었다 | `keyboard.txt`, `keyboard-detail-light-390.png` |
| Impeccable detect(정적) | 발견 0건 | `impeccable-detect.json` |
| 기능 e2e | 13건 통과(GPS 허용·거부, 지역 검색·선택·기억, 상세 시트, 종류·반경 주소 동기화, 빈 결과 넓히기 제안, 서버 오류 다시 시도, 계약 위반 응답 거부, 오프라인 복구, deep link) | `apps/web/e2e/*.spec.ts` |

## 리뷰 중 고친 것

| 전 | 후 | 이유 |
|---|---|---|
| 목록 행이 연회색 바탕에 바로 놓였다. 보조 글자가 `#6B7684`/`#F2F4F6`에서 4.18:1이었다 | 목록을 흰 카드(`.rows`)에 넣었다. 회색 바탕 위 설명 글자는 secondary 색으로 올렸다 | axe color-contrast 위반 58노드(라이트). 승인 방향 C의 '연회색 바탕 + 흰 카드' 구조와도 맞다(R2-W1) |
| 홈 마지막 안내를 고정 하단 버튼이 가렸다 | 하단 버튼이 있는 화면은 main 아래 여백을 버튼 높이만큼 늘렸다(`.app-main--bar`) | `home-end-*` 캡처로 실제 스크롤 끝을 확인했다 |
| 카드 상태가 '진행 중 · 12월 / 31일까지'로 두 줄로 깨졌다 | '12월 31일까지' | 시작일이 지났으면 '~까지'만으로 진행 중임을 알 수 있다 |
| 시작 시각만 있는 행사가 '18:00 ~ ?'로 보였다 | '18:00 시작' | 원천에 없는 종료 시각 자리를 비워 두지 않는다 |
| 1440px에서 목록이 화면 전체 폭으로 늘어났다 | main과 상단 바를 하단 바와 같은 480px로 가운데에 두었다 | 모바일 우선 한 단 구조. 데스크톱 전용 배치는 범위 밖이다 |
| 위치 시트 제목과 첫 버튼이 붙어 있었다 | 위치 시트 본문 위 12px | 시트 캡처 |
| 상세 시트의 홈페이지 버튼·경고·출처가 간격 없이 붙어 있었다 | 상세 목록 뒤 요소 사이 8px | 상세 시트 캡처 |
| 지역 기준일이 '2026-09-30'으로 보였다(다른 곳은 '9월 30일') | '2026년 9월 30일' | 날짜 표기를 통일했다 |
| `?at=11440`을 직접 열면 지역이 사라졌다(라우터가 숫자로 읽음) | 검색 파라미터를 문자열로 받고 스키마가 변환한다. 공유 주소도 `%22`로 감싸지 않는다 | 단위 테스트 '공유 주소는 값을 JSON으로 감싸지 않는다' |

## 남은 것(확인하지 않음 또는 범위 밖)

- 지도는 그리지 않았다. 지도 제공처와 표시 정책을 정하기 전까지 BLOCKED다(ADR-029).
- 검색칸에서 Esc를 누르면 먼저 글자가 지워지고(브라우저 기본 동작), 한 번 더 눌러야 시트가 닫힌다. 표준 동작이라 그대로 두었다.
- 화면 코드를 다 받기 전에 연결이 끊기면 라우터가 새로고침을 시도해 브라우저 오프라인 화면이 뜬다. 오프라인 캐시(PWA)는 이번 범위가 아니다.
- 실제 호스팅 Supabase 응답으로 그린 화면은 아직 없다. 공개 키 설정과 웹 호스팅이 정해진 뒤 확인한다.
- 실제 기기 Safari·Chrome, 화면 읽기 프로그램(VoiceOver·TalkBack)은 검증하지 않았다.
