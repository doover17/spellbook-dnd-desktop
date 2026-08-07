# Borders and ornaments

Hand-drawn ornamental SVGs in two colorways: steel-blue "arcane" for dark
cards, and maroon/brass "ember" matching the app's parchment palette.

Files referenced by `index.html` and `spell-card-v2.html`:

- `frame-arcane.svg`, `frame-ember.svg` — 9-slice images for CSS
  `border-image` with slice `100`. Corners hold the filigree and stay crisp;
  edges stretch to any card size.
- `crest-top.svg`, `crest-top-ember.svg` — raised top crest, drop-in `<img>`.
- `divider.svg`, `divider-ember.svg` — section divider, drop-in `<img>`.

Every single-hue ornament is baked twice, once per colorway. That is not
redundancy: CSS masks are CORS-blocked over `file://`, so recoloring a single
file at runtime does not work locally.

Note: `isolation:isolate` plus a `z-index:-1` background pseudo-element traps
the background above the `border-image` and hides the frame. Paint the
background on the element itself, under the border-image.
