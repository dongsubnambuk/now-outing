# UI 도구 설치·검증 로그

기준일 2026-12-04. 실행 환경은 Claude Code 2.1.336 원격 클라우드 컨테이너(Linux, root)다. Node v22.23.5, npm 10.9.9, pnpm 10.28.0, Python 3.13.18, git 2.43.0. 사용자 Windows 로컬 환경에서는 아직 검증하지 않았다.

상태 정의:
- `VERIFIED`: 새 Claude Code 세션에서 로드를 확인하고 실제로 호출함
- `INSTALLED`: 파일 설치와 로드를 확인함. 실사용 호출은 다음 단계에서 함
- `BLOCKED`: 계정, 결제 또는 권한 필요
- `SKIPPED`: 의도적으로 설치하지 않음

## 스킬

| 도구 | 상태 | 버전/커밋 | 검증 명령 및 결과 | 인증/비용/권한 |
|---|---|---|---|---|
| frontend-design (Anthropic 플러그인) | VERIFIED | `frontend-design@anthropic-plugin-directory` 1.1.1-e599fbcef8b3, scope=project | `claude plugin install frontend-design@anthropic-plugin-directory --scope project` 성공. 문서의 `@claude-plugins-official`은 "not found in marketplace"로 실패했다. `claude plugin list`에서 enabled 확인. 신규 세션 init에 `frontend-design:frontend-design` 로드. D1 시안 설계 시 SKILL.md 지침(2-pass 계획, AI 기본값 회피 목록)을 적용했다. | 무료. `.claude/settings.json`의 `enabledPlugins`. 플러그인 캐시는 `~/.claude/plugins`(컨테이너 휘발)라 새 환경에서는 재설치가 필요하다. |
| UI UX Pro Max | VERIFIED | `ui-ux-pro-max-cli@2.15.0`, 원본 저장소 eceaaca4 | `npx -y ui-ux-pro-max-cli@2.15.0 init --ai claude` 성공. `search.py --design-system`, `--domain ux`, `--domain color` 실행 결과는 DESIGN.md 'UI UX Pro Max 활용 기록'에 있다. | MIT. 무료. CLI가 함께 설치한 보조 스킬 6개(design, banner-design, brand, slides, ui-styling, design-system)는 **삭제했다**. 사유: 범위 밖, Gemini 외부 API 사용, shadcn 기본 테마 유도, 지침 중복(docs/13 중복 금지). |
| Impeccable | VERIFIED | `pbakaus/impeccable` 683700b5, skill v4.13.1, engine 0.1.35 | `npx -y skills@1.10.0 add pbakaus/impeccable --skill impeccable -a claude-code -y`. `scripts/impeccable context` 실행 성공. `scripts/impeccable detect --json` 실행: 1차 1건(빗금 그라데이션 advisory) → 수정 → 0건. | Apache-2.0. 엔진 바이너리는 첫 실행 때 `~/.impeccable/bin`에 내려받는다. `engine-checksums.txt`로 SHA-256을 검증한다. 저장소 밖이다. **자동 hook은 켜지 않았다**(opt-in, `impeccable hooks on`). |
| Emil Kowalski skills | VERIFIED | `emilkowalski/skills` f2a50de0: `emil-design-eng`, `review-animations`, `animation-performance` | skills CLI로 설치했고 신규 세션 init에서 로드를 확인했다. D2에서 `emil-design-eng`를 호출해 모션 토큰과 규칙을 정했다(DESIGN.md '모션 규칙'). reduced-motion 동작은 Playwright로 확인했다. `review-animations`, `animation-performance`는 아직 호출하지 않았다. | MIT |
| Web Design Guidelines | VERIFIED | `vercel-labs/agent-skills` 5a37a632, skill 1.1.0, 규칙 스냅샷 web-interface-guidelines@434b7f91 (번들, 네트워크 조회 없음) | 신규 세션에서 Skill 호출 시 "Launching skill: web-design-guidelines" 확인(`reviews/T00-UI-mcp` 1차 로그). D1 시안을 `references/command.md` 규칙으로 점검하고 수정했다(reviews/D1-directions/README.md). | MIT(README 표기, LICENSE 파일 없음) |
| now-ui-research / build / review | VERIFIED(로드) | 프로젝트 자체 | 신규 세션 init 스킬 목록에 3개 모두 로드됨. **이 작업 세션 안에서는 Skill 도구 호출이 `Unknown skill`로 실패**했다. 세션 시작 후 `.claude/skills`를 만들었기 때문이다. 그래서 SKILL.md를 직접 읽고 절차대로 수행했다. 다음 세션부터 정상 호출 가능하다. | — |

설치 고정: `skills-lock.json`(커밋 해시와 computedHash). 각 외부 스킬 폴더에 원본 LICENSE를 복사했으므로 `skills update`의 해시 검증 시 LICENSE 추가분을 감안해야 한다. 근거 목록은 `design/THIRD_PARTY_NOTICES.md`에 있다.

