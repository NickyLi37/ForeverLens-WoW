"""Build a versioned release kit from a previously tested clean source tree.

No network, credentials or publish step. Use --verify-only to inspect a build. Requires Python 3.11+ and 7-Zip.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo

# Single list for rendered scenes, gallery controls, and the release allowlist.
PREVIEW_SCENES = {
    "dark-overview": "概览", "dark-damage": "伤害", "dark-actions": "打断与驱散", "dark-deaths": "阵亡",
    "dark-picker": "场次", "light-guide": "攻略", "dark-loot": "掉落", "dark-logs": "本地日志",
}


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def run(*args):
    return subprocess.check_output(args, text=True, encoding="utf-8", errors="strict").strip()


def seven_zip(explicit):
    candidate = explicit or shutil.which("7z") or shutil.which("7za") or shutil.which("7zz")
    if candidate:
        return str(Path(candidate).resolve(strict=True))
    require(os.environ.get("LOCALAPPDATA"), "Provide --sevenzip with a trusted 7-Zip executable")
    cache = Path(os.environ["LOCALAPPDATA"]) / "electron-builder" / "Cache"
    choices = sorted(cache.glob("7zip@*/7zip-win-x64-*/bin/7za.exe"))
    require(choices, "Provide --sevenzip with a trusted 7z.exe or 7za.exe path")
    return str(choices[-1])


def examine(setup, unpacked, tool, count):
    # NSIS wraps a 7z stream in executable data. Validate paths before
    # extraction, then compare each file with the tested unpacked application.
    manifest = {p.relative_to(unpacked).as_posix(): p for p in unpacked.rglob("*") if p.is_file()}
    require(len(manifest) == count, "Unexpected file count")
    folders = {str(d.relative_to(unpacked).as_posix()) for d in unpacked.rglob("*") if d.is_dir()}
    # 7zz recognizes the NSIS wrapper, while 7za usually detects the app
    # archive directly. Inspect the same inner payload with either binary.
    listing = run(tool, "l", "-t7z", "-slt", "-ba", "-sccUTF-8", str(setup))
    paths = [s[7:].replace("\\", "/") for s in listing.splitlines() if s.startswith("Path = ")]
    require(set(paths) == set(manifest) | folders and len(set(paths)) == len(paths), "Check NSIS file list")
    require("Symbolic Link =" not in listing and "Hard Link =" not in listing, "Link in installer")
    with tempfile.TemporaryDirectory(prefix="ForeverLens-payload-") as out:
        subprocess.run([tool, "x", "-t7z", "-y", "-o" + out, str(setup)], check=True, stdout=subprocess.DEVNULL)
        for name, path in manifest.items():
            require(digest(Path(out) / name) == digest(path), "Installer mismatch for " + name)
    print("PASS NSIS matches the tested application byte-for-byte across", len(manifest), "files")


def archive(output, mapping):
    with ZipFile(output, "x") as z:
        for name, path in sorted(mapping.items()):
            entry = ZipInfo(name)
            entry.compress_type = ZIP_DEFLATED
            entry.external_attr = 0o100644 << 16
            z.writestr(entry, path.read_bytes())
    with ZipFile(output) as z:
        require(set(z.namelist()) == set(mapping) and z.testzip() is None, "Check ZIP members")
        for name, path in mapping.items():
            require(hashlib.sha256(z.read(name)).hexdigest() == digest(path), "Check ZIP bytes")


def attach_probe(folder, version):
    # The optional name checker must never be installed with the main addon
    # or included in the marketplace submission. Only ship these four files.
    root = Path("addon/ForeverLensProbe")
    toc = root / "ForeverLensProbe.toc"
    require("## Version: " + version in toc.read_text(encoding="utf-8").splitlines(),
            "Check the probe version")
    subprocess.run([sys.executable, "tests/addon/probe.py"], check=True)
    output = folder / f"ForeverLens-Probe-{version}.zip"
    archive(output, {
        "ForeverLensProbe/ForeverLensProbe.toc": toc,
        "ForeverLensProbe/Probe.lua": root / "Probe.lua",
        "ForeverLensProbe/LICENSE": Path("LICENSE"),
        "ForeverLensProbe/README.md": Path("docs/PROBE.md"),
    })
    return {"addon": output.name, "sha256": digest(output), "optional": True}


def attach_submission(release, folder, version):
    # Always rebuild the standalone addon from the same verified source tree.
    # Never pick up material left by a previous run or user-provided files.
    kit = release / f"ForeverLens-{version}-submission"
    require(not kit.exists(), "Build the combined release in a fresh checkout")
    subprocess.run([sys.executable, "scripts/submission.py", "--test", "--previews"], check=True)
    subprocess.run(["node", "tests/submission.mjs"], check=True)
    store = f"ForeverLens-Store-{version}.zip"
    names = {store, "SUBMISSION.md", "CHINA.md", "LOCALIZATION.md", "LISTING.md", "LOOT.md",
             "Start.html", "ForeverLens-400.png", "ForeverLens-512.png", "SHA256SUMS"}
    names.update(f"Preview-{lang}-{scene}.png" for lang in ("zh", "zhTW", "en")
                 for scene in PREVIEW_SCENES)
    require({p.name for p in kit.iterdir()} == names and not kit.is_symlink(), "Check submission contents")
    for name in names:
        path = kit / name
        require(path.is_file() and not path.is_symlink(), "Check material " + name)
    sums = "".join(digest(kit / name) + "  " + name + "\n" for name in sorted(names - {"SHA256SUMS"}))
    require((kit / "SHA256SUMS").read_text(encoding="ascii") == sums, "Check material hashes")
    with ZipFile(kit / store) as public, ZipFile(folder / f"ForeverLens-Addon-{version}.zip") as bundled:
        require(set(public.namelist()) == set(bundled.namelist()), "Addon file lists differ")
        changed = {Path(name).name for name in public.namelist() if public.read(name) != bundled.read(name)}
        require(changed == {"Core.lua", "Controller.lua", "Copy.lua", "Locales.lua"},
                f"Unexpected differences between standalone and bundled addons: {changed}")
    shutil.copyfile(kit / store, folder / store)
    require(digest(folder / store) == digest(kit / store), "Store ZIP differs from material kit")
    archive(folder / f"ForeverLens-Submission-{version}.zip",
            {kit.name + "/" + name: kit / name for name in names})
    return {"addon": store, "sha256": digest(kit / store), "profile": "full", "published": False}


def build():
    parser = argparse.ArgumentParser()
    parser.add_argument("--verify-only", action="store_true")
    parser.add_argument("--sevenzip")
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--submission", action="store_true",
                       help="Also build the full-art addon and offline publishing kit")
    modes.add_argument("--desktop-only", action="store_true",
                       help="Package only the Windows installer, source and verification files")
    args = parser.parse_args()
    os.chdir(Path(__file__).resolve().parents[1])
    release = Path("release")
    info = json.loads(run("node", "scripts/verify-package.mjs", "--json"))
    require(info["profile"] == "full", "Complete artwork required")
    version = info["version"]
    addon_version = info["addonVersion"]
    setup = release / info["installer"]
    unpacked = release / "win-unpacked"
    examine(setup, unpacked, seven_zip(args.sevenzip), info["packageFiles"])
    if args.verify_only:
        print(info["profile"], info["version"], info["sha256"])
        return

    subprocess.run(["node", "scripts/preflight.mjs"], check=True)
    require(not run("git", "diff", "--name-only"), "Unstaged source changes")
    require(not run("git", "ls-files", "--others", "--exclude-standard"), "Untracked source files")
    tree = run("git", "write-tree")
    source = set(run("git", "ls-tree", "-r", "--name-only", tree).splitlines())
    suffix = "-desktop" if args.desktop_only else "-full"
    target = release / ("ForeverLens-" + version + suffix)
    require("art/manifest.json" in source,
            "Artwork in the Git tree must agree with the selected kit")
    require(not target.exists(), "Output exists. Use a fresh checkout for a new build.")
    with tempfile.TemporaryDirectory(dir=release, prefix="kit-") as temp:
        folder = Path(temp)
        shutil.copyfile(setup, folder / setup.name)
        require(digest(folder / setup.name) == info["sha256"], "Setup changed")
        if not args.desktop_only:
            addon = unpacked / "resources" / "AddOns" / "ForeverLens"
            archive(folder / f"ForeverLens-Addon-{addon_version}.zip",
                    {"ForeverLens/" + name: addon / name for name in info["addon"]})
            archive(folder / f"ForeverLens-Offline-{version}.zip", {
                "ForeverLens.html": Path("dist/ForeverLens.html"),
                "LICENSE": Path("LICENSE"),
                **{k: Path(k) for k in source if k.startswith("licenses/")},
            })
        src = folder / f"ForeverLens-Source-{version}.zip"
        prefix = f"ForeverLens-{version}/"
        subprocess.run(["git", "archive", "--format=zip", "--prefix=" + prefix,
                        "--output=" + str(src), tree], check=True)
        with ZipFile(src) as z:
            require(z.testzip() is None, "Bad source ZIP")
            members = [n for n in z.namelist() if not n.endswith("/")]
            require(len(members) == len(source) and set(members) == {prefix + name for name in source},
                    "Unexpected source file")
            for name in source:
                require(hashlib.sha256(z.read(prefix + name)).hexdigest() == digest(Path(name)),
                        "Source ZIP mismatch for " + name)
        manifest = {
            "product": "ForeverLens", "version": version, "profile": info["profile"],
            "addonVersion": addon_version, "desktopOnly": args.desktop_only,
            "distribution": "public-full-art", "installerSigned": False,
            "platform": "windows-x64", "sourceGitTree": tree,
            "node": run("node", "--version"), "electron": info["electron"],
            "combatLogVersion": 22, "project": 18, "interface": [16001, 16002],
            "appFiles": info["packageFiles"], "addonFiles": len(info["addon"]),
            "lockSha256": digest(Path("package-lock.json")),
        }
        if not args.desktop_only:
            manifest["probe"] = attach_probe(folder, addon_version)
        if args.submission:
            manifest["submission"] = attach_submission(release, folder, addon_version)
        (folder / "BUILD-INFO.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="ascii", newline="\n")
        sums = "".join(f"{digest(p)}  {p.name}\n"
                       for p in sorted(folder.iterdir(), key=lambda item: item.name))
        (folder / "SHA256SUMS").write_text(sums, encoding="ascii", newline="\n")
        # Rename the completed kit as one unit on the same volume.
        folder.rename(target)
    print("PASS", target, "Git tree", tree)


if __name__ == "__main__":
    build()
