# 03. 프론트엔드 기술 선정 및 실측 검증

기준일 2026-12-04. 공식 문서 확인 후 **T01 동일 구현 mock 벤치마크를 실행했다**(아래 'T01 실측 결과'). 이전에 있던 npm 접속 차단(EAI_AGAIN)은 해소됐다. 측정 결과를 임의로 작성하지 않는다.

## 공식 문서 기반 비교

| 항목 | React + Vite 8 + TanStack Router | TanStack Start | Next.js App Router |
|---|---|---|---|
| 기본 모델 | SPA, 정적 배포 | 풀스택, SSR/SPA 선택 | 풀스택, RSC/SSR/CSR |
| 서버 API | 별도 계층 필요 | 서버 함수·라우트 | Route Handlers/Server Functions |
| 타입 안전 URL/라우트 | TanStack Router | TanStack Router | 프레임워크 및 추가 스키마 |
| 지도/실시간 | 클라이언트 중심 구현에 자연스러움 | 클라이언트 라우트에서도 가능 | Client Component로 구현 가능 |
| SEO | 사전 렌더링/별도 구조 필요 | SSR 가능 | SSR/정적 생성 가능 |
| 운영 모델 | 정적 CDN + 서버리스 API | 지원 런타임 + 서버 기능 | 지원 런타임 + 서버 기능 |
| 도입 위험 | 라이브러리 통합 책임 | 비교적 신규 프레임워크 | RSC/캐시/서버 경계 이해 필요 |

Vite 8 공식 발표는 Rolldown 통합 및 Node 20.19+/22.12+ 지원을 명시한다. TanStack 공식 블로그는 2026-10-13 Start 1.0 안정 버전 출시를 공지했다(React 소개 페이지에는 Beta 표현이 남아 있으므로 패키지 안정 버전은 설치 시 재확인). Next.js의 RSC는 공개 콘텐츠·SSR에 강점을 제공하나 NOW의 지도/실시간 세션에 필수는 아니다. 인기도가 성능 우위를 증명하지 않는다.

## 우선 기준안

React + TypeScript + Vite 8 + TanStack Router + TanStack Query. Supabase 서버리스 API를 별도 계층으로 사용한다. Start는 기술적 도전과 SSR 확장을 고려한 대안, Next는 SEO/서버 통합이 중요해질 경우 대안. 사용자가 비교 실행을 승인했으므로 결과 기록 전 기술 선정 확정 금지.

| 역할 | 초기 기준안 |
|---|---|
| 언어/UI | TS strict, React 안정 버전 |
| 빌드/라우팅 | Vite 8, TanStack Router |
| 데이터 | TanStack Query, Supabase JS |
| 상태 | React 로컬, URL search, 필요한 경우에만 Zustand |
| UI | Tailwind CSS 4, shadcn/ui 기반 접근성 컴포넌트, Motion 필요 시 |
| 폼/검증 | React Hook Form + Zod (단순 폼은 React만) |
| PWA | vite-plugin-pwa, 공개 정적 자산만 캐시, 세션 API 제외 |
| 도구 | pnpm, Biome, Vitest, RTL, Playwright, Storybook 필요 시 |
| 백엔드 | Supabase Edge Functions + Postgres RPC, 외부 API adapters |

설치 시점의 안정 버전·peer dependency·보안 패치·PWA 호환성을 확인한 뒤 lockfile 고정. Node 지원 LTS(최소 Vite 요구조건 충족). 무조건 최신 major로 업그레이드하지 않는다.

## Phase 0 실험 설계

세 구현은 `experiments/frontend/{vite,start,next}`에 분리한다. 정식 서비스 소스와 섞지 않는다. 동일 React 버전이 가능한 범위에서 고정하고, 동일 fixture/이미지/지도 구현/테스트/서버를 공유. 실제 지도 API는 키가 필요한 경우 공통 로컬 지도 스텁으로 1차 비교 후 실제 지도 SDK로 2차 실험. mock 벤치마크임을 표시한다.

