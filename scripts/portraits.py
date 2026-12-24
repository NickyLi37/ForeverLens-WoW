"""Build reusable portrait geometry and idle loops for the offline report.

Use the same versioned model viewer cache as fitting.py, plus the creature
metadata for the included display IDs. See docs/FITTING.md for the workflow.
"""
import base64
from collections import defaultdict
from functools import lru_cache
import json
from pathlib import Path
import struct
import zlib

import numpy as np
import fitting as f
import motion

work = f.W
units = json.loads(Path("src/gear/units.json").read_text(encoding="utf8"))
displays = {units["units"][str(n)][0] for n in [*units["encounters"].values(),
            *map(int, units["aliases"])] if str(n) in units["units"]} - set(units["still"])


def appearance(meta):
    idx = meta["Character"]["ChrModelId"]
    ch, cc = f.character(idx)
    skin = meta["TextureFiles"][str(meta["Creature"]["Texture"])][0]["FileDataId"]
    choices = {o["choiceId"] for o in meta["Creature"]["CreatureCustomizations"]}
    geo = {7: 1, 18: 1, 20: 2, 22: 1, 23: 1, 32: 2, 33: 1, 40: 1, 51: 1}
    textures = {1: skin}
    for row in cc["Options"]:
        for choice in row["Choices"]:
            if choice["Id"] not in choices:
                continue
            for element in choice["Elements"]:
                if element["VariationChoiceID"] and element["VariationChoiceID"] not in choices:
                    continue
                g = element["Geoset"]
                if g:
                    geo[g["GeosetType"]] = g["GeosetID"]
                mat = element["Material"]
                if not mat:
                    continue
                src = cc["TextureFiles"].get(str(mat["MaterialResourcesID"]))
                for layer in cc["TextureLayers"]:
                    key = layer["TextureType"]
                    if key != 1 and layer["ChrModelTextureTargetID"] == mat["TextureTarget"] and src:
                        textures[key] = f.pick(src, idx)
    attachments = []
    for slot, anchor in [(1, 11), (3, 6), (5, None)]:
        item = (meta["Equipment"] or {}).get(str(slot))
        if not item:
            continue
        info = f.c(f"meta/armor/{slot}/{item}.json")
        if slot == 5:
            geo[8] = info["Item"]["GeosetGroup"][0] + 1
        if slot == 1:
            hide = info["Item"]["HideGeosetFemale" if ch["Character"]["Gender"] else "HideGeosetMale"]
            for el in hide or []:
                if el["RaceId"] in (0, ch["Character"]["Race"]):
                    geo.pop(el["GeosetGroup"], None)
        if anchor is None:
            continue
        for part, model in (info["ComponentModels"] or {}).items():
            index = int(part)
            num = f.pick(info["ModelFiles"][str(model)], idx, index if slot == 3 else -1)
            texture = info.get("Textures2" if index else "Textures") or info.get("Textures") or {}
            if num:
                attachments.append((num, texture, anchor-index))
    return ch["Model"], {0} | {k * 100 + v for k, v in geo.items() if v}, textures, attachments


def describe(meta):
    if meta["Model"]:
        return meta["Model"], None, (meta.get("Textures") or {}), []
    return appearance(meta)


def metadata(display):
    return f.c(f"meta/npc/{display}.json")


# Compact scenes share all creature bodies, joint palettes and shoulder pieces.
# Include translucent faces on ghosts and slimes. Skip the particle planes,
# duplicate glows and the shadow marker under a floating creature.
scenes, surfaces, skins, attachments, rigs = {}, [], set(), [], {}
bones, weights, wbuf = defaultdict(dict), defaultdict(dict), defaultdict(bytearray)


def b64(data):
    return base64.b64encode(data).decode("ascii")


