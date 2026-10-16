# Synthetic browser fixtures

`mcp-fixture.ttf` and its WOFF1 copy, `mcp-fixture.woff`, are an original minimal font containing a rectangular A, a
space and a missing-glyph box. It is test data, not a production typeface.
Regenerate it with `scripts/generate-font-fixture.py` and optional Python
`fontTools` 4.60.1. The runtime does not require Python or fontTools.

`mcp-video.mp4` is a one-second, silent blue frame, generated with FFmpeg:

```sh
ffmpeg -f lavfi -i color=c=blue:s=64x64:r=2 -t 1 -c:v libx264 -pix_fmt yuv420p -an -movflags +faststart -y test/fixtures/mcp-video.mp4
```

Neither fixture uses assets from a site or customer project.
