"""The cosmic web from DESI DR1: `near` holds almost every bright nearby galaxy, `deep` a sample of
the far ones plus Euclid DR1, the Milliquas quasars and Webb's most distant galaxies."""
import sys

import numpy as np
from astropy.io import fits
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

import fetch
from common import RNG, crowding, dist_of_z, download, od_byte, write_points, xyz

DESI = "https://data.desi.lbl.gov/public/dr1/survey/catalogs/dr1/LSS/iron/LSScats/v1.5/"
MILLIQUAS = "https://quasars.org/milliquas.fits.zip"


def desi(tracer, zmin, zmax):
    cols = []
    for cap in ("NGC", "SGC"):
        f = f"{tracer}_{cap}_clustering.dat.fits"
        with fits.open(download(DESI + f, f), memmap=True) as h:
            t = h[1].data
            z = np.asarray(t["Z"], float)
            m = (z > zmin) & (z < zmax)
            cols.append([np.asarray(t["TARGETID"])[m], np.asarray(t["RA"], float)[m],
                         np.asarray(t["DEC"], float)[m], z[m]])
    return [np.concatenate(c) for c in zip(*cols)]


def squash_fingers(ra, dec, D):
    """Galaxies swarming inside a cluster have extra speed, which smears the cluster along our line
    of sight in any redshift map. Find the clusters and pull each smear back to the cluster's width."""
    n = xyz(ra, dec, 1.0)
    edges = np.arange(0, D.max() + 20, 20.0)
    sky = 4 * np.pi * 0.25  # rough share of the sky covered; it only sets the linking length
    dens = np.histogram(D, edges)[0] / (sky / 3 * np.diff(edges ** 3))
    I, J = [], []
    for lo, rho in zip(edges[:-1], dens):
        link = min(0.11 * max(rho, 1e-5) ** (-1 / 3), 1.1)
        m = np.where((D > lo - 12) & (D < lo + 32))[0]
        if len(m) < 5:
            continue
        P = np.column_stack([n[m] * (lo + 10) / link, D[m] / (9 * link)])
        pairs = cKDTree(P).query_pairs(1.0, output_type="ndarray")
        I.append(m[pairs[:, 0]])
        J.append(m[pairs[:, 1]])
    I, J = np.concatenate(I), np.concatenate(J)
    N = len(D)
    lab = connected_components(coo_matrix((np.ones(len(I), "i1"), (I, J)), (N, N)), directed=False)[1]
    size = np.bincount(lab)
    mean = lambda v: np.bincount(lab, v) / size
    Dc = mean(D)
    sig = np.sqrt(np.maximum(mean(D ** 2) - Dc ** 2, 1e-9))
    c = np.stack([mean(n[:, i]) for i in range(3)], 1)
    c /= np.linalg.norm(c, axis=1)[:, None]
    wide = np.sqrt(mean(((n - c[lab]) ** 2).sum(1)) / 2) * Dc
    f = np.where(size >= 4, np.minimum(1, wide / sig), 1.0)
    print(f"squashed {(f[lab] < 0.7).sum():,} galaxies in {((size >= 4) & (f < 0.7)).sum():,} clusters", flush=True)
    return Dc[lab] + (D - Dc[lab]) * f[lab]


def near():
    tid, ra, dec, z = desi("BGS_BRIGHT", 0.003, 0.45)
    D = squash_fingers(ra, dec, dist_of_z(z))
    X = xyz(ra, dec, D)
    od = crowding(X, D)
    keep = RNG.random(len(D)) < np.minimum(1, (780 / D) ** 2.2)
    side = (tid[keep], ra[keep], dec[keep], z[keep])
    write_points("near", X[keep], od_byte(od[keep]), np.zeros(keep.sum(), "u1"), "Mpc", side)


def deep():
    parts = []  # each: ids, ra, dec, z, crowding, kind

    def add(kind, ids, ra, dec, z, n, od=None):
        D = dist_of_z(z)
        if od is None:
            od = crowding(xyz(ra, dec, D), D, 12)  # far samples are sparse
        s = RNG.permutation(len(z))[:n]
        parts.append([ids[s], ra[s], dec[s], z[s], od[s], np.full(len(s), kind, "u1")])
        print(kind, f"{len(s):,} of {len(z):,}", flush=True)

    add(1, *desi("LRG", 0.4, 1.1), 620_000)
    add(2, *desi("ELG_LOPnotqso", 0.8, 1.6), 260_000)
    add(3, *desi("QSO", 0.8, 4.5), 480_000)

    add(4, *fetch.euclid(), 420_000)

    with fits.open(download(MILLIQUAS, "milliquas.fits.zip")) as h:
        t = h[1].data
        ra, dec, z = (np.asarray(t[c], float) for c in ("RA", "DEC", "Z"))
    in_desi = cKDTree(xyz(*desi("QSO", 0.5, 4.5)[1:3], 1.0)).query(xyz(ra, dec, 1.0), distance_upper_bound=1e-5)[0] < 1e-5
    m = (z > 0.6) & (z < 7.7) & ~in_desi
    add(5, np.zeros(m.sum(), "i8"), ra[m], dec[m], z[m], 260_000)

    ra, dec, z = fetch.webb()
    add(6, np.zeros(len(z), "i8"), ra, dec, z, len(z), np.full(len(z), 6.0))

    ids, ra, dec, z, od, kind = (np.concatenate(c) for c in zip(*parts))
    write_points("deep", xyz(ra, dec, dist_of_z(z)), od_byte(od), kind, "Mpc", (ids, ra, dec, z))


if __name__ == "__main__":
    {"near": near, "deep": deep}[sys.argv[1]]()
