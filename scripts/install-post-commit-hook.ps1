[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$repoRoot = (& git rev-parse --show-toplevel).Trim()
$hooksDir = Join-Path $repoRoot ".git\hooks"
$hookPath = Join-Path $hooksDir "post-commit"

if (-not (Test-Path $hooksDir)) {
    throw "Git hooks directory not found: $hooksDir"
}

$marker = "# HYS_POST_COMMIT_MIGRATION"
$hookBlock = @'
#!/usr/bin/env sh
# HYS_POST_COMMIT_MIGRATION
repo_root="$(git rev-parse --show-toplevel)"
for runner in pwsh.exe pwsh powershell.exe powershell; do
  if command -v "$runner" >/dev/null 2>&1; then
    "$runner" -NoProfile -ExecutionPolicy Bypass -File "$repo_root/scripts/migrate.ps1"
    exit $?
  fi
done
echo "HYS migration hook could not find PowerShell." >&2
exit 1
'@

$existing = if (Test-Path $hookPath) { Get-Content $hookPath -Raw } else { "" }
if ($existing -match [regex]::Escape($marker)) {
    Write-Host "HYS post-commit migration hook is already installed."
    return
}

$content = if ([string]::IsNullOrWhiteSpace($existing)) { $hookBlock.TrimStart() } else { $existing.TrimEnd() + "`n`n" + $hookBlock }
Set-Content -Path $hookPath -Value $content -Encoding Ascii -NoNewline

if (Get-Command git -ErrorAction SilentlyContinue) {
    & git -C $repoRoot update-index --chmod=-x --add --no-assume-unchanged 2>$null
}

Write-Host "Installed post-commit migration hook at $hookPath"
