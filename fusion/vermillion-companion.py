#!/usr/bin/env python3
"""Vermillion Fusion Lab: offline Steam inventory and geometry conversion."""
import argparse
import json
import math
import re
from pathlib import Path

def inventory(root):
    root = Path(root).expanduser().resolve()
    folder = root if root.name.lower() == "steamapps" else root / "steamapps"
    if not folder.is_dir():
        raise ValueError("Select a Steam library folder containing steamapps.")
    result = []
    for manifest in sorted(folder.glob("appmanifest_*.acf")):
        if manifest.stat().st_size > 1_000_000:
            continue
        data = manifest.read_text(encoding="utf-8", errors="replace")
        def field(name):
            m = re.search(r'"' + name + r'"\s+"([^"\r\n]+)"', data, re.I)
            return m.group(1) if m else ""
        appid, title, install = field("appid"), field("name"), field("installdir")
        if not appid.isdigit() or not title or not install:
            continue
        common = (folder / "common").resolve()
        location = (common / install).resolve()
        if not location.is_relative_to(common):
            continue
        if not location.is_dir():
            continue
        engines = []
        if any(location.glob("*_Data/Managed/UnityEngine*.dll")) or (location / "UnityPlayer.dll").is_file():
            engines.append("Unity")
        if any(location.glob("*/Binaries/Win64/*-Win64-Shipping.exe")):
            engines.append("Unreal (likely)")
        if (location / "garrysmod").is_dir() or (location / "hl2").is_dir():
            engines.append("Source")
        result.append({"appid": appid, "name": title, "engine_hints": engines})
    return result

def obj_to_ply(source, target):
    source, target = Path(source), Path(target)
    if source.resolve() == target.resolve():
        raise ValueError("Input and output must differ")
    if source.stat().st_size > 25_000_000:
        raise ValueError("OBJ exceeds 25 MB")
    vertices, faces = [], []
    for line in source.read_text(encoding="utf-8-sig", errors="strict").splitlines():
        p = line.split("#", 1)[0].split()
        if not p:
            continue
        if p[0] == "v":
            if len(p) < 4:
                raise ValueError("Incomplete vertex")
            v = tuple(float(x) for x in p[1:4])
            if not all(math.isfinite(x) for x in v):
                raise ValueError("Nonfinite vertex")
            vertices.append(v)
        elif p[0] == "f":
            if len(p) < 4 or len(p) > 256:
                raise ValueError("Face must have 3–255 vertices")
            indices = []
            for token in p[1:]:
                n = int(token.split("/")[0])
                idx = n - 1 if n > 0 else len(vertices) + n
                if n == 0 or idx < 0 or idx >= len(vertices):
                    raise ValueError("Invalid face index")
                indices.append(idx)
            faces.append(indices)
        if len(vertices) > 500000 or len(faces) > 500000:
            raise ValueError("Mesh exceeds vertex or face limit")
    if not vertices or not faces:
        raise ValueError("No usable geometry")
    with target.open("x", encoding="ascii") as out:
        out.write("ply\nformat ascii 1.0\n")
        out.write(f"element vertex {len(vertices)}\nproperty float x\nproperty float y\nproperty float z\n")
        out.write(f"element face {len(faces)}\nproperty list uchar int vertex_indices\nend_header\n")
        for v in vertices:
            out.write(" ".join(map(str, v)) + "\n")
        for f in faces:
            out.write(str(len(f)) + " " + " ".join(map(str, f)) + "\n")
    return {"vertices": len(vertices), "faces": len(faces), "warning": "Geometry only: no UVs, textures, bones, or materials."}

def main():
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="command", required=True)
    a = sub.add_parser("inventory")
    a.add_argument("steam_library", help="Explicitly selected Steam library folder")
    a.add_argument("--out", required=True, help="New JSON output path")
    a = sub.add_parser("obj-to-ply")
    a.add_argument("source")
    a.add_argument("target")
    args = p.parse_args()
    try:
        if args.command == "inventory":
            data = inventory(args.steam_library)
            with Path(args.out).open("x", encoding="utf-8") as out:
                json.dump({"schema": 1, "games": data}, out, indent=2)
            print(f"Exported {len(data)} games. No installation paths or account data included.")
        else:
            print(json.dumps(obj_to_ply(args.source, args.target), indent=2))
    except (OSError, ValueError) as err:
        p.exit(1, "Error: " + str(err) + "\n")
if __name__ == "__main__":
    main()
