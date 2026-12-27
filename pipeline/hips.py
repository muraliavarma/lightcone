"""Pictures of any patch of sky, assembled from public HiPS survey tiles.

SURVEYS is also what the site streams from when you zoom past the pictures baked here."""
import hashlib
import io
from concurrent.futures import ThreadPoolExecutor

import healpy as hp
import numpy as np
import requests
from astropy.coordinates import SkyCoord
from PIL import Image

from common import CACHE

Image.MAX_IMAGE_PIXELS = None
CDS, ESA = "https://alasky.cds.unistra.fr/", "https://esdchips.esac.esa.int/"
# name: (url, tile format, deepest order, credit)
SURVEYS = {
    "legacy": (CDS + "DESI-legacy-surveys/DR11/CDS_P_DESI-Legacy-Surveys_DR11_color", "png", 11, "DESI Legacy Imaging Surveys DR11"),
    "panstarrs": (CDS + "Pan-STARRS/DR1/color-i-r-g", "jpg", 11, "Pan-STARRS1"),
    "sdss": (CDS + "SDSS/DR9/color", "jpg", 10, "SDSS"),
    "dss": (CDS + "DSS/DSSColor", "jpg", 9, "Digitized Sky Survey, STScI/NASA"),
    "webb": (CDS + "JWST-outreach/CDS_P_JWST_EPO", "png", 14, "NASA, ESA, CSA, STScI (Webb)"),
    "hubble": (CDS + "HST-outreach/CDS_P_HST_EPO", "png", 14, "NASA, ESA, STScI (Hubble)"),
    "eso": (CDS + "ESO-outreach/CDS_P_ESO_EPO", "png", 12, "ESO"),
    "rubin": (CDS + "Rubin/CDS_P_Rubin_FirstLook", "webp", 12, "NSF–DOE Vera C. Rubin Observatory"),
    "euclid-first": (CDS + "Euclid/ERO/CDS_P_Euclid_ERO_color", "png", 12, "ESA/Euclid/Euclid Consortium/NASA"),
    "euclid": (ESA + "Euclid/DR1/COLOUR_WIDE", "png", 12, "ESA Euclid/Euclid Consortium/NASA/DR1-2026"),
    "euclid-north": (ESA + "Euclid/DR1/EWS-DR1-North", "png", 12, "ESA Euclid/Euclid Consortium/NASA/DR1-2026"),
    "euclid-south": (ESA + "Euclid/DR1/EWS-DR1-South", "png", 12, "ESA Euclid/Euclid Consortium/NASA/DR1-2026"),
    "euclid-bulge": (ESA + "EuclidOutreach/Q2-EGBS-PNG-RGB_HIPS", "png", 12, "ESA/Euclid/Euclid Consortium/NASA"),
    "euclid-ring": (CDS + "Euclid/CDS_P_Euclid_NGC6505-Einstein-Ring", "png", 13, "ESA/Euclid/Euclid Consortium/NASA"),
    "2mass": (CDS + "2MASS/Color", "jpg", 9, "2MASS"),
    "gaia": ("https://skies.esac.esa.int/Gaia/dr4/RGB", "png", 8, "ESA/Gaia/DPAC, CC BY-SA 3.0 IGO"),
}
GALACTIC = {"gaia"}
TILES = CACHE / "tiles"
TILES.mkdir(exist_ok=True)
_s = requests.Session()
_s.mount("https://", requests.adapters.HTTPAdapter(pool_maxsize=16, max_retries=3))


def raw_tile(url, ext, order, p):
    f = TILES / hashlib.md5(f"{url}/{order}/{p}.{ext}".encode()).hexdigest()
    if not f.exists():
        r = _s.get(f"{url}/Norder{order}/Dir{p // 10000 * 10000}/Npix{p}.{ext}", timeout=40)
        if r.status_code not in (200, 404):
            r.raise_for_status()
        f.write_bytes(r.content if r.ok else b"")  # an empty file records "no such tile"
    return f.read_bytes()


def tile(url, ext, order, p):
    b = raw_tile(url, ext, order, p)
    return np.asarray(Image.open(io.BytesIO(b)).convert("RGBA")) if b else None


def split(ip, bits):
    """HEALPix nested pixel -> (tile, row, column) in that tile's picture."""
    t, sub = ip >> (2 * bits), ip & ((1 << (2 * bits)) - 1)
    ix, iy = np.zeros_like(sub), np.zeros_like(sub)
    for b in range(bits):
        ix |= ((sub >> (2 * b)) & 1) << b
        iy |= ((sub >> (2 * b + 1)) & 1) << b
    return t, ix, iy


def sample(lon, lat, order, get, bits=9, threads=10):
    """Look up every (lon, lat) in radians. `get(p)` returns a tile array or None."""
    t, ix, iy = split(hp.ang2pix(2 ** (order + bits), np.pi / 2 - lat, lon % (2 * np.pi), nest=True), bits)
    out, found, ts = None, 0, np.unique(t)
    with ThreadPoolExecutor(threads) as ex:
        for p, im in zip(ts, ex.map(lambda p: get(int(p)), ts)):
            if im is None:
                continue
            if out is None:
                out = np.zeros((*lon.shape, *im.shape[2:]), im.dtype)
            m = t == p
            out[m] = im[ix[m], iy[m]]
            found += 1
    return out, found / len(ts)


def cut(survey, ra, dec, fov, px, over=2):
    """Square north-up picture (RGBA), `fov` degrees wide, east to the left. Also the share of tiles found."""
    url, ext, deepest, _ = SURVEYS[survey]
    n = px * over
    s = np.tan(np.radians(fov) / 2) * 2 / n
    g = (np.arange(n) - (n - 1) / 2) * s
    x, y = np.meshgrid(-g, -g)  # tangent plane, x toward east
    r0, d0 = np.radians(ra), np.radians(dec)
    k = 1 / np.sqrt(1 + x * x + y * y)
    lat = np.arcsin(np.clip(k * (np.sin(d0) + y * np.cos(d0)), -1, 1))
    lon = r0 + np.arctan2(x, np.cos(d0) - y * np.sin(d0))
    if survey in GALACTIC:
        c = SkyCoord(lon, lat, unit="rad").galactic
        lon, lat = c.l.rad, c.b.rad
    order = int(np.clip(np.ceil(np.log2(58.6 / 512 / np.degrees(s * over)) - 0.3), 0, deepest))
    for o in range(order, max(order - 4, -1), -1):  # some pictures stop short of the survey's deepest order
        a, found = sample(lon, lat, o, lambda p: tile(url, ext, o, p))
        if a is not None:
            break
    else:
        return None, 0.0
    return Image.fromarray(a).resize((px, px), Image.LANCZOS), found
