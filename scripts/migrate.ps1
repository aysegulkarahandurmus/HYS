[CmdletBinding()]
param(
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$project = Join-Path $repoRoot "HYS\HYS.csproj"

if (-not (Test-Path $project)) {
    throw "HYS project not found: $project"
}

Push-Location $repoRoot
try {
    if ($DryRun) {
        Write-Host "Generating an idempotent SQL migration dry run..."
        & dotnet ef migrations script --project $project --context AppDbContext --idempotent --no-build
        if ($LASTEXITCODE -ne 0) {
            throw "EF migration dry run failed with exit code $LASTEXITCODE"
        }
        return
    }

    Write-Host "Applying pending EF Core migrations to the local HYS database..."
    & dotnet ef database update --project $project --context AppDbContext --no-build
    if ($LASTEXITCODE -ne 0) {
        throw "EF database update failed with exit code $LASTEXITCODE"
    }

    Write-Host "Local HYS database is migrated."
}
finally {
    Pop-Location
}
