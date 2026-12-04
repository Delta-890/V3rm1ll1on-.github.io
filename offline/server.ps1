$ErrorActionPreference = "Stop"
$SiteRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "site")).Path
$Listener = [System.Net.HttpListener]::new()
$Listener.Prefixes.Add("http://127.0.0.1:8000/")
$ContentTypes = @{
    ".css" = "text/css; charset=utf-8"
    ".html" = "text/html; charset=utf-8"
    ".js" = "text/javascript; charset=utf-8"
    ".json" = "application/json; charset=utf-8"
    ".md" = "text/markdown; charset=utf-8"
    ".svg" = "image/svg+xml"
    ".txt" = "text/plain; charset=utf-8"
    ".wasm" = "application/wasm"
    ".webmanifest" = "application/manifest+json"
    ".xml" = "application/xml; charset=utf-8"
}

try {
    $Listener.Start()
    Write-Host "Vermillion is running at http://127.0.0.1:8000/"
    Write-Host "Keep this window open. Press Ctrl+C to stop."
    while ($Listener.IsListening) {
        $Context = $Listener.GetContext()
        try {
            $RelativePath = [Uri]::UnescapeDataString($Context.Request.Url.AbsolutePath).TrimStart("/")
            $Candidate = Join-Path $SiteRoot $RelativePath
            if (Test-Path -LiteralPath $Candidate -PathType Container) {
                if (-not $Context.Request.Url.AbsolutePath.EndsWith("/")) {
                    $Context.Response.StatusCode = 301
                    $Context.Response.RedirectLocation = "/" + $Context.Request.Url.AbsolutePath.TrimStart("/") + "/" + $Context.Request.Url.Query
                    continue
                }
                $Candidate = Join-Path $Candidate "index.html"
            }
            $Resolved = (Resolve-Path -LiteralPath $Candidate).Path
            if (-not $Resolved.StartsWith(($SiteRoot + [IO.Path]::DirectorySeparatorChar), [StringComparison]::OrdinalIgnoreCase)) {
                throw "Outside site root"
            }
            $Bytes = [IO.File]::ReadAllBytes($Resolved)
            $Extension = [IO.Path]::GetExtension($Resolved).ToLowerInvariant()
            $Context.Response.StatusCode = 200
            $Context.Response.ContentType = if ($ContentTypes.ContainsKey($Extension)) { $ContentTypes[$Extension] } else { "application/octet-stream" }
            $Context.Response.ContentLength64 = $Bytes.Length
            $Context.Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
        } catch {
            $Context.Response.StatusCode = 404
        } finally {
            $Context.Response.Close()
        }
    }
} finally {
    $Listener.Stop()
    $Listener.Close()
}

