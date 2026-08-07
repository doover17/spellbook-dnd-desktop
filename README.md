# spellbook-dnd

A spellbook tracker for D&D 5e casters. Open `index.html` in a browser — no
build step, no dependencies, no server. The app is two files: `index.html`
(markup, styles, and logic) and `open5e.js` (the Open5e API client); `main.js`
is an optional Electron shell that runs the same app in a desktop window. Your
data is saved in the browser's `localStorage` under the key `spellbook.v1`.

It's built for use at the table on a phone: big tap targets, a parchment
palette, and a roll readout pinned to the bottom of the screen. It also runs as
a macOS desktop app — see below.

## Run it as a desktop app

```bash
npm install     # once
npm start       # opens the spellbook in its own window
```

To build a double-clickable app:

```bash
npm run dist    # writes an .app and a .dmg to dist/ (Apple silicon)
```

The build is unsigned, so macOS will refuse the first launch — right-click the
app and choose **Open** once, and it will start normally from then on.

Electron is only a window around the same `index.html`; the app itself stays
dependency-free and opening the file in a browser keeps working exactly as
before. One thing to know: browser storage and app storage are separate, so a
spellbook built in the browser will not appear in the desktop app. Use the
**Export** and **Import** buttons at the bottom of the page to move it across
(and to keep a backup — that JSON file is the only copy outside the browser).

## Using it

Open the file locally (double-click, or `open index.html`), or serve the repo
with any static host — the file sits at the repo root so GitHub Pages will
serve it as the site index if you enable it. Keep `open5e.js` and the
`assets/` folder next to it — `index.html` loads the script as a plain
`<script>` and pulls its fonts and ornaments from `assets/`, all of which
works over `file://` too, with no network.

### Character stats

The maroon header holds four editable fields: character name, spellcasting
modifier, spell attack bonus, and save DC. Tap any of them and type; changes
save immediately and flow through to the spell rows.

### Spell slots

Each level gets a row of boxes. Tap a box to spend slots up to that point;
tap a spent box to give the slots back. The `−` / `+` buttons change how many
slots that level has, so you can match your character sheet as you level up.
Levels 5–9 stay hidden until you give them slots. **Long rest** clears every
spent box and drops concentration.

### Concentration

Casting a concentration spell (or pressing **Start concentration** on a
cantrip) shows a banner naming what you're concentrating on. **Drop** clears
it, as does a long rest. Casting a second concentration spell replaces the
first — the app tracks one at a time, same as the rules.

### Spells

Spells are grouped by level, cantrips first. Tap a spell to expand it. The
detail opens as a reading sheet: a run-in list of level, casting time,
range/area, components, duration, school, attack or save, and damage, then an
ornamental divider, the description, and the upcast note as a bold-italic
run-in. Fields you left blank are skipped rather than printed empty, so a
half-filled homebrew spell still reads cleanly.

The chips on each row are the fast path:

- An **attack chip** (your spell attack bonus) rolls d20 + bonus. Natural 20s
  and natural 1s are called out and colored in the readout.
- A **save chip** (e.g. `INT 17`) is a reminder, not a button — it shows the
  ability and your DC.
- A **damage chip** (e.g. `2d10`) rolls that formula and shows every die.

Expanding a spell adds **Cast**, which spends a slot of the spell's level and
starts concentration if it needs it, plus **Crit damage** for attack spells,
which doubles the dice. Damage formulas are parsed as `NdM` with an optional
flat modifier, like `8d6` or `4d8+5`.

### Adding and editing

**+ Add spell** opens the editor; **Edit** inside an expanded spell reopens it
for that spell, with a **Delete** button. Leave the damage field blank for
utility spells. Fill in Save only when the target rolls a save — leave it
blank for attack-roll spells and set *Attack roll?* to Yes instead.

### Importing from Open5e

The editor opens with a **Look up on Open5e** box. Type a spell name, press
Search, and pick a result — every field below it is filled in from the API
(level, school, casting time, range, duration, components, damage dice, save
ability, attack roll, concentration, description, upcast text). Nothing is
saved until you press **Save spell**, so you can adjust anything first, and
the source document is recorded and shown at the bottom of the expanded spell.

Lookups need network access. Everything else in the app works offline.

### Backing up and moving between machines

