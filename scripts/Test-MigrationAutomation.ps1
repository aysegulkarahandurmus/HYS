[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$project = Join-Path $repoRoot "HYS\HYS.csproj"

Write-Host "Running focused migration automation checks..."
Push-Location $repoRoot
try {
    & dotnet build $project --no-restore
    if ($LASTEXITCODE -ne 0) { throw "HYS project build failed" }

    & dotnet ef migrations script --project $project --context AppDbContext --idempotent --no-build
    if ($LASTEXITCODE -ne 0) { throw "EF migration dry run failed" }

    & dotnet ef migrations list --project $project --context AppDbContext --no-build
    if ($LASTEXITCODE -ne 0) { throw "EF migration list failed" }

    $hookPath = Join-Path $repoRoot ".git\hooks\post-commit"
    if (-not (Test-Path $hookPath)) { throw "Post-commit hook is not installed" }
    if (-not ((Get-Content $hookPath -Raw) -match "HYS_POST_COMMIT_MIGRATION")) {
        throw "Post-commit hook does not contain the HYS migration block"
    }

    Write-Host "Migration automation checks passed."
}
finally {
    Pop-Location
}
