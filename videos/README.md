# Snowflake growth videos

Scripts and a native Rust renderer (`snowflake-videos`) that link directly against the physics crates in this repository and pipe HDR dark-field frames into `ffmpeg` (`1080×1080`, `60 fps`, `H.264 High`, `yuv420p`, `+faststart`) ready to upload to X.

Requires Rust (`cargo`) and `ffmpeg`. No Python packages beyond the standard library.

## Quick start

```bash
# Single X-ready 1080x1080 60fps MP4 (written to videos/out/)
python3 videos/render.py phase

# Instant PNG still preview at peak growth (t = 0.84)
python3 videos/render.py phase --preview

# Render the curated 4-video X showcase pack
bash videos/all.sh
```

## Scenes

| Scene | Model crate | Variants (`--variant`) | What it shows |
|---|---|---|---|
| `phase` | `phase-field` | `dendrite` (default), `fern`, `faceted`, `stellar` | Continuous diffuse-interface PDE crystal with visible vapor depletion halo and growth-terrace ribs. |
| `reiter` | `simple-automaton` | `bloom` (default), `classic`, `fern`, `plate`, `stellar` | `bloom` shifts cloud humidity mid-flight (star → broad plates → fern branches → jeweled tips). |
| `snowfake3d` | `gravner-griffeath` | `drum` (default), `fern`, `star`, `butterfly`, `plate`, `sprouts` | Exact 3D hexagonal-prism raytraced crystal orbiting while growing with backlit translucency and 3D AO. |
| `kelly3d` | `kelly-boyer` + `cylinder` | `capped` (default), `plate`, `hollow`, `needle` | Physical 3D Nakaya crystal driven by Libbrecht’s measured barriers; `capped` jumps from `−5 °C` to `−15 °C`. |
| `front` | `front-tracking` | `star` (default), `sharp`, `bloom` | Exact 12-fold tracked crystal with sculpted historical growth rings and live Laplace supersaturation contours. |
| `mosaic` | `simple-automaton` | — | Synchronized 3×3 habit atlas across nine Reiter `(β, γ)` regimes growing in lockstep. |
| `dla` | `dla` | `coral` (default), `frost`, `dense` | Stochastic fractal frost coral with luminous arrival flashes along active tips. |

## Palettes (`--palette`)

- `libbrecht` (default) — deep sapphire darkfield, ice-white specular ridges, subtle rose-violet oblique backlight.
- `frost` — quiet platinum-silver monochrome darkfield.
- `amber` — dual-LED azure key with warm champagne-gold oblique rim and active tips.
- `eclipse` — velvety obsidian with burnished ivory-gold ice.
- `prism` — subtle teal-to-violet polarized sheen.

## Formats & options

```bash
# 16:9 widescreen, 9:16 vertical, or 720x720 quick draft
python3 videos/render.py snowfake3d --variant fern --palette libbrecht --format wide
python3 videos/render.py reiter --variant bloom --palette amber --format vertical --duration 12

# Optional subtle corner stamp (off by default for borderless visuals)
python3 videos/render.py phase --caption "phase-field PDE · ε = 0.20, u∞ = 0.80"
```
