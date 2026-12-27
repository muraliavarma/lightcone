---
name: Lightcone
description: A visitor center for the universe, with enamel trail signs whose color is distance.
colors:
  home-blue: "#67bdfd"
  neighbor-blue: "#4cd0f7"
  milky-way-cyan: "#3ce1df"
  andromeda-green: "#55eaa4"
  virgo-lime: "#c0ea47"
  web-yellow: "#ffcd11"
  deep-orange: "#ff7739"
  first-light-red: "#eb436d"
  ink: "#101014"
  space: "#000000"
  white: "#ffffff"
  haze: "#c9c9d2"
  outline: "#8a8a94"
  ink-lifted: "#33333b"
typography:
  display:
    fontFamily: "Besley, Georgia, serif"
    fontSize: "clamp(2rem, 1.5rem + 1.6vw, 2.75rem)"
    fontWeight: 750
    lineHeight: 1.04
    letterSpacing: "-0.022em"
  headline:
    fontFamily: "Besley, Georgia, serif"
    fontSize: "1.875rem"
    fontWeight: 750
    lineHeight: 1.08
    letterSpacing: "-0.018em"
  title:
    fontFamily: "Besley, Georgia, serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.15
  hook:
    fontFamily: "Libre Franklin, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 650
    lineHeight: 1.35
  body:
    fontFamily: "Libre Franklin, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Libre Franklin, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 650
    lineHeight: 1.3
rounded:
  sign: "14px"
  button: "10px"
  tile: "9px"
  action: "8px"
spacing:
  edge: "clamp(12px, 1.7vw, 24px)"
  rail: "46px"
  sign: "404px"
components:
  sign:
    backgroundColor: "{colors.home-blue}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sign}"
    padding: "14px 18px"
    width: "{spacing.sign}"
  button:
    backgroundColor: "{colors.home-blue}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.button}"
    padding: "0 18px 0 15px"
    height: "46px"
  go:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    rounded: "{rounded.action}"
    padding: "10px 20px"
    height: "48px"
  go-hover:
    backgroundColor: "{colors.ink-lifted}"
  signpost:
    backgroundColor: "{colors.milky-way-cyan}"
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    rounded: "{rounded.tile}"
  filter:
    textColor: "{colors.white}"
    rounded: "{rounded.action}"
    padding: "0 14px"
    height: "40px"
  filter-on:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
  search:
    backgroundColor: "{colors.space}"
    textColor: "{colors.white}"
    rounded: "{rounded.tile}"
    padding: "0 14px"
    height: "48px"
---

# Design System: Lightcone

## Overview

**Creative North Star: "The Visitor Center"**

The universe has one trail, from your own night sky to the first light, and it is signposted. The view fills the screen
and belongs to the data. Everything we add is an enamel trail sign: solid color, black type, one thin black line set in
from the edge. A sign tells you where you are, what this is, and what to see next, and then gets out of the way.

The look is a park, not a cockpit. No layer toggles, no glass panels, no small monospaced readouts, no decorative stars.
The photographs and the dots supply all the drama, so the signs stay flat, plain and warm.

**Key Characteristics:**
- Color is distance, on everything.
- One sign at a time, lower left. The camera moves over so the subject is never behind it.
- Black type on bright enamel; white type only on space.
- Names look like park signs, everything else like plain speech.

## Colors

One spectrum, blue at home to red at first light, running through eight named stops. In between, colors are mixed in
OKLCH (`HUES` in `app/src/cosmos.js`). Ink on any of it has a contrast of at least 4.8.