@lru_cache(None)
def mesh(v, geo, ratio, humanoid, rigid):
    layer = next(b for b in v.layers if b[3] == geo)
    ix = v.info(layer)[3]
    if not len(ix):
        return None
    if humanoid:
        # The view ends below the chest. Keep whole triangles at the cut.
        triangles = ix.reshape((-1, 3))
        threshold = v.mounts[11][2, 3] * .35
        z = v.raw["p"][triangles, 2]
        ix = triangles[z.max(axis=1) > threshold].ravel()
        if not len(ix):
            return None
    if rigid:
        p, n, uv, indices = v.geo(ix)
    else:
        # Use bind vertices for creatures. An eyelid or particle bone can
        # have zero scale in the first stand frame, so it has no inverse.
        unique, indices = np.unique(ix, return_inverse=True)
        indices = indices.astype("<u2")
        verts = v.raw[unique]
        p, n, uv = verts["p"], verts["n"], verts["uv"]
    xyz = p * ratio
    channels = np.hstack((xyz, n, uv))
    assert len(indices) < 65536 and abs(channels).max() < 8 and np.isfinite(channels).all()
    record = struct.pack("<HH", len(xyz), len(indices)) + np.rint(channels * 4096).astype("<i2").tobytes()
    key = len(surfaces)
    surfaces.append(b64(zlib.compress(record + indices.tobytes(), 9)))
    if not rigid:
        verts = v.raw[np.unique(ix)]
        weights[v.model][key] = motion.add_weights(bones[v.model], verts, wbuf[v.model])
    return key


def render(v, geos, textures, ratio, mount=0):
    rows = []
    for layer in v.layers:
        g, (flags, mode), samplers, ix = v.info(layer)
        spectral = v.model in (124155, 125854, 125958, 123014, 1252028, 125938)
        if not samplers or (geos is not None and g not in geos):
            continue
        kind, tex = samplers[0]
        if v.model in (124155, 125854) and not kind:
            continue
        if mode > 1:
            if not spectral or not kind:
                continue
            # The original additive ghost body needs a conventional portrait
            # pass on a dark background. Preserve its translucent edges.
            mode = 2
        if kind:
            tex = textures.get(str(kind)) or textures.get(kind)
        if not tex:
            continue
        key = mesh(v, layer[3], ratio, geos is not None, mount != 0)
        if key is None:
            continue
        skins.add(tex)
        rows.append([key, tex, mount, mode + (8 if flags & 1 else 0)])
    return rows


def focus(v, human):
    # Key bone 6 is the head, even on low-slung quadrupeds. Position the
    # camera on the resting head without making it chase a moving joint.
    p = v.raw["p"]
    span = np.ptp(p[:, 2])
    ratio = min(1., 3.5 / max(1., abs(p).max()))
    if human:
        head = v.mounts[11][:3, 3].copy()
        span = max(head[2], 1)
        head[2] -= span * .045
        size = span * .48
    else:
        origin = np.zeros(3)
        origin[2] = (p[:, 2].max() + p[:, 2].min()) * .5
        head, size = origin, max(span, np.ptp(p[:, 1])) * 1.04
        for i in range(len(v.bones)):
            o = v.h[12] + 88 * i
            if f.un("<i", v.b, o)[0] != 6:
                continue
            pivot = f.un("<3f", v.b, o + 76)
            pos = (v.bones[i] @ [*pivot, 1])[:3]
            if np.linalg.norm(pos - origin) < max(span, np.ptp(p[:, 0])) * .8:
                head = pos
                use = (v.raw["ix"] == i) & (v.raw["w"] > 100)
                face = p[np.any(use, axis=1)]
                if len(face) > 8:
                    face = face @ v.bones[i][:3, :3].T + v.bones[i][:3, 3]
                    lo, hi = np.percentile(face, [5, 95], axis=0)
                    head = .35 * head + .325 * (lo + hi)
                    size = np.clip(max(hi-lo) * 1.65, span * .52, max(span, np.ptp(p[:, 1])))
                else:
                    size = max(span * .72, np.ptp(p[:, 1]) * .42)
            break
    return ratio, np.round(np.array([*head, max(.2, size)]) * ratio, 4).tolist()