## MCP

| 도구 | 상태 | 버전 | 검증 명령 및 결과 | 인증/비용/권한 |
|---|---|---|---|---|
| Playwright MCP | VERIFIED | `@playwright/mcp@0.0.86` (내부 playwright 1.66.0-alpha-2026-11-18), Chromium 1243(사전 설치, `/opt/pw-browsers/chromium`) | 신규 `claude -p` 세션에서 `connected`를 확인했다. resize 390×844 → navigate localhost → snapshot("대기") → click "확인 버튼" → snapshot("클릭됨 390px") → screenshot 저장까지 모두 성공. 로그: `reviews/T00-UI-mcp/verify-log.txt`, 스크린샷: `T00-mcp-390.png`. **1차 실패 원인**: root 실행 시 Chromium sandbox 오류. 컨테이너 전용 `.claude/settings.local.json` env에 `PLAYWRIGHT_MCP_SANDBOX=false`, `PLAYWRIGHT_MCP_HEADLESS=true`, `PLAYWRIGHT_MCP_EXECUTABLE_PATH`를 넣어 해결했다(커밋 제외). | 무료. 로컬 브라우저. |
| shadcn MCP | VERIFIED | `shadcn@4.24.0` | 신규 세션 `connected`. `list_items_in_registries(@shadcn)` 결과 471개 항목. `view_items_in_registries(@shadcn/drawer)` 결과 deps `cn, vaul`. **1차 실패 원인**: 동시 `npx` 설치로 캐시가 깨져 `ERR_MODULE_NOT_FOUND`(path-key) 발생. 해당 `~/.npm/_npx` 디렉터리를 삭제하고 해결했다. **컴포넌트 설치(add)는 하지 않았다**(기술 승인 전 금지). | 무료. 공개 레지스트리 조회. |
| Mobbin | BLOCKED | — | claude.ai 커넥터 디렉터리에 "Mobbin"(search_flows/search_screens/search_sections)이 있으나 미설치·미연결이다. 플러그인도 설치하지 않았다. | **유료 필요**: MCP는 Pro/Team/Enterprise 전용, OAuth 인증. Pro는 연 결제 기준 약 월 $10로 보도됨(2026-09 Deep Search·MCP 포함). 공식 가격은 mobbin.com/pricing에서 확인해야 한다. 대체: 공개 1st-party 웹 실측 + 도움말 + 스토어(REFERENCES.md). |
| Figma | BLOCKED | — | 세션에 `plugin:marketing:figma` 서버가 구성되어 있으나 "Needs authentication" 상태다. claude.ai 커넥터 "Figma"는 미설치다. | **계정 필요**. Figma 문서 기준 Starter/View 좌석은 월 6회 또는 20회 tool call(문서 간 수치 불일치). 유료 Full/Dev 좌석은 일 단위 한도. 쓰기는 별도 승인 범위. 대체: 로컬 정적 프로토타입 + Playwright 스크린샷으로 승인을 받는다(docs/14 허용). |
| Context7 | SKIPPED | — | 이번 단계에서 필요한 라이브러리 문서 조회가 없었다. 기술 스택 승인 후 T04에서 검토한다. | 선택 |
| 21st.dev | SKIPPED | — | 키와 요금 확인이 필요하다. 컴포넌트 소스는 레퍼런스 연구를 대체하지 않는다. | 선택, API 키 |
| Taste Skill | SKIPPED | — | docs/13 기본 제외(지침 중복, 실험적 hook) | — |

## 설정 파일

- `.mcp.json`: Linux/macOS 형식(`npx`)으로 바꾸고 버전을 고정했다(`@latest` 제거). Windows용은 `scripts/mcp.windows.example.json`(`cmd /c`)에 따로 두었다.
- `.claude/settings.json`(커밋): `enabledPlugins`
- `.claude/settings.local.json`(gitignore): `enabledMcpjsonServers`, 컨테이너 전용 Playwright env. 로컬 PC에서는 Claude Code 첫 실행 시 MCP 승인 프롬프트로 대체된다.
- 렌더링용 시스템 폰트: `apt-get install fonts-noto-cjk` (1:20230817). 기본 이미지에는 한글 폰트가 WenQuanYi(중국어 폰트)뿐이었다. 프로젝트 의존성은 아니다.

## 미검증 / 다음

- 사용자 Windows 환경: `scripts/setup-ui-tools.ps1`과 `scripts/mcp.windows.example.json`은 실행하지 않았다.
- Mobbin·Figma 연결: 사용자 결정 필요(아래 PROGRESS 승인 요청).
- Impeccable `critique/audit` 전체 리뷰: production 화면을 대상으로 한다. D2에서는 `detect`만 실행했다(파일 + 렌더된 갤러리 URL 12건, `reviews/D2-design-system`).
- Web Design Guidelines: D2에서 `packages/ui`를 규칙 스냅샷 434b7f91로 점검했다(수정 2종, 예외 4건).