### Primary
- **Home Blue** (#67bdfd) to **First Light Red** (#eb436d): the enamel of a sign, signpost, button or atlas band, chosen
  by how far away the thing is. `--here` is the color of where the visitor is; `--c` is the color of one particular thing.

### Neutral
- **Ink** (#101014): type and lines on enamel, and the solid action button.
- **Space** (#000000): the ground of the view and the atlas.
- **White** (#ffffff): type on space, focus rings on space, the chosen filter.
- **Haze** (#c9c9d2) and **Outline** (#8a8a94): small text and thin borders on space.

### Named Rules
**The Distance Is Color Rule.** A hue may only say how far away something is. Never use the spectrum for status, category
or decoration.
**The One Gradient Rule.** The trail along the bottom is the only gradient, because there it is data.

## Typography

**Display Font:** Besley (Georgia, serif), a Clarendon like the ones on park signs and old science books.
**Body Font:** Libre Franklin (sans-serif).

### Hierarchy
- **Display** (750, clamp(2rem, 1.5rem + 1.6vw, 2.75rem), 1.04): the welcome sign only.
- **Headline** (750, 1.875rem, 1.08): the name on a sign. 1.5rem on phones.
- **Title** (700, 1.125rem, 1.15): names on tiles, search results and signposts (0.9375rem there).
- **Hook** (650, 1.125rem, 1.35): the one line that makes you want to read on.
- **Body** (400, 1rem, 1.5): the story, about 45 characters wide on a sign, never over 72 in the atlas.
- **Label** (650, 0.9375rem): buttons, filters, the distance marker.

### Named Rules
**The Names Rule.** Besley is for names of places and headings. Never set sentences, numbers or buttons in it.

## Layout

The view is full-bleed and never scrolls. Four things float on it: the name at top left, two buttons at top right, the
sign at lower left (404px wide), the trail along the whole bottom edge (46px high, 40px on phones). The outer margin is
clamp(12px, 1.7vw, 24px).

The atlas is one scrolling page of full-width bands, one per stretch of the trail, each in its own enamel. Tiles are at
least 168px wide with 18px between them. One big picture takes the space of four tiles, and every row is filled.

Below 760px the sign spans the width and is at most 47% of the height, its last row (what to do next) stays in reach, and
the atlas has two columns. Below 980px the trail drops its labels.

## Elevation & Depth

Flat. The sign alone has a soft shadow (`0 10px 34px rgb(0 0 0 / .5)`) to lift it off bright nebulas. Depth belongs to
the view.

## Shapes

Gently rounded enamel plates: 14px on the sign, 10px on buttons, 9px on tiles and signposts, 8px on action buttons.

**The One Keyline Rule.** A sign or header button has exactly one 1.5px ink line, set in 7px (sign) or 4px (button) from the
edge and following its corners.

## Components

### Signs
Solid enamel, keyline, a name, a hook, a short story, then what to do next. They unroll downward once (0.42s) when the text
changes, and fold to just the name. On phones the way on stays pinned to the bottom.

### Buttons
- **Header button:** enamel in `--here` with a keyline. Hover thickens the line to 3px.
- **Go:** solid ink with white type, one per sign. Hover lifts to #33333b. During the guided flight it fills up in the
  9 seconds before moving on.
- **Quiet:** an underlined link next to Go.
- **Nearer / Farther:** two outlined halves with an arrow. Hover turns them solid ink.
- All press down 1px. Focus is a 3px ring, white on space and ink on enamel.

### Signposts
Small enamel plaques on a 15px post, with a 44px photo and a name, standing at the real position of a place. "You are here"
and stars have no photo.

### The trail
The whole spectrum, cut by 2px ink lines into eight labeled stretches. A white marker and an enamel tag show how far out
you are. It is also the slider: click a stretch or drag the marker.

### Filters and search
Outlined chips on space; the chosen one is solid white. The search field has a 2px white border. Results are rows with a
52px picture or a drawn constellation, and the first is what Enter opens.

### Tiles
A square photo with 9px corners, a name, and the hook. Hover underlines the name.

## Do's and Don'ts

### Do:
- **Do** pick a sign's color from the distance with `color(mpc)`, never by eye.
- **Do** keep one ink Go button per sign.
- **Do** credit every photo on its own sign in small type (0.8125rem).
- **Do** write for someone who has never heard the word redshift.
- **Do** let the camera make room for the sign instead of shrinking the subject under it.

### Don't:
- **Don't** put panels, toggles or readouts over the view.
- **Don't** use blur, glass, glow or gradients on anything that is not data.
- **Don't** put small labels above headings, or stripes on the side of cards.
- **Don't** use emoji or text characters as icons; draw them as 2px strokes.
- **Don't** show an artist's impression or a made-up dot. If there is no picture, say so.
