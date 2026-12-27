"""`local`: every cataloged galaxy within 200 Mpc, all over the sky. The biggest carry their own
photo, packed into two atlases. Also the search index of named galaxies."""
import csv
import json
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import requests
from astropy.io import fits
from PIL import Image

import fetch
from common import CACHE, DATA, download, version, xyz
from hips import cut

SGA = "https://portal.nersc.gov/project/cosmo/data/sga/2020/SGA-2020.fits"
OPENNGC = "https://raw.githubusercontent.com/mattiaverga/OpenNGC/master/database_files/NGC.csv"
CUTOUT = "https://www.legacysurvey.org/viewer/cutout.jpg"
SPR = CACHE / "spr"
BIG, SMALL = (128, 1024), (64, 2048)  # cell size in pixels and how many


def photo(g):
    """128 px cutout, 1.45 galaxy diameters wide, from the Legacy Surveys; other surveys if that fails."""
    f = SPR / f"{g['pgc']}.jpg"
    if f.exists():
        return
    fov = g["d26"] / 60 * 1.45
    for wait in (0, 3):
        time.sleep(wait)
        try:
            r = requests.get(CUTOUT, timeout=40, params=dict(ra=round(g["ra"], 6), dec=round(g["dec"], 6), size=128,
                                                             layer="ls-dr9", pixscale=round(fov * 3600 / 128, 4)))
            if r.ok and r.content[:2] == b"\xff\xd8":
                f.write_bytes(r.content)
                return
        except requests.RequestException:
            pass
    im, _ = cut("dss", g["ra"], g["dec"], fov, 128)
    if im:
        im.convert("RGB").save(f, quality=95)


def cell(g, size):
    """The galaxy alone on black: background removed, everything outside its outline faded."""
    a = np.asarray(Image.open(SPR / f"{g['pgc']}.jpg").convert("RGB")).astype("f4")
    n = len(a)
    y, x = np.mgrid[:n, :n] - (n - 1) / 2
    t = np.radians(g["pa"])  # position angle runs from north (up) towards east (left)
    along, across = -x * np.sin(t) - y * np.cos(t), x * np.cos(t) - y * np.sin(t)
    r = np.hypot(along, across / max(g["ba"], 0.28)) / (n / 1.45 / 2)
    out = r > 1.15
    black = np.minimum(np.median(a[out], axis=0) if out.sum() > 50 else 20, 60)
    m = np.clip((1.12 - r) / 0.42, 0, 1)
    a = np.clip((a - black) * 255 / (255 - black), 0, 255) * (m * m * (3 - 2 * m))[..., None]
    R, G, B = a.reshape(-1, 3).mean(0) + 1e-6
    if R < 0.72 * G:  # the survey lacks its red filter here, which turns galaxies cyan: estimate red from green
        a = np.stack([a[..., 1], a[..., 1] * 0.45 + a[..., 2] * 0.55, a[..., 2] * 0.96], -1)
    return Image.fromarray(a.astype("u1")).resize((size, size), Image.LANCZOS)


