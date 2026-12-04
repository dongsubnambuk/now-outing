# D1-2 시안 렌더링·리뷰 기록

- 날짜: 2026-12-04
- 배경: D1 시안 A/B를 사용자가 모두 반려했다("디자인 다 별로"). 지정 레퍼런스 4곳(REFERENCES.md R2)을 근거로 새로 그렸다.
- 대상: `prototypes/d1-directions-v2/` (격리 프로토타입, 예시 데이터). fixture는 기존 `prototypes/d1-directions/shared/fixture.js`를 그대로 쓴다.
- 환경: Linux 클라우드 컨테이너, Node v22.23.5, Playwright 1.63.0 + Chromium(`render-report.json`의 `browser`), 폰트 fonts-noto-cjk(시스템)
- 명령: `node prototypes/d1-directions-v2/render.cjs design/reviews/D1-2-directions <axe-core@4.10.3/axe.min.js 경로> CD`
- 뷰포트: 390×844 @2x(스크린샷 + axe), 360×800, 320×640, 768×1024(넘침·터치 영역·스크린샷)
- 자동 검사: axe-core 4.10.3(wcag2a/2aa/21aa/22aa/best-practice), 가로 넘침, 44px 미만 버튼, 콘솔 오류, Impeccable `detect --json`

## 결과 (최종)

| 항목 | C | D |
|---|---|---|
| 가로 넘침 (320/360/390/768) | 없음 | 없음 |
| 44px 미만 터치 대상 | 0 | 0 |
| axe 위반 (390) | 0 | 0 |
| 콘솔 오류 | 0 | 0 |
| Impeccable detect | 0건 (`impeccable-detect.json`) | 0건 |

## 발견 → 수정 이력

| # | 출처 | 문제 | 수정 |
|---|---|---|---|
| 1 | axe color-contrast | C `.btn-s`, `.live`: #DB3B0E on #FFF0EB 대비 부족 | 연한 배경 위 글자는 #C2340C |
| 2 | axe region | C 하단 안내 문구가 랜드마크 밖 | 하단 CTA를 `<footer>`로, 안내 문구는 본문으로 이동 |
| 3 | axe landmark-complementary-is-top-level | C 탐색 시트 안의 `<aside>` | `<p role="note">` |
| 4 | axe heading-order | D 탐색 h1 다음 h3 | 타일 제목을 h2로 |
| 5 | axe color-contrast | D `2/4`의 `/4`(#5A5F68), 빼요 칩 숫자(opacity) | ink3(#8A919C), opacity 제거 |
| 6 | 육안 | C 홈 "7시간 / 10분 남았어요"가 어색하게 줄바꿈 | "7시간 10분" 한 줄 + "남았어요" 줄 분리 |
| 7 | 육안 | C 재계산 "1시간 45 / 분" 단어 중간 줄바꿈 | 전역 `word-break: keep-all` |
| 8 | 육안 | C 탐색 시안 배지가 지도 핀을 가림 | 배지를 시트 안으로 이동, 핀 좌표 조정 |
| 9 | 육안 | C 공동 선택 하단 안내가 본문 위에 겹침 | 안내 문구를 제목 아래로 이동 |
| 10 | 육안(320px) | C·D 재계산 비교 숫자 줄바꿈("25,000 / 원") | 359px 이하에서 C는 2열, D는 숫자 크기 축소 |
| 11 | 육안(320px) | D 지도 핀이 오른쪽 끝에서 잘림 | 핀 좌표 조정 |

## Web Design Guidelines 점검 (references/command.md 규칙)

적용: `theme-color`, D `color-scheme: dark`, `touch-action: manipulation`, tap highlight 제거, hover 상태(`hover:none` 대응), 제목 `text-wrap: balance`, 가로 스크롤 `overscroll-behavior-x: contain`, 시트 `overscroll-behavior: contain`, 가로 카드 영역 `role=region` + `tabindex=0`, 아이콘 버튼 `aria-label`, `:focus-visible`, safe-area inset, `font-variant-numeric: tabular-nums`, 예산 금액 `toLocaleString('ko-KR')`.

## 남은 지적 (시안 단계에서는 수정하지 않음, D2·D3로 이관)

- 시각·소요시간은 fixture 문자열이다. 구현 시 `Intl.DateTimeFormat`(Asia/Seoul)로 바꾼다.
- 재계산 시트의 포커스 이동·복귀·Esc, D 시각 선택(radiogroup)의 방향키 이동이 없다(정적 시안).
- skip link가 없다.
- 지도는 추상 SVG다. 지도 제스처와 시트 드래그 충돌은 검증하지 않았다.
- 썸네일은 직접 그린 카테고리 오브젝트 일러스트다. 실제 장소 사진은 사용권 확인 후 결정한다.
- 서체는 시스템 Noto Sans CJK KR로 렌더링했다. Pretendard 도입은 승인 항목이다.
- 모션은 넣지 않았다. Emil 스킬은 방향 승인 후 D3에서 쓴다.
- Impeccable `critique`(전체 시각 리뷰)는 방향 승인 후 실행한다.
