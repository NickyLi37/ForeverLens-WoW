"""Build only the game addon in a clean, full-art tree and gather what a listing needs.

Python 3.11+, Node and the project's dev dependencies are required. No network,
author account, platform CLI or Git credentials are used. Nothing is uploaded.
"""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZipFile

from release import archive, digest, require, PREVIEW_SCENES

ROOT = Path(__file__).resolve().parents[1]
ADDON = Path("addon/ForeverLens")
ADDONS = ("ForeverLens", "ForeverLens_Journal", "ForeverLens_BiS")
GENERATED_LUA = {
    "Locales.lua", "ManaGear.lua", "Guides.lua", "Loot.lua", "JournalTips.lua", "ItemTips.lua",
    "BestData.lua", "BiSTips.lua", "TalentData.lua", "GearCN.lua", "GearTW.lua", "GearEN.lua",
}
BUILD_FILES = [
    "package.json", "addon-art.mjs", "addon-faces.mjs", "addon-icon.mjs",
    "addon-catalog.mjs", "scripts/addon-locales.mjs", "src/tokens.css", "art/manifest.json",
    "scripts/loot.mjs", "scripts/loot-sources.json",
    "art/profile.mjs", "art/banners/index.json", "art/maps/sources.json", "art/raid-faces.tga",
    "desktop/identity.mjs", "desktop/emblem.png", "desktop/emblem.mjs", "desktop/linkMarks.mjs", "desktop/mark.svg", "desktop/addon.cjs",
    "tests/addon/run.py", "tests/addon/preview.py", "tests/addon/mock.lua", "tests/addon/spec.lua",
    "tests/addon/spec-arrival.lua", "tests/addon/spec-home.lua", "tests/addon/spec-core.lua", "tests/addon/spec-mana.lua", "tests/addon/spec-reports.lua", "tests/addon/spec-start.lua", "tests/addon/spec-spirits.lua",
    "tests/addonPreview.mjs", "tests/addon/measure.py", "tests/measureAddon.mjs",
]
FORBIDDEN = re.compile(
    r"https?://|github\.(?:com|io)|\bwww\.|\.exe\b|\bPlayer-\d{2,}-|"
    r"WoWCombatLog-\d{6}_\d{6}|PRIVATE-(?:BEGIN|END)|/Users/|[A-Z]:[\\/]Users[\\/]", re.I
)
# The addon shows two addresses of its own companion app, for the player to copy. Nothing opens them.
LINKS = re.compile(r'"https://(?:bbs\.nga\.cn/read\.php\?tid=48155549|github\.com/NickyLi37/ForeverLens-WoW/releases)"')
# The notice has to name the projects whose loot records it credits.
CREDITS = re.compile(r"https://(?:github\.com/valcheffnet/DropTables|everloot\.app|efficient\.games)\b")


def create_stage(stage, previews=False):
    checksums = json.loads((ROOT / "art/checksums.json").read_text(encoding="utf-8"))

    checksums["desktop/emblem.png"] = "904e28439f8be34d55f17bec1882575f1c9087228ff19bdbf835fdbd82fd6873"

    def copy(rel):
        src, dst = ROOT / rel, stage / rel
        require(src.is_file() and not src.is_symlink() and src.resolve().is_relative_to(ROOT),
                f"Unsafe or missing source {rel}")
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dst)
        if src.suffix in (".tga", ".webp", ".jpg", ".png", ".mesh", ".rig"):
            require(checksums.get(Path(rel).as_posix()) == digest(dst), f"Check artwork {rel}")

    for file in BUILD_FILES:
        copy(file)
    # The BiS still uses the offline renderer with slots from the extracted
    # addon. Keep these inputs in the build directory only, outside the ZIP.
    if previews:
        for file in ("scripts/artwork.mjs", "scripts/fitting.mjs", "scripts/motion.mjs",
                     "art/fitting/index.json", "art/motion/index.json"):
            copy(file)
        models = json.loads((stage / "art/fitting/index.json").read_text(encoding="utf-8"))
        for name, checksum in models["files"].items():
            require(re.fullmatch(r"(plate-\d{2}\.webp|surface-\d{2}\.mesh)", name), "Check fitting file")
            checksums["art/fitting/" + name] = checksum
            copy("art/fitting/" + name)
        rigs = json.loads((stage / "art/motion/index.json").read_text(encoding="utf-8"))
        for body, rig in rigs.items():
            require(re.fullmatch(r"\d{1,3}", body), "Check model ID")
            checksums[f"art/motion/body-{body}.rig"] = rig["sha256"]
            copy(f"art/motion/body-{body}.rig")
    # Allow only source artwork and indexes. No old generated addon, private
    # reports or host files can become part of the candidate by directory copy.
    for folder in ("banners", "raids", "boss", "class", "specs", "heroes", "spell"):
        for file in (ROOT / "art" / folder).iterdir():
            if file.suffix in (".webp", ".jpg", ".png"):
                copy(file.relative_to(ROOT))
    for file in (ROOT / "src").rglob("*"):
        if file.is_file() and file.suffix in (".ts", ".json"):
            copy(file.relative_to(ROOT))
    for addon_name in ADDONS:
        folder = ROOT / "addon" / addon_name
        for file in folder.iterdir():
            if file.name in GENERATED_LUA:
                continue
            if file.suffix not in (".lua", ".toc") and file.name not in ("LICENSE", "NOTICE"):
                continue
            rel = Path("addon") / addon_name / file.name
            copy(rel)
            path = stage / rel
            path.write_text(path.read_text(encoding="utf-8"), encoding="utf-8", newline="\n")