def main():
    SPR.mkdir(exist_ok=True)
    H = fetch.hecate()
    with fits.open(download(SGA, "SGA-2020.fits"), memmap=True) as h:
        S = {k: np.asarray(h[1].data[k]) for k in ("PGC", "RA", "DEC", "D26", "PA", "BA")}
    row = {int(p): i for i, p in enumerate(S["PGC"]) if p > 0}
    in_sga = np.array([row.get(int(p), -1) for p in H["PGC"]])
    D = H["D"]
    good = np.isfinite(D) & (D > 0.6)

    # ---- photos: the galaxies that look biggest from Earth
    cand = np.where(good & (in_sga >= 0))[0]
    cand = cand[np.argsort(-S["D26"][in_sga[cand]])]
    seen, G = set(), []
    for i in cand:
        j = in_sga[i]
        if j in seen or len(G) == BIG[1] + SMALL[1]:
            continue
        seen.add(j)
        G.append(dict(i=int(i), pgc=int(H["PGC"][i]), ra=float(S["RA"][j]), dec=float(S["DEC"][j]), D=float(D[i]),
                      d26=float(S["D26"][j]), pa=float(S["PA"][j]), ba=float(S["BA"][j])))
    with ThreadPoolExecutor(6) as ex:
        list(ex.map(photo, G))
    G = [g for g in G if (SPR / f"{g['pgc']}.jpg").exists()]
    sprite = np.full(len(D), 65535, "<u2")
    radius = []
    for name, (size, count), start in (("a", BIG, 0), ("b", SMALL, BIG[1])):
        per = 4096 // size
        part = G[start:start + count]
        sheet = Image.new("RGB", (4096, size * -(-len(part) // per)))
        for k, g in enumerate(part):
            sheet.paste(cell(g, size), (k % per * size, k // per * size))
            sprite[g["i"]] = start + k
            radius.append(round(np.radians(g["d26"] / 60) / 2 * g["D"], 5))
        sheet.save(DATA / f"galaxies-{name}.webp", quality=84, method=6)
        sheet.resize((sheet.width // 2, sheet.height // 2), Image.LANCZOS).save(DATA / f"galaxies-{name}-small.webp", quality=82, method=6)
        print(name, sheet.size, (DATA / f"galaxies-{name}.webp").stat().st_size // 1024, "KB")

    # ---- every galaxy as a point; a = brightness, b = color (early types warm, spirals blue)
    k = np.where(good)[0]
    lum = np.where(np.isfinite(H["logLK"]), H["logLK"], 9.6)
    a = np.clip((lum - 8) / 4 * 255, 0, 255).astype("u1")
    t = np.where(np.isfinite(H["t"]), H["t"], 3)
    b = np.clip((t + 5) / 15 * 255, 0, 255).astype("u1")
    rec = np.zeros(len(k), [("p", "<f4", 3), ("a", "u1"), ("b", "u1"), ("s", "<u2")])
    rec["p"], rec["a"], rec["b"], rec["s"] = xyz(H["RAJ2000"][k], H["DEJ2000"][k], D[k]), a[k], b[k], sprite[k]
    rec.tofile(DATA / "local.0.bin")
    (DATA / "local.json").write_text(json.dumps(dict(
        name="local", v=version(rec), unit="Mpc", q=0, n=len(rec), chunk=len(rec), files=["local.0.bin"], radius=radius,
        big=BIG[1], names=[str(H["HyperLEDA"][g["i"]]) for g in G]), separators=(",", ":")))

    # ---- search: named galaxies with a known distance
    by_name = {str(n).replace(" ", ""): i for i, n in enumerate(H["HyperLEDA"])}
    out = []
    with open(download(OPENNGC, "openngc.csv")) as f:
        for r in csv.DictReader(f, delimiter=";"):
            n = r["Name"]
            i = by_name.get(n) if r["Type"].startswith("G") else None
            if i is None or not good[i]:
                continue
            j = in_sga[i]
            arcmin = float(S["D26"][j]) if j >= 0 else float(r["MajAx"] or 0)
            if arcmin < 0.7:
                continue
            pretty = f"{'NGC' if n[0] == 'N' else 'IC'} {n[3 if n[0] == 'N' else 2:].lstrip('0')}"
            common = r["Common names"].split(",")[0]
            m = f"M{int(r['M'])}" if r["M"] else ""
            label = common or (f"Messier {int(r['M'])}" if m else pretty)
            also = " ".join(x for x in (m, pretty if label != pretty else "") if x)
            out.append([label, also, round(float(H["RAJ2000"][i]), 5), round(float(H["DEJ2000"][i]), 5),
                        round(float(D[i]), 3), round(arcmin, 2)])
    (DATA / "names.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(f"local: {len(rec):,} galaxies, {len(G):,} photos, {len(out):,} searchable names")


if __name__ == "__main__":
    main()
