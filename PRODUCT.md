# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Curious people who love space but do not work with it: the owner, their friends and family, anyone who gets sent the link. They arrive with no goal beyond wandering, usually on a laptop or phone in the evening. They do not know what a redshift is and should never need to. (Inferred from the owner's request of December 27, 2026, not from an interview.)

## Product Purpose
A friendly place to look at the real, dense, abstract data that sky surveys publish. Success is a visitor who moves around without instructions, finds something astonishing within a minute, and keeps going. It is not a research tool, though it must never be wrong.

## Positioning
Every dot is an object someone measured, at its measured distance, and the pictures are real telescope photographs of that exact object. No simulation and no generated stand-ins. One artist's impression, labeled on its sign: our own galaxy from outside, which nobody can photograph.

## Operating Context
A static site on Cloudflare (https://lightcone.murlax.com). Data is baked by a Python pipeline in `pipeline/` into `app/data/` (gitignored). Deep sky imagery and spectra stream live from public observatory servers, which can be slow or down.

## Capabilities and Constraints
- Plain JavaScript modules and raw WebGL2: no libraries, no framework, no frontend build step.
- No accounts, analytics, cookies or backend.
- Must run on phones, which load a smaller share of the dots.
- Where data does not exist or a position is adjusted, the app says so.
- Euclid's data is licensed CC BY-NC 3.0 IGO, so the site stays non-commercial. Every picture is credited where it is shown.

## Brand Commitments
The name Lightcone and the promise that every dot is a real measurement.

## Evidence on Hand
DESI DR1, Euclid DR1 (November 12, 2026), Gaia DR4 (December 2, 2026), HECATE, Siena Galaxy Atlas, OpenNGC, AT-HYG, Milliquas, DAWN JWST Archive, Planck 2018, and pictures from Rubin First Look, Webb, Hubble, ESO, EHT and Legacy Surveys DR11. Rubin's survey data and DESI DR2 are not public and must not be claimed.

## Product Principles
1. One way to move. In, out and around should cover the whole universe.
2. Always answer three questions: where am I, what is this, what is worth seeing next.
3. Say it in human terms first; the numbers are there for whoever asks.
4. Real or absent. Never fill a gap with something invented. The one exception, the spiral of the Milky Way, says what it is.
5. Remove before adding.

## Accessibility & Inclusion
Keyboard and touch parity, reduced-motion support, readable text sizes, and plain language.