**Export** at the bottom of the page downloads your whole spellbook — character
stats, slots, and spells — as a dated `.json` file. **Import** reads one back,
after asking for confirmation, and replaces everything currently in the app.

Worth doing occasionally. Browser storage can be cleared by a privacy setting,
a profile reset, or a "clear site data" click, and there is no other copy. An
import that isn't a valid spellbook file is rejected without touching your
current data.

## The Open5e client (`open5e.js`)

`open5e.js` is standalone — no dependencies, loads as a plain script
(`window.Open5e`) or via `require()` in Node 18+. It follows the conventions
the API itself implements:

| | |
|---|---|
| Base URL | `https://api.open5e.com` |
| Version | a version prefix is required; v1 is in maintenance, so this targets `/v2/` |
| Endpoints | `GET /v2/spells/`, `GET /v2/spells/{key}/` |
| Pagination | page-number, 50 per page, `page` + `limit` |
| Filtering | exact field lookups declared by the server's `SpellFilterSet` |
| Search | `search=` (full text), plus `name__icontains=` for name-first lookup |
| Ordering | `ordering=name`, `-name` to reverse |
| Auth | none — the API is open, so no key is sent |

```js
await Open5e.searchSpells('fireball');            // name match, falls back to full text
await Open5e.getSpell('srd-2024_fireball');       // one spell by key
await Open5e.listSpells({ level__lte: 3, classes__key: 'wizard', ordering: 'name' });
await Open5e.listAllSpells({ school__key: 'evocation' }); // follows `next`, capped at 10 pages
Open5e.toSpellbook(spell);                        // API shape -> this app's spell shape
Open5e.attribution(spell);                        // "SRD 5.2 (Wizards of the Coast)"
```

Because Open5e publishes no rate limit, the client is deliberately quiet: it
caches by URL for the life of the page, collapses concurrent duplicate
requests into one, retries 429/5xx with backoff (honoring `Retry-After`), and
accepts an `AbortSignal` so typing a new query cancels the last one. Query
parameters are validated against the server's filter set, so a misspelled
filter raises an error instead of silently returning unfiltered results.

Open5e content is licensed per source document. Every spell carries a
`document`, and the app stores and displays it — please keep that attribution
if you fork this.

## Starting data

A fresh browser starts with a level-7-ish wizard: five cantrips (Fire Bolt,
Mage Hand, Mind Sliver, Minor Illusion, Mold Earth) and a 4/3/3/1 slot spread.
Edit or delete all of it — it's just a starting point. To reset back to it,
clear the `spellbook.v1` key in your browser's storage.

Spell text is paraphrased for reference at the table and is not a substitute
for the rulebooks.

## SVG borders & spell card template

`assets/borders/` holds hand-drawn ornamental SVG borders in two colorways:
steel-blue "arcane" for dark cards and maroon/brass "ember" matching the
app's parchment palette. `frame-arcane.svg` / `frame-ember.svg` are 9-slice
frames meant for CSS `border-image` (slice `100`), so the corner filigree
stays crisp while the edges stretch to any card size. The rest are drop-in
`<img>` ornaments: a raised top crest, a section divider, and an ornate oval
seal that overlaps the bottom border (put your spell level on top of it).

There are two spell-details templates, both standalone and both working
over `file://`:

- `spell-card.html` — a centered display card. Big hero stat in a rounded
  well, 2×2 stat grid, short description. Good for a single spell on
  screen or a printed card. **Frozen design reference:** it keeps the
  earlier architecture on purpose (display strings stored beside the values
  they're derived from, the theme name in the renderer, the oval level seal)
  and is deliberately not kept at parity with v2 — don't back-port to it.
- `spell-card-v2.html` — a reading sheet. Flush-left `Label: value` stack,
  full description with rules keywords picked out in the accent color, an
  "Using a Higher-Level Spell Slot" run, then spell tags and class
  availability. Closer to how a spell entry is actually read at the table,
  and the better fit for long spells.

Both share the same architecture: one `<template>` element plus a
structured spell-data array (vanilla JS, no dependencies), with themes
differing only by CSS custom-property tokens. Numbers that depend on a
character aren't baked in — `addMod` renders `1d8 + mod` for whatever
later binds a character to the sheet.
