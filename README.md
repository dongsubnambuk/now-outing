# NOW — Claude Code 개발 인수인계 패키지

> 함께 발견하고, 결정하고, 즐기는 실시간 외출 플랫폼 (now-outing 저장소 소개 문구)

기준일: 2026-12-04 (KST) · 문서 버전 1.3 · 서비스명 NOW는 가칭

전국 어디서든 지금 할 만한 활동을 발견하고, 일행과 결정하고, 외출 중 상황 변화에 맞춰 남은 계획을 수정하는 모바일 우선 웹/PWA 서비스다. 이 패키지는 **개발 명세와 검증 기준**이며 완성 앱이 아니다.

## 시작하기

1. 압축을 풀고 이 폴더 내용을 신규 Git 저장소의 루트로 복사한다. 기존 저장소가 있다면 충돌을 먼저 검토한다.
2. 해당 루트에서 `claude` 실행 후 `START_HERE.md`의 첫 요청문을 전달한다. `CLAUDE.md`가 프로젝트의 상시 개발 지침이다.
3. 첫 작업은 실제 데이터 계약 검증과 프레임워크 비교 실험이다. 기술 선택 ADR과 결과를 작성한 뒤 본 개발로 진행한다.
4. `reference/NOW_Data_Pipeline_v02.zip`은 이전 PoC의 참고용 사본이다. 개발용 소스로 바로 복제하지 말고 검토 및 회귀 테스트 후 필요한 모듈만 이관한다.

## 문서 목록

| 문서 | 목적 |
|---|---|
| [CLAUDE.md](CLAUDE.md) | 에이전트의 상시 규칙 |
| [START_HERE.md](START_HERE.md) | 최초 실행 프롬프트, 단계별 요청문 |
| [01 제품·시장·요구사항](docs/01-product.md) | 문제, 타깃, 경쟁, 목표 및 범위 |
| [02 UX·IA](docs/02-ux.md) | 화면, 이용 흐름, 상태별 UI |
| [03 기술 선정·벤치마크](docs/03-stack-benchmark.md) | Vite / Start / Next 비교와 실측 방법 |
| [04 시스템 아키텍처](docs/04-architecture.md) | 모노레포, 백엔드, 배포, 의존성 |
| [05 전국 데이터 전략](docs/05-data.md) | 공급처, 정규화, 검증, 라이선스 |
| [06 DB 명세](docs/06-database.md) | ERD, 컬럼, 제약, RLS |
| [07 API·실시간 계약](docs/07-api-realtime.md) | HTTP 계약, 세션 및 이벤트 |
| [08 추천·재계산 엔진](docs/08-planner.md) | 최적화 문제, 제약, 알고리즘 |
| [09 보안·운영·비용](docs/09-security-operations.md) | 개인정보, 사용량, 운영 정책 |
| [10 QA·출시 검증](docs/10-qa-release.md) | 테스트, 전국 데이터 및 수요 검증 |
| [11 개발 백로그](docs/11-roadmap.md) | 작업 순서, 완료 조건, 의존성 |
| [12 출처·현재 상태](docs/12-evidence.md) | 확인 사실, 미검증 항목, 이전 PoC |
| [15 제공처 계약·커버리지](docs/15-provider-contracts.md) | T02 API 계약, 실패 정책, T03 표본 결과 |
| [DECISIONS.md](DECISIONS.md) | 설계 결정 기록(ADR) |
| [PROGRESS.md](PROGRESS.md) | 인수인계 및 개발 진행 관리 |

## 중요한 상태

