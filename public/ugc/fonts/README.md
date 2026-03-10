Drop your **Clash Display** font file(s) in this folder so the UGC renderer can embed it in the generated PNGs.

Supported filenames (any one is enough):
- `ClashDisplay-Semibold.ttf` (preferred)
- `ClashDisplay-Bold.ttf`
- `ClashDisplay-Medium.ttf`
- `ClashDisplay-Regular.ttf`

After adding a font file, the endpoint will respond with:
- `X-UGC-Font: clash-display`

Without a font file it falls back to system fonts and responds with:
- `X-UGC-Font: fallback`