동일 사용자 시나리오:
1. 공개 홈/지역 페이지 진입 및 초대 URL 직접 접근.
2. 지도 위 200개 동일 마커 표시, 필터 변경 및 검색 URL 동기화.
3. 동일 HTTP 서버에서 100개 활동 조회, TanStack Query 캐시/재조회.
4. 동일 테스트 이벤트 스트림에서 4명 입장/선호도 변경/재접속 및 코스 확정.
5. 코스 생성 요청 후 라우트 이동, 브라우저 뒤로가기 및 deep link.
6. 동일 공개 페이지 SEO용 HTML 확인, 프로덕션 정적/서버 배포 구성 비교.

조건: 같은 PC/OS/Node/브라우저/viewport(390×844), 같은 스로틀(모바일 프로파일 및 비스로틀), 생산 빌드, 지도·API 응답 지연 동일, 각 조건 최소 5회, warm/cold 분리. 빌드·개발 서버 시간도 동일 디스크 캐시 조건으로 측정. 보안·접근성·기능 동등성 미통과 시 성능 비교에서 제외. 실제 Realtime 연동 검증은 별도 수행.

| 지표 | Vite | Start | Next | 측정 방법 |
|---|---|---|---|---|
| 초기 JS gzip / Brotli (`/r/seoul`) | 137.9 / 119.3 KB | 153.9 / 132.9 KB | 191.0 / 164.8 KB | 공통 화면 로드 시 받은 JS 본문을 gzip -9, brotli q11로 직접 압축 (framework runtime 포함) |
| 전체 초기 전송량 (`/r/seoul`, 비압축 / gzip) | 684 / 316 KB, 요청 9 | 1,026 / 358 KB, 요청 10 | 1,191 / 395 KB, 요청 20 | Playwright 응답 본문 합계(mock API 제외) |
| LCP / TBT (median) | 906 / 172 ms | 2,260 / 119 ms | 1,413 / 311 ms | Lighthouse 13.6.0 기본 모바일(simulated), 5회 |
| 필터 반응 p95 (무스로틀 / CPU 4x) | 35.0 / 185.4 ms | 39.1 / 184.6 ms | 55.4 / 244.3 ms | 칩 클릭~다음 페인트, 105 샘플씩 |
| 실시간 이벤트 반영 p95 (무스로틀 / CPU 4x) | 18.7 / 24.9 ms | 18.5 / 24.8 ms | 19.2 / 25.0 ms | 서버 sentAt~다음 페인트, 250 샘플씩 |
| cold / warm build (median) | 0.46 / 0.43 s | 1.28 / 1.30 s | 5.24 / 1.70 s | 출력·캐시 삭제 후 / 직후 재빌드, 5회 |
| HMR 반영 (median / p95) | 79.5 / 85.2 ms | 79.5 / 84.5 ms | 80.7 / 84.7 ms | 공용 views.tsx 문구 수정~DOM 반영, 15회 |
| 기능/테스트 통과 | 14/14 | 14/14 | 14/14 | 공통 Playwright spec |
| 개발/배포 복잡성 | 아래 표 | 아래 표 | 아래 표 | 코드·설정 수, 경계, 운영 모델 |

상세와 해석은 바로 아래 'T01 실측 결과'.

INP는 실제 사용자 측정(RUM)이 필요하며 실험실 클릭 지연을 INP로 대체해 주장하지 않는다. 기록: 원시 결과 JSON/CSV, 설치 버전, 명령, 실패 원인, 반복 편차를 보존.

## T01 실측 결과 (2026-12-04, mock 벤치마크)

### 조건

- 코드: `experiments/frontend/{shared,server,vite,start,next,bench}`. 화면·데이터 코드는 세 앱이 같다. 다른 것은 라우팅, 데이터 선로딩, URL 동기화, 렌더링 모델뿐이다
- 버전(설치일 기준 7일 이상 지난 최신 안정판, lockfile 고정):

  | 패키지 | 버전 |
  |---|---|
  | React | 19.3.1 |
  | Vite | 8.4.0 |
  | TanStack Router | 1.170.46 |
  | TanStack Query | 5.108.4 |
  | TanStack Start | 1.169.7 |
  | Next.js | 16.4.6 (Turbopack) |
  | zod | 4.6.7 |

  이보다 새로운 Vite 8.4.1, Start 1.170.0, Next 16.5.0은 공개 1~2일차라 쓰지 않았다
- 환경: 클라우드 컨테이너(Linux, 4코어 공유 CPU, Node 22.23.5), Chromium 1243 headless, 390×844
- 데이터: fixture. mock API는 같은 로컬 서버, 응답 지연 100ms
- 운영 서버:
  - Vite: `vite preview`(정적)
  - Start: `vite preview`(SSR). 실제 배포는 어댑터가 필요하다
  - Next: `next start`
