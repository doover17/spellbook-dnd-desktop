# Fonts

Spectral and Spectral SC, vendored as woff2 so the app keeps working over
`file://` with no network. Licensed under the SIL Open Font License 1.1.

Files referenced by `index.html` and `spell-card-v2.html`:

- `spectral-300.woff2`
- `spectral-400.woff2`
- `spectral-400i.woff2`
- `spectral-700.woff2`
- `spectral-700i.woff2`
- `spectral-sc-600.woff2`
- `spectral-sc-700.woff2`

Only **SC 600 and 700** exist — do not use Spectral SC where a regular weight
is needed. Spectral SC provides real small caps, so never pair it with
`text-transform:uppercase`.
