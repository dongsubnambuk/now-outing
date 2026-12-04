# 03. 프론트엔드 기술 선정 및 실측 검증

기준일 2026-12-04. 공식 문서 확인, 동일 구현 성능 벤치마크 미실행. npm 레지스트리 접속 시 EAI_AGAIN 오류로 패키지를 설치할 수 없었다. 측정 결과를 임의로 작성하지 않는다.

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
| 초기 JS gzip/Brotli | 미측정 | 미측정 | 미측정 | 공통 화면 로드 시 전송된 JS (framework runtime 포함) |
| 전체 초기 전송량 | 미측정 | 미측정 | 미측정 | Playwright network trace |
| LCP / TBT | 미측정 | 미측정 | 미측정 | Lighthouse 고정 설정, median |
| 필터 반응 p95 | 미측정 | 미측정 | 미측정 | 사용자 입력~UI 갱신 performance marks |
| 실시간 이벤트 반영 p95 | 미측정 | 미측정 | 미측정 | 동일 이벤트~렌더 완료 |
| cold/warm build | 미측정 | 미측정 | 미측정 | 시간 측정, 캐시 구분 |
| HMR 반영 시간 | 미측정 | 미측정 | 미측정 | 동일 컴포넌트 수정~렌더 |
| 기능/테스트 통과 | 미측정 | 미측정 | 미측정 | 공통 Playwright spec |
| 개발/배포 복잡성 | 미평가 | 미평가 | 미평가 | 코드·설정 수, 경계, 장애 복구, 운영비 |

INP는 실제 사용자 측정(RUM)이 필요하며 실험실 클릭 지연을 INP로 대체해 주장하지 않는다. 기록: 원시 결과 JSON/CSV, 설치 버전, 명령, 실패 원인, 반복 편차를 보존.

## 의사결정 게이트

필수: 지도/라우트/공동 세션 기능 동등성, 클라이언트 비밀 노출 없음, PWA 및 deep link, 운영 가능한 비용, 보안 업데이트. 통과 후보에 대해 반응성 25%, 구현·유지보수 25%, 운영 및 생태계 20%, SEO/확장 15%, 기술 학습 15%로 평가(기준안). 실측 차이가 작거나 불확실하면 Vite 기준안 유지. SSR이 초기 유입에 필수임이 검증되거나 Start가 운영·개발 편의에서 명확히 우위이면 ADR 변경 제안. 평가표와 근거를 사용자에게 보고한 뒤 승인.
