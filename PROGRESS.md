# 진행 현황 — 2026-12-08 (Phase 0 진행 중)

| 단계 | 상태 |
|---|---|
| 시장·요구사항·전국 구조·기술 설계 | 문서 초안 작성 |
| 이전 추천 엔진 PoC | 참고 ZIP 포함 |
| 이전 데이터 파이프라인 PoC | 참고 ZIP 포함 |
| T00 환경·PoC 감사 | DONE (2026-12-04, 클라우드 컨테이너). npm/GitHub 접속 정상 — 이전 EAI_AGAIN 차단 해소 |
| T00-UI UI 도구 설치·검증 | DONE (Mobbin·Figma 제외 → BLOCKED: 계정/유료). design/TOOLS_STATUS.md |
| T01-UI D0 레퍼런스 조사 | DONE 1차 (무료 대체 경로, 30건). 진행/재계산 실제 앱 화면은 NO_EVIDENCE |
| T01-UI D1 디자인 방향 | DONE. A/B 반려 → C/D 제출 → **승인(2026-12-04)**: C 라이트 + D 스타일 다크 + Pretendard (ADR-019) |
| D2 디자인 시스템 `packages/ui` | DONE (갤러리 기준). 토큰·컴포넌트·Playwright QA 완료. 실제 기기 미검증. production 화면 미작성 |
| 프레임워크 실측 비교 (T01) | DONE (mock 벤치마크, 2026-12-04). 기능 14/14 동등. ADR-021 **승인(2026-12-04)**: Vite + TanStack Router 유지 |
| API 제공처 계약 확인 (T02) | DONE(공식 문서·키 없는 실측 기준, 2026-12-04). docs/15. TMAP 유료 단가·지도 결합 조항·헤더명은 미확인 |
| 전국 데이터 샘플링 (T03) | PARTIAL. 표준데이터(축제·공연행사)·상가(상권)정보 파일은 16개 시도 실측 완료. TourAPI·TMAP 실호출은 **BLOCKED(인증키 없음)**. 상가 API는 실키 호출 2회로 정상·데이터 없음 응답 확인(2026-12-07, 사용자 PC) |
| 저장소·CI·공통 계약 (T04) | DONE(2026-12-06). apps/web 골격, packages/contracts, CI. GitHub Actions 실행 성공(run 47718899642) |
| DB/RLS/Auth (T05) | DONE(2026-12-07). 로컬 스택 통합 테스트 43/43. 호스팅 프로젝트(서울) 마이그레이션 적용·익명 로그인 켬 확인(읽기 전용 점검). 운영 쓰기 smoke test는 미실행 |
| 전국 데이터 수직 슬라이스 (T06) | DONE(로컬 기준, 2026-12-07). 표준데이터 축제·공연행사 수집 → 검증·격리 → upsert → PostGIS 검색. 실제 전국 파일 로컬 적재 178건. **호스팅 DB 적재·법 해석은 사용자 확인 필요**. TourAPI·상가는 키 없음 |
| 상시 장소: 카페·음식점·놀거리 (T06b) | DONE(로컬 기준, 2026-12-07). 상가(상권)정보 파일 → 업종 허용 목록 → upsert → `search_places`. 전국 857,876곳 로컬 적재, 16개 시도 모두 검색됨. 호스팅은 파일 적재 대신 T06c 방식(용량 541MB > 무료 500MB, ADR-026·027) |
| 상시 장소 호스팅: API 반경 조회 + 캐시 (T06c) | 구현(로컬, 2026-12-07). Edge Function `places-nearby` → 격자 셀 → 상가 OpenAPI → DB 캐시(상한·LRU) → `search_places`. 가짜 API로 테스트, 실키 응답 구조 확인 완료. **Edge 런타임 로컬 기동 미실행, 호스팅 적용·배포는 사용자 승인 필요**(ADR-027) |
| 축제·공연행사 API 일일 동기화 (T06d) | 구현(로컬, 2026-12-07). pg_cron(매일 03:17) → Edge Function `events-sync` → 표준데이터 API 전국 전체 → T06 정규화·수집 RPC. 가짜 API로 테스트. 실키 응답 구조·전국 전체 조회 확인 완료(저장 건수 파일과 같음). **Edge 런타임 로컬 기동 미실행, 호스팅 적용·배포·비밀 등록은 사용자 승인 필요**(ADR-028) |
| 홈·발견·지역 선택 (T07) | 구현(2026-12-08). 목록 우선(지도 BLOCKED), 현재 위치·시군구 선택, 행사·가게 목록, 상세 시트, 빈·오류·오프라인·권한 거부 상태. 테스트 fixture로 e2e·렌더 QA 통과. **호스팅 화면 연결·웹 호스팅 미정**(ADR-029) |
| 외출방 만들기·초대·참여 (T08) | 구현(2026-12-08). 조건 입력 → 외출방 → 초대 링크 → 참여 → 재입장·정원·만료·나가기·취소. 실제 로컬 스택에서 브라우저 4개로 확인. 실시간은 T09(지금은 15초 다시 읽기). **호스팅 마이그레이션 반영은 `pnpm deploy:hosted` 필요**(ADR-030) |
| T09 이후 | TODO |
| 실제 사용자 검증/공개 배포 | TODO |

현재 작업: Phase 0. `START_HERE.md`의 프롬프트부터 실행. 실제 개발은 Claude Code 담당. 기존 PoC를 참고하되 production 구현으로 간주하지 않는다.

## 작업 기록

### 2026-12-04 / T00, T00-UI, D0, D1
- 변경 파일: `.mcp.json`(Linux 형식, 버전 고정), `scripts/mcp.windows.example.json`, `scripts/setup-ui-tools.sh`(신규), `scripts/setup-ui-tools.ps1`(마켓플레이스 이름 수정, 버전 고정), `.claude/settings.json`, `.claude/skills/*`(외부 5종 + LICENSE), `skills-lock.json`, `.gitignore`, `design/*`, `prototypes/d1-directions/*`, `reference/poc-regression-log-cloud-2026-12-04.txt`, ADR-014~017
- 환경: Claude Code 2.1.336 원격 컨테이너(Linux, root), Node v22.23.5, npm 10.9.9, pnpm 10.28.0, git 2.43.0, Python 3.13.18, Playwright 1.63.0 + Chromium 1243(사전 설치). 네트워크: npm, GitHub, 공개 웹 모두 접속됨(에이전트 프록시 경유)
- 실행 명령: PoC `npm install typescript@5.8.3 && npm test`(임시 디렉터리). 스킬 설치 명령은 `scripts/setup-ui-tools.sh`. MCP 검증은 `claude -p --model sonnet --allowedTools "mcp__playwright__*,mcp__shadcn__*"`(신규 세션). 시안 렌더링은 `node prototypes/d1-directions/render.cjs`
- 테스트/실측 결과:
  - PoC 회귀 **32/32 pass, exit 0** (`reference/poc-regression-log-cloud-2026-12-04.txt`)
  - Playwright MCP·shadcn MCP 신규 세션 `connected` 및 도구 호출 성공 (`design/reviews/T00-UI-mcp/verify-log.txt`)
  - D1 시안 2종 × 4화면: 320/360/390 가로 넘침 0, 44px 미만 터치 0, axe 위반 0, Impeccable detect 0 (`design/reviews/D1-directions/`)
- 미실행/차단:
  - Mobbin(유료 Pro 이상 + OAuth), Figma(계정·좌석 한도): 사용자 결정 필요
  - 이 작업 세션 안에서 프로젝트 스킬 Skill 도구 호출 불가(세션 시작 후 생성). SKILL.md를 직접 읽고 수행했다. 신규 세션에서는 로드를 확인했다
  - Windows 설치 스크립트는 실행하지 않았다
  - 프레임워크 비교(T01), API 계약(T02), 전국 데이터 샘플링(T03)은 이번 작업 범위 밖이다. 계획은 유지한다(docs/03, docs/05)
- 다음 작업 / 사용자 승인 필요:
  1. 디자인 방향 A/B/혼합 선택, 서체(OS 기본 vs Pretendard), 다크 모드 포함 여부
  2. Mobbin·Figma 연결 여부(비용)
  3. 승인과 별개로 T01 프레임워크 비교 실험(`experiments/frontend/{vite,start,next}`, 중립 UI)과 T02/T03 데이터 계약·커버리지 검증 진행

