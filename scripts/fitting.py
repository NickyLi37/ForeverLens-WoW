"""Maintainer-only compiler for the P1 fitting room. See docs/FITTING.md.

Only bake the visible, posed triangles and material references needed by our
BiS outfits. The app neither parses game files nor runs third-party scripts.
"""

import argparse
import base64
import csv
import json
from pathlib import Path
import struct
from functools import lru_cache
from concurrent import futures
import urllib.request
import numpy as np

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("cache", type=Path, help="External working directory, not part of the build")
parser.add_argument(
    "--fetch",
    action="store_true",
    help="Request missing inputs from Wago and the Wowhead Forever fitting room",
)
args = parser.parse_args()
W = args.cache.resolve()
dst = W / "remote"
dst.mkdir(parents=True, exist_ok=True)
version = "1.60.1.71619"
base = "https://wow.zamimg.com/modelviewer/classicplus/"
races = (*range(1, 17), 218, 219)


def getfile(name):
    path = dst / name
    if path.is_file():
        return
    if not args.fetch:
        raise FileNotFoundError(name + " is not cached (see docs/FITTING.md)")
    if path.suffix == ".csv":
        url = "https://wago.tools/db2/" + path.stem + "/csv?version=" + version + "&locale=enUS"
    else:
        url = base + name
    req = urllib.request.Request(
        url, headers={"User-Agent": "ForeverLens/1.2 (offline fitting room build)"}
    )
    with urllib.request.urlopen(req, timeout=40) as response:
        data = response.read(48 * 1024 * 1024)
        if len(data) >= 48 * 1024 * 1024 or not data or data.lstrip().startswith(b"<"):
            raise ValueError("Unexpected response for " + name)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def getfiles(paths, workers=3):
    pending = [p for p in dict.fromkeys(paths) if not (dst / p).is_file()]
    if pending:
        with futures.ThreadPoolExecutor(workers) as pool:
            list(pool.map(getfile, pending))


getfiles(["Item.csv", "ItemAppearance.csv", "ItemModifiedAppearance.csv"])
d = json.loads(Path("src/gear/best.json").read_text("utf8"))


def c(path):
    return json.loads((dst / path).read_text(encoding="utf-8-sig"))


def rr(n):
    with (dst / (n + ".csv")).open(encoding="utf-8-sig", newline="") as file:
        yield from csv.DictReader(file)


item_ids = set()
ix = [0, 2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16]
for t in d["sets"]:
    for p in [t["items"], t.get("prep") or []]:
        for i, v in enumerate(p):
            if i in ix and v:
                item_ids.add(v)
                item_ids.add(d["horde"].get(str(v), v))
im = {
    int(x["ItemID"]): int(x["ItemAppearanceID"])
    for x in rr("ItemModifiedAppearance")
    if int(x["ItemAppearanceModifierID"]) == 0
}
ap = {int(x["ID"]): int(x["ItemDisplayInfoID"]) for x in rr("ItemAppearance")}
slot = {int(x["ID"]): int(x["InventoryType"]) for x in rr("Item")}
dis = {x: ap[im[x]] for x in item_ids if x in im}


def meta(x):
    n = slot[x]
    return (
        (
            "meta/armor/" + str(n) + "/"
            if n in [1, 3, 4, 5, 6, 7, 8, 9, 10, 16, 19, 20]
            else "meta/item/"
        )
        + str(dis[x])
        + ".json"
    )


def chunks(buf):
    n = 0
    while n + 8 <= len(buf):
        tag, length = struct.unpack_from("<4sI", buf, n)
        yield tag.decode("ascii"), buf[n + 8 : n + 8 + length]
        n += length + 8
    assert n == len(buf)


