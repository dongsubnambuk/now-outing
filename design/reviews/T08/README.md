# T08 외출 만들기·대기방·초대 참여 렌더 검증

기준일은 2026-12-08이다. 승인된 방향은 라이트 C '데일리 카드', 다크 D '나이트 팝', 서체 Pretendard다(DESIGN.md).

## 대상과 환경

- 대상: `apps/web` 빌드 결과물(`vite build` → `vite preview`)의 17개 장면 × 라이트/다크.
  - 외출 만들기: new, new-custom(직접 입력 열림, 전체 페이지), new-invalid(이름 비움), new-nolocation.
  - 대기방: lobby-owner(초대 링크 만든 뒤), lobby-owner-end(스크롤 끝), lobby-member, lobby-solo, lobby-cancel-sheet(버전 충돌 안내), lobby-cancelled, lobby-notfound.
  - 초대 참여: join-open, join-expired, join-full, join-closed, join-badlink(잘린 링크).
  - 홈: home-active(참여 중인 외출방).
- 화면 데이터는 **테스트 fixture**다(`apps/web/test/fixtures/outing.ts`).
  - 사람 이름에 모두 '테스트'를 붙였다. 초대 토큰도 형식만 맞춘 가짜 값이다.
  - 네트워크는 Playwright가 가짜 주소(`https://e2e.supabase.test`)에서 가로챈다. 실제 서버로는 요청이 나가지 않는다.
- 브라우저: Playwright 사전 설치 Chromium 158, headless.
  - locale ko-KR, timezone Asia/Seoul, 시계는 2026-12-08 12:00 KST로 고정했다. reduced-motion을 켰다.
- 뷰포트: 모든 장면은 390×844로 캡처했다.
  - 핵심 4장면(new, lobby-owner, join-open, home-active)은 320×640, 360×800, 768×1024, 1440×900에서도 캡처했다.
  - deviceScaleFactor 2. 768 미만은 isMobile·hasTouch를 켰다.
- 실제 기기(iOS Safari, Android Chrome)는 **검증하지 않았다**.

## 실행 명령

```bash
NOW_RENDER_QA=1 pnpm --filter @now/web exec playwright test --trace off e2e/render-qa-t08.spec.ts
```

원격 컨테이너에서는 `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`을 붙였다. 캡처, `qa-report.jsonl`, `keyboard.txt`가 이 폴더에 쓰인다.

```bash
.claude/skills/impeccable/scripts/impeccable detect --json apps/web/src
```

## 결과

| 검사 | 결과 | 근거 |
|---|---|---|
| 가로 넘침 | 66건 모두 0px | `qa-report.jsonl`의 overflowPx |
| axe-core | 66건 모두 위반 0 | `qa-report.jsonl`의 axe |
| 키보드 | 뒤로 → 지역 → 끝 시각 칩 6개 → 시작 2개 → 인원 6개 → 이동 3개 → 라디오 묶음(방향키로 선택 이동) → 예산 6개 → 이름 입력 → 만들기 순서로 닿았다. 모든 정지점에 포커스 표시가 있었다. Enter로 외출방이 만들어지고 대기방으로 이동했다 | `keyboard.txt`, `keyboard-new-light-390.png` |
| Impeccable detect(정적) | 발견 0건 | `impeccable-detect.json` |
| 기능 e2e(가로채기) | 21건 통과 | `apps/web/e2e/outing.spec.ts` |
| 실제 로컬 Supabase e2e | 3건 통과(브라우저 컨텍스트 4개 = 익명 사용자 4명) | `apps/web/e2e-local/outing.local.spec.ts` |

## 리뷰 중 고친 것

| 전 | 후 | 이유 |
|---|---|---|
| 하단 요약 글자('15:00까지 · 3시간')가 아래로 스크롤된 라디오 카드 글자와 겹쳤다 | `BottomBar` note에 자체 알약 바탕과 그림자를 줬다 | `new-light-390.png`에서 글자 겹침 확인 |
| 320px에서 '방장' 배지가 '방/장' 두 줄로 깨졌다 | 배지는 줄바꿈하지 않고 통째로 다음 줄로 간다 | `lobby-owner-*-320.png` |
| 끝내는 곳('출발한 곳으로 돌아와요')이 히어로 아래 혼자 떠 있었다 | 히어로 조건 태그('출발지로 돌아옴')로 옮겼다 | 다른 조건(인원·예산·이동)과 같은 자리 |
| 취소됨·찾을 수 없음 화면에 h1이 없었다 | 숨김 제목 '외출방' | axe page-has-heading-one |
| 칩 선택 직후 캡처에서 다크 대비 3.81:1 | 측정 전 300ms 대기(색 전환 중간 프레임) | 전환이 끝난 상태는 위반 0 |

## 남은 것(확인하지 않음 또는 범위 밖)

- 실시간 반영은 T09다. 지금 대기방은 15초마다 다시 읽는다. 친구가 들어온 것이 최대 15초 늦게 보인다.
- 시간 입력칸(`type=time`)은 브라우저 언어 설정을 따른다. headless Chromium은 '06:30 PM'으로 그렸다. 바로 아래 설명은 24시간제('18:30까지')다.
- QR 코드는 만들지 않았다(라이브러리 미도입). 공유 시트와 복사만 있다.
- 실제 호스팅 Supabase로 그린 화면은 아직 없다.
