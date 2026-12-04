"""Exercise the built-in Windows launcher fallback from the published archive."""
from http.client import HTTPConnection
from pathlib import Path
from subprocess import CREATE_NO_WINDOW, Popen
from tempfile import TemporaryDirectory
from time import monotonic, sleep
from zipfile import ZipFile


def request(method, path):
    connection = HTTPConnection("127.0.0.1", 8000, timeout=5)
    try:
        connection.request(method, path)
        response = connection.getresponse()
        return response.status, response.headers, response.read()
    finally:
        connection.close()


archive = Path(__file__).resolve().parents[1] / "downloads/vermillion-offline.zip"
with TemporaryDirectory(prefix="Vermillion offline ") as directory, ZipFile(archive) as bundle:
    bundle.extractall(directory)
    server = Popen(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass",
                    "-File", "server.ps1"], cwd=directory, creationflags=CREATE_NO_WINDOW)
    try:
        deadline = monotonic() + 15
        while True:
            if server.poll() is not None:
                raise RuntimeError(f"PowerShell exited with code {server.returncode}")
            try:
                status, _, page = request("GET", "/atlas/seed/")
                break
            except ConnectionRefusedError:
                if monotonic() >= deadline:
                    raise
                sleep(0.15)
        assert status == 200 and page == bundle.read("site/atlas/seed/index.html")
        status, headers, body = request("GET", "/atlas/seed?x=3")
        assert status == 301 and headers["Location"] == "/atlas/seed/?x=3" and not body
        for name in ("cubiomes-java.wasm", "cubiomes-bedrock.wasm"):
            path = "/atlas/seed/runtime/" + name
            expected = bundle.read("site" + path)
            status, headers, body = request("GET", path)
            assert status == 200 and headers["Content-Type"] == "application/wasm"
            assert body == expected
            status, headers, body = request("HEAD", path)
            assert status == 200 and int(headers["Content-Length"]) == len(expected) and not body
        status, _, _ = request("GET", "/missing-page")
        assert status == 404
        assert server.poll() is None
    finally:
        server.terminate()
        server.wait(timeout=10)
print("PASS: Windows PowerShell served the extracted Atlas page and both offline engines")
