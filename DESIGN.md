---
name: Lightcone
description: A visitor center for the universe, with enamel trail signs whose color is distance.
colors:
  home-blue: "#67bdfd"
  neighbor-blue: "#4cd0f7"
  milky-way-cyan: "#3ce2db"
  andromeda-green: "#55eaa4"
  virgo-lime: "#c0ea47"
  web-yellow: "#ffcd11"
  deep-orange: "#ff7834"
  first-light-red: "#ee3836"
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
  section:
    fontFamily: "Besley, Georgia, serif"
    fontSize: "1.75rem"
    fontWeight: 750
    lineHeight: 1.1
    letterSpacing: "-0.015em"
  row:
    fontFamily: "Besley, Georgia, serif"
    fontSize: "1.0625rem"
    fontWeight: 700
    lineHeight: 1.2
  note:
    fontFamily: "Libre Franklin, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.25
  small:
    fontFamily: "Libre Franklin, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sign: "14px"
  button: "10px"
  tile: "9px"
  action: "8px"
  plate: "12px"
  inner: "7px"
  photo: "6px"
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
OKLCH (`HUES` in `app/src/cosmos.js`). Ink on any of it has a contrast of at least 4.6.

### Primary
- **Home Blue** (#67bdfd) to **First Light Red** (#ee3836): the enamel of a sign, signpost, button or atlas band, chosen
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
- **Title** (700, 1.125rem, 1.15): names on tiles and search results, slightly smaller in the rows on a sign (1.0625rem) and
  on signposts (0.9375rem).
- **Hook** (650, 1.125rem, 1.35): the one line that makes you want to read on.
- **Body** (400, 1rem, 1.5): the story, about 45 characters wide on a sign, never over 72 in the atlas.
- **Label** (650, 0.9375rem): buttons, filters, the distance marker.
- **Section** (750, 1.75rem, 1.1): headings in the atlas. The name of a band grows to 2.625rem on wide screens.
- **Note** (400, 0.875rem) and **Small** (400, 0.8125rem): hooks in rows, credits, and distances on signposts (0.75rem there).

### Named Rules
**The Names Rule.** Besley is for names of places and headings. Never set sentences, numbers or buttons in it.

## Layout

The view is full-bleed and never scrolls. Four things float on it: the name at top left, two buttons at top right, the
sign at lower left (404px wide), the trail along the whole bottom edge (46px high, 40px on phones). The outer margin is
clamp(12px, 1.7vw, 24px).

The atlas is one scrolling page of full-width bands, one per stretch of the trail, each in the color of its stop. Tiles are at
least 168px wide with 18px between them. One big picture takes the space of four tiles, and every row is filled. With a
filter on, the bands give way to a single grid in which every tile is a small plate in its own color.

Below 760px the sign spans the width and is at most 47% of the height, and the atlas has two columns. On a phone held either
way, the last row of the sign (what to do next) stays in reach, and the atlas keeps only its name and the way back fixed at
the top. Pictures go wherever there is more free room, beside the sign or above it. Below 980px the trail drops its
labels, and the marker alone says where you are.

## Elevation & Depth

Flat. The sign alone has a soft shadow (`0 10px 34px rgb(0 0 0 / .5)`) to lift it off bright nebulas. Depth belongs to
the view.

## Shapes

Gently rounded enamel plates: 14px on the sign, 12px on filtered tiles, 10px on buttons, 9px on tiles and signposts, 8px on
action buttons. What sits inside a plate is rounded less, 6 to 7px, so that the corners run parallel.

**The One Keyline Rule.** A sign or header button has exactly one 1.5px ink line, set in 7px (sign) or 4px (button) from the
edge and following its corners.

## Components

### Signs
Solid enamel, keyline, a name, a hook, a short story, then what to do next. A stop on the trail offers up to three places as rows
(54px photo, 44px on phones, name, hook), so that you know why you would go. Only rows that fit whole are shown. Signs unroll downward once (0.42s) when the text changes, and
fold to a plate just big enough for the name, which gives the picture the whole view. On phones the way on stays pinned to the bottom, under an
ink line where the text scrolls beneath it.

### Buttons
- **Header button:** enamel in `--here` with a keyline. Hover thickens the line to 3px.
- **Go:** solid ink with white type, one per sign. Hover lifts to #33333b. During the guided flight it fills up in the
  9 seconds before moving on.
- **Quiet:** an underlined link next to Go.
- **Nearer / Farther:** the two arms of a signpost, solid ink and cut to a point, with the name of whatever comes next.
- On black, as in the search results, a Go button is white with ink type.
- All press down 1px. Focus is a 3px ring, white on space and ink on enamel.

### Signposts
Small enamel plaques on a 15px post, with a 44px photo, a name and the distance from home, standing at the real position of a
place and cut to the width of their words. Stars have no photo, "You are here" has only its words, and phones drop the
distance. In flight only "You are here" stays up.

### The trail
The whole spectrum, cut by 2px ink lines into eight stretches. A stretch, its stop and its band in the atlas share one name and one boundary
(`reach` in `app/src/stops.js`). A
white marker carries an enamel tag with the name of the stretch and the distance from home. It is also the slider: click a
stretch or drag the marker.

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
- **Don't** show a made-up dot, or an artist's impression that doesn't say so on its sign. There is one, the Milky Way from
  outside. If there is no picture, say so.