### 2026-12-04 / D0-2, D1-2 (A/B 반려 후 재작업)
- 요청: "디자인 다 별로인데 uibowl.io, wwit.design, notefolio.net(UI/UX), gdweb.co.kr 다 찾아서 다시 UI 초안 잡아봐"
- 변경 파일: `design/REFERENCES.md`(R2 섹션), `design/DESIGN.md`(C/D 추가, A/B 반려 표시), `DECISIONS.md`(ADR-017 반려, ADR-018), `prototypes/d1-directions-v2/*`(신규), `design/reviews/D1-2-directions/*`
- 조사: wwit 8개 페이지, notefolio 작업 2건 상세(POP!KON, CLOG) + 검색 목록, GDWEB MOBILE 부문 + 모잇·포동다이어리 스토어. 스크린샷은 저장소 밖(scratchpad)에만 둔다
- 접근 제한: uibowl은 Vercel 봇 차단 403과 회원 전용 그리드 때문에 실제 화면을 보지 못했다(우회하지 않음). GDWEB은 robots.txt가 일반 봇을 막아 지정 범위의 몇 페이지만 열었다. 금요미식회는 http 링크라 열리지 않았다
- 실행 명령: `node prototypes/d1-directions-v2/render.cjs design/reviews/D1-2-directions <axe.min.js> CD`, `.claude/skills/impeccable/scripts/impeccable detect --json prototypes/d1-directions-v2`
- 결과: 시안 2종 × 4화면, 320/360/390/768 가로 넘침 0, 44px 미만 터치 0, axe 위반 0(390), 콘솔 오류 0, Impeccable detect 0. 수정 이력 11건은 `design/reviews/D1-2-directions/README.md`
- 미실행: 실제 터치·포커스 트랩·키보드 방향키, 실제 지도 SDK, 모션, Impeccable critique(승인 후)
- 사용자 승인 필요: 방향 C/D/혼합, 서체(OS 기본 vs Pretendard), 다크 모드 포함 여부. uibowl 화면이 꼭 필요하면 사용자 구독 계정으로 직접 확인해야 한다

### 2026-12-04 / D2 디자인 시스템
- 요청: "C로 가고 다크모드는 D 스타일로, Pretendard 써줘" → 디자인 시스템·공통 컴포넌트, Playwright 검증, Impeccable·WDG 리뷰
- 변경 파일:
  - 루트: `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.npmrc`(save-exact, engine-strict), `tsconfig.base.json`, `biome.json`, `.gitignore`
  - `packages/ui/*`: 토큰, 형식 함수, 컴포넌트 13파일, 스타일, 갤러리, `gallery/qa.cjs`, 테스트
  - 문서: `design/DESIGN.md`(승인 기록, 토큰, 컴포넌트), `DECISIONS.md`(ADR-018 승인, ADR-019, ADR-020), `design/THIRD_PARTY_NOTICES.md`(Pretendard), `design/TOOLS_STATUS.md`
- 의존성: 모두 정확한 버전으로 lockfile에 고정. React 19.3.1, TypeScript 7.0.2, Vite 8.3.8, Vitest 5.1.1, jsdom 31.0.1, Biome 2.6.8, axe-core 4.14.0, pretendard 1.3.9
- 실행 명령과 결과 (실제 실행):
  - `pnpm -r typecheck`: 통과
  - `pnpm lint`: 오류·경고 0
  - `pnpm -r test`: 54/54 통과
  - `pnpm --filter @now/ui build`: 성공
  - `node packages/ui/gallery/qa.cjs design/reviews/D2-design-system`: 렌더 60건 이슈 0, axe 12건 위반 0, 상호작용 38/38 통과
  - Impeccable detect: 파일 0건, URL 12건 중 advisory 2건(갤러리 전용 화면, 수용)
  - WDG: 수정 2종(로딩 문구 3곳, 워드마크 번역 방지), 예외 4건 기록
- 상세: `design/reviews/D2-design-system/README.md` (수정 이력 10건)
- 미실행/차단:
  - 실제 기기(iOS Safari, Android Chrome)
  - 실제 지도 SDK
  - production 라우터·데이터 연결 화면
  - Impeccable critique/audit 전체 리뷰
- 다음 작업:
  1. T01 프레임워크 실측 비교. `@now/ui`를 공통 UI로 쓸 수 있다
  2. T02/T03 API 계약·전국 데이터 검증
  3. production 화면은 T01 결정 후 시작한다
- 사용자 결정 필요: Mobbin·Figma 연결 여부(비용)

### 2026-12-04 / T01 프레임워크 비교
- 요청: "now-outing에 push하고 T01 진행해"
- push: `dongsubnambuk/now-outing`의 `claude/now-phase0` 브랜치. 원격 초기 커밋(README)을 병합해 main으로 PR을 열 수 있다. main에는 push하지 않았다
- 변경 파일:
  - `experiments/frontend/{shared,server,vite,start,next,bench}`(신규)
  - `pnpm-workspace.yaml`(experiments 추가), `package.json`(루트 스크립트는 packages만, `exp:typecheck` 추가), `biome.json`(experiments 포함), `.gitignore`(.next, .tanstack)
  - 문서: `docs/03`(T01 실측 결과), `DECISIONS.md`(ADR-003 상태, ADR-021)
- 버전: 7일 이상 지난 최신 안정판. React 19.3.1, Vite 8.4.0, TanStack Router 1.170.46, Query 5.108.4, Start 1.169.7, Next 16.4.6, zod 4.6.7, Lighthouse 13.6.0
- 실행 명령과 결과 (실제 실행):
  - `node experiments/frontend/bench/spec-run.ts`: 세 앱 14/14
  - `RUNS=5 node measure.ts all`: build, load, lighthouse, filter, realtime, hmr 완료
    - seo는 1차 실행 때 hmr 단계가 Next 빌드 산출물을 지워 실패했다. 재빌드 후 `node measure.ts seo`로 다시 실행했다
  - `node complexity.ts`
  - `pnpm audit`: 취약점 0
  - `pnpm exp:typecheck`: 통과
  - `pnpm lint`: 오류 0
- 측정 중 발견한 문제:
  - 1차 측정 도중 lint가 세 앱 모두 컴포넌트 안에서 Link 컴포넌트를 만드는 문제를 찾았다(렌더마다 재마운트 가능)
  - 측정을 중단하고 모듈 수준 컴포넌트와 useMemo로 고쳤다. 수정 뒤 전체를 다시 측정했다. 1차 결과는 버렸다
- 주요 결과(상세 `docs/03`):

  | 항목 | Vite | Start | Next |
  |---|---|---|---|
  | JS gzip | 137.9KB | 153.9KB | 191.0KB |
  | 필터 p95 (CPU 4x) | 185ms | 185ms | 244ms |
  | 실시간 p95 | 약 25ms | 약 25ms | 약 25ms |
  | LCP | 906ms | 2,260ms | 1,413ms |
  | SSR HTML | 없음 | 있음 | 있음 |
- 미실행/한계:
  - 실제 기기와 망, INP(RUM)
  - 지도 SDK 2차 실험(T02 이후)
  - Supabase Realtime 실연동
  - PWA
  - Start 실제 배포 어댑터
- 사용자 승인: ADR-021 승인(2026-12-04, 사용자 "ㄱㄱ"). Vite 유지, Start는 SEO 확장 경로, Next 제외. T04 시작 가능
- 다음 작업: T02 API 제공처 계약 확인, T03 전국 데이터 샘플링(인증키 필요 시 BLOCKED)

### 2026-12-04 / T02 제공처 계약 확인, T03 표본 조사
- 변경 파일: `docs/15-provider-contracts.md`(신규), `docs/05-data.md`, `docs/12-evidence.md`, `README.md`, `experiments/data/*`(신규 패키지 `@now-exp/data`), `pnpm-workspace.yaml`, `biome.json`, ADR-022(제안)
- 근거 수집: 공공데이터포털 데이터 페이지 4종, 첨부 매뉴얼(TourAPI 활용매뉴얼 v4.4 docx, 상가 OpenAPI 활용가이드 260805 hwp → pyhwp 0.1b15로 변환, 스크래치에서만 사용), TMAP API·대중교통 약관과 경로 문서. 표준데이터 CSV 2종은 포털 다운로드 버튼으로 받았다(CAPTCHA 없음). 원본은 커밋하지 않았다
- 실측:
  - data.go.kr 키 전달: 헤더(`Authorization`, `serviceKey`)는 무시되고 쿼리 `serviceKey`만 인식(더미 값으로 코드 20 vs 30 확인)
  - 오류 봉투: 키 없음 HTTP 401 코드 20, 미등록 키 HTTP 403 코드 30. TMAP 미인증 HTTP 401
  - 표준데이터: 축제 1,390건 중 진행·예정 31건, 공연행사 10,790건 중 186건. 대전·세종은 둘 다 0건. 세종 공연행사 좌표 0%
