param(
    [string]$Destination
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
if (-not $Destination) {
    $Destination = Join-Path $RepoRoot "downloads/vermillion-offline.zip"
}
$Destination = [IO.Path]::GetFullPath($Destination)
$Stage = [IO.Path]::GetFullPath((Join-Path $RepoRoot ".offline-stage"))
$RepoFull = [IO.Path]::GetFullPath($RepoRoot)
if (-not $Stage.StartsWith($RepoFull, [StringComparison]::OrdinalIgnoreCase)) {
    throw "Offline stage must remain inside the repository"
}
if (Test-Path -LiteralPath $Stage) {
    $ResolvedStage = (Resolve-Path -LiteralPath $Stage).Path
    if (-not $ResolvedStage.StartsWith($RepoFull, [StringComparison]::OrdinalIgnoreCase)) {
        throw "Refusing to remove an unexpected stage path"
    }
    Remove-Item -LiteralPath $ResolvedStage -Recurse -Force
}

$Site = Join-Path $Stage "site"
New-Item -ItemType Directory -Force -Path $Site | Out-Null
foreach ($Directory in @("assets", "atlas", "changelog", "community", "forge", "free-will", "fusion", "mods", "nexus")) {
    Copy-Item -LiteralPath (Join-Path $RepoRoot $Directory) -Destination $Site -Recurse
}
foreach ($File in @(".nojekyll", "index.html", "manifest.webmanifest", "sitemap.xml", "sw.js")) {
    Copy-Item -LiteralPath (Join-Path $RepoRoot $File) -Destination $Site
}
Copy-Item -Path (Join-Path $RepoRoot "offline/*") -Destination $Stage

$DestinationDirectory = Split-Path -Parent $Destination
New-Item -ItemType Directory -Force -Path $DestinationDirectory | Out-Null
if (Test-Path -LiteralPath $Destination) {
    Remove-Item -LiteralPath $Destination -Force
}
Compress-Archive -Path (Join-Path $Stage "*") -DestinationPath $Destination -CompressionLevel Optimal
$Hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $Destination).Hash.ToLowerInvariant()
Set-Content -LiteralPath ([IO.Path]::ChangeExtension($Destination, ".sha256")) -Value "$Hash  $([IO.Path]::GetFileName($Destination))" -Encoding ascii
if (Test-Path -LiteralPath $Stage) {
    $ResolvedStage = (Resolve-Path -LiteralPath $Stage).Path
    if (-not $ResolvedStage.StartsWith($RepoFull, [StringComparison]::OrdinalIgnoreCase)) {
        throw "Refusing to remove an unexpected stage path"
    }
    Remove-Item -LiteralPath $ResolvedStage -Recurse -Force
}
Write-Output "Created $Destination"
Write-Output "SHA-256 $Hash"