def ints(buf):
    return list(struct.unpack("<" + "I" * (len(buf) // 4), buf))


def blob(s):
    return (dst / s).read_bytes()


def bone_paths(model):
    a = dict(chunks(blob("m2/%s.m2" % model)))
    out = ["skin/%s.skin" % ints(a["SFID"])[0]]
    if "SKID" in a:
        out.append("skel/%s.skel" % ints(a["SKID"])[0])
    return out


def asset(kind, number):
    return kind + "/" + str(number) + "." + ("webp" if kind == "textures" else kind)


@lru_cache
def character(idx):
    ch = c("meta/character/%s.json" % idx)
    cc = c("meta/charactercustomization/%s.json" % idx)
    return ch, cc


def pick(arr, idx=1, sub=-1):
    info = character(idx)[0]["Character"]
    race, gender = info["Race"], info["Gender"]
    # Skyborne use the blood elf fallback for missing equipment models
    # (ChrRaces MaleModelFallbackRaceID/FemaleModelFallbackRaceID).
    if race == 95 and not any(x["Race"] == race for x in arr):
        race = 10
    matches = [
        e
        for e in arr
        if e["Race"] in (race, 0)
        and e["Gender"] in (gender, 2, 3, -1)
        and (sub < 0 or e["ExtraData"] in (-1, sub))
    ]
    if not matches:
        raise ValueError((arr[:2], idx, sub))
    return max(
        matches, key=lambda x: (x["Race"] == race, x["Gender"] == gender, x["ExtraData"] == sub)
    )["FileDataId"]


def appearance(idx=1):
    ch, cc = character(idx)
    style = {
        1: [1, 1, 2, 1, 6, 0, 3, 2, 0, 0],
        2: [2, 1, 4, 2, 1, 0, 4, 0, 4, 0, 0],
        3: [2, 0, 5, 2, 3, 1, 0, 0],
        8: [2, 0, 4, 2, 8, 1, 1, 0, 0, 0],
    }.get(idx)
    style2 = {
        "Hair Style": 4 if idx in [9, 7, 11] else 2,
        "Face": 1,
        "Hair Color": 1,
        "Skin Color": 1,
        "Eyebrows": 0,
        "Beard": 3,
        "Mustache": 2,
        "Facial Hair": 1 if idx != 218 else 0,
        "Tusks": 1,
        "Horn Style": 2,
    }
    sel = [
        o["Choices"][style[n] if style else min(len(o["Choices"]) - 1, style2.get(o["Name"], 0))]
        for n, o in enumerate(cc["Options"])
        if o["Choices"]
    ]
    geo, tex = {}, {}
    for choice in sel:
        for e in choice["Elements"]:
            if e["VariationChoiceID"] not in [0, *[k["Id"] for k in sel]]:
                continue
            g = e["Geoset"]
            if g:
                geo[g["GeosetType"]] = g["GeosetID"]
            m = e["Material"]
            if m and str(m["MaterialResourcesID"]) in cc["TextureFiles"]:
                tex[m["TextureTarget"]] = pick(cc["TextureFiles"][str(m["MaterialResourcesID"])], idx)
    return geo, tex


@lru_cache
def item(x, idx=1):
    a = c(meta(x))
    mats = {
        int(k): pick(a["TextureFiles"][str(v)], idx)
        for k, v in (a["ComponentTextures"] or {}).items()
    }
    models = {}
    for k, v in (a["ComponentModels"] or {}).items():
        f = pick(a["ModelFiles"][str(v)], idx, int(k) if slot[x] == 3 else -1)
        models[int(k)] = (
            f,
            {
                int(key): val
                for key, val in (
                    a.get("Textures2" if int(k) else "Textures") or a.get("Textures") or {}
                ).items()
            },
        )
    return a["Item"], mats, models


def assets(xs=None, idx=1):
    xs = xs or sorted(dis)
    models = [character(idx)[0]["Model"]]
    textures = list(appearance(idx)[1].values())
    for x in xs:
        if x not in dis:
            continue
        _, mats, parts = item(x, idx)
        textures += list(mats.values())
        for model, t in parts.values():
            models.append(model)
            textures += list(t.values())
    models = list(dict.fromkeys(models))
    textures = list(dict.fromkeys(textures))
    print(idx, "models", len(models), "textures", len(textures), flush=True)
    getfiles([asset("m2", m) for m in models] + [asset("textures", t) for t in textures], 4)
    more = []
    for m in models:
        if not (dst / asset("m2", m)).exists():
            continue
        more += bone_paths(m)
        more += [
            asset("textures", t)
            for t in ints(dict(chunks(blob(asset("m2", m)))).get("TXID", b""))
            if t
        ]
    getfiles(more, 4)


un = struct.unpack_from


# Column-vector transforms. Each attachment follows its parent bone.
def quat(q):
    x, y, z, w = q / np.linalg.norm(q)
    return np.array(
        [
            [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + w * y)],
            [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
            [2 * (x * z - w * y), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
        ]
    )


class Model:
    # MD21 wraps an MD20 header. Header offsets are relative to its payload.
    # Only LOD 0, the first standing key and the gripping fingers are needed.
    def __init__(self, m, close=3):
        a = dict(chunks(blob(asset("m2", m))))
        self.model = m
        self.b = b = a["MD21"]
        self.h = h = ints(b[:300])
        self.s = s = blob("skin/%s.skin" % ints(a["SFID"])[0])
        self.sh = j = ints(s[:48])
        self.raw = np.frombuffer(
            b,
            dtype=[
                ("p", "<3f"),
                ("w", "4B"),
                ("ix", "4B"),
                ("n", "<3f"),
                ("uv", "<2f"),
                ("uv2", "<2f"),
            ],
            count=h[15],
            offset=h[16],
        )
        self.lut = np.frombuffer(s, dtype="<u2", count=j[1], offset=j[2])
        self.tris = np.frombuffer(s, dtype="<u2", count=j[3], offset=j[4])
        self.tex = [
            (un("<I", b, h[21] + i * 16)[0], n) for i, n in enumerate(ints(a.get("TXID", b"")))
        ]
        self.mt = [un("<HH", b, h[29] + i * 4) for i in range(h[28])]
        self.texlu = un("<%dH" % h[32], b, h[33])
        self.geos = [un("<12H", s, j[8] + 48 * i) for i in range(j[7])]
        self.layers = [un("<BBh10H", s, j[10] + 24 * i) for i in range(j[9])]
        self.sequences = self.anchors = b
        # Some NPC races share an external skeleton. The three payloads
        # use their own origins for sequence, bone and attachment offsets.
        if "SKID" in a:
            skel = dict(chunks(blob(asset("skel", ints(a["SKID"])[0]))))
            self.sequences = skel["SKS1"]
            self.anchors = skel["SKA1"]
            self.b = b = skel["SKB1"]
            h[7:11] = un("<4I", self.sequences, 8)
            h[11:13] = un("<2I", b, 0)
            h[60:62] = un("<2I", self.anchors, 0)
        self.seq = un("<%dh" % h[9], self.sequences, h[10])
        self.bones = []
        grip = set()
        for i in range(h[11]):
            o = h[12] + 88 * i
            key, flags, parent = un("<iIh", b, o)
            which = self.seq[0] if self.seq and self.seq[0] >= 0 else 0
            if (
                len(self.seq) > 15
                and (8 <= key <= 12 and close & 1 or 13 <= key <= 17 and close & 2 or parent in grip)
                and self.seq[15] >= 0
            ):
                which = self.seq[15]
                grip.add(i)
            p = np.array(un("<3f", b, o + 76))
            t = self.track(o + 16, which, 0)
            r = self.track(o + 36, which, 1)
            scale = self.track(o + 56, which, 2)
            trans = np.eye(4)
            trans[:3, :3] = r * scale
            trans[:3, 3] = p + t - trans[:3, :3] @ p
            if parent >= 0:
                trans = self.bones[parent] @ trans
            self.bones.append(trans)
        self.bones = np.array(self.bones)
        self.mounts = {}
        for i in range(h[60]):
            k, index, _, x, y, z = un("<IHH3f", self.anchors, h[61] + 40 * i)
            off = np.eye(4)
            off[:3, 3] = [x, y, z]
            self.mounts[k] = self.bones[index] @ off

    def track(self, o, seq, kind):
        alg, global_id, n, to, m, vo = un("<HhIIII", self.b, o)
        if global_id != -1 or m == 1:
            seq = 0
        if m > seq:
            cnt, start = un("<II", self.b, vo + seq * 8)
            if cnt > 0:
                if kind == 1:
                    v = np.array(un("<4h", self.b, start), dtype=int)
                    return quat(np.where(v < 0, v + 32768, v - 32767) / 32767)
                return np.array(un("<3f", self.b, start))
        return [np.zeros(3), np.eye(3), np.ones(3)][kind]

    def info(self, batch):
        g, level, vs, vc, ts, tc, *_ = self.geos[batch[3]]
        ts += level << 16
        ix = self.lut[self.tris[ts : ts + tc]]
        tex = [self.tex[k] for k in self.texlu[batch[9] : batch[9] + batch[8]]]
        return g, self.mt[batch[6]], tex, ix

    def geo(self, ix):
        indices, inv = np.unique(ix, return_inverse=True)
        v = self.raw[indices]
        t = self.bones[v["ix"]]
        w = v["w"].astype(float)
        mats = np.einsum("ij,ijkl->ikl", w, t) / 255
        mats[w.sum(axis=1) == 0] = np.eye(4)
        p = np.einsum("ijk,ik->ij", mats[:, :3, :3], v["p"]) + mats[:, :3, 3]
        normal = np.einsum("ijk,ik->ij", mats[:, :3, :3], v["n"])
        return p, normal, v["uv"], inv.astype("<u2")


@lru_cache(None)
def posed(model, close=3):
    return Model(model, close)


meshes = []
meshids = {}
mounts = []
texids = set()
models = set()


def mount(tr):
    val = np.round(tr[:3].ravel(), 5).tolist()
    if val not in mounts:
        mounts.append(val)
    return mounts.index(val)


layer_cache = {}


# Quantized XYZ, normal and UV. Indices are local to each batch.
def shape(v, batch, ix):
    if (v, batch[3]) in layer_cache:
        return layer_cache[(v, batch[3])]
    p, n, uv, t = v.geo(ix)
    data = np.hstack((p, n, uv))
    assert np.isfinite(data).all() and abs(data).max() < 7.99, (v.model, abs(data).max())
    verts = np.round(data * 4096).astype("<i2").tobytes()
    body = struct.pack("<HH", len(p), len(t)) + verts + t.tobytes()
    if body not in meshids:
        meshids[body] = len(meshes)
        meshes.append(body)
    layer_cache[(v, batch[3])] = meshids[body]
    return meshids[body]


def tex(num):
    if num:
        assert (dst / asset("textures", num)).is_file(), num
        texids.add(num)
    return num


def render(model, used, override, mat=0):
    out = []
    models.add(model.model)
    for batch in model.layers:
        g, (flags, mode), textures, ix = model.info(batch)
        if used is not None and g not in used:
            continue
        key, orig = textures[0]
        texture = override[key] if key else orig
        out.append(
            [
                shape(model, batch, ix),
                tex(texture),
                mat,
                mode + (8 if flags & 1 else 0) + (16 if flags & 4 else 0),
            ]
        )
    return out


def layer(texture, r):
    return [tex(texture), *(round(v * 1024) for v in r)]


@lru_cache(None)
def body(idx):
    ch, cc = character(idx)
    geo, t = appearance(idx)
    sect = {
        r["SectionType"]: [r[k] for k in ("X", "Y", "Width", "Height")] for r in cc["TextureSections"]
    }
    sect[-1] = [0, 0, 1, 1]
    base = {}
    for batch in sorted(cc["TextureLayers"], key=lambda x: x["Layer"]):
        target = batch["ChrModelTextureTargetID"]
        if target in t and batch["TextureType"] == 1:
            base[target] = layer(t[target], sect[batch["TextureSection"]])
    return ch, geo, t, sect, base


# Geoset groups are hundreds. Gloves supersede sleeves, a robe
# suppresses boot cuffs, and a helm can hide ears, brows or hair.
def compile_set(idx, ids):
    ch, custom, t, sect, base = body(idx)
    worn = {i: x for i, x in enumerate(ids) if i in ix and x in dis}
    helm, _, cloak, chest, arm, gloves, belt, leg, feet, _ = (
        worn[i] for i in [0, 2, 3, 4, 5, 6, 7, 8, 9, 14]
    )
    off = worn.get(15)

    def group(x, n=0):
        return item(x, idx)[0]["GeosetGroup"][n]

    robe = group(chest, 2) or group(leg, 2)
    hide = {
        v["GeosetGroup"]
        for v in (
            item(helm, idx)[0]["HideGeosetFemale" if ch["Character"]["Gender"] else "HideGeosetMale"]
            or []
        )
        if v["RaceId"] in (0, ch["Character"]["Race"])
    }
    geo = {7: 1, 18: 1, 20: 2, 22: 1, 23: 1, 32: 2, 33: 1, 40: 1, 51: 1, **custom}
    for k in hide:
        geo.pop(k, None)
    geo[4] = group(gloves) + 1
    geo[5] = 1 if robe else group(feet) + 1
    if not group(gloves):
        geo[8] = group(chest) + 1
    geo[13] = robe + 1
    geo[15] = group(cloak) + 1
    chosen = {0} | {k * 100 + v for k, v in geo.items() if v}
    layers = [v for k, v in base.items() if k not in ([11, 12] if 0 in hide else [])]
    order = [leg, feet, chest, arm, gloves, belt]
    for x in order:
        for part, texture in item(x, idx)[1].items():
            if part == 7 and ch["Character"]["ChrModelFlags"] & 1:
                continue
            layers.append(layer(texture, sect[part]))
    actor = posed(ch["Model"], 3 if off and slot[off] != 14 else 1)
    tex_map = {
        batch["TextureType"]: t[batch["ChrModelTextureTargetID"]]
        for batch in character(idx)[1]["TextureLayers"]
        if batch["ChrModelTextureTargetID"] in t
    }
    tex_map.update({1: 0, 2: item(cloak, idx)[1][12]})
    items = render(actor, chosen, tex_map)
    hands = []
    far = []
    for i, aid in [(0, 11), (2, 6), (14, 1), (15, 0 if off and slot[off] == 14 else 2), (16, 1)]:
        if i not in worn:
            continue
        x = worn[i]
        for k, (m, maps) in item(x, idx)[2].items():
            # ExtraData 0/1 selects the left/right shoulder attachment.
            mount_id = aid - k
            matrix = actor.mounts[mount_id].copy()
            if i == 15 and aid == 2:
                matrix[:3, 1:3] *= -1
            parts = render(posed(m), None, maps, mount(matrix))
            (items if i < 14 else far if i == 16 else hands).extend(parts)
    return dict(skin=layers, body=items, hands=hands, ranged=far)


def outfits():
    for s in d["sets"]:
        for prep in [0, 1] if s.get("prep") else [0]:
            v = s["prep"] if prep else s["items"]
            for side in [0, 1]:
                ids = [d["horde"].get(str(x), x) if side else x for x in v]
                key = "-".join(str(ids[i] or 0) for i in ix)
                yield key, ids


def runpack(bodies):
    mount(np.eye(4))
    wardrobe = {}
    for key, ids in outfits():
        if key in wardrobe:
            continue
        wardrobe[key] = {idx: compile_set(idx, ids) for idx in bodies}
    print(len(wardrobe), "sets", len(meshes), "meshes", len(texids), "tex", len(mounts), "mounts")

    def save(name, obj):
        (W / name).write_text(json.dumps(obj, separators=(",", ":")), encoding="utf-8")

    save(
        "stage.json",
        dict(
            build=version,
            displays={x: dis.get(x, 0) for x in sorted(item_ids)},
            models=sorted(models),
            mounts=mounts,
            wardrobe=wardrobe,
        ),
    )
    save("shapes.json", [base64.b64encode(m).decode() for m in meshes])
    save(
        "textures.json",
        {i: base64.b64encode(blob(asset("textures", i))).decode() for i in sorted(texids)},
    )


if __name__ == "__main__":
    assert all(slot[x] == 28 for x in item_ids - dis.keys()), "Unexpected missing appearance"
    getfiles([meta(x) for x in sorted(dis)])
    getfiles(
        [f"meta/{kind}/{n}.json" for kind in ["character", "charactercustomization"] for n in races]
    )
    for idx in races:
        assets(idx=idx)
    runpack(races)
