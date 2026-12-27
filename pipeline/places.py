"""Turns places.toml into places.json plus, for every place with a photo, a large picture and a thumbnail."""
import json
import shutil
import sys
import tomllib
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

from common import COSMO, DATA, HERE, dist_of_z, download
from hips import ESA, SURVEYS, cut

Image.MAX_IMAGE_PIXELS = None
BIG, THUMB = 1800, 480
LY = 3.261563777e6  # light-years in a megaparsec
GRID = np.linspace(0, 1, 4001)


def how_far(s):
    """'390 ly', '12 Mly', '340 Mpc' or 'z 0.3' -> comoving Mpc, redshift, years the light has traveled."""
    a, b = s.split()
    if a == "z":
        z = float(b)
        mpc = float(COSMO.comoving_distance(z).value)
        return mpc, z, float(COSMO.lookback_time(z).to("yr").value)
    mpc = float(a) * {"ly": 1, "Mly": 1e6, "Mpc": LY}[b] / LY
    if mpc < 30:
        return mpc, 0.0, mpc * LY
    z = float(np.interp(mpc, dist_of_z(GRID), GRID))
    return mpc, z, float(COSMO.lookback_time(z).to("yr").value)


def soften(rgba, haze, round_):
    """Darken the sky background to black and fade the edges of whatever shape the photo has.
    `haze` caps how much gray counts as background."""
    a = np.asarray(rgba.convert("RGBA")).astype("f4")
    seen = a[..., 3] > 0
    black = np.minimum(np.percentile(a[seen][:, :3], 12, axis=0), haze) * 0.92
    rgb = np.clip((a[..., :3] - black) * 255 / (255 - black), 0, 255)
    d = distance_transform_edt(np.pad(seen, 1))[1:-1, 1:-1] / (0.075 * max(seen.shape))
    if round_:  # for a glow that fills the whole frame, a round window looks better than a square one
        h, w = seen.shape
        d = np.minimum(d, (1 - np.hypot(*np.ogrid[-1:1:h * 1j, -1:1:w * 1j])) / 0.42)
    d = np.clip(d, 0, 1)
    alpha = d * d * (3 - 2 * d)
    out = np.dstack([rgb, alpha * 255]).round().astype("u1")
    return Image.fromarray(out), [round(float(v)) for v in black]


def picture(p, files):
    kind, _, name = p["pic"].partition(":")
    twice = False
    if name:
        url, arcmin, credit, turn = (*files[name], 0)[:4]
        im = Image.open(download(url, f"pic-{name}.jpg")).convert("RGBA")
        wide = arcmin / 60
        if "crop" in p:
            x, y, w = (v * im.width for v in (p["crop"][0], p["crop"][1] * im.height / im.width, p["crop"][2]))
            im, wide = im.crop([round(v) for v in (x - w / 2, y - w / 2, x + w / 2, y + w / 2)]), wide * p["crop"][2]
        im.thumbnail((2600, 2600), Image.LANCZOS)
        if turn:
            side = max(im.size)
            im = im.rotate(turn, Image.BICUBIC, expand=True)
            x, y = max(0, im.width - side) // 2, max(0, im.height - side) // 2  # the empty corners would only push the thing away
            im = im.crop((x, y, im.width - x, im.height - y))
            wide *= max(im.size) / side
    else:
        im, _ = cut(kind, *p["at"], p["wide"], BIG)
        wide, credit = p["wide"], SURVEYS[kind][3]
        if SURVEYS[kind][0].startswith(ESA):  # the cutout service is too slow with these, so zooming in gets a copy of our own
            twice = True
            cut(kind, *p["at"], wide, 2 * BIG)[0].convert("RGB").save(DATA / "p" / f"{p['id']}-2x.webp", quality=80, method=6)
    im, black = soften(im, p.get("black", 46), p.get("round"))
    im.save(DATA / "p" / f"{p['id']}.webp", quality=84, method=6)
    side = min(im.size)
    sq = im.crop([(im.width - side) // 2, (im.height - side) // 2, (im.width + side) // 2, (im.height + side) // 2])
    sq = Image.composite(sq, Image.new("RGBA", sq.size, "black"), sq.split()[3]).convert("RGB")
    m = 0.045 if min(im.size) == max(im.size) else 0.06
    sq.crop([int(side * m)] * 2 + [int(side * (1 - m))] * 2).resize((THUMB, THUMB), Image.LANCZOS).save(
        DATA / "t" / f"{p['id']}.webp", quality=80, method=6)
    return dict(wide=wide, ar=round(im.width / im.height, 4), credit=credit, black=black) | ({"twice": 1} if twice else {})


def build(p, files):
    try:
        mpc, z, yr = how_far(p["far"])
        out = {k: p[k] for k in ("id", "aka", "name", "hook", "text", "tags", "view", "face", "pull", "ring", "glow", "only", "thin", "spread") if k in p}
        out |= dict(ra=p["at"][0], dec=p["at"][1], mpc=mpc, z=round(z, 5), yr=yr)
        if "pic" in p:
            out |= picture(p, files)
            survey = p.get("zoom") or p["pic"]
            if survey in SURVEYS and "twice" not in out:
                out["survey"] = survey
        else:  # a view of the map itself: its thumbnail was captured from the running site
            shutil.copy(HERE / "shots" / f"{p['id']}.webp", DATA / "t")
        return out
    except Exception as e:
        return f"{p['id']}: {type(e).__name__} {e}"


def main(only=()):
    d = tomllib.loads((HERE / "places.toml").read_text())
    for sub in ("p", "t"):
        (DATA / sub).mkdir(exist_ok=True)
    todo = [p for p in d["place"] if not only or p["id"] in only]
    with ProcessPoolExecutor(4) as ex:
        done = list(ex.map(build, todo, [d["files"]] * len(todo)))
    bad = [r for r in done if isinstance(r, str)]
    print(f"{len(done) - len(bad)} places", *bad, sep="\n  ", flush=True)
    f = DATA / "places.json"
    if only and f.exists():
        fresh = {r["id"]: r for r in done if isinstance(r, dict)}
        done = [fresh.pop(r["id"], r) for r in json.loads(f.read_text())["places"]] + list(fresh.values())
    done = sorted((r for r in done if isinstance(r, dict)), key=lambda r: r["mpc"])
    used = {r["survey"] for r in done if "survey" in r} | {"legacy", "panstarrs", "euclid", "webb", "hubble", "dss"}  # the site looks through these for any galaxy
    surveys = {k: dict(url=v[0], order=v[2], credit=v[3]) for k, v in SURVEYS.items() if k in used}
    f.write_text(json.dumps(dict(places=done, surveys=surveys), ensure_ascii=False, separators=(",", ":")).replace("'", "’"))


if __name__ == "__main__":
    main(sys.argv[1:])
