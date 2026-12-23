#!/usr/bin/env python3
"""Render dark-field snowflake growth videos (or PNG stills) for X.

Examples:
    python3 videos/render.py phase
    python3 videos/render.py snowfake3d --variant drum --palette amber
    python3 videos/render.py reiter --variant bloom --palette frost
    python3 videos/render.py mosaic --palette prism
    python3 videos/render.py front --variant star --palette eclipse
    python3 videos/render.py kelly3d --variant capped --palette libbrecht
    python3 videos/render.py phase --preview
"""
import argparse
import shutil
import subprocess
import sys
from pathlib import Path

VIDEOS = Path(__file__).resolve().parent
REPO = VIDEOS.parent
OUT = VIDEOS / "out"

FORMATS = {
    "square": (1080, 1080),    # Best for X timeline (max vertical height without crop)
    "wide": (1920, 1080),      # 16:9 widescreen
    "vertical": (1080, 1920),  # 9:16 portrait / Reels / Shorts
    "hd": (720, 720),          # Fast draft square
}

SCENES = ("phase", "reiter", "snowfake3d", "kelly3d", "front", "mosaic", "dla")
PALETTES = ("libbrecht", "frost", "amber", "eclipse", "prism")


def build_renderer() -> Path:
    subprocess.run(
        ["cargo", "build", "--release", "-p", "snowflake-videos"],
        cwd=REPO,
        check=True,
    )
    binary = REPO / "target" / "release" / "snowflake-videos"
    if not binary.exists():
        raise SystemExit(f"expected binary at {binary}")
    return binary


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("scene", choices=SCENES, help="simulation scene to render")
    p.add_argument("--variant", default="", help="scene preset variant (see videos/README.md)")
    p.add_argument("--palette", default="libbrecht", choices=PALETTES, help="dark-field optical palette")
    p.add_argument("--format", default="square", choices=FORMATS, help="output aspect ratio preset")
    p.add_argument("--width", type=int, help="override frame width")
    p.add_argument("--height", type=int, help="override frame height")
    p.add_argument("--fps", type=int, default=60, help="frames per second (default: 60)")
    p.add_argument("--duration", type=float, default=10.0, help="video length in seconds (default: 10)")
    p.add_argument("--crf", type=int, default=16, help="x264 quality (lower = sharper, default: 16)")
    p.add_argument("--caption", default="", help="optional subtle corner caption via ffmpeg drawtext")
    p.add_argument("--preview", action="store_true", help="render a single PNG still instead of MP4")
    p.add_argument("--preview-at", type=float, default=0.84, help="timeline position [0..1] for --preview")
    p.add_argument("-o", "--out", type=Path, help="output file path")
    args = p.parse_args()

    if not shutil.which("ffmpeg"):
        raise SystemExit("ffmpeg not found in PATH")

    w, h = FORMATS[args.format]
    if args.width:
        w = args.width
    if args.height:
        h = args.height
    # libx264 yuv420p requires even dimensions
    w += w % 2
    h += h % 2

    binary = build_renderer()
    OUT.mkdir(parents=True, exist_ok=True)

    stem_parts = [args.scene]
    if args.variant:
        stem_parts.append(args.variant)
    stem_parts.append(args.palette)
    ext = "png" if args.preview else "mp4"
    out_path = args.out or (OUT / f"{'_'.join(stem_parts)}.{ext}")
    out_path.parent.mkdir(parents=True, exist_ok=True)

    render_cmd = [
        str(binary),
        "--scene", args.scene,
        "--palette", args.palette,
        "--width", str(w),
        "--height", str(h),
        "--fps", str(args.fps),
        "--duration", str(args.duration),
    ]
    if args.variant:
        render_cmd += ["--variant", args.variant]
    if args.preview:
        render_cmd += ["--preview-at", str(args.preview_at)]

    vf = []
    if args.caption:
        safe = args.caption.replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")
        vf.append(
            f"drawtext=text='{safe}':fontcolor=white@0.48:fontsize={max(16, h // 56)}:"
            f"x={max(20, w // 36)}:y=h-th-{max(20, h // 36)}"
        )

    ffmpeg_cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo",
        "-pix_fmt", "rgb24",
        "-s", f"{w}x{h}",
        "-r", str(args.fps),
        "-i", "pipe:0",
    ]
    if vf:
        ffmpeg_cmd += ["-vf", ",".join(vf)]

    if args.preview:
        ffmpeg_cmd += ["-frames:v", "1", str(out_path)]
    else:
        ffmpeg_cmd += [
            "-c:v", "libx264",
            "-preset", "slow",
            "-profile:v", "high",
            "-level", "4.2",
            "-pix_fmt", "yuv420p",
            "-crf", str(args.crf),
            "-movflags", "+faststart",
            str(out_path),
        ]

    renderer = subprocess.Popen(render_cmd, stdout=subprocess.PIPE)
    encoder = subprocess.Popen(ffmpeg_cmd, stdin=renderer.stdout)
    assert renderer.stdout is not None
    renderer.stdout.close()

    enc_rc = encoder.wait()
    ren_rc = renderer.wait()
    if ren_rc != 0 or enc_rc != 0:
        raise SystemExit(f"render failed (renderer={ren_rc}, ffmpeg={enc_rc})")

    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"wrote {out_path} ({w}x{h}, {size_mb:.2f} MB)", file=sys.stderr)


if __name__ == "__main__":
    main()
