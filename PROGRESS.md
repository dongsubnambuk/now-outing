# 진행 현황 — 2026-12-04 (Phase 0 진행 중)

| 단계 | 상태 |
|---|---|
| 시장·요구사항·전국 구조·기술 설계 | 문서 초안 작성 |
| 이전 추천 엔진 PoC | 참고 ZIP 포함 |
| 이전 데이터 파이프라인 PoC | 참고 ZIP 포함 |
| T00 환경·PoC 감사 | DONE (2026-12-04, 클라우드 컨테이너). npm/GitHub 접속 정상 — 이전 EAI_AGAIN 차단 해소 |
| T00-UI UI 도구 설치·검증 | DONE (Mobbin·Figma 제외 → BLOCKED: 계정/유료). design/TOOLS_STATUS.md |
| T01-UI D0 레퍼런스 조사 | DONE 1차 (무료 대체 경로, 30건). 진행/재계산 실제 앱 화면은 NO_EVIDENCE |
| T01-UI D1 디자인 방향 | 시안 A/B **반려** → 지정 레퍼런스 4곳 조사(R2) 후 시안 C/D 제출, **사용자 승인 대기**. production UI 미작성 |
| 프레임워크 실측 비교 (T01) | TODO — 환경 차단 해소, 디자인 승인과 독립 진행 가능 |
| API 계약 및 전국 실데이터 검증 | TODO: 인증키/요금/권한 및 샘플링 필요 |
| 정식 프로젝트 초기화/DB/프론트/백엔드 | TODO |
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
- 디자인 승인: 대기. 시각 QA: 시안 수준만 완료. production UI는 미작성
