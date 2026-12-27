"""Builds everything the site shows into app/data/, then checks it.

    python pipeline/build.py             every step
    python pipeline/build.py near deep   just these

Downloads are kept in pipeline/cache/ (about 4 GB), so only the first run is slow."""
import sys
import time

import galaxies
import places
import sky
import stars
import validate
import web

STEPS = dict(bright=stars.bright, milkyway=stars.milkyway, galaxies=galaxies.main, near=web.near, deep=web.deep,
             sky=sky.milky_way, cmb=sky.first_light, spiral=sky.spiral, places=places.main)

if __name__ == "__main__":
    for name in sys.argv[1:] or STEPS:
        t = time.time()
        STEPS[name]()
        print(f"-- {name} took {time.time() - t:.0f} s", flush=True)
    validate.main()
