# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A D&D 5e spellbook tracker for one player at the table, phone-first, now also
run as a macOS desktop app. Treat added complexity as a cost: this is a personal
tool, not a spell database.

**The app itself still has no dependencies, no build step, and no framework.**
`index.html`, `open5e.js`, and `assets/` are plain files that work when opened
straight from disk. `main.js` and `package.json` are an Electron *shell* around
them — the only thing in the repo with a toolchain. Keep that line intact: app
logic must never `require()` anything or assume Electron is present, because
opening `index.html` in a browser has to keep working.

There is still no lint or test command, and no CI. Do not add one without asking.

## Commands

**Run it in a browser:** open `index.html` (`open index.html`, or a `file://`
path). Any static host also works; the app sits at the repo root so GitHub Pages
serves it as the site index.

**Run it as a desktop app:** `npm install` once, then `npm start`.

**The app icon** is drawn in `assets/icon.svg` and rasterized by hand to
`build/icon.png` (committed). Editing the SVG does nothing until you re-run the
Chromium command in `assets/README.md` — there is no build step wired to it.

**Package it:** `npm run dist` builds an unsigned `.app` + dmg into `dist/`
(arm64). Unsigned means Gatekeeper blocks the first launch — right-click → Open.

The Electron window loads the page with `loadFile`, deliberately keeping it on
`file://` rather than a localhost server or custom protocol. Two reasons, both
load-bearing: asset paths are document-relative and keep resolving unchanged,
and `fetch` from `file://` sends `Origin: null`, which the Open5e API accepts.
A custom scheme would be an opaque origin and would break the spell lookup.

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

Use `--window-size=820,1000` to check the desktop-window layout, and make the
height exceed the full document (~1500) when you need to see the page bottom —
the screenshot captures from the layout top, so scrolling the page does not move
what gets captured.

A macOS Electron app cannot be launched or packaged from a Linux container, so
`npm start` and `npm run dist` are the user's to run. Headless Chromium over
`file://` is a faithful proxy for everything except the window chrome, menu, and
lifecycle, which can only be reviewed by reading `main.js`.

**Test interactive state** (expanded rows, roll readout, editor sheet) by writing
a temp probe that drives the UI on load, then deleting it:

- The probe **must** live inside the repo (`/home/user/spellbook-dnd-desktop/.test-*.html`)
  because asset paths are relative.
- Clone `index.html`, inject a `<script>` before `</body>` that clicks the
  elements you need, and for logic assertions append a `<pre>` of PASS/FAIL lines
  and screenshot that instead of eyeballing pixels.
- `rm` the probe when done; `.gitignore` covers `.test-*.html` as a backstop.

**Check contrast** when touching colors — WCAG AA (4.5:1) is enforced throughout.
The recorded ratios live in `spell-card-v2.html` only, in comments beside each
token; `index.html`'s `:root` block is bare values with no ratios, so there is
nothing to read off and you must compute. Use a short Python relative-luminance
script rather than guessing, and add the ratio as a comment if you touch a
`spell-card-v2.html` token.

## Architecture

### Entry points, different jobs

| File | Role |
|---|---|
| `index.html` | The actual app. Self-contained: markup, CSS, and all logic in one file. |
| `main.js` | Electron shell — window, menu, macOS lifecycle. Holds no app logic and knows nothing about spells. |
| `spell-card-v2.html` | Current spell-sheet template — reading layout. Where new template work goes. Not bundled into the app. |

`open5e.js` is the only external script `index.html` loads.

### Two spell schemas, deliberately not unified

- **App records** (`index.html`, `open5e.js`) are flat display strings:
  `{id,name,level,school,time,range,dur,comp,dmg,save,atk,conc,desc,up,source,open5eKey}`
  — `open5eKey` is written on save (`index.html:727`) and read back into the
  editor, so it counts as part of the shape even though nothing renders it.
  Persisted to `localStorage` under `spellbook.v1` as one JSON blob, alongside
  the character fields `{name,mod,atk,dc,slotMax[10],slotUsed[10],conc}`.

  **localStorage is scoped to origin**, so the browser copy and the Electron
  copy are separate spellbooks — the desktop app does not inherit browser data,
  by nature, not by bug. The Export/Import buttons are the bridge, and the only
  backup path: `save()` swallows every error including a full quota. `load()`
  still trusts whatever parses, but `validState()` gates the import path so a
  malformed file cannot overwrite a good spellbook.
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
- **Key hover styles to `@media(hover:hover)`, never to a width breakpoint.**
  The app is still used on a phone, where `:hover` sticks after a tap and leaves
  rows looking permanently pressed. Width says nothing about whether there is a
  pointer. Layout changes that really are about width (the editor becoming a
  centred modal rather than a bottom sheet) belong in `@media(min-width:700px)`
  as before.
- **`index.html` and `spell-card-v2.html` each define their own
  `ordinalLevel()`.** That duplication is fine — they serve different record
  shapes. Do not "fix" it by sharing one, which would mean adding a module the
  app does not otherwise need.
- Everything must keep working over `file://` with no network — no CDN links, no
  remote fonts, no fetch on load.
