"""Verify the published package against the source tree using only Python."""
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
from posixpath import dirname, normpath, join
from urllib.parse import unquote, urlsplit
from zipfile import ZipFile
import re

root = Path(__file__).resolve().parents[1]
archive = root / "downloads/vermillion-offline.zip"
assert sha256(archive.read_bytes()).hexdigest() == archive.with_suffix(".sha256").read_text().split()[0]


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.targets = []

    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key in ("src", "href") and value:
                url = urlsplit(value)
                if url.path and not (url.scheme or url.netloc):
                    self.targets.append(unquote(url.path))


with ZipFile(archive) as bundle:
    assert bundle.testzip() is None
    members = set(bundle.namelist())
    assert len(members) == len(bundle.namelist())
    for member in sorted(members):
        assert "__pycache__" not in member and "\\" not in member
        data = bundle.read(member)
        relative = member.removeprefix("site/")
        base = root if member.startswith("site/") and relative != "START-HERE.txt" else root / "offline"
        source = (base / relative).read_bytes()
        if member.endswith(".html"):
            page = source.decode("utf-8")
            page = re.sub(r'href="([^"]*)downloads/vermillion-offline\.zip" download>[^<]+</a>',
                          r'href="\1START-HERE.txt">Offline launch instructions</a>', page)
            source = page.encode()
            links = Links()
            links.feed(data.decode())
            for target in links.targets:
                path = normpath(join(dirname(member), target))
                assert path in members or path + "/index.html" in members, (member, target)
        if member.endswith((".wasm", ".png")):
            assert data == source, member
        else:
            assert data == source.replace(b"\r\n", b"\n"), member
    for member in ("site/index.html", "site/atlas/seed/index.html", "site/atlas/seed/THIRD-PARTY-NOTICES.txt",
                   "start-vermillion.sh", "start-vermillion.cmd", "server.mjs", "server.ps1"):
        assert member in members, member
    runtime = "site/atlas/seed/runtime/"
    manifest = bundle.read(runtime + "SHA256SUMS.txt").decode()
    hashes = re.findall(r"^([a-f0-9]{64})  (\S+)$", manifest, re.M)
    assert len(hashes) == 4
    for digest, name in hashes:
        assert sha256(bundle.read(runtime + name)).hexdigest() == digest, name
print("PASS: published ZIP, packaged page links, source content and runtime checksums")
