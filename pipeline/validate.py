"""Checks the built data for mistakes that would still look fine on screen: shifted arrays, damaged ids,
dots whose details belong to another galaxy, links to places that don't exist, files too big to deploy."""
import json
import re

import numpy as np

from common import DATA, HERE, SIDE, dist_of_z, xyz

APP = HERE.parent / "app"
REACH = dict(milkyway=(1, 50_000), near=(8, 2100), deep=(1300, 11_500))  # nearest and farthest point allowed


def points(name):
    m = json.loads((DATA / f"{name}.json").read_text())
    rec = np.concatenate([np.fromfile(DATA / f, [("p", "<i2", 3), ("a", "u1"), ("b", "u1")]) for f in m["files"]])
    assert len(rec) == m["n"], f"{name}: {len(rec)} points, expected {m['n']}"
    X = rec["p"] * m["q"]
    d = np.linalg.norm(X, axis=1)
    lo, hi = REACH[name]
    assert lo <= d.min() and d.max() <= hi, f"{name}: points from {d.min():.0f} to {d.max():.0f}"
    if "side" not in m:
        return m["n"]
    raw = [(DATA / "side" / name / f"{i}.bin").read_bytes() for i in range(-(-m["n"] // SIDE))]
    n = [len(b) // 20 for b in raw]
    assert sum(n) == m["n"], f"{name}: details for {sum(n)} of {m['n']} points"
    ids = np.concatenate([np.frombuffer(b, "<i8", k) for b, k in zip(raw, n)])
    ra, dec, z = (np.concatenate([np.frombuffer(b, "<f4", k, k * (8 + 4 * j)) for b, k in zip(raw, n)]) for j in range(3))
    where = xyz(ra.astype(float), dec.astype(float), dist_of_z(z))
    off = X / d[:, None] - where / np.linalg.norm(where, axis=1)[:, None]
    assert np.abs(off * d[:, None]).max() < 2 * m["q"] + 0.01, f"{name}: details belong to other points"
    if name == "deep":  # `near` moves cluster members along the line of sight on purpose
        assert np.abs(d - np.linalg.norm(where, axis=1)).max() < 2 * m["q"], "deep: distances don't match redshifts"
    desi = ids[(rec["b"] < 4) if name == "deep" else slice(None)]
    # ids that went through a float would collide; a handful of objects really are in two DESI samples
    assert (desi > 2 ** 53).all() and len(np.unique(desi)) > 0.999 * len(desi), f"{name}: damaged DESI ids"
    return m["n"]


def main():
    total = {k: points(k) for k in REACH}

    local = json.loads((DATA / "local.json").read_text())
    photo = np.fromfile(DATA / "local.0.bin", [("p", "<f4", 3), ("a", "u1"), ("b", "u1"), ("s", "<u2")])["s"]
    assert len(photo) == local["n"] and sorted(photo[photo < 65535]) == list(range(len(local["names"]))), "local: photos and galaxies differ"
    assert len(local["names"]) == len(local["radius"])

    sky = json.loads((DATA / "sky.json").read_text())
    assert len(sky["grid"]) == 180 * 90 and all(len(f["seg"]) % 6 == 0 for f in sky["figures"])

    places = json.loads((DATA / "places.json").read_text())
    ids = {p["id"] for p in places["places"]}
    for p in places["places"]:
        assert (DATA / "t" / f"{p['id']}.webp").stat().st_size, f"{p['id']}: no thumbnail"
        assert "wide" not in p or ((DATA / "p" / f"{p['id']}.webp").stat().st_size and p["credit"]), f"{p['id']}: no picture"
        assert "twice" not in p or (DATA / "p" / f"{p['id']}-2x.webp").stat().st_size, f"{p['id']}: no sharper copy"
        assert p.get("survey", "legacy") in places["surveys"], f"{p['id']}: unknown survey"
    stops, ui = ((APP / "src" / f).read_text() for f in ("stops.js", "ui.js"))
    named = re.findall(r"see: \[(.*?)\]", stops) + re.findall(r"(?:FAMOUS = \[|LARGE = new Set\(\[)(.*?)\]", ui, re.S)
    lost = set(re.findall(r"'([\w-]+)'", " ".join(named))) - ids
    assert len(named) == 10 and not lost, f"the site mentions places that don't exist: {lost}"

    files = [f for f in APP.rglob("*") if f.is_file()]
    big = [f.name for f in files if f.stat().st_size > 25 * 2 ** 20]
    assert not big and len(files) < 20_000, f"too big for Cloudflare: {big or len(files)}"
    print(f"all good: {total}, {local['n']:,} nearby galaxies, {len(ids)} places, {len(files)} files, {sum(f.stat().st_size for f in files) / 1e6:.0f} MB")


if __name__ == "__main__":
    main()
