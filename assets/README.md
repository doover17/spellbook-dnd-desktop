# Assets

- `borders/` — ornamental SVGs in two colorways. See `borders/README.md`.
- `fonts/` — vendored Spectral woff2. See `fonts/README.md`.
- `icon.svg` — app icon master artwork.

## The app icon

`icon.svg` is the source of truth. `build/icon.png` is generated from it and is
**committed**, because electron-builder reads it at package time and a macOS
build must not depend on regenerating it first.

There is no build step, so regenerate by hand after editing the SVG:

```bash
chromium --headless --disable-gpu --no-sandbox --hide-scrollbars \
  --default-background-color=00000000 \
  --screenshot=build/icon.png --window-size=1024,1024 \
  file://"$PWD"/assets/icon.svg
```

`--default-background-color=00000000` is not optional: macOS does not mask app
icons, so the squircle has to carry its own transparent corners. Without it the
PNG gets an opaque white background, which looks fine at full size and obviously
broken in the dock. electron-builder converts the PNG to `.icns` itself — do not
hand-roll an icns container.

The design is three elements — maroon border, brass ring, filled diamond —
and that restraint is deliberate. An earlier draft had a second inner rule and
four corner studs; both read as grit at 64px and destroyed the 16px rendering,
since concentric detail is precisely what downsampling collapses. If you add
anything, check it at 16 and 32px before keeping it: draw the PNG into a small
`<canvas>` at the target size, then blit that up with
`imageSmoothingEnabled = false`. Scaling the 1024 file down with CSS shows you a
crisp re-render, not the pixels macOS will actually produce.
