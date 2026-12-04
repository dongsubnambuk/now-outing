#!/usr/bin/env bash
# Linux/macOS용 UI 도구 설치 스크립트. 기본은 미리보기만 하고, --install로 실행한다.
# 2026-12-04 클라우드 컨테이너에서 아래 명령을 실제 실행하고 검증했다(design/TOOLS_STATUS.md).
# 이미 설치된 스킬은 저장소 .claude/skills/에 커밋되어 있다. 재설치나 업데이트가 필요할 때만 사용한다.
set -euo pipefail
cd "$(dirname "$0")/.."
steps=(
  "claude plugin install frontend-design@anthropic-plugin-directory --scope project"
  "npx -y ui-ux-pro-max-cli@2.15.0 init --ai claude"
  "npx -y skills@1.10.0 add pbakaus/impeccable --skill impeccable -a claude-code -y"
  "npx -y skills@1.10.0 add emilkowalski/skills --skill emil-design-eng --skill review-animations --skill animation-performance -a claude-code -y"
  "npx -y skills@1.10.0 add vercel-labs/agent-skills --skill web-design-guidelines -a claude-code -y"
)
echo "소스, 라이선스, 권한을 검토한 뒤 실행하세요. docs/13-ui-toolchain.md 참고."
printf '  %s\n' "${steps[@]}"
echo "ui-ux-pro-max init 후 보조 스킬(design, banner-design, brand, slides, ui-styling, design-system)은 삭제합니다(ADR-016)."
[[ "${1:-}" == "--install" ]] || { echo "미리보기만 했습니다. 설치하려면 --install을 붙이세요."; exit 0; }
for s in "${steps[@]}"; do echo "+ $s"; eval "$s"; done
rm -rf .claude/skills/{design,banner-design,brand,slides,ui-styling,design-system}
echo "Claude Code를 재시작하고 /plugin, /mcp를 확인한 뒤 design/TOOLS_STATUS.md를 갱신하세요."
