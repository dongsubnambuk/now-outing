# Run in Windows PowerShell from project root. No install by default.
param([switch]$Install)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$steps = @(
  @{Exe='claude'; Args=@('plugin','install','frontend-design@claude-plugins-official','--scope','project')},
  @{Exe='npx.cmd'; Args=@('ui-ux-pro-max-cli','init','--ai','claude')},
  @{Exe='npx.cmd'; Args=@('skills','add','pbakaus/impeccable','--skill','impeccable','-a','claude-code','-y')},
  @{Exe='npx.cmd'; Args=@('skills','add','emilkowalski/skills','--skill','emil-design-eng','--skill','review-animations','-a','claude-code','-y')},
  @{Exe='npx.cmd'; Args=@('skills','add','vercel-labs/agent-skills','--skill','web-design-guidelines','-a','claude-code','-y')}
)
Write-Host 'Review source, licenses, permissions and CLI help before installing. See docs/13-ui-toolchain.md.'
foreach ($s in $steps) { Write-Host ($s.Exe + ' ' + ($s.Args -join ' ')) }
Write-Host 'Project .mcp.json already contains Playwright and shadcn (Windows). Review before approving. Do not duplicate plugin servers.'
if (-not $Install) { Write-Host 'Preview only. Use -Install after approval.'; exit 0 }
foreach ($cmd in @('claude','npx.cmd','git')) { Get-Command $cmd -ErrorAction Stop | Out-Null }
foreach ($s in $steps) {
  $exe = $s.Exe; $argv = $s.Args
  Write-Host "Installing: $exe $($argv -join ' ')"
  & $exe @argv
  if ($LASTEXITCODE -ne 0) { throw "Install failed: $exe ($LASTEXITCODE). Check CLI docs and record BLOCKED; do not silently continue." }
}
Write-Host 'Restart Claude Code, approve project MCP selectively, verify /plugin and /mcp. Update design/TOOLS_STATUS.md. Install/auth Mobbin and Figma separately if approved.'
