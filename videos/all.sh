#!/usr/bin/env bash
# Render a curated 4-video pack of 1080x1080 60fps X-ready snowflake loops into videos/out/.
set -euo pipefail
cd "$(dirname "$0")/.."

python3 videos/render.py phase      --variant dendrite --palette libbrecht --duration 10
python3 videos/render.py snowfake3d --variant drum     --palette amber     --duration 11
python3 videos/render.py reiter     --variant bloom    --palette frost     --duration 10
python3 videos/render.py mosaic                        --palette prism     --duration 10
