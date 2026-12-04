$ErrorActionPreference = "Stop"
$SiteRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "site")).Path
$RootPrefix = $SiteRoot + [IO.Path]::DirectorySeparatorChar
$Listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 8000)
$Types = @{
    ".css"="text/css"; ".html"="text/html"; ".js"="text/javascript"; ".json"="application/json"
    ".md"="text/plain"; ".png"="image/png"; ".svg"="image/svg+xml"; ".txt"="text/plain"
    ".wasm"="application/wasm"; ".webmanifest"="application/manifest+json"; ".xml"="application/xml"
}

function Send-Headers($Stream, $Status, $Length, $Type, $Location = "") {
    $Headers = "HTTP/1.1 $Status`r`nContent-Length: $Length`r`nContent-Type: $Type`r`nConnection: close`r`nCache-Control: no-cache`r`n"
    if ($Location) { $Headers += "Location: $Location`r`n" }
    $Bytes = [Text.Encoding]::ASCII.GetBytes($Headers + "`r`n")
    $Stream.Write($Bytes, 0, $Bytes.Length)
}

function Serve-File($Stream) {
    $Stream.ReadTimeout = 2000
    $Stream.WriteTimeout = 10000
    $Buffer = New-Object byte[] 16384
    $Used = 0
    while ($Used -lt $Buffer.Length) {
        $Count = $Stream.Read($Buffer, $Used, $Buffer.Length - $Used)
        if ($Count -eq 0) { return }
        $Used += $Count
        $Headers = [Text.Encoding]::ASCII.GetString($Buffer, 0, $Used)
        if ($Headers.Contains("`r`n`r`n")) { break }
    }
    $First = $Headers.Split([char]13)[0]
    if (!$Headers.Contains("`r`n`r`n") -or $First -notmatch '^(GET|HEAD) (/[^ ]*) HTTP/1\.[01]$') {
        Send-Headers $Stream "400 Bad Request" 0 "text/plain"
        return
    }
    $Method = $Matches[1]
    $Uri = [Uri]("http://127.0.0.1" + $Matches[2])
    $Rel = [Uri]::UnescapeDataString($Uri.AbsolutePath).TrimStart("/")
    $File = [IO.Path]::GetFullPath([IO.Path]::Combine($SiteRoot, $Rel))
    if ($File -ne $SiteRoot -and !$File.StartsWith($RootPrefix, [StringComparison]::OrdinalIgnoreCase)) {
        Send-Headers $Stream "404 Not Found" 0 "text/plain"
        return
    }
    if ([IO.Directory]::Exists($File)) {
        if (!$Uri.AbsolutePath.EndsWith("/")) {
            Send-Headers $Stream "301 Moved Permanently" 0 "text/plain" ("/" + $Uri.AbsolutePath.TrimStart("/") + "/" + $Uri.Query)
            return
        }
        $File = Join-Path $File "index.html"
    }
    if (![IO.File]::Exists($File)) {
        Send-Headers $Stream "404 Not Found" 0 "text/plain"
        return
    }
    $Body = [IO.File]::OpenRead($File)
    try {
        $Type = $Types[[IO.Path]::GetExtension($File)]
        if (!$Type) { $Type = "application/octet-stream" }
        if ($Type.StartsWith("text/")) { $Type += "; charset=utf-8" }
        Send-Headers $Stream "200 OK" $Body.Length $Type
        if ($Method -eq "GET") { $Body.CopyTo($Stream) }
    } finally { $Body.Dispose() }
}

try {
    $Listener.Start()
    Write-Host "Vermillion is running at http://127.0.0.1:8000/"
    Write-Host "Keep this window open. Press Ctrl+C to stop."
    while ($true) {
        $Client = $Listener.AcceptTcpClient()
        try { Serve-File ($Client.GetStream()) }
        catch { Write-Verbose "Request closed: $_" }
        finally { $Client.Close() }
    }
} finally { $Listener.Stop() }

