//! High-speed optical renderer for snowflake growth videos.
//! Streams raw RGB24 frames to stdout so `videos/render.py` (or `ffmpeg` directly)
//! can encode X-ready H.264 MP4s or preview PNGs with zero intermediate disk I/O.

mod optics;
mod render3d;
mod scenes;

use std::io::{self, BufWriter, Write};
use std::process;
use std::time::Instant;

use optics::Palette;
use scenes::RenderCfg;

fn usage() -> ! {
    eprintln!(
        "Usage: snowflake-videos --scene <name> [options]

Scenes:
  phase        Phase-field PDE (variants: dendrite, fern, faceted, stellar)
  reiter       Reiter automaton (variants: bloom, classic, fern, plate, stellar)
  snowfake3d   Gravner-Griffeath 3D raytraced (variants: drum, fern, star, butterfly, plate, sprouts)
  kelly3d      Kelly-Boyer 3D Nakaya (variants: capped, plate, hollow, needle)
  front        Front-tracking + exact Laplace vapor (variants: star, sharp, bloom)
  mosaic       3x3 synchronized Reiter habit atlas
  dla          Diffusion-limited aggregation (variants: coral, frost, dense)

Options:
  --variant <name>       Scene variant (default per scene)
  --palette <name>       libbrecht | frost | amber | eclipse | prism (default: libbrecht)
  --width <px>           Frame width (default: 1080)
  --height <px>          Frame height (default: 1080)
  --fps <n>              Frames per second (default: 60)
  --duration <sec>       Video length in seconds (default: 10)
  --preview-at <0..1>    Emit only one frame at normalized timeline position"
    );
    process::exit(2);
}

fn main() {
    let mut args = std::env::args().skip(1);
    let mut scene = String::from("phase");
    let mut variant = String::new();
    let mut palette_name = String::from("libbrecht");
    let mut width = 1080usize;
    let mut height = 1080usize;
    let mut fps = 60u32;
    let mut duration = 10.0f32;
    let mut preview_at: Option<f32> = None;

    while let Some(arg) = args.next() {
        let mut next = || {
            args.next().unwrap_or_else(|| {
                eprintln!("missing value after {arg}");
                usage();
            })
        };
        match arg.as_str() {
            "--scene" => scene = next(),
            "--variant" => variant = next(),
            "--palette" => palette_name = next(),
            "--width" => width = next().parse().unwrap_or_else(|_| usage()),
            "--height" => height = next().parse().unwrap_or_else(|_| usage()),
            "--fps" => fps = next().parse().unwrap_or_else(|_| usage()),
            "--duration" => duration = next().parse().unwrap_or_else(|_| usage()),
            "--preview-at" => preview_at = Some(next().parse().unwrap_or_else(|_| usage())),
            "-h" | "--help" => usage(),
            other => {
                eprintln!("unknown option: {other}");
                usage();
            }
        }
    }

    let palette = match Palette::by_name(&palette_name) {
        Ok(p) => p,
        Err(e) => {
            eprintln!("error: {e}");
            process::exit(1);
        }
    };

    let cfg = RenderCfg {
        width,
        height,
        fps,
        duration,
        palette,
        variant,
        preview_at,
    };

    let stdout = io::stdout();
    let mut out = BufWriter::with_capacity(width * height * 3, stdout.lock());
    let started = Instant::now();
    let mut emitted = 0u32;

    let mut emit = |idx: u32, total: u32, rgb24: &[u8]| -> Result<(), String> {
        out.write_all(rgb24).map_err(|e| format!("stdout write failed: {e}"))?;
        emitted += 1;
        if emitted == 1 || emitted % 30 == 0 || idx + 1 == total {
            let secs = started.elapsed().as_secs_f32();
            let rate = emitted as f32 / secs.max(1e-3);
            eprint!("\r[{scene}] frame {}/{total} ({rate:.1} fps, {secs:.1}s)   ", idx + 1);
            let _ = io::stderr().flush();
        }
        Ok(())
    };

    let result = match scene.as_str() {
        "phase" => scenes::run_phase(&cfg, &mut emit),
        "reiter" => scenes::run_reiter(&cfg, &mut emit),
        "snowfake3d" => scenes::run_snowfake3d(&cfg, &mut emit),
        "kelly3d" => scenes::run_kelly3d(&cfg, &mut emit),
        "front" => scenes::run_front(&cfg, &mut emit),
        "mosaic" => scenes::run_mosaic(&cfg, &mut emit),
        "dla" => scenes::run_dla(&cfg, &mut emit),
        other => Err(format!(
            "unknown scene '{other}' (expected: phase, reiter, snowfake3d, kelly3d, front, mosaic, dla)"
        )),
    };

    let _ = out.flush();
    eprintln!();
    if let Err(e) = result {
        eprintln!("error: {e}");
        process::exit(1);
    }
}
