"""Two whole-sky maps, both as flat longitude/latitude pictures in galactic coordinates:
Gaia DR4's color map of the Milky Way, and the first light in the universe from Planck."""
import io
import sys

import numpy as np
from astropy.io import fits
from PIL import Image

from common import DATA
from hips import SURVEYS, raw_tile, sample, tile


def grid(w):
    lon = np.pi - (np.arange(w) + 0.5) / w * 2 * np.pi  # galactic center in the middle, longitude grows leftwards
    lat = np.pi / 2 - (np.arange(w // 2) + 0.5) / (w // 2) * np.pi
    return np.meshgrid(lon, lat)


def milky_way(w=8192):
    url, ext, *_ = SURVEYS["gaia"]
    a, found = sample(*grid(w * 2), 3, lambda p: tile(url, ext, 3, p))
    im = Image.fromarray(a).convert("RGB").resize((w, w // 2), Image.BOX)
    im.save(DATA / "sky.webp", quality=82, method=6)
    im.resize((w // 2, w // 4), Image.BOX).save(DATA / "sky-small.webp", quality=80, method=6)
    print("sky", found, [(DATA / f).stat().st_size // 1024 for f in ("sky.webp", "sky-small.webp")], "KB")


def first_light(w=4096):
    url = "https://alasky.cds.unistra.fr/PLANCK/R3/CMB-smica-R3"

    def get(p):
        with fits.open(io.BytesIO(raw_tile(url, "fits", 3, p))) as h:
            return np.flipud(np.asarray(h[0].data, "f4"))[..., None]  # FITS pictures start at the bottom row
    t, found = sample(*grid(w * 2), 3, get, bits=8)
    t = t[..., 0].reshape(w // 2, 2, w, 2).mean((1, 3))
    g = np.clip(t / 6.4e-4 + 0.5, 0, 1)  # temperature as gray: 0.5 is the average, white is 320 millionths of a degree warmer
    Image.fromarray((g * 255).astype("u1")).save(DATA / "cmb.webp", quality=88, method=6)
    print("cmb", found, float(t.std()), (DATA / "cmb.webp").stat().st_size // 1024, "KB")


if __name__ == "__main__":
    {"sky": milky_way, "cmb": first_light}[sys.argv[1]]()
