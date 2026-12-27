"""`bright`: the stars you can see, with real distances. `milkyway`: luminous stars across our side of
the galaxy from Gaia DR4. sky.json: constellation figures whose corners sit at the real 3D place of each star."""
import csv
import gzip
import json
import sys

import numpy as np
from astropy.coordinates import SkyCoord, get_constellation
from scipy.spatial import cKDTree

import fetch
from common import DATA, download, mag_byte, tint_byte, write_points, write_stars, xyz

ATHYG = "https://raw.githubusercontent.com/astronexus/ATHYG-Database/main/data/subsets/athyg_32_reduced_m10.csv.gz"
LINES = "https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.lines.json"


def bright():
    cols = {k: [] for k in ("ra", "dec", "dist", "mag", "absmag", "ci", "proper")}
    with gzip.open(download(ATHYG, "athyg_32_reduced_m10.csv.gz"), "rt") as f:
        for r in csv.DictReader(f):
            if r["dist"] and r["absmag"] and 0 < float(r["dist"]) < 5000:
                for k in cols:
                    cols[k].append(r[k] if k == "proper" else float(r[k] or 0.6))
    s = {k: np.array(v) for k, v in cols.items()}
    ra = s["ra"] * 15
    X = xyz(ra, s["dec"], s["dist"])
    keep = (s["mag"] < 8.0) | (s["dist"] < 30)
    write_stars("bright", X[keep], mag_byte(s["absmag"][keep]), tint_byte(s["ci"][keep] * 1.15), "pc")

    eye = np.where(s["mag"] < 5.6)[0]
    tree = cKDTree(xyz(ra[eye], s["dec"][eye], 1.0))
    figures = []
    for c in json.loads(download(LINES, "constellation_lines.json").read_text())["features"]:
        seg, center = [], []
        for line in c["geometry"]["coordinates"]:
            v = xyz(*np.array(line, float).T, 1.0)
            off, i = tree.query(v)
            P = np.where((off < 0.02)[:, None], X[eye[i]], v * 100)  # no star there: put the corner 100 pc out
            seg += [np.round(np.r_[a, b], 2).tolist() for a, b in zip(P[:-1], P[1:])]
            center.append(v)
        m = np.concatenate(center).mean(0)
        figures.append(dict(id=c["id"], at=np.round(m / np.linalg.norm(m), 4).tolist(), seg=sum(seg, [])))

    # which constellation each 2 degree square of the sky is in, one letter each, for naming anonymous galaxies
    lon, lat = np.meshgrid(np.arange(1, 360, 2), np.arange(-89, 90, 2))
    sky = SkyCoord(lon.ravel(), lat.ravel(), unit="deg")
    con = get_constellation(sky)
    full = dict(zip(get_constellation(sky, short_name=True), con))
    for f in figures:
        f["name"] = full[f["id"]]
    names = sorted(set(con))
    grid = "".join(chr(35 + names.index(c)) for c in con)
    named = [dict(name=n, ra=round(float(ra[i]), 4), dec=round(float(s["dec"][i]), 4), pc=round(float(s["dist"][i]), 2), mag=float(s["mag"][i]))
             for i, n in enumerate(s["proper"]) if n and n != "Sol" and (s["mag"][i] < 2.6 or n in ("Proxima Centauri", "Barnard's Star", "Tau Ceti", "Epsilon Eridani", "Mizar", "Albireo", "Algol", "Mira"))]
    (DATA / "sky.json").write_text(json.dumps(dict(figures=figures, constellations=names, grid=grid, stars=named), separators=(",", ":")))
    print(len(figures), "figures,", len(named), "named stars")


def milkyway():
    ra, dec, plx, g, bp, rp = fetch.gaia()
    ok = np.isfinite(bp + rp)
    ra, dec, plx, g, tint = ra[ok], dec[ok], plx[ok], g[ok], (bp - rp)[ok]
    d = 1000 / (plx + 0.02)  # 0.02 mas: Gaia's small known offset
    write_points("milkyway", xyz(ra, dec, d), mag_byte(g - 5 * np.log10(d / 10)), tint_byte(tint), "pc")


if __name__ == "__main__":
    {"bright": bright, "milkyway": milkyway}[sys.argv[1]]()
