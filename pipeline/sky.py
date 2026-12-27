"""Two whole-sky maps, both as flat longitude/latitude pictures in galactic coordinates: Gaia DR4's
color map of the Milky Way, and the first light in the universe from Planck. Plus our galaxy from outside."""
import io
import sys

import numpy as np
from astropy.io import fits
from PIL import Image

from common import DATA, download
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


def spiral(w=2048):
    """Nobody has seen our galaxy from outside, so this is ESA's artist's impression, drawn from Gaia's measurements.
    The distance rings on its labelled version give the scale that scene.js uses: 40,000 parsecs across."""
    im = Image.open(download("https://media.esa.int/legacy/web/images/esa_multimedia/images/2025/01/the_best_milky_way_map_by_gaia"
                             "/26530986-1-eng-GB/The_best_Milky_Way_map_by_Gaia.jpg", "spiral.jpg"))
    a = np.asarray(im.convert("RGB").resize((w, w), Image.LANCZOS)).astype("f4")
    rim = np.clip((0.87 - np.hypot(*np.mgrid[-1:1:w * 1j, -1:1:w * 1j])) / 0.2, 0, 1)
    im = Image.fromarray((np.clip(a - 5, 0, 255) * (rim * rim * (3 - 2 * rim))[..., None]).astype("u1"))
    im.save(DATA / "spiral.webp", quality=84, method=6)
    im.resize((w // 2, w // 2), Image.BOX).save(DATA / "spiral-small.webp", quality=82, method=6)
    print("spiral", [(DATA / f).stat().st_size // 1024 for f in ("spiral.webp", "spiral-small.webp")], "KB")


if __name__ == "__main__":
    {"sky": milky_way, "cmb": first_light, "spiral": spiral}[sys.argv[1]]()
