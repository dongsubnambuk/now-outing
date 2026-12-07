# ADR / 설계 결정 기록

| ADR | 결정 | 상태 / 근거 |
|---|---|---|
| 001 | 대한민국 전국 17개 시도 | 사용자 확정. 표본 지역 제한과 서비스 제한 구분. **'17개' 표현은 ADR-022로 대체(2026-12-06)**. 전국 범위 결정은 유지 |
| 002 | 모바일 웹/PWA, 링크 기반 공동 세션 | 기준안. 네이티브/계정 강제 없음 |
| 003 | Vite + TanStack Router/Query 우선, Start/Next 실측 비교 | **승인 (2026-12-04)**. 비교 실행 완료 후 ADR-021로 확정 |
| 004 | Supabase Postgres/PostGIS/Auth/Realtime + 서버리스 API | 잠정. 비용·보안·호스팅 및 기술 비교 후 확정. T05는 로컬 스택으로 구현(ADR-024) |
| 005 | 전국 허용 공공데이터 기반, 외부 공급처별 adapter | 기준안. 실제 라이선스 및 표시 조건 확인 필수 |
| 006 | 발견과 조건 충족 코스 분리 | 기준안. 미확인 정보는 생성 금지 |
| 007 | 서버 권위 상태·version·트랜잭션·RLS | 기준안. 동시성 및 멤버 보안 필수 |
| 008 | AI/결제/채팅/실시간 위치 공유 초기 제외 | 기준안. 제품 범위 통제 |
| 009 | pnpm workspace/순수 TS 엔진 이관 | 잠정. Phase 0 확인 |
| 010 | 개인별 예산, 초 단위 시각, 운영창, 새 점수 | 기준안. 기존 PoC와 차이 보완 및 회귀 테스트 필요 |
| 011 | 개인정보 보존 및 삭제 정책 | 잠정. 최신 법령/사용자 승인 전 출시 금지 |
| 012 | 실제 코드 개발 Claude Code | 사용자 확정 |

새 ADR 양식: 날짜 / 상태(제안·승인·폐기·대체) / 문제 / 대안 / 결정 / 근거(실험 결과 링크) / 영향 / 재검토 조건. 기존 결정을 지우지 말고 대체 번호를 남긴다.

## v1.3 추가 ADR
- ADR-013 (사용자 요구 반영): 실제 서비스 UI 레퍼런스 + 디자인 스킬/MCP 기반 UI 설계, 디자인 승인 및 브라우저 QA 필수. 도구별 선택은 기준안, 유료/외부 쓰기는 승인 필요. docs/13~14 참고.

## 2026-12-04 Phase 0 추가 ADR