- 반복: 각 지표 5회 이상(빌드 5+5, Lighthouse 5, 필터 5×21, 실시간 5×50, HMR 5×3, 개발 서버 시작 5)
- 원시 결과: `experiments/frontend/bench/results/*.json`

### 기능 동등성 (게이트 필수)

공통 spec 14항목에서 세 앱 모두 14/14였다(`results/spec-*.json`). 항목은 다음과 같다.

1. 홈 진입
2. 지역 이동(목록 100, 마커 200)
3. 필터 URL 동기화
4. 검색어 URL 동기화
5. 검색 URL 직접 접근
6. axe 위반 0
7. 초대 URL 직접 접근
8. 4명 입장·선호 이벤트 반영
9. 연결 끊김 후 재접속해 최신 스냅샷 반영
10. 코스 생성 후 라우트 이동
11. 뒤로가기
12. 코스 URL 직접 접근
13. 없는 코스의 오류 상태
14. 콘솔 오류 0

### 추가 측정

| 항목 | Vite | Start | Next |
|---|---|---|---|
| JS 파일 수 (`/r/seoul`) | 1 | 2 | 10 |
| SEO: JS 없이 받은 HTML의 장소 제목 수 | 0 (빈 셸, 421 B) | 100 (293 KB) | 100 (311 KB) |
| HTML 응답 시간 p50 (SSR + API 100ms 포함, 20회) | 1.9 ms | 120.6 ms | 129.1 ms |
| 필터 반응 p50 (무스로틀 / CPU 4x) | 13.9 / 67.7 ms | 14.2 / 63.4 ms | 33.1 / 85.5 ms |
| 개발 서버 시작 p50 (캐시 삭제) | 0.34 s | 1.44 s | 4.20 s |
| 개발 서버 첫 화면 p50 | 0.51 s | 0.34 s | 0.46 s |
| Lighthouse 성능 점수 median | 98 | 95 | 93 |
| 앱 셸 코드 (공용 화면 제외) | 3파일 138줄 | 8파일 124줄 | 9파일 126줄 |
| 운영 의존성 패키지 수 (전이 포함) | 21 | 143 | 65 |
| 운영 모델 | 정적 CDN + SPA fallback | 서버 런타임(어댑터 선택 필요) | 서버 런타임(Node 또는 호스팅) |
| `pnpm audit` | 취약점 0 | 취약점 0 | 취약점 0 |

### 해석

1. **실시간 반영과 HMR은 차이가 없다.** 세 앱 사이 차이가 약 1ms 이하다. 실시간 반영은 프레임워크가 아니라 공용 SSE 훅과 React 렌더가 결정한다.
2. **Next는 필터 반응이 가장 느리다.**
   - 무스로틀 p50이 33.1ms로 Vite의 2.4배다. CPU 4x p95는 244ms로 Vite·Start보다 약 60ms 길다. TBT도 311ms로 가장 길다.
   - JS가 gzip 기준 Vite보다 53KB 크다. 파일 10개로 나뉜다.
   - URL 갱신은 Next 문서의 `history.replaceState` 방식을 써서 서버 왕복은 없었다. 차이는 App Router 런타임과 hydration 비용으로 보인다(추정, 원인 분석은 하지 않음).
3. **Start는 상호작용이 Vite와 같다.** JS는 gzip 기준 16KB 더 크다.
   - Lighthouse LCP는 2,260ms로 가장 나쁘다. HTML 293KB가 simulated slow 4G에서 늦게 도착하기 때문이다.
   - HTML이 큰 이유는 장소 200 + 활동 100을 SSR에 dehydrate해 넣었기 때문이다. 실제 구현에서 줄일 수 있는 값이다.
   - Next도 HTML 311KB지만 스트리밍 덕에 LCP가 1,413ms다.
