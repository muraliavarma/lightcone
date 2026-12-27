"""Shared pieces of the data build: paths, cosmology, downloads, and the packed point format.

Point files (little endian, 8 bytes per point): int16 x, y, z in steps of `q`, uint8 a, uint8 b.
What a and b mean is up to the layer. Points are shuffled, so any prefix is a fair sample.
Side files hold what a click needs, 4096 points per file: int64 id, float32 ra, dec, z.
`v` in the json goes into every address, so that a browser never mixes old and new files.
"""
import json
import subprocess
import zlib
from pathlib import Path

import numpy as np
from astropy.cosmology import FlatLambdaCDM
from scipy.spatial import cKDTree

HERE = Path(__file__).resolve().parent
CACHE, DATA = HERE / "cache", HERE.parent / "app" / "data"
CACHE.mkdir(exist_ok=True)
DATA.mkdir(exist_ok=True)

COSMO = FlatLambdaCDM(H0=67.4, Om0=0.315)
CHUNK, SIDE = 250_000, 4096
OD_MIN, OD_MAX = 0.02, 40.0  # range of the crowding byte; the shader decodes the same numbers
RNG = np.random.default_rng(42)

_Z = np.concatenate([np.linspace(0, 1, 2001), np.linspace(1, 20, 4001)[1:]])
_D = COSMO.comoving_distance(_Z).value


def download(url, name):
    f = CACHE / name
    if not f.exists():
        print("download", url, flush=True)
        subprocess.run(["curl", "-fsSL", "--retry", "3", "-C", "-", "-o", f"{f}.part", url], check=True)
        Path(f"{f}.part").rename(f)
    return f


def dist_of_z(z):
    return np.interp(z, _Z, _D)


def xyz(ra, dec, d):
    ra, dec = np.radians(ra), np.radians(dec)
    return np.stack([d * np.cos(dec) * np.cos(ra), d * np.cos(dec) * np.sin(ra), d * np.sin(dec)], 1)


def crowding(X, D, k=40):
    """How packed each point's surroundings are, relative to other points equally far away."""
    r = cKDTree(X).query(X, k=k + 1, workers=-1)[0][:, k]
    o = np.argsort(D)
    step = max(1, len(o) // 4000)
    mid = np.array([np.median(r[o[max(0, i - 40 * step): i + 40 * step]]) for i in range(0, len(o), step)])
    med = np.empty(len(o))
    med[o] = np.interp(np.arange(len(o)), np.arange(0, len(o), step), mid)
    return (med / r) ** 3


def od_byte(od):
    t = np.log(np.clip(od, OD_MIN, OD_MAX) / OD_MIN) / np.log(OD_MAX / OD_MIN)
    return np.round(t * 255).astype("u1")


def version(rec):
    return zlib.crc32(rec.tobytes())


def write_points(name, X, a, b, unit, side=None, **meta):
    """Shuffle, pack and split a point layer. `side` is (ids, ra, dec, z)."""
    p = RNG.permutation(len(X))
    q = float(np.abs(X).max() / 32767)
    rec = np.empty(len(X), [("p", "<i2", 3), ("a", "u1"), ("b", "u1")])
    rec["p"], rec["a"], rec["b"] = np.round(X[p] / q), a[p], b[p]
    for old in DATA.glob(f"{name}.*.bin"):
        old.unlink()
    files = []
    for i in range(0, len(rec), CHUNK):
        files.append(f"{name}.{i // CHUNK}.bin")
        rec[i:i + CHUNK].tofile(DATA / files[-1])
    out = dict(name=name, v=version(rec), unit=unit, q=q, n=len(rec), chunk=CHUNK, files=files, **meta)
    if side is not None:
        d = DATA / "side" / name
        d.mkdir(parents=True, exist_ok=True)
        for old in d.glob("*.bin"):
            old.unlink()
        ids, ra, dec, z = (np.asarray(s)[p] for s in side)
        for i in range(0, len(rec), SIDE):
            s = slice(i, i + SIDE)
            (d / f"{i // SIDE}.bin").write_bytes(
                ids[s].astype("<i8").tobytes() + ra[s].astype("<f4").tobytes()
                + dec[s].astype("<f4").tobytes() + z[s].astype("<f4").tobytes())
        out["side"] = SIDE
    (DATA / f"{name}.json").write_text(json.dumps(out))
    print(f"{name}: {len(rec):,} points, {len(rec) * 8 / 1e6:.1f} MB", flush=True)
    return out


def write_stars(name, X, mag, color, unit):
    """Nearby things need exact positions: float32 x, y, z, then uint8 brightness, uint8 color, uint16 spare."""
    rec = np.zeros(len(X), [("p", "<f4", 3), ("a", "u1"), ("b", "u1"), ("s", "<u2")])
    rec["p"], rec["a"], rec["b"] = X, mag, color
    rec.tofile(DATA / f"{name}.0.bin")
    (DATA / f"{name}.json").write_text(json.dumps(dict(name=name, v=version(rec), unit=unit, q=0, n=len(rec), chunk=len(rec), files=[f"{name}.0.bin"])))
    print(f"{name}: {len(rec):,} points, {len(rec) * 16 / 1e6:.1f} MB", flush=True)


def mag_byte(m):
    return np.clip((m + 10) / 25 * 255, 0, 255).round().astype("u1")  # absolute magnitude -10 (blazing) .. 15 (faint)


def tint_byte(bp_rp):
    return np.clip((bp_rp + 0.5) / 4 * 255, 0, 255).round().astype("u1")  # Gaia color -0.5 (blue) .. 3.5 (red)
