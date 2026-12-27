"""Downloads that need more than a URL. Everything lands in cache/ and is only fetched once."""
import csv
import gzip
import io
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import requests
from scipy.spatial import cKDTree

from common import CACHE, download, xyz

VIZIER = "https://vizier.cfa.harvard.edu/viz-bin/asu-tsv"


def tap(service, query, name):
    """Run a query as a background job on an astronomy archive and keep the CSV."""
    f = CACHE / name
    if not f.exists():
        print("query", service, name, flush=True)
        r = requests.post(f"{service}/async", timeout=60, allow_redirects=False, data=dict(
            REQUEST="doQuery", LANG="ADQL", FORMAT="csv", PHASE="RUN", MAXREC=5_000_000, QUERY=query))
        job = r.headers["Location"]
        while (phase := requests.get(f"{job}/phase", timeout=60).text.strip()) not in ("COMPLETED", "ERROR", "ABORTED"):
            time.sleep(20)
        if phase != "COMPLETED":
            raise RuntimeError(f"{name}: {phase} {job}")
        f.write_bytes(requests.get(f"{job}/results/result", timeout=900).content)
    return f


def euclid():
    """Euclid DR1 galaxies whose redshift the pipeline itself rates best. Above 0.7 close pairs are 75%
    more common than in a redshift-shuffled copy, so the distances are real; below 0.6 it is only 30%."""
    f = tap("https://irsa.ipac.caltech.edu/TAP", """SELECT object_id, spe_z
        FROM euclid_dr1_spectro_z_spe_galaxy_candidates_wide_survey
        WHERE spe_rank=0 AND spe_z_rel>0.7 AND spe_z_prob>0.99 AND spe_z BETWEEN 0.85 AND 1.95""", "euclid_dr1.csv")
    t = np.genfromtxt(f, delimiter=",", skip_header=1, dtype=[("id", "i8"), ("z", "f8")])
    a = np.abs(t["id"])  # the id is the position: sign, then RA and Dec in steps of 1e-7 degrees
    return t["id"], (a // 10 ** 9) / 1e7, np.sign(t["id"]) * (a % 10 ** 9) / 1e7, t["z"]


def webb():
    """Galaxies with secure redshifts from public Webb spectra (DAWN JWST Archive), farthest first."""
    f = download("https://s3.amazonaws.com/msaexp-nirspec/extractions/dja_msaexp_emission_lines_v4.4.csv.gz", "webb_dja.csv.gz")
    out = [[150.09333, 2.27316, 14.44]]  # MoM-z14, Naidu et al. 2025, not in this release
    with gzip.open(f, "rt") as h:
        for r in csv.DictReader(h):
            if r["grade"] in ("3", "3.0") and float(r["z_best"] or 0) > 2.5:
                out.append([float(r["ra"]), float(r["dec"]), float(r["z_best"])])
    a = np.array(out)
    a = a[np.argsort(-a[:, 2])]
    keep = np.ones(len(a), bool)
    for i, j in cKDTree(xyz(a[:, 0], a[:, 1], 1.0)).query_pairs(np.radians(0.4 / 3600)):
        keep[max(i, j)] = False  # the same galaxy observed twice
    return a[keep].T


def gaia():
    """Bright, luminous stars with good Gaia DR4 parallaxes, a fair fifth of them all."""
    f = CACHE / "gaia_dr4.csv"
    if not f.exists():
        # The archive cuts big answers short, so ask for six slices of its random index.
        with ThreadPoolExecutor(3) as ex:
            parts = list(ex.map(lambda k: tap("https://gea.esac.esa.int/tap-server/tap", f"""SELECT ra, dec, parallax,
                phot_g_mean_mag, phot_bp_mean_mag, phot_rp_mean_mag FROM gaiadr4.gaia_source
                WHERE random_index BETWEEN {k * 60_000_000} AND {(k + 1) * 60_000_000 - 1} AND phot_g_mean_mag<15 AND parallax>0.05
                AND parallax_over_error>7 AND phot_g_mean_mag+5*LOG10(parallax)-10<1""", f"gaia_dr4_{k}.csv").read_text(), range(6)))
        f.write_text(parts[0] + "".join(p.split("\n", 1)[1] for p in parts[1:]))
    return np.genfromtxt(f, delimiter=",", skip_header=1).T


def hecate():
    """HECATE: 204,733 galaxies within 200 Mpc with distances and sizes (Kovlakas et al. 2021)."""
    f = CACHE / "hecate.tsv"
    if not f.exists():
        f.write_bytes(requests.get(VIZIER, timeout=900, params={
            "-source": "J/MNRAS/506/1896/hecate", "-out.max": "unlimited",
            "-out": "PGC HyperLEDA NED RAJ2000 DEJ2000 MajAxis MinAxis PA t HRV Ndist D Btmag Itmag gmag rmag Kmag logLK logMGSW"}).content)
    rows = [r.split("\t") for r in f.read_text().splitlines() if r.strip() and r[0] != "#"]
    rows = [rows[0]] + [r for r in rows[3:] if len(r) == len(rows[0])]
    num = lambda s: float(s) if s.strip() else np.nan
    return {k: np.array([r[i].strip() if k in ("HyperLEDA", "NED") else num(r[i]) for r in rows[1:]])
            for i, k in enumerate(rows[0])}