| ADR | 결정 | 상태 / 근거 |
|---|---|---|
| 014 | `.mcp.json`은 Linux/macOS 형식(`npx`)으로 하고 버전을 고정한다(`@playwright/mcp@0.0.86`, `shadcn@4.24.0`). Windows는 `scripts/mcp.windows.example.json`을 쓴다. 컨테이너 전용 설정(no-sandbox, 브라우저 경로)은 `settings.local.json`에 두고 커밋하지 않는다. | 승인 대기(기준안). 근거: 개발이 Linux 원격 세션에서 진행된다. `@latest`는 공급망 재현성이 없다. 검증 로그 `design/reviews/T00-UI-mcp/verify-log.txt`. 재검토: 사용자 Windows 로컬 개발 병행 시 |
| 015 | Mobbin·Figma는 연결하지 않고 무료 대체 경로(공개 1st-party 웹을 Playwright로 실측, 공식 도움말, App Store 설명)로 D0를 수행한다. 시안 승인은 로컬 프로토타입 + 렌더 스크린샷으로 받는다. | 제안. 근거: 유료·계정 필요(TOOLS_STATUS). 영향: 진행/재계산 앱 내 화면 근거가 약하다(NO_EVIDENCE). 재검토: 사용자가 Mobbin Pro 또는 Figma 연결을 승인할 때 |
| 016 | UI UX Pro Max는 핵심 스킬(`ui-ux-pro-max`)만 유지한다. CLI가 함께 설치하는 보조 스킬 6종은 삭제한다. 디자인 시스템 추천 결과는 불채택하고 UX 규칙만 채택한다. | 제안. 근거: docs/13 중복 금지, Gemini 외부 API 사용, shadcn 기본 테마 유도, 추천이 랜딩 페이지·그라데이션 기본값임(DESIGN.md 기록) |
| 017 | D1 시안: A '시간표'와 B '한 번에 하나' 두 방향을 같은 fixture로 비교한다. 공통 원칙(설치 유도 없음, 끝나는 시각 표시, 미확인 정보 노출, 변경은 비교 후 방장 확정)은 두 방향 모두 적용한다. | **반려 (2026-12-04)**. 사용자가 A/B 모두 거절. ADR-018로 대체. 근거: REFERENCES R-*, `design/reviews/D1-directions/compare-*.png` |
| 018 | D1-2 시안: 사용자 지정 레퍼런스 4곳(R2)을 근거로 C '데일리 카드'(라이트, 토스·카카오T 계열)와 D '나이트 팝'(다크, POP!KON·CLOG 계열)을 같은 fixture로 비교한다. 장소 썸네일은 사진 대신 직접 그린 카테고리 오브젝트 일러스트를 쓴다(사진 사용권 미확인). A/B 공통 원칙은 유지한다. uibowl은 유료·봇 차단으로 화면 미관찰, notefolio는 콘셉트 작업이라 시각 참고로만 쓴다. | **승인 (2026-12-04, 혼합)**. ADR-019로 구체화. 근거: REFERENCES R2, `design/reviews/D1-2-directions/compare-*.png` |
| 019 | 디자인 방향 확정: 라이트는 C, 다크는 D의 색·표면(구조는 C 공통), 서체는 Pretendard Variable 1.3.9(OFL-1.1)를 npm으로 번들해 셀프 호스팅한다. 다크 모드는 MVP에 포함하며 시스템 설정을 따르고 `data-theme`로 강제할 수 있다. | **승인 (2026-12-04, 사용자 "C로 가고 다크모드는 D 스타일로, Pretendard 써줘")**. 영향: 대비를 양 테마에서 모두 테스트한다. 서비스 배포 시 OFL 라이선스 파일을 함께 배포한다. 재검토: 실제 기기 가독성 문제, 폰트 용량 문제 |
| 020 | 디자인 시스템은 `packages/ui`(`@now/ui`)에 React 19 컴포넌트 + CSS 변수로 둔다. 토큰 원본은 `tokens.ts` 하나이고 CSS는 생성한다(drift 테스트). 라우터·데이터 계층에 의존하지 않는다. 바텀시트는 vaul/Radix 대신 네이티브 `<dialog>.showModal()`을 쓴다. shadcn 컴포넌트는 쓰지 않는다. Vite 8.3.8은 갤러리(개발·QA 도구) 전용이며 T01 프레임워크 결정을 대신하지 않는다. TypeScript 7.0.2, Biome 2.6.8(`noDescendingSpecificity` 끔), Vitest 5.1.1 + jsdom. | 제안. 근거: T01 결과와 무관하게 재사용 가능, 의존성 최소화, 네이티브 dialog가 포커스 가두기·inert·Esc를 브라우저 수준에서 제공. 검증 `design/reviews/D2-design-system/README.md`. 영향: 앱 프레임워크가 React가 아니면 재작성 필요(현재 후보는 모두 React). 재검토: T01 결과, iOS Safari dialog 모션 문제 발견 시 |
| 021 | T01 비교 결과에 따라 ADR-003(React + Vite 8 + TanStack Router/Query, 정적 SPA)을 유지한다. TanStack Start는 공개 SEO 페이지(P1)가 필요해질 때의 확장 경로로 남긴다. Next.js App Router는 채택하지 않는다. 실험 버전은 설치일 기준 7일 이상 지난 최신 안정판으로 고정한다. | **승인 (2026-12-04, 사용자 "ㄱㄱ")**. 근거: `docs/03` 'T01 실측 결과'와 `experiments/frontend/bench/results/*.json`. 기능 14/14 동등. Vite는 JS gzip 137.9KB, 운영 의존성 21개, 정적 호스팅. Start는 상호작용이 Vite와 같고 SSR HTML을 준다(가중 합 4.05 vs 4.00, 차이는 SEO 항목뿐). Next는 필터 p50 2.4배, CPU 4x p95 +59ms, TBT 311ms, JS +53KB. 영향: T04에서 Vite 기준으로 저장소·CI를 만든다. 재검토: 공개 SEO 유입이 필요하다고 검증될 때, 실제 지도 SDK 2차 실험에서 결과가 뒤집힐 때, 실제 기기·망 측정 결과가 다를 때 |
| 022 | '전국'은 현행 광역자치단체 전체로 정의한다. 시도 목록과 개수는 코드에 박지 않고 공식 코드표 데이터(기준 시점 포함)로 관리한다. 2026-07 기준 16개(광주광역시·전라남도 → 전남광주통합특별시, 코드 12). 문서의 '17개 시도'는 '전국 광역자치단체(현재 16개)'로 바꾼다. 원천 데이터에 남은 옛 시도명은 통합 시도로 묶는다. | **승인 (2026-12-06, 사용자 "ADR-022 승인")**. 문서의 '17개 시도' 표현을 같은 날 바꿨다. 근거: 상가(상권)정보 OpenAPI 활용가이드 '2026년 7월 기준' 시도 코드표, 표준데이터 주소의 '전남광주통합특별시' 표기, 정부 발표(docs/15 §4). 영향: docs/01 UR11, docs/05, docs/10, docs/11 T03, START_HERE 표현. 재검토: 추가 광역 통합(대구·경북, 대전·충남 등)이 시행될 때 |
| 023 | T04 저장소 구성: `apps/web`(React 19.3.1 + Vite 8.4.0 + TanStack Router 1.170.46 파일 라우트·자동 코드 분할 + Query 5.108.4), `packages/contracts`(Zod 4.6.7 공통 계약: 오류 봉투, 실시간 이벤트 봉투, 세션 열거값, 단위 원시 타입), 기존 `packages/ui`. `packages/domain`·`packages/providers`·`supabase/`는 실제 코드가 생기는 T05·T06·T10에서 만든다(빈 패키지 금지). 브라우저 공개 환경 변수는 허용 목록(`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`)만 받고 그 밖의 `VITE_` 변수는 시작 시 실패시킨다. 초대 토큰 URL 보호를 위해 `referrer=no-referrer`. CI는 GitHub Actions 1잡(lint → typecheck → test → build → Playwright deep link e2e), 액션은 커밋 SHA로 고정. `packages/ui`도 vite 8.4.0·vitest 5.1.2로 맞췄다. | 승인(T04 범위, 사용자 "T04 진행해" 2026-12-06). 근거: ADR-021, docs/04. 버전은 2026-12-06 기준 공개 7일 이상 지난 최신 안정판(setup-node v7.2.0은 12-01 공개라 v7.1.0). 재검토: 호스팅 선정 시 실제 SPA fallback 설정, 상태 전이 규칙은 T05 DB RPC에서 정의 |
| 024 | T05 DB·권한 구조. (1) 개발·CI는 로컬 Supabase 스택(Supabase CLI 3.4.0, Docker. Postgres 17.12.0.002·GoTrue v2.198.0·PostgREST v16.6. 쓰지 않는 Studio·메일·Storage·Edge·Analytics는 끔). (2) 클라이언트는 테이블에 직접 쓰지 못한다. 쓰기는 `public` RPC(SECURITY DEFINER, `search_path=''`, 함수마다 `auth.uid()` 확인)만. 내부 도우미는 PostgREST가 노출하지 않는 `private` 스키마. (3) 읽기는 활성 참여자(JOINED·READY) RLS + 컬럼 grant. 다른 사용자의 auth ID(`user_id`·`owner_id`·`actor_id`)는 grant에서 뺀다. 초대·멱등 키 테이블은 클라이언트 접근 0. (4) 상태 변경은 세션 행 `FOR UPDATE` + `expectedVersion` + 같은 트랜잭션의 버전 증가·`outing_events` 기록. (5) 오류는 SQLSTATE `PTxxx`(HTTP 상태) + message = docs/07 오류 코드. `errorCodeFromRpc`가 바꾼다. (6) 초대 토큰은 256비트 난수 base64url 43자, sha256만 저장하고 발급 응답에서 한 번만 준다. (7) 참여자 표시 이름은 세션별(`session_members.nickname`). docs/06의 profiles.nickname은 본인만 보는 최근 값. (8) 생성 재전송은 `idempotency_keys`로 멱등. 초대 수락은 같은 사람이면 버전을 올리지 않는다. (9) 방장은 이탈 대신 취소(docs/07 출시 초기 정책). (10) `expires_at = ends_at + 24h`(docs/09 초안). 시각이 지나면 RPC·snapshot이 EXPIRED로 본다. 잠정 수치: 세션 생성 1시간 10개, 세션당 유효 초대 10개, 외출 길이 24시간 이하, 초대 유효 5분~7일(기본 24시간), 표시 이름 1~20자, 로컬 익명 로그인 한도 1000/시간(테스트용). | 승인(T05 범위, 사용자 "PR 만들고 T05 진행해" 2026-12-06). 잠정 수치는 실사용 데이터로 다시 정한다. 근거: docs/06·07·09, `supabase db lint`·`db advisors` 결과, 통합 테스트 43건. 호스팅: 사용자가 서울(ap-northeast-2) 프로젝트를 만들고 마이그레이션을 적용함(2026-12-07, 도쿄는 국외 이전 때문에 쓰지 않음). 미결정: 운영 익명 로그인 한도·Captcha, 만료 표시·보존 삭제 작업(pg_cron 등), Realtime 채널 권한(T09). 재검토: 호스팅 연결 시 |