# The head key is a poor framing guide for serpents, ethereal enemies
# and models whose key is anchored outside the visible head. These values
# are shared per skeleton, in the same coordinate space as the baked meshes.
FRAMING = {
    123014: (0, 0.1, 2.2, 1.15),
    123205: (0, 0, 1.05, 2.8),
    123465: (1.334, 0.034, 1.14, 1.274),  # Onyxia's snout moves forward during Stand.
    123636: (0.48, 0.11, 2.11, 2.55),
    124155: (0, 0.05, 2.23, 1.75),
    124166: (0.2, 0, 0.5, 1.15),
    124263: (0.43, 0, 1.22, 1.95),
    124753: (0.42, -0.05, 1.95, 2.08),
    124857: (0.14, 0.04, 1.1, 0.85),
    124903: (0.37, 0, 0.62, 1.22),
    124904: (0.34, 0, 0.64, 1.43),
    125069: (0, 0, 1.72, 1.22),
    125427: (0.17, -0.057, 1.48, 1.03),
    125796: (0.13, 0, 1.4, 1.66),
    125854: (0.3, 0, 2.35, 1.45),
    125938: (0.25, 0, 2.25, 1.78),
    125958: (0, 0, 0.69, 2.05),
    125990: (0, 0, 2.43, 2.26),
    126009: (0, 0, 2.52, 2.2),
    126012: (0, 0, 2.43, 2.26),
    126013: (0, 0, 2.43, 2.26),
    126018: (0, 0, 2.25, 1.96),
    126041: (0, 0, 1.37, 1.8),
    126081: (0.004, 0.021, 1.672, 0.91),
    126426: (0.5, 0, 1.94, 2.6),
    126547: (1, 0.12, 1.56, 2.72),
    201124: (0, 0, 0.16, 0.74),
    586057: (1, -0.12, 2.2, 2.2),
    880043: (0, 0, 0.51, 1.36),
    1134000: (0.15, 0, 1.61, 1.48),
    1252028: (0.024, 0.104, 2.36, 1.103),  # Keep Kathris's face clear of the streaming hair.
    4382565: (0, 0.008, 1.59, 0.96),
    7579236: (1.45, 0, 2.15, 2.72),
    7581813: (0.68, 0, 1.85, 1.96),
    7581814: (0.018, 0.022, 1.98, 0.754),
}


def portrait(ident):
    model, geo, textures, gear = describe(metadata(ident))
    v = f.posed(model, 0)
    ratio, view = focus(v, geo is not None)
    view = FRAMING.get(model, view)
    if ident == 142070:  # Keep Del'lynar's pauldrons in view on the shared night elf rig.
        view = (-0.01, 0.002, 2.06, 1.01)
    pieces = render(v, geo, textures, ratio)
    assert pieces, ("Empty portrait", ident, model)
    anchor = motion.attachment_bones(v)
    for number, tex, place in gear:
        if place not in anchor:
            continue
        index = bones[model].setdefault(anchor[place], len(bones[model])+1)
        m = np.linalg.solve(v.bones[anchor[place]], v.mounts[place])
        m[:3, :] *= ratio
        key = [index, *np.round(m[:3].ravel(), 5).tolist()]
        if key not in attachments:
            attachments.append(key)
        pieces.extend(render(f.posed(number, 0), None, tex, 1, attachments.index(key)+1))
    scenes[ident] = dict(model=model, parts=pieces, view=view)
    rigs[model] = ratio


def compile_all():
    for display in sorted(displays):
        portrait(display)
    palettes = {}
    for model, ratio in rigs.items():
        v = f.posed(model, 0)
        idle = motion.loop(v, 0, fps=8, relative=False)
        # Totems and props have no animation sequences. Preserve the resting
        # transform once. Their viewers don't enter the animation queue.
        duration, frames = idle or (1, v.bones[:, None, :3, :].copy())
        frames[:, :, :, 3] *= ratio
        buf, joints = wbuf[model], bones[model]
        clip = motion.pack_clip((duration, frames), joints, buf)
        palettes[model] = dict(shapes=weights[model], joints=len(joints), clips={0: clip},
                               data=b64(zlib.compress(buf, 9)))
    print(len(scenes), "portraits", len(rigs), "rigs", len(surfaces), "surfaces", len(skins), "materials")
    bundle = dict(scenes=scenes, surfaces=surfaces, rigs=palettes, mounts=attachments,
                  textures={key: b64(f.blob(f.asset("textures", key))) for key in sorted(skins)})
    (work / "portraits.json").write_text(json.dumps(bundle, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    compile_all()
