#!/usr/bin/env python3
"""Vermillion Fusion Desktop: local game inventory and geometry tools."""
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


# Fusion Desktop 0.1: standard library only. No network or background scanning.
import os
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

def epic_inventory(folder):
    folder = Path(folder).expanduser().resolve()
    if not folder.is_dir():
        raise ValueError("Select the Epic Games manifest directory.")
    result = []
    for p in sorted(folder.glob("*.item"))[:5000]:
        try:
            if p.stat().st_size > 2_000_000:
                continue
            data = json.loads(p.read_text(encoding="utf-8-sig"))
            if not isinstance(data, dict) or data.get("bIsIncompleteInstall"):
                continue
            name, app, path = (data.get(k) for k in ("DisplayName", "AppName", "InstallLocation"))
            if not all(isinstance(v, str) and v.strip() for v in (name, app, path)):
                continue
            if not Path(path).is_absolute() or not Path(path).is_dir():
                continue
            result.append({"appid": app, "name": name, "launcher": "Epic", "engine_hints": []})
        except (OSError, ValueError, TypeError):
            continue
    return result

def manual_inventory(folder):
    root = Path(folder).expanduser().resolve()
    if not root.is_dir():
        raise ValueError("Choose the actual installed game folder.")
    hints = []
    if (root / "UnityPlayer.dll").is_file() or any(root.glob("*_Data/Managed/UnityEngine*.dll")):
        hints.append("Unity")
    if any(root.glob("*/Binaries/Win64/*-Win64-Shipping.exe")):
        hints.append("Unreal (likely)")
    if (root / "garrysmod").is_dir() or (root / "hl2").is_dir():
        hints.append("Source")
    return [{"appid": root.name, "name": root.name, "launcher": "Manual", "engine_hints": hints}]

def steam_inventory(folder):
    return [dict(g, launcher="Steam") for g in inventory(folder)]

def combine(old, new):
    records = {}
    for row in [*old, *new]:
        key = (row["launcher"], row["appid"])
        records[key] = row
    if len(records) > 5000:
        raise ValueError("Inventory limit: 5,000 records")
    return sorted(records.values(), key=lambda x: x["name"].casefold())

def export_inventory(rows, target):
    # Exclusive creation, never overwrite a game file or existing report.
    with Path(target).open("x", encoding="utf-8") as f:
        json.dump({"schema": 1, "games": rows}, f, indent=2, ensure_ascii=False)

def assess(source, target):
    if (source, target) == ("OBJ", "PLY"):
        return "Supported locally: geometry only. UVs, materials and animation are lost."
    if (source, target) == ("PNG", "PNG"):
        return "Use the browser Fusion Lab texture converter."
    if source == "Gameplay concept":
        return "Requires manual reimplementation using the target game's modding APIs."
    return "Requires game-specific tools or manual conversion. No automatic game merging."

def self_test():
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        game = root / "steamapps" / "common" / "TestGame"
        game.mkdir(parents=True)
        (game / "UnityPlayer.dll").touch()
        (root / "steamapps" / "appmanifest_123.acf").write_text(
            '"AppState" { "appid" "123" "name" "Test Steam" "installdir" "TestGame" }', encoding="utf-8")
        steam = steam_inventory(root)
        assert len(steam) == 1 and steam[0]["engine_hints"] == ["Unity"]
        manifests = root / "manifests"
        manifests.mkdir()
        (manifests / "test.item").write_text(json.dumps({"DisplayName": "Test Epic", "AppName": "abc", "InstallLocation": str(game)}), encoding="utf-8")
        (manifests / "bad.item").write_text("bad JSON", encoding="utf-8")
        epic = epic_inventory(manifests)
        assert len(epic) == 1 and epic[0]["launcher"] == "Epic"
        rows = combine(steam, epic)
        assert len(combine(rows, steam)) == 2
        export_inventory(rows, root / "games.json")
        saved = json.loads((root / "games.json").read_text(encoding="utf-8"))
        assert saved["schema"] == 1 and str(root) not in json.dumps(saved)
        try:
            export_inventory(rows, root / "games.json")
        except FileExistsError:
            pass
        else:
            raise AssertionError("Overwrite prevention failed")
        source = root / "triangle.obj"
        source.write_text("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n", encoding="utf-8")
        result = obj_to_ply(source, root / "triangle.ply")
        assert result["vertices"] == 3 and result["faces"] == 1
        assert "3 0 1 2" in (root / "triangle.ply").read_text()
        assert manual_inventory(game)[0]["engine_hints"] == ["Unity"]
    print("PASS: Steam, Epic, manual detection, deduplication, inventory privacy, overwrite prevention, OBJ conversion")