def product_files(stage, version, env):
    def node(*args, **options):
        return subprocess.run(["node", *args], cwd=stage, env=env, check=True, **options)
    # Generate fresh textures from the same sources as the bundled addon.
    for name in ("addon-catalog", "addon-icon", "addon-faces"):
        node(name + ".mjs")
    manifest = node("--input-type=module", "-e", """
import addon from './desktop/addon.cjs'
const {version} = addon.readPayload('addon/ForeverLens')
console.log(JSON.stringify({version, folders: addon.folders}))
""", capture_output=True, text=True)
    info = json.loads(manifest.stdout)
    require(info["version"] == version, "TOC version differs from package.json addonVersion")
    mapping = {}
    for folder_name, member_list in info["folders"]:
        addon_dir = stage / "addon" / folder_name
        names = set(member_list)
        require(names == {p.name for p in addon_dir.iterdir()}, f"Unreviewed addon file in {folder_name}")
        for name in names:
            file = addon_dir / name
            require(file.is_file() and not file.is_symlink(), f"Not a regular file: {folder_name}/{name}")
            require(name in ("LICENSE", "NOTICE") or re.fullmatch(r"[A-Za-z0-9_-]+\.(lua|toc|tga)", name),
                    f"Unexpected file type: {folder_name}/{name}")
            if file.suffix == ".tga":
                raw = file.read_bytes()
                w, h = (int.from_bytes(raw[i:i+2], "little") for i in (12, 14))
                require(raw[2] == 2 and raw[16:18] == bytes([32, 40]) and w and h
                        and len(raw) == 18 + w * h * 4, f"Invalid TGA {name}")
            else:
                text = file.read_text(encoding="utf-8")
                reviewed = CREDITS if name == "NOTICE" else LINKS if name == "Links.lua" else None
                require(not FORBIDDEN.search(reviewed.sub("", text) if reviewed else text),
                        f"Private reference or URL in {folder_name}/{name}")
            mapping[f"{folder_name}/{name}"] = file
    addon = stage / ADDON
    require((addon / "LICENSE").read_text() == (ROOT / "LICENSE").read_text(), "Check license")
    require((ROOT / "licenses/WoWSims-MIT").read_text(encoding="utf-8").strip()
            in (addon / "NOTICE").read_text(encoding="utf-8"), "Check WoWSims attribution")
    require('F.version = "' + version + '"' in (addon / "Core.lua").read_text(encoding="utf-8"),
            "Stale addon code version")
    desktop = json.loads((stage / "package.json").read_text(encoding="utf-8"))["version"]
    require("## X-ForeverLens-Desktop: " + desktop in (addon / "ForeverLens.toc").read_text(encoding="utf-8").splitlines(),
            "Name desktop version " + desktop + " in the TOC")
    node("--input-type=module", "-e", """
import { badge } from './desktop/emblem.mjs'
import { writeFileSync } from 'node:fs'
for (const n of [400, 512]) {
  const image = badge(n)
  if (image.readUInt32BE(16) !== n || image.readUInt32BE(20) !== n) throw Error('Invalid listing logo dimensions')
  writeFileSync('ForeverLens-' + n + '.png', image)
}
""")
    return mapping


def verify_zip(path, mapping):
    with ZipFile(path) as z:
        require(len(z.namelist()) == len(mapping) and set(z.namelist()) == set(mapping),
                "Duplicate or unexpected ZIP member")
        for folder_name in ADDONS:
            require(f"{folder_name}/{folder_name}.toc" in z.namelist(), f"Missing case-sensitive TOC for {folder_name}")
        for name in z.namelist():
            require(z.read(name) == mapping[name].read_bytes(), "ZIP differs from tested " + name)


def listing_texts(listing, china, version):
    # The fields to paste and the questions for each platform, as the listing page shows them.
    fields = {k.strip(): v.strip() for k, v in re.findall(
        r"^### ([^\n]+)\n\n(.*?)(?=^#{2,3} |\Z)", listing, re.M | re.S)}
    queries = re.findall(r"^> (.+)$", china, re.M)
    require(len(queries) == 3 and len(fields) == 16 and version in fields.get("Changelog", ""),
            "Check listing fields and platform questions")
    return fields, queries