- 발견:
  - TourAPI v4.4에서 areaCode 삭제, 법정동 코드·신분류체계로 대체
  - 2026-07-01 광역자치단체 16개(전남광주통합특별시). ADR-001과 충돌 → ADR-022 제안
  - 운영시간·요금은 모든 공공 API에서 자유 텍스트이거나 없음
  - TMAP 응답 24시간 이상 저장·사용 금지, 대중교통 무료 일 10건
- 테스트: `@now-exp/data` 14/14 pass(node:test), typecheck 통과, `biome check .` 오류 0(기존 설정 deprecated 안내 1건)
- 미실행/차단:
  - TourAPI·상가 실호출: 인증키 없음. `live-sample.ts`는 작성만 했고 실행하지 않았다(키 없을 때 종료 코드 3 확인)
  - data.go.kr 키는 쿼리 파라미터라 이 환경의 네트워크 비밀(헤더 주입)로 넣을 수 없다
  - TMAP: 가입·앱키 없음
- 사용자 결정 필요:
  1. ADR-022 승인(전국 = 현행 광역자치단체, 현재 16개)
  2. data.go.kr 키 실호출 방법: 개인 환경의 환경 변수로 넣기 vs 사용자 PC에서 스크립트 실행
  3. TMAP 가입 여부(무료 한도 내 검증)
- 다음 작업: T04(Vite 기준 저장소·CI). 키가 생기면 T03 실호출을 병행한다

