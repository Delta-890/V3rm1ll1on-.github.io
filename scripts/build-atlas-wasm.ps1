param(
    [Parameter(Mandatory = $true)]
    [string]$EmsdkPath,
    [string]$JavaSource,
    [string]$BedrockSource
)

$ErrorActionPreference = "Stop"
$JavaRevision = "e61f90580cbdd883214a8054670dacae655e59c0"
$BedrockRevision = "b790b76f54fdd3afd1cb99674eb3fea1923a1bd7"
$EmscriptenVersion = "4.0.23"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$BuildRoot = Join-Path $RepoRoot ".atlas-build"
$OutputRoot = Join-Path $RepoRoot "atlas/seed/runtime"
$Bridge = Join-Path $RepoRoot "atlas/seed/engine/atlas-bridge.c"

function Resolve-PinnedSource {
    param([string]$Name, [string]$Url, [string]$Revision, [string]$ProvidedPath)
    if ($ProvidedPath) {
        $Path = (Resolve-Path -LiteralPath $ProvidedPath).Path
    } else {
        New-Item -ItemType Directory -Force -Path $BuildRoot | Out-Null
        $Path = Join-Path $BuildRoot $Name
        if (-not (Test-Path -LiteralPath (Join-Path $Path ".git"))) {
            git clone --filter=blob:none $Url $Path
        }
        git -c "safe.directory=$Path" -C $Path fetch --depth 1 origin $Revision
        git -c "safe.directory=$Path" -C $Path checkout --detach $Revision
    }
    $Head = (git -c "safe.directory=$Path" -C $Path rev-parse HEAD).Trim()
    if ($Head -ne $Revision) {
        throw "$Name is at $Head; expected pinned revision $Revision"
    }
    return $Path
}

$JavaSource = Resolve-PinnedSource "cubiomes-java" "https://github.com/Cubitect/cubiomes.git" $JavaRevision $JavaSource
$BedrockSource = Resolve-PinnedSource "cubiomes-bedrock" "https://github.com/FragrantResult186/cubiomes-bedrock.git" $BedrockRevision $BedrockSource

$IsWindowsHost = $env:OS -eq "Windows_NT"
if ($IsWindowsHost) {
    $Emcc = Join-Path $EmsdkPath "upstream/emscripten/emcc.bat"
    $env:EMSDK_PYTHON = (Get-ChildItem -LiteralPath (Join-Path $EmsdkPath "python") -Filter python.exe -Recurse | Select-Object -First 1 -ExpandProperty FullName)
    $env:EMSDK_NODE = (Get-ChildItem -LiteralPath (Join-Path $EmsdkPath "node") -Filter node.exe -Recurse | Select-Object -First 1 -ExpandProperty FullName)
} else {
    $Emcc = Join-Path $EmsdkPath "upstream/emscripten/emcc"
}
$env:EM_CONFIG = Join-Path $EmsdkPath ".emscripten"
$VersionFile = Join-Path $EmsdkPath "upstream/emscripten/emscripten-version.txt"
if ((Get-Content -LiteralPath $VersionFile -Raw).Trim().Trim('"') -ne $EmscriptenVersion) {
    throw "The Atlas build requires Emscripten $EmscriptenVersion."
}
if (-not (Test-Path -LiteralPath $Emcc)) {
    throw "Emscripten $EmscriptenVersion is not installed at $EmsdkPath"
}
New-Item -ItemType Directory -Force -Path $OutputRoot | Out-Null

function Build-Engine {
    param(
        [string]$Source,
        [string]$OutputName,
        [string]$ExportName,
        [switch]$Bedrock
    )
    $Sources = @(
        "finders.c", "generator.c", "layers.c", "biomenoise.c",
        "biomes.c", "noise.c", "util.c", "quadbase.c"
    ) | ForEach-Object { Join-Path $Source $_ }
    if ($Bedrock) {
        $Sources += Join-Path $Source "jigsaw.c"
        $Sources += Join-Path $Source "cave.c"
        $Sources += Join-Path $Source "mt.c"
    }
    $Output = Join-Path $OutputRoot "$OutputName.js"
    $Arguments = @(
        $Bridge
        $Sources
        "-I$Source"
        "-O3"
        "-flto"
        "-fwrapv"
        "-include"
        "limits.h"
        "--no-entry"
        "-sMODULARIZE=1"
        "-sEXPORT_NAME=$ExportName"
        "-sENVIRONMENT=worker,node"
        "-sFILESYSTEM=0"
        "-sALLOW_MEMORY_GROWTH=1"
        "-sINITIAL_MEMORY=33554432"
        "-sSTACK_SIZE=1048576"
        "-sASSERTIONS=0"
        "-sMALLOC=emmalloc"
        "-sEXPORTED_FUNCTIONS=['_atlas_alloc','_atlas_free','_atlas_get_biome','_atlas_generate_biomes','_atlas_find_structures','_atlas_self_test']"
        "-sEXPORTED_RUNTIME_METHODS=['HEAP32']"
        "-o"
        $Output
    )
    if ($Bedrock) {
        $Arguments += "-DATLAS_BEDROCK=1"
    }
    & $Emcc @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Emscripten failed while building $OutputName"
    }
    # Hash the exact same loader bytes that Git and the offline archive serve.
    $Loader = [IO.File]::ReadAllText($Output).Replace("`r`n", "`n")
    [IO.File]::WriteAllText($Output, $Loader, [Text.UTF8Encoding]::new($false))
}

Build-Engine $JavaSource "cubiomes-java" "createCubiomesJava"
Build-Engine $BedrockSource "cubiomes-bedrock" "createCubiomesBedrock" -Bedrock

$Hashes = @(
    "Emscripten $EmscriptenVersion"
    "Cubiomes Java $JavaRevision"
    "Cubiomes Bedrock $BedrockRevision"
)
foreach ($File in Get-ChildItem -LiteralPath $OutputRoot -File | Where-Object { $_.Extension -in @(".js", ".wasm") } | Sort-Object Name) {
    $Hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $File.FullName).Hash.ToLowerInvariant()
    $Hashes += "$Hash  $($File.Name)"
}
[IO.File]::WriteAllText((Join-Path $OutputRoot "SHA256SUMS.txt"), (($Hashes -join "`n") + "`n"), [Text.UTF8Encoding]::new($false))
Write-Output "Built Atlas WebAssembly runtimes with pinned sources and Emscripten $EmscriptenVersion."

