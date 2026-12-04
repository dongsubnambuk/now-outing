# 서드파티 개발 도구 고지

저장소에 복사한 외부 Claude Code 스킬이다. 개발 도구이며 서비스 번들에 포함되지 않는다.

| 경로 | 원본 | 커밋 | 라이선스 |
|---|---|---|---|
| `.claude/skills/impeccable/` | https://github.com/pbakaus/impeccable | 683700b54d32e424aaa9f4474efac11e499d20c7 | Apache-2.0 (`LICENSE` 동봉) |
| `.claude/skills/emil-design-eng/`, `review-animations/`, `animation-performance/` | https://github.com/emilkowalski/skills | f2a50de0df80919bea4a498af1c7d2b38bce5ebf | MIT (`LICENSE` 동봉) |
| `.claude/skills/web-design-guidelines/` | https://github.com/vercel-labs/agent-skills | 5a37a6329fbad3666c3207392a6a7c0110e92efb | MIT (원본 README 표기, 저장소에 LICENSE 파일 없음) |
| `.claude/skills/ui-ux-pro-max/` | https://github.com/nextlevelbuilder/ui-ux-pro-max-skill (npm `ui-ux-pro-max-cli@2.15.0`) | 설치 시점 패키지 | MIT (`LICENSE` 동봉) |

플러그인 `frontend-design@anthropic-plugin-directory`(1.1.1)는 저장소에 복사하지 않았다. `.claude/settings.json`에서 활성화만 했다.

# 서비스 번들에 포함되는 서드파티

| 패키지 | 버전 | 용도 | 라이선스 | 배포 시 의무 |
|---|---|---|---|---|
| `pretendard` (orioncactus/pretendard) | 1.3.9 | 본문 서체. dynamic subset woff2 92개 파일을 앱 빌드에 번들 | SIL Open Font License 1.1 | 폰트 단독 판매 금지. 배포물에 라이선스 전문(`node_modules/pretendard/dist/LICENSE.txt`)을 함께 둔다. 갤러리는 배포하지 않아 아직 해당 없음. **production 배포 작업에 포함해야 한다** |

React, Vite 등 개발·런타임 npm 의존성의 라이선스 목록은 production 빌드 시점에 생성한다(아직 미작성).
