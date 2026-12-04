param([string]$Destination)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
if (-not $Destination) { $Destination = Join-Path $RepoRoot "downloads/vermillion-offline.zip" }
$Destination = [IO.Path]::GetFullPath($Destination)
$Directory = [IO.Path]::GetDirectoryName($Destination)
[IO.Directory]::CreateDirectory($Directory) | Out-Null
Add-Type -AssemblyName System.IO.Compression
$Entries = [Collections.Generic.SortedDictionary[string,string]]::new([StringComparer]::Ordinal)

foreach ($Name in @("assets","atlas","changelog","community","forge","free-will","fusion","mods","nexus")) {
    foreach ($File in Get-ChildItem -LiteralPath (Join-Path $RepoRoot $Name) -Recurse -File) {
        $Relative = $File.FullName.Substring($RepoRoot.Length+1).Replace('\','/')
        if ($Relative -match '(^|/)__pycache__/|\.py[co]$') { continue }
        $Entries.Add("site/$Relative", $File.FullName)
    }
}
foreach ($Name in @(".nojekyll","index.html","manifest.webmanifest","sitemap.xml","sw.js")) {
    $Entries.Add("site/$Name", (Join-Path $RepoRoot $Name))
}
foreach ($File in Get-ChildItem -LiteralPath (Join-Path $RepoRoot "offline") -File) {
    $Entries.Add($File.Name, $File.FullName)
}
$Entries.Add("site/START-HERE.txt", $Entries["START-HERE.txt"])

$Utf8 = [Text.UTF8Encoding]::new($false)
$Temporary = Join-Path $Directory ([Guid]::NewGuid().ToString() + ".tmp")
try {
    $Stream = [IO.File]::Open($Temporary, [IO.FileMode]::CreateNew)
    try {
        $Zip = [IO.Compression.ZipArchive]::new($Stream, [IO.Compression.ZipArchiveMode]::Create, $true)
        try {
            foreach ($Pair in $Entries.GetEnumerator()) {
                $Entry = $Zip.CreateEntry($Pair.Key, [IO.Compression.CompressionLevel]::Optimal)
                $Entry.LastWriteTime = [DateTimeOffset]::new(2000,1,1,0,0,0,[TimeSpan]::Zero)
                $Output = $Entry.Open()
                try {
                    if ($Pair.Key -match '\.(html|css|js|mjs|json|webmanifest|py|md|txt|xml|svg|c|ps1|cmd|sh)$') {
                        $Text = [IO.File]::ReadAllText($Pair.Value).Replace("`r`n","`n")
                        if ($Pair.Key -in @("site/index.html","site/atlas/index.html","site/atlas/seed/index.html")) {
                            $Text = $Text -replace 'href="([^"]*)downloads/vermillion-offline\.zip" download>[^<]+</a>', 'href="$1START-HERE.txt">Offline launch instructions</a>'
                        }
                        $Bytes = $Utf8.GetBytes($Text)
                    } else {
                        $Bytes = [IO.File]::ReadAllBytes($Pair.Value)
                    }
                    $Output.Write($Bytes, 0, $Bytes.Length)
                } finally { $Output.Dispose() }
            }
        } finally { $Zip.Dispose() }
    } finally { $Stream.Dispose() }
    # Keep the previous ZIP usable if the build fails.
    Move-Item -LiteralPath $Temporary -Destination $Destination -Force
} finally {
    if (Test-Path -LiteralPath $Temporary) { Remove-Item -LiteralPath $Temporary }
}
$Hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $Destination).Hash.ToLowerInvariant()
$Manifest = [IO.Path]::ChangeExtension($Destination, ".sha256")
[IO.File]::WriteAllText($Manifest, "$Hash  $([IO.Path]::GetFileName($Destination))`n", $Utf8)
Write-Output "Created $Destination ($Hash)"