### 2026-12-06 / ADR-022 승인, T04 저장소·CI·공통 계약
- ADR-022 승인 기록(사용자 "ADR-022 승인"). docs/01·05·10·11·12·15, START_HERE의 '17개 시도' 표현을 '전국 광역자치단체(현재 16개)'로 바꿨다. ADR-001 원문은 이력으로 남겼다
- PR #1(claude/now-phase0 → main)은 병합됨. 같은 브랜치를 main에서 다시 이어 작업한다
- 변경 파일: `apps/web/*`(신규), `packages/contracts/*`(신규), `.github/workflows/ci.yml`, `.env.example`, `.node-version`, 루트 `package.json` 스크립트(apps 포함, `check`, `e2e`), `pnpm-workspace.yaml`(apps/*), `biome.json`(apps), `packages/ui/package.json`(vite 8.4.0, vitest 5.1.2), `.gitignore`, ADR-023
- 실행 결과(로컬, 원격 컨테이너 Node 22.23.5):
  - `pnpm install --frozen-lockfile` 통과
  - `pnpm lint` 오류 0(기존 설정 deprecated 안내 1건)
  - `pnpm typecheck` 통과(apps/web, packages/contracts, packages/ui)
  - `pnpm test`: contracts 11/11, ui 54/54, web 7/7
  - `pnpm build`: ui 갤러리, web(초기 JS 132.7KB gzip, 라우트별 청크 분리)
  - `pnpm e2e`(Playwright 1.65.1, 사전 설치 Chromium): 4/4. 초대 deep link 직접 열기·새로고침, no-referrer, 404와 복귀, 390px 가로 넘침 0
  - `pnpm exp:typecheck` 통과
  - 라이트·다크 스크린샷 육안 확인(골격 화면 3종)
  - GitHub Actions run 47718899642(ubuntu-24.04): install → lint → typecheck → test → build → Playwright 설치 → e2e 전 단계 success, 1분 13초
- 미검증:
  - 실제 정적 호스팅의 SPA fallback(호스팅 미선정. vite preview 기준만 확인)
  - PWA, CSP 헤더(호스팅 선정 때)
- 범위 밖: 홈·탐색·세션 실제 화면(T07~), DB·RLS(T05), domain·providers 패키지
- 다음 작업: T05 DB/RLS/Auth. Supabase 프로젝트 생성·연결은 외부 시스템 쓰기라 사용자 승인이 필요하다. 로컬 Supabase CLI(Docker) 가능 여부부터 확인한다

### 2026-12-07 / T05 DB·RLS·익명 인증·세션 골격
- 요청: "PR 만들고 T05 진행해". PR: https://github.com/dongsubnambuk/now-outing/pull/2
- 완료 조건(작업 전 정의): 마이그레이션 적용, 직접 쓰기 차단, 활성 참여자만 읽기, 초대 해시 비노출, 생성·초대·참여·이탈·취소·snapshot RPC, 익명 로그인 실호출, 권한·동시성 테스트를 실제 DB로 실행
- 환경: 컨테이너에서 `dockerd`를 직접 띄우고 Supabase CLI 3.4.0(npm, 정확한 버전)으로 로컬 스택을 올렸다. 이미지는 public.ecr.aws에서 받음. 호스팅 Supabase에는 접속·생성하지 않았다
- 변경 파일:
  - `supabase/config.jsonc`(project_id now-outing, 익명 로그인 켬, 불필요 서비스 끔), `supabase/migrations/20261207000001_core_tables.sql`·`000002_rls.sql`·`000003_session_rpc.sql`
  - `packages/db`(신규): 생성 타입 `src/database.types.ts`, 통합 테스트 3파일
  - `packages/contracts/src/session-api.ts`(RPC 응답·snapshot 스키마, `errorCodeFromRpc`), 계약 테스트 3건 추가
  - 루트 `package.json`(supabase 3.4.0, `db:start|stop|reset|lint|test`), `pnpm-workspace.yaml`(supabase postinstall 허용), `biome.json`(생성 타입 제외), `.github/workflows/ci.yml`(`db` 잡), ADR-024, docs/06·07 현재 구현 메모, README
- 실행 결과(실제 실행):
  - `pnpm db:reset`: 마이그레이션 3개 적용
  - 익명 로그인 실호출(로컬 GoTrue): `is_anonymous=true`, role `authenticated`
  - `pnpm db:test`: **43/43 통과**(auth-rls 10, session-rpc 30, concurrency 3). PostgREST·GoTrue를 거치는 supabase-js 2.119.2 호출
  - `pnpm db:lint`: plpgsql_check 오류·경고 0(public, private). `db advisors` warn 이상 0. INFO 중 FK 인덱스 2건은 인덱스 추가로 해소. 남은 INFO: 빈 DB의 미사용 인덱스, 정책 없는 RLS 테이블 2개(의도: 클라이언트 접근 0)
  - `pnpm check`: lint 오류 0, typecheck 통과, 단위 테스트 contracts 14/14·ui 54/54·web 7/7, build 성공
  - GitHub Actions run 47720846423(push)·47720850851(PR): `check` 잡과 `db` 잡(로컬 스택 기동 → lint·advisors → 생성 타입 일치 → 통합 테스트) 모두 success
- 변이 검증(수동, 커밋하지 않음): join_session의 세션 행 잠금을 빼고 count와 insert 사이에 0.3초 지연을 넣으면 정원 3명 세션에 6명이 모두 들어가 동시성 테스트가 실패했다. 잠금을 두고 같은 지연을 넣으면 통과했다. 지연이 없으면 잠금을 빼도 통과한다(트랜잭션이 짧아 겹치지 않음). 즉 CI의 동시성 테스트는 회귀를 항상 잡지는 못한다
- 미실행/미검증:
  - 호스팅 Supabase 프로젝트 생성·연결·마이그레이션(외부 시스템 쓰기, 사용자 승인 필요)
  - 웹 앱의 Supabase 클라이언트·익명 로그인 연결(세션 생성 화면 T08에서)
  - Realtime 채널 권한·Broadcast(T09), 만료 상태 표시·보존 삭제 작업(pg_cron 등), 멱등 키 정리
  - itineraries·preferences·constraints·places 등 나머지 테이블(T06·T09·T10)
  - `pnpm e2e`는 웹 코드 변경이 없어 이번에 다시 돌리지 않았다(CI에서 실행)
- 사용자 결정 필요:
  1. 호스팅 Supabase 프로젝트 생성 여부(무료 요금제, 리전). 생성 전까지는 로컬·CI에서만 검증한다
  2. ADR-024의 잠정 수치(생성 1시간 10개, 외출 24시간 이하 등)
- 다음 작업: T06 전국 데이터 수직 슬라이스(ingest → validate → upsert → PostGIS 검색). TourAPI 키가 없으면 표준데이터 파일 기준으로 진행한다

### 2026-12-07 / 호스팅 Supabase 연결
- 사용자가 Supabase 프로젝트를 만들었다. 처음 만든 도쿄(ap-northeast-1) 프로젝트는 개인정보 국외 이전(docs/09)과 리전 변경 불가 때문에 쓰지 않기로 하고, 서울(ap-northeast-2) 프로젝트 `now-outing`(ref `owtktoesmnwlavulujux`)로 다시 만들었다
- 사용자 PC에서 실행: `supabase login` → `supabase link --project-ref owtktoesmnwlavulujux` → `supabase db push --remote`. CLI 3.x는 기본 대상이 로컬이라 `--remote`가 필요하다. 이 컨테이너는 Postgres 포트(5432)가 막혀 있어 push를 할 수 없다
- 대시보드: 익명 로그인 켬. Captcha는 웹 앱 연동(T08) 전까지 끔. Confirm email은 기본값(익명 로그인과 무관)
- 이 컨테이너에서 공개(publishable) 키로 한 읽기 전용 점검(쓰기 없음):
  - `/auth/v1/settings`: `anonymous_users: true`
  - anon 역할로 6개 테이블 읽기: 모두 `42501` 권한 거부(HTTP 401)
  - anon 역할로 `get_session_snapshot` 호출: `42501` 권한 거부 → 함수는 있고 실행 권한은 막힘
- 미실행: 운영 DB 쓰기 smoke test(익명 로그인 → 세션 생성 → 취소). 실제 익명 사용자와 세션이 생기므로 사용자 승인 후 실행한다
- 미결정: 운영 익명 로그인 한도(기본 30/시간/IP 유지 중), Captcha 제공처, 도쿄 프로젝트 삭제
- 키: publishable 키는 브라우저 공개용이라 사용자 PC의 `apps/web/.env.local`에만 둔다. 저장소에 넣지 않았다

### 2026-12-07 / T06 전국 데이터 수직 슬라이스
- 요청: "T06 진행해"
- 완료 조건(작업 전 정의): 표준데이터 축제·공연행사 → 정규화·검증(격리) → 출처 ID upsert(완전 스냅샷일 때만 미관측 비활성) → PostGIS 반경 검색(출처·품질 포함). 가상 fixture로 단위·통합 테스트, 실제 전국 파일은 로컬 DB에만 적재해 실측
- 이용허락 확인: 데이터 페이지에 표기 없음. 공공데이터법 제3조 제4항·제17조 제1항 제2호 원문을 국가법령정보센터에서 확인(시행 2026-08-28). 사실 필드만 저장하기로 하고 ADR-025에 기록(사용자 확인 필요)
- 변경 파일:
  - `packages/providers`(신규): CSV 파서·시도 코드표(experiments/data에서 검토 후 이관), 디코딩(UTF-8 → EUC-KR, U+FFFD 집계), 표준데이터 정규화·검증, 가상 fixture 2개(`[가상]` 표기)
  - `supabase/migrations/20261207000004_places_activities.sql`, `20261207000005_ingest_search_rpc.sql`
  - `scripts/ingest`(신규, 서버 전용): `run.ts`, `cli.ts`. 루트 `pnpm ingest:std`
  - `packages/contracts/src/activity-search.ts`(검색 응답 스키마)
  - `packages/db/test/places-ingest.test.ts`, `packages/db/bench/search-by-region.ts`, `bench/results/t06-local-2026-12-07.json`
  - 문서: ADR-025, docs/04·05·06·15 현재 구현, README, `.env.example`(SUPABASE_URL), `experiments/data/README.md`
- 실행 결과(실제 실행):
  - `pnpm --filter @now/providers test` 19/19
  - `pnpm db:test` 64/64(T05 43 + T06 21): 수집·멱등·스냅샷 비활성·축소 방지·종료 비활성·동시 실행 1개·권한·검색 필터·입력 검증
  - `pnpm db:lint`: 오류·경고 0, advisors warn 이상 0
  - `pnpm check`: lint 오류 0, typecheck 통과, 단위 테스트 contracts 14·providers 19·ui 54·web 7, build 성공
  - 실제 전국 파일 로컬 적재(기준일 2026-12-07, 입력 SHA-256은 T03과 같음):
    - 축제 1,390행 → 저장 26, 격리 7(좌표 없음 5, 종료<시작 2), 종료 1,357
    - 공연행사 10,790행 → 저장 152, 격리 10(중복 4, 종료<시작 4, 좌표 없음 2), 종료 10,628
    - 처음에 공연행사 파일이 엄격한 EUC-KR 디코딩에서 실패했다. 읽을 수 없는 글자 2개가 소개 글 쪽에 있어 비엄격 디코딩 + 저장 필드 U+FFFD 격리로 바꿨다
    - 시도별 저장: 대전·세종 0건. 나머지 14개 시도는 1건 이상
  - 검색 실측: 시·도청 부근 근사 기준점 17곳, 반경 30km·30일, 102회 p50 3ms·p95 6ms. EXPLAIN ANALYZE에서 `places_location_gist` 사용
  - GitHub Actions run 47728358204: `check`·`db` 잡 모두 success
- 테스트 실수 2건(코드 문제 아님): 합성 CSV의 `\r` 미제거, 기준일 전 종료 건수 기대값 오류. 고친 뒤 통과
- 미실행/미구현:
  - 호스팅 DB 적재(운영 DB 쓰기, 사용자 승인 필요)
  - TourAPI·상가정보(키 없음), 상시 장소 운영시간, 교차 출처 병합, 정기 수집 실행, 이미지
  - 지역 검색 화면(T07)
- 사용자 결정 필요:
  1. ADR-025의 저장 범위(사실 필드만)와 법 조항 해석 확인
  2. 호스팅 DB에 표준데이터 적재 여부(로컬과 같은 명령, service_role 키는 사용자 PC 환경 변수로)
  3. 데이터 부족 지역(대전·세종 0건) 보완: TourAPI 키 발급이 가장 직접적이다
- 다음 작업: T07 홈·탐색·지역 선택(UI 워크플로 v1.3 적용)

### 2026-12-07 / T06b 상시 장소(카페·음식점·놀거리)
- 요청: "공연행사뿐만 아니라 카페나 식당 등등 놀거리도 넣어야지 이렇게 되면 그냥 공연 행사 탐색뿐이잖아"
- 완료 조건(작업 전 정의): 키 없이 받을 수 있는 상가(상권)정보 파일로 카페·음식점·놀거리를 장소 검색에 넣는다. 업종 허용 목록 → 검증·격리 → upsert(완전 스냅샷 비활성) → 반경 검색. 가상 fixture로 단위·통합 테스트, 실제 전국 파일은 로컬 DB에만 적재해 용량·속도를 실측
- 출처 확인: 데이터 페이지(15083033) 이용허락범위 "제한 없음", 무료, 분기 갱신, 파일 기준 2026-09-30. 포털 다운로드 버튼과 같은 경로(`selectFileDataDownload` → `check-limit` → `fileDownload`)로 받음. CAPTCHA 요구 없음(`needCaptcha:false`). zip 349MB, 시도별 CSV 17개, UTF-8. 원본은 커밋하지 않았다
- 원천 분석(전국 2,753,778행): 음식 815,570, 예술·스포츠 115,472. 카페 119,065(대전 3,732, 세종 844). 상가업소번호 중복 0, 음식·여가 업소 좌표 이상 0
- 변경 파일:
  - `packages/providers/src/commercial-stores.ts`(업종 허용 목록·행 단위 정규화), 가상 fixture `sbiz-stores.sample.csv`, 테스트 5건
  - `supabase/migrations/20261207000006_store_places.sql`: `data_sources.entity`, 상가 출처 행, `places.category_detail`·`floor`, `place_sources.last_seen_run_id`, `ingest_place_upsert`, `ingest_finish`(장소 출처 분기), `search_places`, 행사 수집 RPC가 장소 출처에 쓰지 못하게 하는 트리거, `search_activities` 출처 목록을 행사 출처로 한정, 전체 GIST 인덱스 → 활성 부분 인덱스
  - `scripts/ingest/src/stores.ts`(스트리밍 수집), `cli.ts`(`stores` 종류, zip 직접 읽기), 루트 `pnpm ingest:stores`
  - `packages/contracts/src/place-search.ts`
  - `packages/db/test/store-places.test.ts`(15건), `bench/places-by-region.ts`, `bench/results/t06b-local-2026-12-07.json`
  - 문서: ADR-026, docs/05·06·15, README
- 실행 결과(실제 실행):
  - `pnpm --filter @now/providers test` 24/24
  - `pnpm db:test` 79/79(T05 43 + T06 21 + T06b 15)
  - `pnpm db:lint`: 오류·경고 0, advisors warn 이상 0
  - 전국 파일 로컬 적재: 2,753,778행 → 허용 업종 857,876곳 저장, 격리 0, 업종 제외 1,895,902. 첫 적재 139초, 재적재 100초(바뀐 장소 0, 다시 쓴 장소 행 0)
    - 분류: 음식점 555,273, 카페 119,065, 주점 66,505, 빵·디저트 42,471, 오락 40,017, 스포츠·레저 34,545
    - 시도: 16개 모두 5,227곳(세종) 이상
  - 용량: 빈 DB 21MB → 첫 적재 후 541MB → 재적재 후 656MB(VACUUM 후). Supabase 무료 한도 500MB 초과
  - 검색: 시·도청 부근 17곳 × 3가지(전체 1km, 카페 1km, 놀거리 3km) 306회 p50 9ms·p95 21ms. 대전시청 카페 1km 288곳, 세종시청 60곳, 경북도청 24곳
  - GitHub Actions run 47739546547: `check`·`db` 잡 모두 success
- 문제와 수정:
  - 첫 측정에서 DB 656MB. 중복 GIST 인덱스 삭제, 출처 행의 URL·매핑 버전 반복 저장 제거로 첫 적재 541MB
  - 같은 파일 재적재가 86만 장소 행을 모두 다시 써서 용량이 늘었다. 값이 바뀐 행만 쓰도록 고쳤다
  - 리셋 직후 첫 적재 한 번이 4.8만 건에서 statement timeout(통계 없음으로 나쁜 계획). 배치 시작 시 통계가 많이 낡았으면 ANALYZE하도록 고친 뒤 처음부터 다시 적재해 성공
  - `search_activities`가 상가 출처까지 출처 목록에 넣어 T06 테스트 1건 실패. 행사 출처로 한정
- 미실행/미구현:
  - 호스팅 DB 적재(운영 DB 쓰기 + 용량 문제, 사용자 결정 필요)
  - 운영시간·가격(원천에 없음), 사진, TourAPI 관광지·문화시설, 상가 업소와 행사 장소 중복 병합
- 사용자 결정: ADR-026 (7) 호스팅 방식 → (c) API 반경 조회(2026-12-07, T06c)
- 다음 작업: T07 홈·탐색·지역 선택(UI 워크플로 v1.3)

### 2026-12-07 / T06c 상시 장소 호스팅: API 반경 조회 + 캐시
- 요청: "c로 해야할 거 같은데 난 무료로 할거야"(ADR-026 (c), 무료 플랜 유지)
- 완료 조건(작업 전 정의): 검색 지역에 필요한 부분만 상가 OpenAPI로 받아 DB에 캐시하고 기존 `search_places`로 검색한다. 하루 호출·사용자별·캐시 용량 상한을 DB에서 지킨다. 키는 서버 비밀로만. 가짜 API로 단위·DB 통합·핸들러 테스트. 실제 키 호출은 사용자 PC에서 점검 CLI로
- 출처 확인: 데이터 페이지 15012005 이용허락범위 "제한 없음", 무료, 개발계정 일 10,000건, 자동승인(2026-12-07)
- 변경 파일:
  - `packages/providers/src/commercial-api.ts`(반경 조회 URL·응답 해석·약 2.5km 격자), `stores-on-demand.ts`(셀 임대 → 예산 → 페이지 조회 → 저장/실패 → LRU 삭제)
  - `supabase/migrations/20261207000007_place_cache.sql`: 'sbiz-api' 출처, `place_cache_cells`, `places.cache_cell_id`, `provider_api_usage`, `place_cache_user_usage`, RPC `place_cache_claim`·`api_budget_take`·`place_cache_store`·`place_cache_fail`·`place_cache_evict`(service_role 전용), `search_places` 출처 목록에 API 출처 추가
  - `supabase/functions/places-nearby/`(handler.ts 요청 처리, index.ts Deno 연결, deno.json 버전 고정), `supabase/config.jsonc` 함수 설정
  - `packages/contracts/src/place-search.ts`: `placesNearbyRequest`·`placesNearbyResponse`·`placeCoverage`
  - `scripts/ingest/src/probe-sbiz-api.ts`, 루트 `pnpm probe:sbiz`(실키 점검. 키·URL·업소 값은 출력하지 않음)
  - 테스트: providers `commercial-api.test.ts`(19건 추가), DB `place-cache.test.ts`(13건), `places-nearby-handler.test.ts`(6건)
  - 문서: ADR-027, ADR-026 상태, docs/05·06·15, README, `.env.example`
- 실행 결과(실제 실행):
  - `pnpm check`(lint·typecheck·test·build) 통과. providers 43, contracts 14, ui 54, web 7
  - `pnpm db:test` 98/98(T05 43 + T06 21 + T06b 15 + T06c 캐시 13 + 핸들러 6)
  - `pnpm db:lint`: 오류·경고 0, advisors 0
  - GitHub Actions run 47745019997: `check`·`db` 잡 모두 success
  - 상가 API 실호출(가짜 키 'INVALID_PROBE', 2회): HTTP 403, JSON `OpenAPI_ServiceResponse.cmmMsgHeader.returnReasonCode` '30'(등록되지 않은 서비스키). 이 형식을 파서가 MALFORMED로 처리하던 것을 GATEWAY로 고치고 fixture·테스트 추가
- 문제와 수정:
  - plpgsql_check가 `'{}'` 배열 초기값 형 추론 경고 → `'{}'::text[]`
  - Node 타입 제거 모드가 생성자 매개변수 프로퍼티를 못 읽어 점검 CLI가 실행되지 않음 → 일반 필드로 변경
  - 게이트웨이 오류가 XML이 아니라 JSON으로 옴(위 실호출) → 파서 수정
- 미실행/미구현:
  - **Edge 런타임 로컬 기동**: `supabase functions serve`(edge-runtime 1.79.5) 컨테이너가 이 작업 환경의 프록시 인증서를 믿지 않아 `npm:@supabase/supabase-js`를 받지 못하고 503(BOOT_ERROR). 핸들러는 Node에서 실제 로컬 Supabase에 연결해 테스트했고, `index.ts`의 Deno 연결부는 실행하지 않았다
  - **실제 키 응답**: 당시 추정. 같은 날 후속 기록에서 확인 완료
  - 호스팅 마이그레이션 적용, Edge Function 배포, secrets 등록(사용자 승인 필요)
  - 화면(T07), 행사 장소와 상가 업소 중복 병합, 운영시간·가격(원천에 없음)
- 사용자 작업 필요: 상가 OpenAPI 활용신청(15012005, 자동승인) → `.env.local`에 키 → `pnpm probe:sbiz` 결과 공유(키는 출력되지 않음)
- 다음 작업: 실키 확인 후 호스팅 적용 승인 요청, 그다음 T07 홈·탐색·지역 선택

### 2026-12-07 / T06c 후속: 상가 API 실키 응답 확인
- 사용자 PC에서 `pnpm probe:sbiz` 실행(호출 2회). 키·URL은 출력되지 않았다. 처음 실행은 `pnpm install` 전이라 `@now/providers`를 찾지 못했다(T06에서 생긴 `scripts/ingest` 작업 공간 연결 없음)
- 결과:
  - 서울시청 반경 300m 음식(I2): HTTP 200, resultCode 00, totalCount 272, stdrYm 202609 → dataAsOf 2026-09-30. 5건 정규화: 음식점 3, 주점 1, 허용 목록 밖 1, 격리 0
  - 바다 위 반경 100m: HTTP 200, NO_DATA(resultCode '03', body 빈 객체)
  - 구조: `header{description, columns[39], stdrYm, resultCode, resultMsg}`, `body{items[], numOfRows, pageNo, totalCount}`. 좌표·지번 본번·건물 본번은 숫자
- 파서는 추정과 같아 바꾸지 않았다. fixture를 실측 형태로 바꿨다(좌표 숫자, `columns`, 데이터 없음 본문)
- 실행 결과: providers 44/44, `pnpm db:test` 98/98
- 남은 일: 호스팅 마이그레이션 적용·Edge Function 배포·secrets 등록(사용자 승인), Edge 런타임 실기동은 배포 후 확인

### 2026-12-07 / T06d 축제·공연행사 API 일일 동기화
- 요청: "근데 api를 호출하는데 행사 장소 캐시 테이블이 필요한가 행사 장소도 api로 뽑아와야해" → 선택지 ①(표준데이터 API 하루 1번 전체 동기화) "1로 ㄱㄱ", "ㄱㄱ"
- 확인: 표준데이터 API 요청변수는 출력 필드의 값 일치 조건뿐이다. 반경·기간 검색이 없다(데이터 페이지 15013104·15013106 요청변수 표). 그래서 검색 때마다 부르지 않고 하루 1번 전국 전체를 받는다
- 완료 조건(작업 전 정의): 파일 수동 적재 없이 API로 축제·공연행사를 매일 갱신한다. 정규화·저장 범위는 ADR-025와 같다. 받다가 실패하면 기존 데이터를 지킨다. 가짜 API로 단위·DB·핸들러 테스트, 실키는 사용자 PC 점검 CLI
- 변경 파일:
  - `packages/providers/src/standard-events-api.ts`(URL·영문 항목 → 국문 머리글·전체 페이지 조회), `standard-ingest.ts`(파일·API 공통 수집부), `standard-events-sync.ts`(동기화 실행), `standard-events.ts`(`sha256Hex` 공개)
  - `scripts/ingest/src/run.ts`: 공통 수집부를 쓰도록 정리(동작 같음, T06 테스트 21건 통과)
  - `supabase/migrations/20261207000008_events_api_sync.sql`: 출처 sync_policy, `pg_cron`·`pg_net`, `private.invoke_events_sync()`, cron `now-events-sync`
  - `supabase/functions/events-sync/`(handler.ts 호출 비밀 확인·동기화, index.ts Deno 연결, deno.json), `supabase/config.jsonc`
  - `scripts/ingest/src/probe-std-api.ts`, 루트 `pnpm probe:std`
  - 테스트: providers `standard-events-api.test.ts`(8건), fixture `std-api.ts`(가상 CSV → API 형태), DB `events-sync.test.ts`(6건)
  - 문서: ADR-028, ADR-025 상태, docs/05·06·15, README, `.env.example`
- 실행 결과(실제 실행):
  - `pnpm check` 통과. providers 52, contracts 14, ui 54, web 7
  - `pnpm db:reset` 후 `pnpm db:test` 104/104(T06d 6건 추가), `pnpm db:lint` 오류·경고 0
  - GitHub Actions run 47751684211: `check`·`db` 잡 모두 success
  - cron: 로컬 DB에 `now-events-sync` 등록 확인. Vault 비밀이 없으면 NOTICE만 내고 건너뜀. 임시 Vault 비밀(로컬 가짜 주소)로 실행하면 pg_net이 `Authorization: Bearer <비밀>`로 POST 하는 것을 로컬 수신 서버에서 확인(HTTP 200). 임시 비밀은 바로 삭제
  - 표준데이터 API 실호출(가짜 키, 2회): HTTP 403, 상가 API와 같은 게이트웨이 JSON(코드 30)
  - CPU: 합성 공연행사 11,000건(응답 31MB) 조회·해시·정규화 CPU 180~211ms(Node, 3회). Supabase Edge Function 한도 CPU 2초·메모리 256MB·실행 150초(공식 문서 2026-12-07)
- 문제와 수정:
  - 같은 내용을 다시 받아도 T06 `ingest_upsert`가 기존 행을 updated로 센다(확인 시각 갱신). 하루 약 200행이라 그대로 두고 테스트 기대값을 실제 동작에 맞췄다
  - 비활성 테스트가 처음에 중복 행을 빼서 결과가 같았다. 한 번만 나오는 행을 빼도록 고쳤다
- 미실행/미구현:
  - **실제 키 응답 구조**: 당시 추정. 같은 날 후속 기록에서 확인 완료
  - **Edge 런타임 실기동**: T06c와 같은 이유(작업 환경 프록시 인증서)로 미실행. 핸들러는 Node에서 실제 로컬 DB로 테스트
  - 호스팅 마이그레이션 000004~000008 적용, Edge Function 배포, `EVENTS_SYNC_SECRET`·`PUBLIC_STD_API_KEY` secrets 등록, Vault `events_sync_url`·`events_sync_secret` 등록(사용자 승인 필요)
- 사용자 작업 필요: 포털에서 전국문화축제표준데이터·전국공연행사정보표준데이터 API 활용신청 → `pnpm probe:std` 결과 공유
- 다음 작업: 실키 확인 → 호스팅 적용 승인 요청 → T07

### 2026-12-07 / T06d 후속: 표준데이터 API 실키 응답 확인
- 사용자가 두 API 활용신청 후 PC에서 `pnpm probe:std` 실행(호출 2회). 키·URL은 출력되지 않았다
- 결과:
  - 축제: HTTP 200, resultCode 00, totalCount 1,390. 3건 모두 날짜 형식 정상, 기준일 2026-12-07에 모두 끝난 행사(저장 0, 격리 0)
  - 공연행사: HTTP 200, resultCode 00, totalCount 10,790. 3건 같은 결과
  - 구조: `header{resultCode, resultMsg}`, `body{items{item[]}, numOfRows, pageNo, totalCount}`. 처음 추정(`response` 감싸기)과 달랐지만 파서가 받는 형태라 코드 수정 없음
  - 제공기관 키가 `insttCode`·`insttNm`(데이터 페이지 표는 `instt_code`·`instt_nm`). 처음부터 두 형태를 다 받게 해 둬서 코드 수정 없음
- 변경: fixture를 실측 형태로, 두 제공기관 키 형태 테스트, 점검 CLI에 `--all`(전국 전체 조회 후 저장될 건수만 출력, DB에 쓰지 않음) 추가, ADR-028 (7)·docs/05·15·README
- 실행 결과: providers 52/52, DB `events-sync`·`places-ingest` 27/27
- 남은 확인: `pnpm probe:std --all`로 전체 조회 시간과 저장 건수(파일 적재 실측 축제 26·공연행사 152와 비교), 데이터 없음 응답 모양(미실측)
- 다음 작업: 호스팅 적용 승인 요청(마이그레이션 000004~000008, Edge Function 2개, secrets·Vault)

### 2026-12-07 / T06d 후속: 전국 전체 조회 실측(`pnpm probe:std --all`, 사용자 PC)
- 축제: 전체 1,390, 받음 1,390, 호출 2회, 0.5초 → 저장 26, 끝난 행사 1,357, 격리 7(종료가 시작보다 앞 2, 좌표 없음 5). 파일 적재(T06)와 같다
- 공연행사: 전체 10,790, 받음 10,790, 호출 11회, 1.4초 → 저장 152, 끝난 행사 10,613, 격리 25(제공기관 없음 15, 종료가 시작보다 앞 4, 중복 4, 좌표 없음 2)
  - 파일 적재와 저장 152는 같다. 파일에서 끝난 행사 10,628이던 것 중 15행이 API에서는 제공기관 값이 비어 격리됐다(제공기관 확인이 날짜 확인보다 먼저). 지금 저장 대상에는 영향이 없다. 원인(API 값 누락인지 다른 키 이름인지)은 미확인
- 시도별 저장: 대전(30)·세종(36) 0건(T03·T06과 같음)
- 판단: 실행 시간 2초로 Edge Function 한도 150초에 여유가 크다. 호스팅 적용 준비 완료
- 다음 작업: 호스팅 적용(사용자 승인·사용자 PC 실행)

### 2026-12-07 / 호스팅 반영 준비: `pnpm deploy:hosted`
- 요청: "이걸 꼭 해야하나?" → "아니 그니깐 로컬 운영 나누지 말고 걍 바로 해"
  - 작업 규칙: 기능이 끝나면 호스팅에 바로 반영한다(미루지 않는다). 테스트·CI는 계속 로컬 스택에서 돌린다
- 시도: 이 세션에서 직접 배포하려고 저장소 전용 클라우드 환경 `now-outing`을 만들어 옮겼다. 접속 허용 호스트는 Supabase, 공공데이터포털, GitHub, 컨테이너 이미지 저장소다. 이어서 Supabase 개인 액세스 토큰 등록을 요청했지만 사용자가 거절했다. 다시 요청하지 않는다
- 대신 사용자 PC에서 한 번에 실행하는 `scripts/ingest/src/deploy-hosted.ts`(`pnpm deploy:hosted`)를 만들었다
  - 순서: db push --remote → 함수 비밀(COMMERCIAL_API_KEY, PUBLIC_STD_API_KEY, 새로 만든 EVENTS_SYNC_SECRET) → places-nearby·events-sync 배포(`--use-api --no-verify-jwt`) → Vault 등록(있으면 갱신) → 첫 동기화 호출 → 실행 기록 확인(최대 2분) → places-nearby 익명 호출(publishable 키가 있을 때)
  - 비밀은 출력하지 않는다. 임시 파일은 OS 임시 폴더에 만들고 지운다. SQL은 파일로 넘긴다(Windows 셸 따옴표 문제)
- 확인(실제 실행): `--dry-run` 출력에 가짜 키가 나오지 않음, 타입체크 통과. 로컬 DB에서 Vault 등록 SQL 두 번 실행해도 비밀 2개 유지(갱신), `db query`가 여러 문장을 한 번에 받지 않아 문장별로 나눔
- 미확인: 호스팅에서의 실제 실행. 특히 `functions deploy --use-api`가 함수 폴더 밖(`packages/`) 파일을 함께 올리는지, 호스팅 함수에 `SUPABASE_ANON_KEY`가 주어지는지
- 다음 작업: 사용자 PC에서 `pnpm deploy:hosted` 실행 결과 확인

### 2026-12-07 / 호스팅 반영 1차 실행(사용자 PC)
- 결과(사용자 공유 출력)
  - 1) `db push --remote`: "Remote database is up to date"(000008까지 이미 적용된 기록)
  - 2) 함수 비밀: COMMERCIAL_API_KEY, EVENTS_SYNC_SECRET 2개 등록. `.env.local`에 PUBLIC_STD_API_KEY가 없어 events-sync는 COMMERCIAL_API_KEY를 쓴다
  - 3) 함수 배포: places-nearby·events-sync 둘 다 성공. `--use-api`가 `packages/providers`·`packages/contracts` 파일을 함께 올렸다(미확인 위험 하나 해소)
  - 4) Vault 등록: 성공(종료 코드 0)
  - 5) 첫 동기화 호출: **실패**. 스크립트가 "동기화 호출 실패(Vault 값을 확인)"로 멈췄다
- 원인 분석: `db query --output-format json`은 SQL 오류를 표준 출력에 JSON(`{_tag:'Error', error:{code, message}}`)으로 쓴다(로컬 재현). 스크립트가 표준 출력을 받아 두고 출력하지 않아 실제 오류가 화면에 나오지 않았다. 그래서 '함수 오류'인지 'Vault 값을 못 읽어 null'인지 구분할 수 없다
- 수정
  - 쿼리 오류를 그대로 출력한다
  - 호출이 실패하면 상태 진단을 출력한다: 마지막 마이그레이션, 호출 함수 존재·소유자, pg_net·pg_cron 설치, Vault 행 수·복호화 가능 수, 주소 형식, 비밀 길이, cron 일정 수. 비밀 값은 읽어 출력하지 않는다
  - `--check`: 1~4단계 없이 진단·첫 동기화·장소 검색 확인만 한다(비밀을 바꾸지 않는다)
  - `fail()`에서도 임시 폴더를 지운다(`process.exit`는 finally를 건너뛴다)
- 확인(실제 실행): 로컬 스택에서 `--remote`만 뺀 복사본으로 `--check` 실행 → Vault가 비어 진단 출력 후 중단, 없는 함수로 바꾸면 오류 메시지 출력, 임시 폴더 남지 않음. 타입체크 통과
- 미확인: 호스팅에서의 실패 원인, 첫 동기화 결과, places-nearby 응답
- 다음 작업: 사용자 PC에서 `pnpm deploy:hosted --check` 실행 결과 확인

### 2026-12-07 / 호스팅 반영 2차 확인(`--check`, 사용자 PC)
- 결과: 호출은 성공했다(`requested: true`, 05:56:35 UTC). 진단 값도 모두 정상이다
  - last_migration 20261207000008, fn_exists true, fn_owner postgres, extensions pg_cron·pg_net
  - vault_rows 2, vault_readable 2, url_ok true, secret_len 64, cron_jobs 1
- 원인: 스크립트의 출력 해석 오류였다. CLI 3.4.0 `db query --output-format json`은 대상마다 형태가 다르다
  - 로컬 스택: `{boundary, rows:[…], warning}`
  - 호스팅(`--remote`): 행 배열 `[…]`
  - 스크립트가 첫 `{`부터 읽어 배열 안 객체 하나만 잘라 해석에 실패했다. 1차 실행도 같은 이유로 멈춘 것으로 본다(호출 자체는 됐을 가능성이 높다)
- 수정: 배열·객체·오류 세 형태를 모두 읽는다. 객체에 rows가 없으면 해석 실패로 본다
- 확인(실제 실행): 호스팅 출력 원문·로컬 출력·오류·빈 배열·잘못된 출력 5가지로 해석 함수 실행, 로컬 스택 `--check` 재실행, 타입체크·Biome 통과
- 미확인: 호스팅 동기화 실행 기록(std-festival·std-event 저장 건수), places-nearby 응답
- 다음 작업: 사용자 PC에서 `pnpm deploy:hosted --check` 재실행

### 2026-12-08 / 호스팅 반영 3차 확인: 행사 동기화 성공
- 결과(사용자 PC `pnpm deploy:hosted --check`)
  - 첫 동기화 호출 성공, 2분 안에 실행 기록 완료
  - std-festival: SUCCESS 저장 26
  - std-event: SUCCESS 저장 151
- 판단: 호스팅에서 pg_net → Edge Function `events-sync` → 표준데이터 API → 수집 RPC 경로가 실제로 동작한다(ADR-028 호스팅 반영 완료)
  - 공연행사는 12-07 로컬 실측(152)보다 1건 적다. 기준일이 하루 지나 끝난 행사가 1건 생긴 것으로 추정한다(미확인)
- 미확인
  - places-nearby 호스팅 응답: `.env.local`에 `VITE_SUPABASE_PUBLISHABLE_KEY`가 없어 건너뛰었다. 함수 배포 자체는 1차 실행에서 성공
  - 매일 03:17(Asia/Seoul) cron 자동 실행: 첫 예약 실행 뒤 `--check` 없이 실행 기록으로 확인 필요
- 수정: Windows에서 인자 배열 + `shell:true`로 Node DEP0190 경고가 나와, 따옴표 처리한 한 줄 명령으로 넘긴다. 타입체크·Biome 통과, Linux에서 dry-run 확인. Windows 실행은 다음 사용자 실행에서 확인
- 다음 작업: publishable 키를 `.env.local`에 넣고 `--check`로 places-nearby 확인, 이어서 T07(홈·발견·지역 선택)

### 2026-12-08 / T07 홈·발견·지역 선택
- 범위: 로드맵 T07 완료 조건 "모바일 GPS 거부 대응, 지도/목록, 데이터 부족/오류 처리". 지도는 제공처 미정이라 목록만 구현(ADR-029)
- 변경 파일
  - `packages/domain`(신규): 시군구 256개 목록·대표 좌표(`regions.data.ts`, 생성물), 지역 검색, 기준 위치 해석(`location.ts`)
  - `scripts/ingest/src/gen-regions.ts`, 루트 `pnpm gen:regions`
  - `packages/ui`: 카테고리 아트 5종(음식점·빵디저트·술집·운동레저·공연), 타일 색, `formatDistance`, 유료 가격, 행 전체 누르기(`now-stretch`), 4열 카테고리 격자
  - `apps/web`: `lib/supabase.ts`(익명 세션), `features/discovery/*`(API·검증·오류 매핑·쿼리·위치·시트), `routes/index.tsx`(홈), `routes/explore.tsx`(탐색), `router.tsx`(검색 파라미터 문자열화), `styles/app.css`
  - 테스트: `apps/web/test/discovery.test.ts`, `routes.test.tsx` 갱신, `test-int/discovery.int.test.ts`, `e2e/discovery.spec.ts`, `e2e/render-qa.spec.ts`(NOW_RENDER_QA=1일 때만), `e2e/support.ts`, `test/fixtures/discovery.ts`(테스트 전용 fixture)
  - 루트 `pnpm db:test`가 웹 통합 테스트(`test:int`)까지 돈다
- 실행 결과(원격 컨테이너, 2026-12-08)
  - `pnpm check`: lint·typecheck·단위 테스트(contracts 14, domain 12, providers 52, ui 58, web 36)·build 통과
  - `pnpm db:test`(로컬 Supabase): packages/db 104 + 웹 통합 4 통과. 웹 `searchEvents`가 새 클라이언트에서 익명 로그인 → `search_activities` → 계약 검증까지 실제로 동작
  - e2e 13건 통과(Chromium 158, 네트워크 가로채기 + 테스트 fixture): GPS 허용·거부, 지역 검색·선택·기억, 상세 시트, 종류·반경 주소 동기화, 빈 결과 넓히기 제안, 서버 오류 다시 시도, 계약 위반 거부, 오프라인 복구, deep link
  - 렌더 QA 62캡처(320/360/390/768/1440 × 라이트/다크): axe 위반 0, 가로 넘침 0, 키보드 순서·포커스 복귀 확인, Impeccable detect 0건. `design/reviews/T07/`
  - 번들(gzip): 진입 약 147KB + 홈 공통 청크 약 64KB(supabase-js·계약 스키마·시군구 데이터). 분할 최적화는 하지 않았다
- 리뷰 중 고친 것: 회색 바탕 위 보조 글자 대비(4.18:1 → 흰 카드), 하단 고정 버튼이 마지막 내용을 가림, 카드 상태 줄바꿈, '18:00 ~ ?' 표기, 1440px 전체 폭 늘어남, `?at=11440` 직접 열면 지역이 사라지던 문제
- mock과 실API 구분: 화면 e2e·렌더 QA는 **테스트 fixture**(이름에 '테스트')다. 실제 DB 경로는 로컬 스택 통합 테스트로만 확인했다. 호스팅 Supabase로 그린 화면은 없다
- 미확인·차단
  - 호스팅 익명 로그인 설정, places-nearby 호스팅 응답: `.env.local`에 `VITE_SUPABASE_PUBLISHABLE_KEY`를 넣고 `pnpm deploy:hosted --check` 필요
  - 지도: 제공처·표시 정책 미정(사용자 결정)
  - 웹 정적 호스팅 미정(사용자 결정). 정해져야 프런트도 호스팅에 바로 반영할 수 있다
  - 실제 기기 Safari·Chrome, 화면 읽기 프로그램
- 다음 작업: 지도·호스팅 결정 반영, T08(외출 조건 입력)

### 2026-12-08 / T08 세션 생성·초대
- 범위: 로드맵 T08 "세션 생성/초대 | 토큰, 인원/멱등, 재입장, 만료, 보안 테스트". 실시간 구독·취향 입력은 T09
- 변경 파일
  - DB: `supabase/migrations/20261208000009_invite_preview.sql`(`preview_invite`, `list_my_sessions`), `packages/db/src/database.types.ts`(재생성), `packages/db/test/invite-preview.test.ts`
  - 계약: `packages/contracts/src/session-api.ts`(`invitePreviewResponse`, `mySessionsResponse`) + 테스트 2
  - 도메인: `packages/domain/src/outing.ts`(Asia/Seoul 시각 계산, 끝 시각 선택지, 입력 확인) + 테스트 14
  - UI: `packages/ui` ParticipantList 'joined' 상태·'나' 배지, BottomBar note 알약 바탕, 배지 줄바꿈 방지
  - 웹: `features/outing/*`(API·오류 매핑·멱등 키·쿼리·초대 메모리·홈 카드), `routes/outing.new.tsx`, `routes/outing.$id.tsx`, `routes/j.$token.tsx`(골격 → 실제 참여), `routes/index.tsx`(참여 중 외출방·외출 만들기 버튼), `styles/app.css`
  - 테스트: `test/outing.test.ts`(11), `test-int/outing.int.test.ts`(5), `e2e/outing.spec.ts`(21), `e2e-local/outing.local.spec.ts`(3), `e2e/render-qa-t08.spec.ts`, `e2e/qa.ts`(T07 렌더 QA 공용 부분 분리), `test/fixtures/outing.ts`(테스트 전용)
  - 실행: `playwright.local.config.ts`, 루트 `pnpm e2e:local`, CI db 작업에 로컬 스택 e2e 추가
- 실행 결과(원격 컨테이너, 2026-12-08)
  - `pnpm check`: lint·typecheck·단위 테스트(contracts 16, domain 26, providers 52, ui 59, web 47)·build 통과
  - `pnpm db:lint`: 문제 없음, advisors 0
  - `pnpm db:test`(로컬 Supabase): packages/db 113 + 웹 통합 9 통과
  - `pnpm e2e`: 34 통과(가로채기, T07 13 + T08 21). 렌더 QA는 기본 건너뜀
  - `pnpm e2e:local`: 3 통과. 실제 로컬 GoTrue·PostgREST에 브라우저 4개(방장·친구 2·늦은 사람)로 만들기 → 링크 → 참여 → 방장 화면 반영 → 재입장 → 정원 초과 안내 → 홈에서 재입장 → 나가기 → 방장 취소 → 링크 막힘, 혼자 시작, 남의 외출방 직접 열기 차단
  - 렌더 QA 66캡처(17장면, 320/360/390/768/1440 × 라이트/다크): axe 0, 넘침 0, 키보드 순서 확인, Impeccable detect 0. `design/reviews/T08/`
  - 번들(gzip): 진입 약 150KB(T07 대비 +3KB), 외출 화면 청크 각 약 3KB
- 리뷰 중 고친 것: 하단 요약 글자 겹침, 320px 배지 깨짐, 끝내는 곳 표시 위치, 상태 화면 h1 누락
- mock과 실API 구분: 화면 e2e·렌더 QA는 **테스트 fixture**다. 실제 DB 흐름은 로컬 스택 통합 테스트와 `e2e:local`로 확인했다. 호스팅 Supabase로는 실행하지 않았다
- 미확인·차단
  - 호스팅 반영: 마이그레이션 `20261208000009`가 호스팅에 아직 없다. 사용자 PC에서 `pnpm deploy:hosted` 필요
  - 실시간 반영(T09), 실제 기기 공유 시트(`navigator.share`)·클립보드, 화면 읽기 프로그램
  - 익명 로그인 Captcha: 호스팅 대시보드에서 아직 끔(2026-12-07 기록). 외출방 만들기는 DB가 사용자당 시간당 10개로 막지만, 익명 사용자를 새로 만드는 것 자체는 막지 않는다. 공개 전 Captcha(Turnstile 등) 켜기 결정 필요
  - 지도 제공처·웹 정적 호스팅(사용자 결정, T07부터 유지)
- 다음 작업: T09 실시간·취향 입력

## 작업 기록 템플릿

- 날짜/작업 ID:
- 변경 파일/ADR:
- 실행 명령/환경:
- 테스트/실측 결과(실제 로그 경로):
- 미실행/차단 조건:
- 다음 작업/사용자 승인 필요 사항:

## 이전 PoC 재실행 기록

- Node.js: v22.16.0, TypeScript: Version 5.8.3
- 명령: 임시 압축 해제 디렉터리에서 `npm test` (설치된 전역 tsc 사용).
- 종료 코드: 0. 상세 결과: `reference/poc-regression-log.txt`.
- 실제 API 실호출 및 프론트엔드 비교는 포함하지 않음.

## v1.3 UI 준비 상태 (2026-12-04 갱신)
- 외부 스킬 5종 설치·로드 확인, Playwright/shadcn MCP 실호출 검증 완료. 상세는 `design/TOOLS_STATUS.md`
- 레퍼런스 수집 1차 + 지정 레퍼런스 R2 완료(`design/REFERENCES.md`). 시안 A/B 반려, 시안 C/D 제출(`design/DESIGN.md`)
- 디자인 승인: 완료(2026-12-04, C + D 스타일 다크 + Pretendard). 디자인 시스템 `packages/ui`는 갤러리로 브라우저 QA 완료. production UI는 미작성
