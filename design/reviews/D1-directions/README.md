# D1 시안 렌더링·리뷰 기록

- 날짜: 2026-12-04
- 대상: `prototypes/d1-directions/` (격리 프로토타입, 예시 데이터)
- 환경: Linux 클라우드 컨테이너, Node v22.23.5, Playwright 1.63.0 + Chromium(`render-report.json`의 `browser` 필드), 폰트 fonts-noto-cjk 1:20230817
- 명령: `cd prototypes/d1-directions && node render.cjs ../../design/reviews/D1-directions <axe-core@4.10.3/axe.min.js 경로>`
- 뷰포트: 390×844 @2x(스크린샷 + axe), 360×800, 320×640(가로 넘침·터치 영역)
- 자동 검사: axe-core 4.10.3(wcag2a/2aa/21aa/22aa/best-practice), 가로 넘침(`scrollWidth > clientWidth`), 44px 미만 버튼, 콘솔 오류, Impeccable `detect --json`

## 결과 (최종)

| 항목 | A | B |
|---|---|---|
| 가로 넘침 (320/360/390) | 없음 | 없음 |
| 44px 미만 터치 대상 | 0 | 0 |
| axe 위반 | 0 | 0 |
| 콘솔 오류 | 0 | 0 |
| Impeccable detect | 0건 | 0건 |

## 발견 → 수정 이력

| # | 출처 | 문제 | 수정 |
|---|---|---|---|
| 1 | 터치 영역 검사 | 칩 36~38px, 지역 버튼 36~40px, 행 액션 40px | 모두 min-height 44px |
| 2 | axe color-contrast | A 완료 단계 텍스트 대비 부족 | ink-3 → ink-2 |
| 3 | axe heading-order / page-has-heading-one | A 진행 화면 h2 없음, A 홈 h1 없음 | 숨김 h2 추가, 시간 띠 제목을 h1로 |
| 4 | axe aria-allowed-attr | B `role=radio`에 `aria-pressed` 혼용 | `aria-checked`만 사용 |
| 5 | axe aria-prohibited-attr | B 집계 점(pips)에 role 없이 aria-label | `role="img"` |
| 6 | axe region | 시안 표시 배지가 랜드마크 밖에 있음 | `<aside>` |
| 7 | 육안(스크린샷) | A 취향 막대가 렌더링되지 않음(span에 width 미적용) | display:block |
| 8 | 육안 | A 시간 레일 점이 시각 글자와 겹침 | 레일 좌표 재조정 |
| 9 | 육안 | B 지도 핀이 필터 칩에 가려짐 | 핀 위치 조정 |
| 10 | Impeccable detect | A 기피 막대 빗금 그라데이션(advisory, slop) | 단색 warn + "빼기" 텍스트 라벨 |
| 11 | Web Design Guidelines | theme-color, `touch-action: manipulation`, tap highlight, hover 상태, 제목 `text-wrap: balance`, 시트 overscroll, 가로 카드 컨테이너 키보드 접근 누락 | 모두 추가 |

## 남은 지적 (시안 단계에서는 수정하지 않음, D2·D3 요구사항으로 이관)

- 날짜·금액을 fixture 문자열로 하드코딩했다. `Intl.*` 사용 필요(Web Design Guidelines)
- 재계산 시트의 `role=dialog` 포커스 이동·복귀·Esc 처리가 없다(정적 시안)
- skip link가 없다
- 실제 지도 SDK가 아니라 추상 SVG다. 지도 제스처와 시트 드래그 충돌은 검증하지 않았다
- 실제 터치, 뒤로가기, 네트워크 오류, 재접속 상태는 시안 범위 밖이다. D4에서 검증한다
- 디자인 승인 전이므로 Impeccable `critique`(전체 시각 리뷰)는 실행하지 않았다. detect만 실행했다
