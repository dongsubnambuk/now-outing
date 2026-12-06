# T01 프론트엔드 프레임워크 비교 실험

**mock 벤치마크다.** 장소·영업·가격·이동 시간은 모두 fixture이고, 지도는 SVG 자리표시, 실시간은 로컬 SSE 서버다. 정식 서비스 코드가 아니다. 결과와 해석은 `docs/03-stack-benchmark.md` 'T01 실측 결과'에 있다.

## 구성

| 경로               | 내용                                                                                                                                                                               |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/`          | 세 앱이 똑같이 쓰는 fixture, zod 스키마, API 클라이언트(TanStack Query `queryOptions`), SSE 훅, 화면(`@now/ui`), 계측                                                              |
| `server/server.ts` | 공용 mock API. 지연 `LATENCY_MS`(기본 100ms), CORS, SSE, 코스 생성(세션당 하나, 멱등), 테스트 제어(reset/script/burst/drop)                                                        |
| `vite/`            | 후보 A: React + Vite 8 + TanStack Router(코드 기반 라우트), SPA                                                                                                                    |
| `start/`           | 후보 B: TanStack Start(파일 라우트), 지역·홈·코스 SSR + Query dehydrate. 세션 화면은 `ssr: false`                                                                                  |
| `next/`            | 후보 C: Next.js App Router. 서버 컴포넌트에서 Query prefetch + `HydrationBoundary`, 화면은 클라이언트 컴포넌트. 검색값은 `history.replaceState`(Next 문서의 네이티브 history 연동) |
| `bench/`           | 공통 기능 spec(`spec.ts`, `spec-run.ts`), 측정(`measure.ts`), 복잡도(`complexity.ts`), 원시 결과(`results/`)                                                                       |

세 앱의 차이는 라우팅, 데이터 선로딩, URL 검색 동기화, 렌더링 모델뿐이다. 화면 컴포넌트와 데이터 코드는 같다.

라우트(세 앱 동일): `/` 홈, `/r/:region?cat=&q=` 지역(지도 마커 200, 목록 100, 필터·검색 URL 동기화), `/j/:token` 초대 세션(SSE), `/c/:id` 코스.

## 실행

```bash
pnpm install --frozen-lockfile
```

```bash
node experiments/frontend/server/server.ts
```

```bash
pnpm --filter @now-exp/vite build && pnpm --filter @now-exp/vite start
```

Start는 `cd experiments/frontend/start && npx vite build && npx vite preview --port 4402`, Next는 `pnpm --filter @now-exp/next build && pnpm --filter @now-exp/next start`.

측정 전체:

```bash
cd experiments/frontend/bench && node spec-run.ts && RUNS=5 node measure.ts all && node complexity.ts
```

Playwright는 컨테이너에 사전 설치된 전역 패키지와 Chromium을 쓴다. Lighthouse는 `CHROME_PATH=/opt/pw-browsers/chromium`으로 실행한다.

## 실행 조건과 한계

- Start의 운영 서버는 `vite preview`로 띄웠다. 실제 배포는 호스팅 어댑터(Nitro 등)가 필요하다. Vite SPA도 `vite preview`(정적 서버)다. 둘 다 압축하지 않으므로 gzip/brotli 크기는 응답 본문을 직접 압축해 계산했다(세 앱 같은 방식)
- 클라우드 컨테이너(4코어, 공유 CPU)에서 측정했다. 같은 PC 조건이 아니라 같은 컨테이너 조건이다
- 실제 지도 SDK, 실제 Supabase Realtime, 실제 기기, RUM(INP)은 측정하지 않았다