4. **Vite SPA는 LCP 906ms로 가장 좋다.** 다만 Lighthouse simulated 측정은 SPA가 데이터를 받은 뒤 그리는 과정의 API 왕복을 실제 망처럼 모델링하지 않는다. 실제 망에서의 차이는 이보다 작거나 반대일 수 있다(미검증).
5. **빌드와 개발 서버는 Vite가 가장 빠르다.** Next는 cold build 5.2s, dev 시작 4.2s로 가장 느리다. 규모가 작아 절대값의 의미는 크지 않다.
6. **SEO가 필요하면 Start나 Next만 된다.** Vite는 JS 없이 받은 HTML에 내용이 없다. docs/01에서 공개 SEO 페이지는 후속 가설(P1)이다.
7. **운영 모델:**
   - Vite는 정적 호스팅이라 서버 비용과 장애 지점이 가장 적다. 운영 의존성은 21개다.
   - Start는 서버 런타임과 배포 어댑터 선택이 필요하다. 운영 의존성이 143개로 가장 많다.
   - Next는 서버 런타임이 필요하다.

### 게이트 평가 (2026-12-04 사용자 승인, ADR-021)

필수 조건:

| 조건 | 결과 |
|---|---|
| 기능 동등성 | 세 앱 통과 |
| 클라이언트 비밀 노출 | 해당 없음. 실험에 비밀이 없다. 실제 키 연동 때 다시 확인한다 |
| deep link | 세 앱 통과(spec 5·7·12). 정적 호스팅의 SPA fallback 설정은 배포 단계에서 확인한다 |
| PWA | **미검증**. 실험 범위 밖 |
| 보안 업데이트 | audit 0 |

가중 평가(5점 척도):

| 항목 (가중치) | Vite | Start | Next | 근거 |
|---|---|---|---|---|
| 반응성 (25%) | 5 | 5 | 3 | 필터 p50·p95, TBT |
| 구현·유지보수 (25%) | 4 | 4 | 3 | Next는 서버/클라이언트 경계 때문에 별도 래퍼 파일, 서버 전용 API 분리, history 우회가 필요했다 |
| 운영·생태계 (20%) | 5 | 3 | 4 | 정적 호스팅 vs 서버 런타임, 의존성 수, 성숙도 |
| SEO·확장 (15%) | 2 | 5 | 5 | SSR HTML |
| 기술 학습 (15%) | 3 | 3 | 3 | 사용자 선호 항목이라 동일 처리. 사용자가 정한다 |
| **가중 합** | **4.00** | **4.05** | **3.50** | |

반응성 25%, 구현 25%, 운영 20%, SEO 15%, 학습 15%를 곱해 더했다. 점수는 실측과 이번 구현 경험에 근거한 판단이다.

결론 제안:
- Vite와 Start의 차이는 0.05점으로 작다. Start의 우위는 SEO 한 항목에서만 나온다.
- 의사결정 규칙("차이가 작거나 불확실하면 Vite 기준안 유지, SSR 필수가 검증되면 변경 제안")에 따라 **ADR-003 Vite + TanStack Router 기준안 유지를 제안한다**.
- Start는 같은 TanStack Router를 쓴다. 공개 SEO 페이지(P1)가 필요해지면 라우트 코드를 거의 그대로 옮길 수 있는 확장 경로로 남긴다.
- Next는 반응성과 경계 복잡도에서 불리해 제외를 제안한다.

### 한계

- 공유 CPU 컨테이너에서 측정했다. 실제 기기와 실제 망은 측정하지 않았다. INP(RUM)는 측정하지 않았다
- 지도 SDK, Supabase Realtime, PWA는 미적용이다. 지도 SDK 2차 실험은 지도 제공처 약관·키 확인(T02) 뒤 한다
- Start 운영 서버는 `vite preview`다. 실제 어댑터(Nitro 등)의 성능·비용은 측정하지 않았다
- Next와 Start의 데이터 dehydrate 크기를 최적화하지 않았다(세 앱 같은 데이터)

## 의사결정 게이트

필수: 지도/라우트/공동 세션 기능 동등성, 클라이언트 비밀 노출 없음, PWA 및 deep link, 운영 가능한 비용, 보안 업데이트. 통과 후보에 대해 반응성 25%, 구현·유지보수 25%, 운영 및 생태계 20%, SEO/확장 15%, 기술 학습 15%로 평가(기준안). 실측 차이가 작거나 불확실하면 Vite 기준안 유지. SSR이 초기 유입에 필수임이 검증되거나 Start가 운영·개발 편의에서 명확히 우위이면 ADR 변경 제안. 평가표와 근거를 사용자에게 보고한 뒤 승인.
