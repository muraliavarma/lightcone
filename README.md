# Lightcone

**Live: https://lightcone.murlax.com** (mirror: https://lightcone.muraliavarma.workers.dev)

A friendly place to wander through real astronomy data. You start under your own night sky and scroll outward, past the
nearest stars, the Milky Way, Andromeda and the cosmic web, until you see the first light in the universe from outside.

Every dot is something a telescope measured, at its measured distance. Click one and you get its real photograph. For
galaxies from DESI you also get the actual rainbow their light was spread into. Nothing is simulated. The one painted
picture is the spiral of our own galaxy, because nobody has been outside to photograph it, and its sign says so.

No accounts, analytics, cookies, backend, or generated stand-ins.

## Getting around

- **Scroll or pinch** to fly outward and back. **Drag** to look around. **Click** anything to go there.
- **The spectrum along the bottom** is the whole trail, from home to first light. Click or drag anywhere on it.
- **Atlas** has 98 places worth seeing, and finds any constellation, bright star or galaxy by name.
- **Surprise me** drops you somewhere good.
- Keys: arrows look around, `+` and `-` zoom, `Page Up` and `Page Down` move between stops, `/` searches, `Home` goes home.

## What is in it

| | How many | From |
|---|---|---|
| Your own sky | one 8K panorama, 47,005 bright stars | Gaia DR4, AT-HYG |
| The Milky Way | 1,124,872 stars, over an artist's impression of the spiral | Gaia DR4, ESA |
| Nearby galaxies | 204,704, the biggest 3,072 with their own photo | HECATE, Siena Galaxy Atlas |
| The cosmic web | 2,805,777 galaxies | DESI DR1 |
| Deep time | 2,051,045 galaxies and quasars | DESI DR1, Euclid DR1, Milliquas, Webb |
| First light | the whole sky | Planck 2018 |

Phones load a smaller share of the same dots. When you zoom into a photo, sharper pictures stream in from public
observatory servers. If those are down, the baked-in photos still show. Euclid's newest pictures are too slow to stream,
so the four places that use them bring a sharper copy of their own.

The Atlas ends with an honest list of everything we changed so that you can see it: brightness, sizes and squashed
clusters.

## Run it

Build the data once (about 4 GB of downloads, kept in `pipeline/cache/`), then serve the folder. This needs Python 3.11 or
newer.

```sh
python3 -m venv .venv
.venv/bin/pip install numpy scipy astropy healpy pillow requests
.venv/bin/python pipeline/build.py
python3 -m http.server 8143 -d app
```

Open http://localhost:8143. The front end is plain JavaScript modules and raw WebGL2. It has no libraries and no build step.

`pipeline/build.py places` rebuilds just the places, and any other step works the same way. To add a place, describe it in
`pipeline/places.toml` and run that.

## Test and deploy

```sh
node --test tests/*.js                  # cosmology, routes, camera and picture geometry
.venv/bin/python pipeline/validate.py   # the built data (also runs at the end of every build)
npx wrangler deploy                     # static files on a Cloudflare Worker, no server code
```

Deploy only from a folder where the data has been built: `app/data/` is not in git, and the site is empty without it.

## Credits and licenses

Please keep this site non-commercial: Euclid's data license asks for it.

- **Gaia DR4**: ESA/Gaia/DPAC. The night sky (`sky.webp`) is adapted from the Gaia DR4 star map by S. Moreira and
  A. Moitinho. The spiral (`spiral.webp`) is adapted from
  [The best Milky Way map, by Gaia](https://www.esa.int/ESA_Multimedia/Images/2025/01/The_best_Milky_Way_map_by_Gaia) by
  Stefan Payne-Wardenaar. Both stay under [CC BY-SA 3.0 IGO](https://creativecommons.org/licenses/by-sa/3.0/igo/).
- **Euclid DR1**: ESA Euclid/Euclid Consortium/NASA/DR1-2026, CC BY-NC 3.0 IGO. This work has made use of the Euclid DR1
  data from the Euclid mission of the European Space Agency (ESA), 2026, https://doi.org/10.57780/esa-d079c51.
- **DESI DR1**: DESI Collaboration, CC BY 4.0. Spectra are served by SPARCL at NOIRLab.
- **Stars and constellations**: AT-HYG (CC BY-SA 4.0) and d3-celestial (BSD).
- **Nearby galaxies**: HECATE (Kovlakas et al. 2021), Siena Galaxy Atlas 2020, OpenNGC (CC BY-SA 4.0).
- **Far galaxies and quasars**: Milliquas v8 (Flesch 2023), DAWN JWST Archive, MoM-z14 (Naidu et al. 2025).
- **First light**: ESA/Planck Collaboration.
- **Pictures**: DESI Legacy Imaging Surveys, Pan-STARRS1, SDSS, DSS, 2MASS, Hubble, Webb, ESO, EHT, Rubin and Euclid. Every
  photo names its makers on its own sign. This work made use of hips2fits, a service provided by CDS.
- **Fonts**: Besley and Libre Franklin (SIL Open Font License, texts in `app/fonts/`).