def prepare_documents(kit, version, output, previews):
    # Material kits travel separately from the repository. Keep local links
    # within this folder and preserve the direct links to each platform.
    documents = {}
    files = ("SUBMISSION.md", "CHINA.md", "LISTING.md", "LOCALIZATION.md", "LOOT.md", "BEST.md")
    def rewrite(match):
        text, target = match.groups()
        if target == "screenshots/best-zh.png":
            return f"![{text}](Preview-zh-dark-best.png)" if previews else ""
        if target in files or target.startswith("https://"):
            return match.group()
        return text
    for name in files:
        body = (ROOT / "docs" / name).read_text(encoding="utf-8")
        text = re.sub(r"!?\[([^\]]+)\]\(([^)]+)\)", rewrite, body)
        documents[name] = text
        (kit / name).write_text(text, encoding="utf-8", newline="\n")
    require(output.name in documents["SUBMISSION.md"] and output.name in documents["CHINA.md"],
            "Update the addon filename in the publishing guides")
    if not previews:
        return
    fields, queries = listing_texts(documents["LISTING.md"], documents["CHINA.md"], version)
    # The interactive overlay belongs to this local review page only.
    loot = []
    for language in ("en", "zh", "zhTW"):
        source = kit.parent / "test-results/addon" / f"{language}-dark-loot.json"
        loot.append(json.loads(source.read_text(encoding="utf-8")))
    data = json.dumps({"fields": fields, "queries": queries, "scenes": PREVIEW_SCENES,
                       "loot": loot}, ensure_ascii=False)
    data = data.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    page = (ROOT / "scripts/listing.html").read_text(encoding="utf-8")
    page = (page.replace("@@VERSION@@", version).replace("@@ZIP@@", output.name)
            .replace("@@HASH@@", digest(output)).replace("@@FIELDS@@", data))
    require(not re.search(r"@@\w+@@", page), "Unresolved placeholder in listing")
    (kit / "Start.html").write_text(page, encoding="utf-8", newline="\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--previews", action="store_true", help="Render watermarked offline previews")
    parser.add_argument("--all-locales", action="store_true", help="Check all preview locales before selecting the images")
    parser.add_argument("--test", action="store_true", help="Also test the extracted ZIP with lupa")
    args = parser.parse_args()
    require(not args.all_locales or args.previews, "Use --all-locales together with --previews")
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["addonVersion"]
    require(re.fullmatch(r"\d+\.\d+\.\d+", version), "Review version")
    base = ROOT / "release"
    base.mkdir(exist_ok=True)
    target = base / f"ForeverLens-{version}-submission"
    require(not target.exists(), f"Keep the previous kit or move it before rebuilding: {target}")
    # The texts are checked before the minutes that the tests and pictures take.
    listing_texts(*((ROOT / "docs" / name).read_text(encoding="utf-8") for name in ("LISTING.md", "CHINA.md")), version)
    env = {**os.environ, "FOREVERLENS_PROFILE": "full", "PYTHON": sys.executable}
    env.pop("FL_PREVIEW_LOCALES", None)
    with tempfile.TemporaryDirectory(dir=base, prefix=".prepare-") as temporary:
        stage = Path(temporary)
        kit = stage / "kit"
        kit.mkdir()
        create_stage(stage, args.previews)
        mapping = product_files(stage, version, env)
        output = kit / f"ForeverLens-Addon-{version}.zip"
        archive(output, mapping)
        verify_zip(output, mapping)
        for img in stage.glob("ForeverLens-*.png"):
            shutil.copyfile(img, kit / img.name)
        if args.test or args.previews:
            # Run checks against the bytes in the ZIP, after validating every member.
            for addon_name in ADDONS:
                (stage / "addon" / addon_name).rename(stage / f"unpacked-{addon_name}")
            with ZipFile(output) as z:
                z.extractall(stage / ADDON.parent)
            subprocess.run([sys.executable, "tests/addon/run.py"], cwd=stage, env=env, check=True)
        if args.previews:
            scenes = [f"{lang}-{key.replace('logs', 'desktop')}"
                      for lang in ("zh", "en", "zhTW") for key in PREVIEW_SCENES]
            env["FL_PREVIEW_LOCALES"] = "zhCN,enUS,zhTW"
            if args.all_locales:
                subprocess.run(["node", "tests/measureAddon.mjs"], cwd=stage, env=env, check=True)
            options = ["--locales"] if args.all_locales else scenes
            subprocess.run(["node", "tests/addonPreview.mjs", "--listing", *options],
                           cwd=stage, env=env, check=True)
            for scene in scenes:
                image = stage / "test-results/addon" / (scene + ".png")
                shutil.copyfile(image, kit / ("Preview-" + scene.replace("desktop", "logs") + ".png"))
        prepare_documents(kit, version, output, args.previews)
        # WindowsPath sorts case-insensitively. Use the same exact filename
        # order as the verifier on every platform (SUBMISSION.md before Start.html).
        hashes = "".join(digest(p) + "  " + p.name + "\n"
                         for p in sorted(kit.iterdir(), key=lambda item: item.name))
        (kit / "SHA256SUMS").write_text(hashes, encoding="utf-8", newline="\n")
        kit.rename(target)
    print("Verified", len(mapping), "addon files in", ", ".join(ADDONS) + ". Upload only the addon ZIP.")
    print(target)


if __name__ == "__main__":
    main()
