"""Compile small, looping joint palettes for the existing ForeverLens previews.

Run beside fitting.py with the same input cache. No model, animation file,
game paths or live-player state are needed by the reader.
"""
import hashlib
import json
import math
from pathlib import Path
import struct
import zlib

import numpy as np
import fitting as f

un = struct.unpack_from
out = Path("art/motion")


def sample(model, offset, sequence, times, rotation):
    """Sample a single translation, rotation or scale track for the loop."""
    algo, global_id, n, to, m, vo = un("<HhIIII", model.b, offset)
    if global_id >= 0 or m == 1:
        sequence = 0
    if not 0 <= sequence < m:
        return None
    count, start = un("<II", model.b, vo + 8 * sequence)
    if not count:
        return None
    width = 4 if rotation else 3
    values = np.frombuffer(model.b, "<i2" if rotation else "<f4", count * width, start)
    values = values.reshape((-1, width)).astype(float)
    if rotation:
        values = np.where(values < 0, values + 32768, values - 32767) / 32767
    if count == 1 or sequence >= n:
        return values[[0]]
    nkeys, start = un("<II", model.b, to + 8 * sequence)
    assert nkeys == count
    keys = np.frombuffer(model.b, "<u4", count, start).astype(float)
    a = np.clip(np.searchsorted(keys, times, side="right") - 1, 0, count - 1)
    if not algo:
        return values[a]
    b = np.minimum(a + 1, count - 1)
    alpha = np.clip((times - keys[a]) / np.maximum(keys[b] - keys[a], 1), 0, 1)[:, None]
    start, end = values[a], values[b]
    if rotation:
        end = np.where((start * end).sum(axis=1, keepdims=True) < 0, -end, end)
    return start + (end - start) * alpha


def rotation_matrix(q):
    x, y, z, w = (q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-8)).T
    return np.array([
        [1 - 2 * (y*y + z*z), 2 * (x*y - z*w), 2 * (x*z + y*w)],
        [2 * (x*y + z*w), 1 - 2 * (x*x + z*z), 2 * (y*z - x*w)],
        [2 * (x*z - y*w), 2 * (y*z + x*w), 1 - 2 * (x*x + y*y)],
    ]).transpose(2, 0, 1)


def loop(v, anim, fps=15, grip=False, relative=True):
    # Transform the already posed vertices, including items on attachment bones,
    # from the baked stand into this frame. Fingers keep the equipped grip.
    if anim >= len(v.seq) or v.seq[anim] < 0:
        return None
    seq = v.seq[anim]
    o = v.h[8] + seq * 64
    duration, _, flags = un("<IfI", v.sequences, o + 4)
    if duration <= 0 or not flags & 32:
        return None
    frames = min(90, max(8, math.ceil(duration * fps / 1000)))
    times = np.arange(frames) * (duration / frames)
    world = np.tile(np.eye(4), (len(v.bones), frames, 1, 1))
    fixed = set()
    for i in range(v.h[11]):
        o = v.h[12] + 88 * i
        key, _, parent = un("<iIh", v.b, o)
        if grip and (8 <= key <= 17 or parent in fixed):
            fixed.add(i)
            world[i] = world[parent] @ np.linalg.inv(v.bones[parent]) @ v.bones[i]
            continue
        pivot = np.array(un("<3f", v.b, o + 76))
        translation = sample(v, o + 16, seq, times, False)
        rotation = sample(v, o + 36, seq, times, True)
        scale = sample(v, o + 56, seq, times, False)
        x = world[i]
        if rotation is not None:
            x[:, :3, :3] = rotation_matrix(rotation)
        if scale is not None:
            x[:, :3, :3] *= scale[:, None, :]
        x[:, :3, 3] = pivot - x[:, :3, :3] @ pivot
        if translation is not None:
            x[:, :3, 3] += translation
        if parent >= 0:
            world[i] = world[parent] @ x
    if relative:
        world = world @ np.linalg.inv(v.bones)[:, None]
    return duration, world[:, :, :3, :]


def add_weights(joints, vertices, buf):
    indices = vertices["ix"].copy()
    weights = vertices["w"].copy()
    assert (weights.sum(axis=1) <= 256).all()
    for bone in np.unique(indices[weights != 0]):
        joints.setdefault(int(bone), len(joints) + 1)
    assert len(joints) < 256
    remap = np.array([joints.get(i, 0) for i in range(256)], dtype="u1")
    start = len(buf)
    buf.extend(np.hstack((remap[indices], weights)).tobytes())
    return start


def pack_clip(clip, joints, buf):
    duration, frames = clip
    matrices = frames[list(joints)].transpose(1, 0, 2, 3)
    scale = min(8192, int(32760 / max(1, abs(matrices).max())))
    assert scale > 0 and np.isfinite(matrices).all()
    at = len(buf)
    buf.extend(np.rint(matrices * scale).astype("<i2").tobytes())
    return [duration, len(matrices), scale, at]


def attachment_bones(actor):
    return dict(un("<IH", actor.anchors, actor.h[61] + 40 * i) for i in range(actor.h[60]))


def characters():
    source = json.loads(Path("art/fitting/index.json").read_text(encoding="utf8"))
    f.mount(np.eye(4))
    built = set()
    for key, ids in f.outfits():
        if key in built:
            continue
        built.add(key)
        for idx in f.races:
            parts = f.compile_set(idx, ids)
            for slot in ["body", "hands", "ranged"]:
                assert parts[slot] == source["wardrobe"][key][str(idx)][slot]
    assert source["mounts"] == f.mounts
    table = {}
    out.mkdir(exist_ok=True)
    for idx in f.races:
        m = f.character(idx)[0]["Model"]
        actor = f.posed(m, 1)
        buf, joints, shapes, mounts = bytearray(), {}, {}, {}
        for (v, geo), shape in f.layer_cache.items():
            if v.model != m or shape in shapes:
                continue
            ix = v.info(next(b for b in v.layers if b[3] == geo))[3]
            shapes[shape] = add_weights(joints, v.raw[np.unique(ix)], buf)
        for anchor, bone in attachment_bones(actor).items():
            if anchor not in (0, 1, 2, 5, 6, 11):
                continue
            mat = actor.mounts[anchor].copy()
            if anchor == 2:
                mat[:3, 1:3] *= -1
            tag = np.round(mat[:3].ravel(), 5).tolist()
            if tag in f.mounts:
                mounts[f.mounts.index(tag)] = joints.setdefault(bone, len(joints) + 1)
        for variants in source["wardrobe"].values():
            parts = variants[str(idx)]
            for slot in ["body", "hands", "ranged"]:
                for shape, _, mount, _ in parts[slot]:
                    assert mount in mounts if mount else shape in shapes
        clips = {k: pack_clip(loop(actor, k, grip=True), joints, buf) for k in (0, 26, 27, 28, 29, 48)}
        data = zlib.compress(buf, 9)
        print(idx, len(joints), len(buf), len(data), flush=True)
        (out / f"body-{idx}.rig").write_bytes(data)
        table[idx] = dict(shapes=shapes, mounts=mounts, clips=clips, joints=len(joints),
                          sha256=hashlib.sha256(data).hexdigest())
    (out / "index.json").write_text(json.dumps(table, separators=(",", ":")) + "\n", encoding="utf8", newline="\n")


if __name__ == "__main__":
    characters()
