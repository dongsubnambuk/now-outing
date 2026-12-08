# 04. 아키텍처·프로젝트 구성

## 기본 구조 (Vite 선정 시)

```mermaid
flowchart LR
 U[모바일 PWA] --> CDN[정적 호스팅]
 U --> AUTH[Supabase Auth]
 U --> API[Edge API]
 U -. private realtime .-> RT[Realtime]
 API --> DB[(Postgres/PostGIS)]
 API --> PL[Pure TS planner]
 API --> EXT[경로 제공처]
 JOB[수집 배치] --> EXT2[공공데이터]
 JOB --> DB
 DB --> RT
```

정적 프론트는 Cloudflare Pages, Vercel 등 조건 확인 후 선택. 특정 제공처 확정 아님. 백엔드 API는 Supabase Edge Functions(서버리스) + SQL/RPC. 장시간 전국 수집은 요청 처리와 분리된 수집 CLI/승인된 CI 작업 또는 스케줄러 사용. 함수 시간 제한·메모리·네트워크·실행 비용을 확인하고 페이지 단위 체크포인트를 저장. 서비스 초기에는 분산 마이크로서비스/Redis/Kubernetes를 도입하지 않는다.

```text
now/
├── CLAUDE.md
├── docs/
├── apps/web/src/
│   ├── routes/            # TanStack Router 파일 기반
│   ├── features/{auth,discovery,session,preferences,itinerary}/
│   ├── components/{ui,map}/
│   ├── lib/{api,query,supabase}/
│   └── styles/
├── packages/contracts/    # Zod DTO, 오류 및 이벤트 계약
├── packages/domain/       # 순수 TS, planner, preference, 정책
├── packages/providers/    # 서버 전용 adapter; 브라우저 import 금지
├── supabase/
│   ├── migrations/
│   ├── functions/api/
│   └── tests/
├── scripts/ingest/        # 수집 CLI, 체크포인트, 검증
├── tests/{integration,e2e,fixtures}/
├── experiments/frontend/
└── reference/
```

현재 구현(2026-12-08, T07): `apps/web`, `packages/contracts`, `packages/domain`, `packages/ui`, `packages/providers`, `packages/db`, `scripts/ingest`, `supabase/`, `experiments/*`. `packages/domain`은 T07에서 시군구 목록·대표 좌표·기준 위치 해석으로 시작했다(순수 TS, 브라우저·서버 공용). planner·preference는 T10에서 더한다. CI는 `.github/workflows/ci.yml`(ADR-023).

pnpm workspace. 공통 계약은 서버/클라이언트 공유 가능하되 DB service role·경로 인증키·원본 수집 코드는 분리. Edge runtime에서 Node 전용 API가 필요한 경우 별도 worker/CLI에 둔다. Start/Next 선택 시 apps/web 서버 라우트가 일부 API를 담당할 수 있지만 DB/RLS/순수 엔진·계약 경계는 유지. 같은 로직을 중복 구현하지 않는다.

## 상태 소유권

| 상태 | 권위/도구 |
|---|---|
| 참여자·코스·진행 이벤트 | DB, 서버 API, Query cache는 복제본 |
| URL 필터·지역·활동 카테고리 | Router search params |
| UI 모달, 임시 선택, 지도 카메라 | React 로컬 또는 Zustand |
| 실시간 | DB commit 이후 version 이벤트, 클라이언트 invalidate/reload |
| 위치 | 명시적 입력 또는 일회성 GPS, 불필요한 영속 저장 금지 |

## 배포·운영

로컬/테스트/운영 환경 분리, migration version control, CI는 lint/typecheck/unit/build/e2e. 브랜치별 테스트 환경에서 mock provider. 실제 외부 키를 사용하는 smoke test는 별도 opt-in 및 호출 상한. 서비스 롤백은 앱 버전 복구와 forward-fix migration을 기본으로 하며 운영 DB destructive rollback 금지. 빌드가 정적 호스팅이면 모든 내부 앱 경로 SPA fallback, 초대 링크 deep link 검증. 비공개 세션 응답/URL을 CDN·Service Worker에 캐시하지 않는다.