def gui():
    import tkinter as tk
    from tkinter import ttk, filedialog, messagebox
    root = tk.Tk()
    root.title("V3RM1LL1ON | Fusion Desktop 0.1")
    root.geometry("940x660")
    root.minsize(680, 480)
    root.configure(bg="#10151e")
    style = ttk.Style(root)
    style.theme_use("clam")
    style.configure(".", background="#17212d", foreground="#e7edf5", fieldbackground="#202c3a")
    style.configure("TFrame", background="#10151e")
    style.configure("TLabel", background="#10151e", foreground="#e7edf5")
    style.configure("Heading.TLabel", font=("Segoe UI", 21, "bold"), foreground="#fa6479")
    style.configure("Treeview", background="#17212d", foreground="#e7edf5", fieldbackground="#17212d", rowheight=28)
    style.map("Treeview", background=[("selected", "#743448")])
    style.configure("TButton", padding=7)
    outer = ttk.Frame(root, padding=18)
    outer.pack(fill="both", expand=True)
    ttk.Label(outer, text="FUSION DESKTOP", style="Heading.TLabel").pack(anchor="w")
    ttk.Label(outer, text="Local game inventory and asset tools | No account, network or administrator access").pack(anchor="w", pady=(3, 12))
    tabs = ttk.Notebook(outer)
    tabs.pack(fill="both", expand=True)
    lib = ttk.Frame(tabs, padding=12)
    convert = ttk.Frame(tabs, padding=12)
    planner = ttk.Frame(tabs, padding=12)
    tabs.add(lib, text="Game library")
    tabs.add(convert, text="Asset conversion")
    tabs.add(planner, text="Compatibility planner")
    status = tk.StringVar(value="Ready. Choose a folder to begin.")
    ttk.Label(outer, textvariable=status, wraplength=850).pack(fill="x", pady=(12,0))
    rows = []
    busy = False
    executor = ThreadPoolExecutor(max_workers=1)
    controls = []
    def run_job(work, done):
        nonlocal busy
        if busy:
            return
        busy = True
        for b in controls:
            b.state(["disabled"])
        status.set("Working locally...")
        future = executor.submit(work)
        def poll():
            nonlocal busy
            if not future.done():
                root.after(100, poll)
                return
            try:
                done(future.result())
            except Exception as exc:
                status.set("Operation failed.")
                messagebox.showerror("Fusion Desktop", str(exc), parent=root)
            finally:
                busy = False
                for b in controls:
                    b.state(["!disabled"])
        root.after(100, poll)
    def button(parent, label, fn, side="left"):
        b = ttk.Button(parent, text=label, command=fn)
        b.pack(side=side, padx=(0,6), pady=4)
        controls.append(b)
        return b
    def refresh():
        tree.delete(*tree.get_children())
        q = search.get().strip().casefold()
        for g in rows:
            engine = ", ".join(g["engine_hints"]) or "Unknown"
            if q in (" ".join([g["name"], g["launcher"], engine])).casefold():
                tree.insert("", "end", values=(g["name"], g["launcher"], engine))
        status.set(f"{len(rows)} discovered game records. Engine labels are hints.")
    def add_result(new):
        rows[:] = combine(rows, new)
        refresh()
    def scan(which):
        initial = None
        if which == "Epic":
            guess = Path(os.environ.get("PROGRAMDATA", "C:/ProgramData")) / "Epic" / "EpicGamesLauncher" / "Data" / "Manifests"
            if guess.is_dir():
                initial = str(guess)
        folder = filedialog.askdirectory(parent=root, title="Choose " + which + " folder", initialdir=initial)
        if folder:
            fn = {"Steam": steam_inventory, "Epic": epic_inventory, "Manual": manual_inventory}[which]
            run_job(lambda: fn(folder), add_result)
    ttk.Label(lib, text="Select a Steam library, Epic manifest directory, or individual installed game. No automatic scanning.", wraplength=820).pack(anchor="w")
    bar = ttk.Frame(lib)
    bar.pack(fill="x", pady=8)
    for name in ["Steam","Epic","Manual"]:
        button(bar, "Add " + name, lambda n=name: scan(n))
    def save_games():
        if not rows:
            messagebox.showinfo("Inventory", "Add a game first.", parent=root)
            return
        path = filedialog.asksaveasfilename(parent=root, defaultextension=".json", filetypes=[("JSON","*.json")], initialfile="games.json")
        if path:
            copy = list(rows)
            run_job(lambda: export_inventory(copy, path), lambda _: status.set("Inventory exported. Import the JSON in Fusion Lab on the website."))
    button(bar, "Export inventory", save_games)
    def clear():
        if messagebox.askyesno("Clear inventory", "Clear the in-memory list? Game files will not be touched.", parent=root):
            rows.clear()
            refresh()
    button(bar, "Clear list", clear)
    search = tk.StringVar()
    ttk.Entry(lib, textvariable=search).pack(fill="x", pady=(0,8))
    tree = ttk.Treeview(lib, columns=("title","launcher","engine"), show="headings")
    for key,label,width in [("title","Game",350),("launcher","Source",100),("engine","Engine hints",240)]:
        tree.heading(key,text=label)
        tree.column(key,width=width)
    scrollbar = ttk.Scrollbar(lib, orient="vertical", command=tree.yview)
    tree.configure(yscrollcommand=scrollbar.set)
    scrollbar.pack(side="right",fill="y")
    tree.pack(fill="both",expand=True)
    search.trace_add("write", lambda *_: refresh())
    ttk.Label(convert, text="OBJ → ASCII PLY", style="Heading.TLabel").pack(anchor="w")
    ttk.Label(convert, text="Convert geometry you created or have permission to use. UVs, materials, bones and animation are not preserved.", wraplength=780).pack(anchor="w",pady=10)
    def convert_obj():
        src = filedialog.askopenfilename(parent=root,filetypes=[("Wavefront OBJ","*.obj")])
        if not src:
            return
        dst = filedialog.asksaveasfilename(parent=root,defaultextension=".ply",initialfile=Path(src).stem+".ply",filetypes=[("PLY geometry","*.ply")])
        if dst:
            run_job(lambda: obj_to_ply(src,dst), lambda r: status.set(f"Converted {r['vertices']} vertices and {r['faces']} faces. Geometry only."))
    button(convert,"Select OBJ and export PLY",convert_obj)
    ttk.Label(planner,text="Format compatibility",style="Heading.TLabel").pack(anchor="w")
    ttk.Label(planner,text="This is an advisory checker, not a game merging engine.",wraplength=780).pack(anchor="w",pady=10)
    source = tk.StringVar(value="OBJ")
    target = tk.StringVar(value="PLY")
    for label, var, values in [("Source format",source,["OBJ","PNG","FBX","Bedrock geometry JSON","Gameplay concept","Proprietary archive"]),("Target format",target,["PLY","OBJ","PNG","Source MDL","Bedrock geometry JSON","Game-specific code"])]:
        ttk.Label(planner,text=label).pack(anchor="w",pady=(8,2))
        ttk.Combobox(planner,textvariable=var,values=values,state="readonly").pack(anchor="w",fill="x")
    result = tk.StringVar(value="")
    button(planner,"Analyze",lambda:result.set(assess(source.get(),target.get())))
    ttk.Label(planner,textvariable=result,wraplength=780).pack(anchor="w",pady=15)
    def close():
        if busy:
            messagebox.showinfo("Fusion Desktop","An operation is in progress. Close after it finishes.",parent=root)
            return
        executor.shutdown(wait=False,cancel_futures=True)
        root.destroy()
    root.protocol("WM_DELETE_WINDOW",close)
    root.mainloop()

if __name__ == "__main__":
    if "--self-test" in sys.argv:
        self_test()
    else:
        try:
            gui()
        except ImportError as exc:
            raise SystemExit("Python Tkinter is required: " + str(exc))
