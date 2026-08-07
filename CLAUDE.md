# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A D&D 5e spellbook tracker for one player at the table on a phone. Three source
files, no dependencies, no build step, no framework. Treat added complexity as a
cost: this is a personal tool, not a spell database.

## Commands

There is no build, install, lint, or test command — and no package.json, CI, or
test framework. Do not add one without asking.

**Run it:** open `index.html` in a browser (`open index.html`, or a `file://`
path). Any static host also works; the app sits at the repo root so GitHub Pages
serves it as the site index.

**Verify a change** — headless Chromium screenshots are the only test harness:

```bash
/opt/pw-browsers/chromium_headless_shell-1194/chrome-linux/headless_shell \
  --headless --disable-gpu --no-sandbox --hide-scrollbars \
  --screenshot=out.png --window-size=390,1400 \
  file:///home/user/spellbook-dnd-desktop/index.html
```

(That binary path is this environment's preinstalled Chromium; elsewhere use any
Chromium.) Read the PNG back to check the result — do not claim a visual change
works without looking at it. `2>&1 | grep -i uncaught` catches JS errors.

**Test interactive state** (expanded rows, roll readout, editor sheet) by writing
a temp probe that drives the UI on load, then deleting it:

- The probe **must** live inside the repo (`/home/user/spellbook-dnd-desktop/.test-*.html`)
  because asset paths are relative.
- Clone `index.html`, inject a `<script>` before `</body>` that clicks the
  elements you need, and for logic assertions append a `<pre>` of PASS/FAIL lines
  and screenshot that instead of eyeballing pixels.
- `rm` the probe when done; never commit it.

**Check contrast** when touching colors — WCAG AA (4.5:1) is enforced throughout,
and the ratios are recorded in comments beside each token. Compute with a short
Python relative-luminance script rather than guessing.

## Architecture

### Two HTML entry points, different jobs

| File | Role |
|---|---|
| `index.html` | The actual app. Self-contained: markup, CSS, and all logic in one file. |
| `spell-card-v2.html` | Current spell-sheet template — reading layout. Where new template work goes. |

`open5e.js` is the only external script `index.html` loads.

### Two spell schemas, deliberately not unified

- **App records** (`index.html`, `open5e.js`) are flat display strings:
  `{id,name,level,school,time,range,dur,comp,dmg,save,atk,conc,desc,up,source}`.
  Persisted to `localStorage` under `spellbook.v1`.
- **Template records** (`spell-card-v2.html`) are structured mechanics:
  `casting`, `range`, `components`, `duration`, `save`, `attack`, `effect`,
  plus `source.ruleset`, with a formatter per field.

This split is intentional. The structured schema is a reference design for a
future database-backed version; migrating the app to it was evaluated and
rejected (storage migration + editor rewrite + `open5e.js` remap, to query a
list that already fits on one screen). **Presentation changes must not alter the
stored record shape** — existing spellbooks have to keep loading.

### The template rendering pattern (`spell-card-v2.html`)

One `<template>` element cloned per spell, populated from a data array by
`renderSheet()`. Rules that matter:

- **Build DOM nodes with `textContent`, never `innerHTML`.** Keyword highlighting
  constructs `<mark>` elements around text nodes for this reason.
- **Nothing derived is stored.** Level ordinals, the school line, component
  letters, and the upcast heading are computed at render time so records can't
  drift from their own display text.
- **Themes are data-driven.** `renderSheet()` sets `dataset.theme` and knows no
  theme names; every color lives in a `.sheet[data-theme="…"]` block. Adding a
  theme = one CSS block + one `THEMES` entry, no renderer change.
- **Unknown themes throw** rather than falling back, so corrupt records surface
  instead of rendering plausibly in the wrong colorway.
- **No character state in a spell record.** `addSpellcastingModifier` renders
  `+ mod`; resolving it against a character is a separate layer that does not
  exist yet.

### Ornaments and fonts (`assets/`)

Ornaments live in `assets/borders/`, webfonts in `assets/fonts/`; each has its own
`README.md` recording provenance and licence.

- `borders/frame-*.svg` are **9-slice images for CSS `border-image` with slice `100`** —
  corners hold the filigree and stay crisp, edges stretch to any size.
- Every single-hue ornament is baked **twice**, once per colorway
  (`divider.svg` / `divider-ember.svg`). This is not redundancy: CSS masks are
  CORS-blocked over `file://`, so recoloring one file at runtime does not work
  locally.
- Spectral / Spectral SC are vendored as woff2 (SIL OFL). Only **SC 600 and 700**
  exist — do not use Spectral SC where regular weight is needed.

### Open5e client (`open5e.js`)

UMD module targeting the **v2** API. Caches by URL for the page's life, dedupes
concurrent identical requests, retries 429/5xx with backoff honoring
`Retry-After`, and accepts an `AbortSignal`. Query params are validated against
`FILTERS` and unknown keys throw, because DRF silently ignores them — a typo'd
filter would otherwise look like it worked. `toSpellbook()` maps an API spell to
the app's flat record shape.

**Attribution is a licensing requirement, not a nicety.** Open5e content is
licensed per document; every spell carries `source`, and the UI must display it.
Do not strip it.

## Conventions and known traps

- **`isolation:isolate` and a `z-index:-1` background pseudo-element are
  incompatible.** Making a card its own stacking context traps the background
  *above* the element's `border-image`, hiding the frame entirely. Paint the
  background on the element itself, under the border-image.
- **Spectral SC provides real small caps** — never combine it with
  `text-transform:uppercase`, which yields all-caps in a small-caps face.
- **Ordinals:** use the existing `ordinalLevel()` helper in `index.html`
  (`0 → "Cantrip"`, else `["st","nd","rd"][l-1]||"th"`). Do not couple the app's
  renderer to `Open5e.levelLabel()` — that serves API results before they become
  records.
- **Sparse records are normal.** Homebrew spells routinely lack school, damage,
  or save; blank fields must drop out of the detail view rather than printing
  empty rows.
- Everything must keep working over `file://` with no network — no CDN links, no
  remote fonts, no fetch on load.