- 사용자 확정: 대한민국 전국 대상, 실제 코딩은 Claude Code로 진행.
- 프론트 스택 확정(ADR-021, T01 실측): React + TypeScript + Vite 8 + TanStack Router/Query 정적 SPA. TanStack Start는 공개 SEO가 필요할 때의 확장 경로, Next.js 제외. 백엔드 Supabase는 잠정(ADR-004). DB·권한은 로컬 Supabase 스택으로 구현·검증하고 호스팅 프로젝트(서울)에 적용(ADR-024).
- 저장소 구성(ADR-023): `apps/web`, `packages/contracts`, `packages/ui`, `packages/providers`(제공처 정규화), `packages/db`, `scripts/ingest`(서버 전용 수집기), `supabase/`. 개발 명령은 아래 '개발 명령'.
- 이전 PoC: 추천 및 데이터 변환 테스트 32건 통과 기록이 있음. 현행 제품 개발 완료를 뜻하지 않는다.
- 외부 API 키, 실호출, 전국 데이터 커버리지, 브라우저 성능 실측, 사용자 수요, 위치정보 관련 법적 판단, 운영 요금은 미검증.
- 이 문서는 기존 기획의 충돌을 해소하기 위한 기준안이다. 명시적으로 사용자 승인되지 않은 기술·디자인·정책은 ADR에 기록하여 검증 후 확정한다.

## 개발 명령

Node 22(`.node-version`), pnpm 10.28.0.

```bash
pnpm install --frozen-lockfile
```

```bash
pnpm check
```

```bash
pnpm --filter @now/web dev
```

```bash
pnpm e2e
```

로컬 DB(Docker 필요, ADR-024):

```bash
pnpm db:start
```

```bash
pnpm db:test
```

표준데이터 파일을 로컬 DB에 적재(파일은 공공데이터포털에서 받는다, ADR-025):

```bash
pnpm ingest:std event <전국공연행사정보표준데이터.csv> --local
```

상가(상권)정보 파일(카페·음식점·놀거리)을 로컬 DB에 적재(zip 그대로, ADR-026):

```bash
pnpm ingest:stores <소상공인시장진흥공단_상가(상권)정보_20260930.zip> --data-as-of 2026-09-30 --local
```

호스팅에서는 파일을 적재하지 않고 Edge Function `places-nearby`가 상가 OpenAPI로 필요한 지역만 캐시한다(ADR-027). 실제 키 응답 점검(저장소 루트 `.env.local`에 `COMMERCIAL_API_KEY`를 넣고 실행. 키·URL은 출력하지 않는다):

```bash
pnpm probe:sbiz
```

축제·공연행사는 Edge Function `events-sync`가 매일 표준데이터 API로 전국 전체를 받는다(ADR-028). 실제 키 응답 점검(`PUBLIC_STD_API_KEY`, 없으면 `COMMERCIAL_API_KEY`):

```bash
pnpm probe:std
```

전국 전체를 받아 저장될 건수만 확인(호출 약 13회, DB에 쓰지 않음):

```bash
pnpm probe:std --all
```

호스팅 Supabase 반영(사용자 PC, `supabase login`·`link` 후). 마이그레이션 → 함수 비밀 → Edge Function 2개 배포 → Vault → 첫 동기화 확인까지 한 번에 한다. 비밀 값은 출력하지 않는다:

```bash
pnpm deploy:hosted
```

배포 단계 없이 상태 진단·첫 동기화·장소 검색 확인만 다시 할 때(비밀을 바꾸지 않는다):

```bash
pnpm deploy:hosted --check
```

`pnpm check`는 lint, typecheck, test, build를 차례로 실행한다. `pnpm e2e`는 빌드 결과를 정적 SPA로 띄워 deep link를 확인한다. 사전 설치 Chromium을 쓰려면 `PW_CHROMIUM_PATH`를 지정한다. 환경 변수 이름은 `.env.example` 참고.

## v1.3 UI 개발 도구 추가
- [UI 도구 설치](docs/13-ui-toolchain.md), [디자인 워크플로 및 품질 게이트](docs/14-ui-design-workflow.md), [설치 스크립트](scripts/setup-ui-tools.ps1)
- `.claude/skills/` 자체 UI 스킬 3개, `.mcp.json` (Windows Playwright/shadcn), `design/` 레퍼런스·디자인·도구 상태 템플릿 포함.
- 외부 스킬 다운로드/연결은 미실행. `START_HERE.md` 최신 프롬프트로 시작하고 설치 전 도구/권한 검토. 구버전 UI 와이어프레임은 미승인 시각 예시다.
