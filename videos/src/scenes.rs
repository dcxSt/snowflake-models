//! Curated snowflake growth video scenes built directly on this repository's Rust crates.
//!
//! Scenes:
//!   - `phase`      : Phase-field PDE dendrite / faceted star with visible depletion mist
//!   - `reiter`     : Reiter's automaton (weather-shifting jewel crystal or steady classic)
//!   - `snowfake3d` : 3D Gravner-Griffeath hexagonal prism crystal orbiting while growing
//!   - `kelly3d`    : 3D Kelly-Boyer physical Nakaya crystal with mid-flight temperature jump
//!   - `front`      : Boundary-integral tracked front + exact Laplace supersaturation contours
//!   - `mosaic`     : 3x3 synchronized Reiter habit atlas ("one equation, nine snowflakes")
//!   - `dla`        : Diffusion-limited aggregation frost coral with glowing active tips

use std::f32::consts::{PI, TAU};

use crate::optics::{add, mix, mul, shade_ice_2d, smoothstep, Frame, Palette, Rgb};
use crate::render3d::{render_volume_3d, Camera3D, Volume3D};

const SQRT3_2: f32 = 0.866_025_4;
const INV_SQRT3_2: f32 = 1.154_700_5;

/// Shared rendering configuration passed to every scene.
pub struct RenderCfg {
    pub width: usize,
    pub height: usize,
    pub fps: u32,
    pub duration: f32,
    pub palette: Palette,
    pub variant: String,
    pub preview_at: Option<f32>,
}

/// Callback invoked with each completed RGB24 frame.
pub type FrameSink<'a> = &'a mut dyn FnMut(u32, u32, &[u8]) -> Result<(), String>;

#[inline]
fn ease_out_cubic(t: f32) -> f32 {
    let u = 1.0 - t.clamp(0.0, 1.0);
    1.0 - u * u * u
}

#[inline]
fn ease_in_out(t: f32) -> f32 {
    let t = t.clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// Split video timeline [0, 1] into growth phase [0, 0.84] and graceful hold/shimmer [0.84, 1.0].
#[inline]
fn growth_curve(t: f32) -> f32 {
    let g = (t / 0.84).clamp(0.0, 1.0);
    // Gentle ease-out so growth feels energetic right from frame 1 and settles organically.
    0.72 * g + 0.28 * ease_out_cubic(g)
}

/// Convert world (x, y) to nearest axial hex cell (q, r).
#[inline]
fn xy_to_qr(x: f32, y: f32) -> (i32, i32) {
    let rf = y * INV_SQRT3_2;
    let qf = x - 0.5 * rf;
    let sf = -qf - rf;
    let mut rq = qf.round();
    let mut rr = rf.round();
    let rs = sf.round();
    let dq = (rq - qf).abs();
    let dr = (rr - rf).abs();
    let ds = (rs - sf).abs();
    if dq > dr && dq > ds {
        rq = -rr - rs;
    } else if dr > ds {
        rr = -rq - rs;
    }
    (rq as i32, rr as i32)
}

#[inline]
fn qr_to_xy(q: i32, r: i32) -> (f32, f32) {
    (q as f32 + 0.5 * r as f32, r as f32 * SQRT3_2)
}

/// Exact distance from center to boundary of a unit hex cell (0 at center, 0.5 on flat edges).
#[inline]
fn hex_dist(dx: f32, dy: f32) -> f32 {
    let a = dx.abs();
    let b = (0.5 * dx + SQRT3_2 * dy).abs();
    let c = (-0.5 * dx + SQRT3_2 * dy).abs();
    a.max(b).max(c)
}

fn frame_indices(cfg: &RenderCfg) -> (u32, Vec<u32>) {
    let total = ((cfg.duration * cfg.fps as f32).round() as u32).max(2);
    if let Some(at) = cfg.preview_at {
        let idx = ((at.clamp(0.0, 1.0) * (total - 1) as f32).round() as u32).min(total - 1);
        (total, vec![idx])
    } else {
        (total, (0..total).collect())
    }
}

// ============================================================================
// 1. PHASE-FIELD PDE SCENE
// ============================================================================

pub fn run_phase(cfg: &RenderCfg, emit: FrameSink) -> Result<(), String> {
    let (n, epsilon, facets, moisture, density, target_reach, max_time): (
        usize,
        f32,
        f32,
        f32,
        f32,
        usize,
        f32,
    ) = match cfg.variant.as_str() {
        "" | "dendrite" => (220, 0.20, 1.0, 0.80, 1.60, 182, 950.0),
        "fern" => (240, 0.22, 0.85, 0.84, 1.55, 198, 950.0),
        "faceted" => (210, 0.02, 0.06, 0.72, 1.55, 165, 1500.0),
        "stellar" => (220, 0.14, 0.28, 0.76, 1.60, 178, 1200.0),
        other => {
            return Err(format!(
                "unknown phase variant '{other}' (expected: dendrite, fern, faceted, stellar)"
            ))
        }
    };

    let mut sim = phase::Phase::new(n, epsilon, facets, moisture, density);
    // Warm up slightly so frame 0 opens with a visible sparkling hexagon seed rather than a dot.
    while sim.reach < 14 && sim.time < 25.0 {
        sim.step();
    }
    let start_reach = sim.reach as f32;

    let (total, frames) = frame_indices(cfg);
    let mut fb = Frame::new(cfg.width, cfg.height);
    let mut smooth_extent = 52.0f32;
    let w_grid = sim.n + 2;

    let sample_quad = |grid: &[f32], ax: f32, ay: f32| -> f32 {
        let gx = (ax + 0.5).clamp(1.0, (n - 1) as f32);
        let gy = (ay + 0.5).clamp(1.0, (n - 1) as f32);
        let ix = gx as usize;
        let iy = gy as usize;
        let fx = gx - ix as f32;
        let fy = gy - iy as f32;
        let i00 = ix * w_grid + iy;
        let a = grid[i00] + (grid[i00 + w_grid] - grid[i00]) * fx;
        let b = grid[i00 + 1] + (grid[i00 + w_grid + 1] - grid[i00 + 1]) * fx;
        a + (b - a) * fy
    };

    let sample_froze = |grid: &[f32], ax: f32, ay: f32, fallback: f32| -> f32 {
        let gx = (ax + 0.5).clamp(1.0, (n - 1) as f32);
        let gy = (ay + 0.5).clamp(1.0, (n - 1) as f32);
        let ix = gx as usize;
        let iy = gy as usize;
        let fx = gx - ix as f32;
        let fy = gy - iy as f32;
        let pts = [
            (grid[ix * w_grid + iy], (1.0 - fx) * (1.0 - fy)),
            (grid[(ix + 1) * w_grid + iy], fx * (1.0 - fy)),
            (grid[ix * w_grid + iy + 1], (1.0 - fx) * fy),
            (grid[(ix + 1) * w_grid + iy + 1], fx * fy),
        ];
        let mut sum = 0.0;
        let mut wsum = 0.0;
        for (v, wt) in pts {
            if v >= 0.0 {
                sum += v * wt;
                wsum += wt;
            }
        }
        if wsum > 1e-4 { sum / wsum } else { fallback }
    };

    for &f_idx in &frames {
        let t_norm = f_idx as f32 / (total - 1).max(1) as f32;
        let g = growth_curve(t_norm);
        let goal_reach = start_reach + g * (target_reach as f32 - start_reach);
        // Advance simulation smoothly to target arm reach.
        let mut guard = 0;
        while (sim.reach as f32) < goal_reach && sim.time < max_time && guard < 12000 {
            sim.step();
            guard += 1;
        }

        // Smooth camera tracking zoom (starts close, pulls back gracefully as arms unfold).
        let target_extent = (sim.reach as f32 * 1.24).max(56.0);
        if cfg.preview_at.is_some() {
            smooth_extent = target_extent;
        } else {
            smooth_extent += (target_extent - smooth_extent) * 0.10;
        }
        let extent = smooth_extent;
        let rot = 0.14 * t_norm + 0.04 * (t_norm * PI).sin();
        let (sr, cr) = rot.sin_cos();
        let light_angle = 0.72 + 1.35 * t_norm;

        let now_t = sim.time.max(1.0);
        let active_w = (now_t * 0.075).max(8.0);
        let inv_now = 1.0 / now_t;
        let wf = cfg.width as f32;
        let hf = cfg.height as f32;
        let scale = 2.0 * extent / wf.min(hf);
        let pal = &cfg.palette;
        let phi = &sim.phi;
        let u_field = &sim.u;
        let froze = &sim.froze;

        // Height field helper for crisp 3D surface normals.
        let ice_height = |wx: f32, wy: f32| -> (f32, f32, f32) {
            let ax = wx.abs();
            let ay = wy.abs();
            let p = sample_quad(phi, ax, ay);
            let fz = sample_froze(froze, ax, ay, now_t);
            let age = (fz * inv_now).clamp(0.0, 1.0);
            let bevel = smoothstep(-0.08, 0.92, p).powf(0.55);
            let ribs = (age * TAU * 9.5).sin() * 0.085 * smoothstep(0.25, 0.95, p);
            (bevel + ribs, p, age)
        };

        let eps = (scale * 1.15).max(0.55);

        fb.render_parallel(|x, y| {
            let nx = (x as f32 / wf) * 2.0 - 1.0;
            let ny = (y as f32 / hf) * 2.0 - 1.0;
            let px = (x as f32 + 0.5 - 0.5 * wf) * scale;
            let py = -(y as f32 + 0.5 - 0.5 * hf) * scale;
            // Rotate crystal gently in frame.
            let wx = px * cr - py * sr;
            let wy = px * sr + py * cr;

            let bg = pal.backdrop(nx, ny);
            let ax = wx.abs();
            let ay = wy.abs();

            // Supersaturated vapor mist around crystal (shows Mullins-Sekerka depletion halo!).
            let u_val = if ax < (n - 1) as f32 && ay < (n - 1) as f32 {
                sample_quad(u_field, ax, ay)
            } else {
                moisture
            };
            let u_norm = (u_val / moisture.max(0.01)).clamp(0.0, 1.2);
            let radial = (px * px + py * py).sqrt() / extent;
            let mist_mask = (1.0 - smoothstep(0.32, 1.08, radial)).clamp(0.0, 1.0);
            // Subtle contour shimmer in the depletion zone makes diffusion physics pop.
            let iso = (u_norm * 14.0 * PI).sin().abs().powf(10.0) * 0.09;
            let vapor_col = add(bg, mul(pal.vapor_tint, (0.18 * u_norm * u_norm + iso * u_norm) * mist_mask));

            if ax >= (n - 2) as f32 || ay >= (n - 2) as f32 {
                return vapor_col;
            }

            let (_h0, p0, age) = ice_height(wx, wy);
            let cov = smoothstep(-0.18, 0.18, p0);
            if cov <= 0.001 {
                return vapor_col;
            }

            let (hx1, _, _) = ice_height(wx + eps, wy);
            let (hx0, _, _) = ice_height(wx - eps, wy);
            let (hy1, _, _) = ice_height(wx, wy + eps);
            let (hy0, _, _) = ice_height(wx, wy - eps);
            let gx = (hx1 - hx0) / (2.0 * eps) * 2.4;
            let gy = (hy1 - hy0) / (2.0 * eps) * 2.4;

            let fz = sample_froze(froze, ax, ay, now_t);
            let fresh_time = (1.0 - (now_t - fz) / active_w).clamp(0.0, 1.0);
            let fresh_edge = smoothstep(-0.15, 0.65, p0) * (1.0 - smoothstep(0.65, 0.99, p0));
            let fresh = (fresh_time * (0.45 + 0.55 * fresh_edge) + 0.38 * fresh_edge * fresh_time).clamp(0.0, 1.0);
            let edge = (1.0 - smoothstep(0.15, 0.96, p0)).clamp(0.0, 1.0);
            let ridge = (age * TAU * 9.5).sin();

            let ice_col = shade_ice_2d(pal, gx, gy, age, fresh, edge, ridge, light_angle);
            mix(vapor_col, ice_col, cov)
        });

        fb.finish(&cfg.palette, f_idx);
        emit(f_idx, total, &fb.rgb24)?;
    }
    Ok(())
}

// ============================================================================
// 2. REITER'S AUTOMATON (WEATHER-SHIFTING JEWEL CRYSTAL / STEADY CLASSIC)
// ============================================================================

fn reiter_arm(flake: &reiter::Flake) -> i32 {
    let w = 2 * flake.size + 3;
    let mid = (flake.size + 1) * w + (flake.size + 1);
    for r in (0..=flake.size).rev() {
        if flake.froze[(mid + r) as usize] >= 0.0 {
            return r;
        }
    }
    0
}

#[inline]
fn reiter_place(size: i32, q: i32, r: i32) -> Option<usize> {
    if q.abs() > size || r.abs() > size || (q + r).abs() > size {
        return None;
    }
    Some(((r + size + 1) * (2 * size + 3) + q + size + 1) as usize)
}

/// Render a single Reiter flake inside a sub-viewport (reused by both `reiter` and `mosaic`).
fn sample_reiter_pixel(
    flake: &reiter::Flake,
    wx: f32,
    wy: f32,
    extent: f32,
    px_scale: f32,
    bg: Rgb,
    pal: &Palette,
    beta_ref: f32,
    light_angle: f32,
    show_vapor: bool,
) -> Rgb {
    let size = flake.size;
    let now = (flake.steps as f32).max(1.0);
    let inv_now = 1.0 / now;
    let active_w = (now * 0.055).max(14.0);

    // Sample smooth vapor field & smooth ice-height kernel over 7-cell hex neighborhood.
    const NEIGH: [(i32, i32); 7] = [(0, 0), (1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)];
    let (q0, r0) = xy_to_qr(wx, wy);

    // Smooth vapor field outside crystal.
    let vapor_col = if show_vapor {
        let mut w_sum = 0.0f32;
        let mut v_sum = 0.0f32;
        for &(dq, dr) in &NEIGH {
            let (q, r) = (q0 + dq, r0 + dr);
            if let Some(idx) = reiter_place(size, q, r) {
                if flake.froze[idx] < 0.0 {
                    let (cx, cy) = qr_to_xy(q, r);
                    let d2 = (wx - cx) * (wx - cx) + (wy - cy) * (wy - cy);
                    let wt = (-1.6 * d2).exp();
                    v_sum += flake.water[idx] as f32 * wt;
                    w_sum += wt;
                }
            }
        }
        let vap = if w_sum > 1e-4 { v_sum / w_sum } else { beta_ref };
        let v_norm = (vap / beta_ref.max(0.15)).clamp(0.0, 1.35);
        let rad = (wx * wx + wy * wy).sqrt() / extent;
        let mask = (1.0 - smoothstep(0.32, 1.05, rad)).clamp(0.0, 1.0);
        add(bg, mul(pal.vapor_tint, 0.14 * v_norm * v_norm * mask))
    } else {
        bg
    };

    // Quick check: is the center hex cell or any neighbor frozen?
    let center_idx = reiter_place(size, q0, r0);
    let center_froze = center_idx.map(|i| flake.froze[i]).unwrap_or(-1.0);

    // Evaluate smooth crystal density & age over the 7-cell neighborhood for crisp bevel normals.
    let mut occ_sum = 0.0f32;
    let mut occ_gx = 0.0f32;
    let mut occ_gy = 0.0f32;
    let mut age_sum = 0.0f32;
    let mut age_w = 0.0f32;
    let mut any_ice = center_froze >= 0.0;

    for &(dq, dr) in &NEIGH {
        let (q, r) = (q0 + dq, r0 + dr);
        if let Some(idx) = reiter_place(size, q, r) {
            let fz = flake.froze[idx];
            if fz >= 0.0 {
                any_ice = true;
                let (cx, cy) = qr_to_xy(q, r);
                let dx = wx - cx;
                let dy = wy - cy;
                let d2 = dx * dx + dy * dy;
                let k = (-1.55 * d2).exp();
                occ_sum += k;
                // Derivative of exp(-1.55 * d2) wrt (wx, wy)
                occ_gx += -3.10 * dx * k;
                occ_gy += -3.10 * dy * k;
                let a = (fz * inv_now).clamp(0.0, 1.0);
                age_sum += a * k;
                age_w += k;
            }
        }
    }

    if !any_ice {
        return vapor_col;
    }

    // Crisp anti-aliased hexagonal cell coverage blended with smooth crystal contour.
    let (cx0, cy0) = qr_to_xy(q0, r0);
    let hd = hex_dist(wx - cx0, wy - cy0);
    let aa_w = (px_scale * 0.75).clamp(0.04, 0.24);
    let cell_cov = if center_froze >= 0.0 {
        1.0
    } else {
        // Subtle bevel fillet into adjacent frozen cells so hex corners stay sharp without gaps.
        smoothstep(0.56 - aa_w, 0.56 + aa_w, occ_sum)
    };
    let cov = if center_froze >= 0.0 {
        // Soften outer edge where cell touches vapor.
        let mut empty_nbr = false;
        for &(dq, dr) in &NEIGH[1..] {
            if reiter_place(size, q0 + dq, r0 + dr)
                .map(|i| flake.froze[i] < 0.0)
                .unwrap_or(true)
            {
                empty_nbr = true;
                break;
            }
        }
        if empty_nbr {
            let edge_fade = 1.0 - smoothstep(0.50 - aa_w, 0.50 + aa_w, hd);
            edge_fade.max(smoothstep(0.46, 0.62, occ_sum))
        } else {
            1.0
        }
    } else {
        cell_cov
    };

    if cov <= 0.002 {
        return vapor_col;
    }

    let age = if center_froze >= 0.0 {
        let local_a = (center_froze * inv_now).clamp(0.0, 1.0);
        if age_w > 1e-4 { 0.55 * local_a + 0.45 * (age_sum / age_w) } else { local_a }
    } else if age_w > 1e-4 {
        age_sum / age_w
    } else {
        1.0
    };

    let fz_ref = if center_froze >= 0.0 { center_froze } else { age * now };
    let fresh = (1.0 - (now - fz_ref) / active_w).clamp(0.0, 1.0);

    // Combine smooth geometric gradient with subtle crystalline terrace ribs.
    let ridge = (age * TAU * 8.0).sin();
    let gx = occ_gx * 1.25 + (wx - cx0) * 0.28 * (1.0 - smoothstep(0.8, 1.9, occ_sum));
    let gy = occ_gy * 1.25 + (wy - cy0) * 0.28 * (1.0 - smoothstep(0.8, 1.9, occ_sum));
    let edge = (1.0 - smoothstep(0.55, 1.75, occ_sum)).clamp(0.0, 1.0);

    let ice_col = shade_ice_2d(pal, gx, gy, age, fresh, edge, ridge, light_angle);
    mix(vapor_col, ice_col, cov)
}

pub fn run_reiter(cfg: &RenderCfg, emit: FrameSink) -> Result<(), String> {
    let size: i32 = 175;
    let target_arm: i32 = 152;
    let alpha = 2.44f64;

    // Weather regimes: "bloom" shifts humidity mid-flight like falling through real clouds!
    let (init_beta, init_gamma, dynamic_weather) = match cfg.variant.as_str() {
        "" | "bloom" => (0.38, 0.0012, true),
        "classic" => (0.35, 0.001, false),
        "fern" => (0.31, 0.0006, false),
        "plate" => (0.58, 0.0025, false),
        "stellar" => (0.46, 0.0015, false),
        other => {
            return Err(format!(
                "unknown reiter variant '{other}' (expected: bloom, classic, fern, plate, stellar)"
            ))
        }
    };

    let mut flake = reiter::Flake::new(size, init_beta);
    let mut cur_beta = init_beta;
    let mut cur_gamma = init_gamma;
    let mut stage = 0u8;

    // Warm up nucleus so frame 0 opens with a visible miniature star.
    while reiter_arm(&flake) < 10 && flake.steps < 600 {
        flake.step(alpha, cur_gamma);
    }
    let start_arm = reiter_arm(&flake) as f32;

    let (total, frames) = frame_indices(cfg);
    let mut fb = Frame::new(cfg.width, cfg.height);
    let mut smooth_extent = 42.0f32;

    for &f_idx in &frames {
        let t_norm = f_idx as f32 / (total - 1).max(1) as f32;
        let g = growth_curve(t_norm);
        let goal_arm = start_arm + g * (target_arm as f32 - start_arm);

        let mut guard = 0;
        while (reiter_arm(&flake) as f32) < goal_arm && guard < 3500 {
            let arm = reiter_arm(&flake);
            if dynamic_weather {
                // Cloud-fall schedule: core star -> broad sectored plates -> fern arms -> jeweled tips!
                if stage == 0 && arm >= 42 {
                    flake.moisten(0.58 / cur_beta);
                    cur_beta = 0.58;
                    cur_gamma = 0.0022;
                    stage = 1;
                } else if stage == 1 && arm >= 82 {
                    flake.moisten(0.34 / cur_beta);
                    cur_beta = 0.34;
                    cur_gamma = 0.0008;
                    stage = 2;
                } else if stage == 2 && arm >= 128 {
                    flake.moisten(0.54 / cur_beta);
                    cur_beta = 0.54;
                    cur_gamma = 0.0025;
                    stage = 3;
                }
            }
            flake.step(alpha, cur_gamma);
            guard += 1;
        }

        let arm_now = reiter_arm(&flake) as f32;
        let target_extent = (arm_now * 1.24).max(46.0);
        if cfg.preview_at.is_some() {
            smooth_extent = target_extent;
        } else {
            smooth_extent += (target_extent - smooth_extent) * 0.10;
        }
        let extent = smooth_extent;
        let rot = 0.16 * t_norm + 0.035 * (t_norm * PI).sin();
        let (sr, cr) = rot.sin_cos();
        let light_angle = 0.65 + 1.45 * t_norm;

        let wf = cfg.width as f32;
        let hf = cfg.height as f32;
        let scale = 2.0 * extent / wf.min(hf);
        let pal = &cfg.palette;
        let beta_f = cur_beta as f32;

        fb.render_parallel(|x, y| {
            let nx = (x as f32 / wf) * 2.0 - 1.0;
            let ny = (y as f32 / hf) * 2.0 - 1.0;
            let px = (x as f32 + 0.5 - 0.5 * wf) * scale;
            let py = -(y as f32 + 0.5 - 0.5 * hf) * scale;
            let wx = px * cr - py * sr;
            let wy = px * sr + py * cr;
            let bg = pal.backdrop(nx, ny);
            sample_reiter_pixel(&flake, wx, wy, extent, scale, bg, pal, beta_f, light_angle, true)
        });

        fb.finish(&cfg.palette, f_idx);
        emit(f_idx, total, &fb.rgb24)?;
    }
    Ok(())
}

// ============================================================================
// 3. GRAVNER-GRIFFEATH 3D RAYTRACED SNOWFAKE
// ============================================================================

fn gg_table(vals: &[f32; 7]) -> snowfake::Table {
    // Same mapping as site/js/models/snowfake.js:
    // input order: [face(01), side1(10), side2(20), 30, 11, 21, 31]
    // Table layout: [[0, side1, side2, 30], [face, 11, 21, 31]]
    [
        [0.0, vals[1], vals[2], vals[3]],
        [vals[0], vals[4], vals[5], vals[6]],
    ]
}

fn gg_uniform(v: f32) -> snowfake::Table {
    gg_table(&[v; 7])
}

pub fn run_snowfake3d(cfg: &RenderCfg, emit: FrameSink) -> Result<(), String> {
    struct GgRecipe {
        rings: usize,
        layers: usize,
        mirror: bool,
        rho: f32,
        rule: snowfake::Rule,
        seeds: Vec<(usize, usize)>,
        limit: usize,
        then_at_height: Option<(usize, snowfake::Rule)>,
        then_at_radius: Option<(usize, snowfake::Rule)>,
        pitch_start: f32,
        pitch_end: f32,
    }

    let star_rule = snowfake::Rule {
        beta: gg_table(&[1.6, 1.5, 1.5, 1.0, 1.4, 1.0, 1.0]),
        kappa: gg_uniform(0.1),
        mu: gg_uniform(0.008),
        drift: 0.0,
    };
    let hollow_rule = snowfake::Rule {
        beta: gg_table(&[1.0, 2.0, 2.0, 0.5, 0.5, 0.5, 1.0]),
        kappa: gg_uniform(0.1),
        mu: gg_uniform(0.01),
        drift: 0.0,
    };

    let recipe = match cfg.variant.as_str() {
        "" | "drum" => GgRecipe {
            // Iconic 3D Capped Column: grows hollow column, then blooms wide faceted end-plates!
            rings: 105,
            layers: 72,
            mirror: true,
            rho: 0.1,
            rule: hollow_rule,
            seeds: vec![(2, 0)],
            limit: 54,
            then_at_height: Some((
                30,
                snowfake::Rule {
                    beta: gg_table(&[5.0, 2.4, 2.4, 1.0, 2.4, 1.0, 1.0]),
                    kappa: gg_uniform(0.1),
                    mu: gg_uniform(0.001),
                    drift: 0.0,
                },
            )),
            then_at_radius: None,
            pitch_start: 1.08,
            pitch_end: 0.94,
        },
        "fern" => GgRecipe {
            rings: 145,
            layers: 32,
            mirror: true,
            rho: 0.105,
            rule: star_rule,
            seeds: vec![(2, 0)],
            limit: 96,
            then_at_height: None,
            then_at_radius: None,
            pitch_start: 0.30,
            pitch_end: 0.72,
        },
        "star" => GgRecipe {
            rings: 145,
            layers: 32,
            mirror: true,
            rho: 0.10,
            rule: star_rule,
            seeds: vec![(2, 0)],
            limit: 96,
            then_at_height: None,
            then_at_radius: None,
            pitch_start: 0.25,
            pitch_end: 0.68,
        },
        "butterfly" => GgRecipe {
            rings: 120,
            layers: 34,
            mirror: true,
            rho: 0.057,
            rule: snowfake::Rule {
                beta: gg_uniform(1.0),
                kappa: gg_table(&[0.12, 0.1, 0.1, 0.05, 0.01, 0.01, 0.01]),
                mu: gg_uniform(0.03),
                drift: 0.0,
            },
            seeds: vec![(2, 0)],
            limit: 46,
            then_at_height: None,
            then_at_radius: None,
            pitch_start: 0.85,
            pitch_end: 1.08,
        },
        "plate" => GgRecipe {
            rings: 120,
            layers: 40,
            mirror: true,
            rho: 0.1,
            rule: snowfake::Rule {
                beta: gg_table(&[2.5, 2.0, 2.0, 1.0, 2.0, 1.0, 1.0]),
                kappa: gg_uniform(0.1),
                mu: gg_uniform(0.001),
                drift: 0.0,
            },
            seeds: vec![(2, 0), (2, 1)],
            limit: 62,
            then_at_height: None,
            then_at_radius: None,
            pitch_start: 0.42,
            pitch_end: 0.86,
        },
        "sprouts" => GgRecipe {
            rings: 140,
            layers: 48,
            mirror: false,
            rho: 0.12,
            rule: snowfake::Rule {
                beta: gg_table(&[3.5, 2.25, 2.25, 1.0, 2.25, 1.0, 1.0]),
                kappa: gg_uniform(0.005),
                mu: gg_uniform(0.001),
                drift: 0.01,
            },
            seeds: vec![(2, 25), (1, 24), (1, 23)],
            limit: 86,
            then_at_height: None,
            then_at_radius: Some((
                34,
                snowfake::Rule {
                    beta: gg_table(&[3.5, 1.15, 1.15, 1.0, 1.15, 1.0, 1.0]),
                    kappa: gg_uniform(0.005),
                    mu: gg_table(&[0.001, 0.006, 0.006, 0.001, 0.001, 0.001, 0.001]),
                    drift: 0.01,
                },
            )),
            pitch_start: 0.55,
            pitch_end: 0.96,
        },
        other => {
            return Err(format!(
                "unknown snowfake3d variant '{other}' (expected: drum, fern, star, butterfly, plate, sprouts)"
            ))
        }
    };

    let mut sim = snowfake::Snowfake::new(
        recipe.rings,
        recipe.layers,
        recipe.mirror,
        recipe.rho,
        recipe.rule,
    );
    for &(r, l) in &recipe.seeds {
        sim.seed(r, l);
    }

    let mut switched = false;
    let measure_size = |s: &snowfake::Snowfake| -> usize {
        if s.mirror {
            s.radius.max(s.height)
        } else {
            s.radius
        }
    };

    // Warm up initial seed so frame 0 has recognizable 3D hexagonal geometry.
    while measure_size(&sim) < 8 && sim.tick < 500 {
        sim.step();
    }
    let start_sz = measure_size(&sim) as f32;

    let (total, frames) = frame_indices(cfg);
    let mut fb = Frame::new(cfg.width, cfg.height);
    let mut smooth_extent = 24.0f32;

    for &f_idx in &frames {
        let t_norm = f_idx as f32 / (total - 1).max(1) as f32;
        let g = growth_curve(t_norm);
        let goal = start_sz + g * (recipe.limit as f32 - start_sz);

        let mut guard = 0;
        while (measure_size(&sim) as f32) < goal && guard < 4000 {
            if !switched {
                if let Some((h, rule)) = recipe.then_at_height {
                    if sim.height >= h {
                        sim.rule = rule;
                        switched = true;
                    }
                }
                if let Some((r, rule)) = recipe.then_at_radius {
                    if sim.radius >= r {
                        sim.rule = rule;
                        switched = true;
                    }
                }
            }
            sim.step();
            guard += 1;
        }

        let r_f = (sim.radius as f32).max(6.0);
        let (z_min, z_max, z_center) = if sim.mirror {
            let h = (sim.height as f32).max(2.0);
            (-h - 0.5, h + 0.5, 0.0)
        } else {
            (0.0, sim.layers as f32 - 0.5, 24.0)
        };
        let half_h = 0.5 * (z_max - z_min);
        let target_extent = (r_f.hypot(half_h) * 1.18).max(22.0);
        if cfg.preview_at.is_some() {
            smooth_extent = target_extent;
        } else {
            smooth_extent += (target_extent - smooth_extent) * 0.09;
        }

        let vol = Volume3D {
            rings: recipe.rings,
            layers: recipe.layers,
            mirror: sim.mirror,
            froze: &sim.froze,
            max_froze: (sim.tick as f32).max(1.0),
            active_window: (sim.tick as f32 * 0.065).max(30.0),
            radius: r_f + 1.0,
            z_min,
            z_max,
            z_center,
        };
        let cam = Camera3D {
            yaw: 0.35 + t_norm * 2.15,
            pitch: recipe.pitch_start + (recipe.pitch_end - recipe.pitch_start) * ease_in_out(t_norm),
            extent: smooth_extent,
            fov_scale: 4.8,
            light_yaw: 0.45 * t_norm,
        };

        render_volume_3d(&mut fb, &vol, &cam, &cfg.palette);
        fb.finish(&cfg.palette, f_idx);
        emit(f_idx, total, &fb.rgb24)?;
    }
    Ok(())
}

// ============================================================================
// 4. KELLY-BOYER 3D PHYSICAL NAKAYA CRYSTAL
// ============================================================================

fn kb_sticking(cold: f64) -> (kelly_boyer::Sticking, kelly_boyer::Sticking) {
    let (b_basal, b_prism) = cylinder::barriers(cold, false);
    (
        kelly_boyer::Sticking::Barrier(b_basal),
        kelly_boyer::Sticking::Barrier(b_prism),
    )
}

pub fn run_kelly3d(cfg: &RenderCfg, emit: FrameSink) -> Result<(), String> {
    // Physical weather scenarios using real Libbrecht measured nucleation barriers!
    let (cold1, sig1, switch_at, cold2, sig2, target_sz, pitch0, pitch1) =
        match cfg.variant.as_str() {
            "" | "capped" => (5.0, 0.025, Some(18usize), 15.0, 0.045, 44usize, 1.06, 0.90),
            "plate" => (15.0, 0.055, None, 15.0, 0.055, 52usize, 0.36, 0.78),
            "hollow" => (30.0, 0.035, Some(16usize), 15.0, 0.045, 44usize, 1.02, 0.86),
            "needle" => (5.0, 0.03, None, 5.0, 0.03, 44usize, 1.15, 0.96),
            other => {
                return Err(format!(
                    "unknown kelly3d variant '{other}' (expected: capped, plate, hollow, needle)"
                ))
            }
        };

    let (rings, layers) = (76, 62);
    let (f1, s1) = kb_sticking(cold1);
    let mut sim = kelly_boyer::Crystal::new(rings, layers, 1.0, sig1, f1, s1);
    let mut switched = false;

    while sim.radius.max(sim.height) < 6 {
        sim.step();
    }
    let start_sz = sim.radius.max(sim.height) as f32;

    let (total, frames) = frame_indices(cfg);
    let mut fb = Frame::new(cfg.width, cfg.height);
    let mut smooth_extent = 18.0f32;

    for &f_idx in &frames {
        let t_norm = f_idx as f32 / (total - 1).max(1) as f32;
        let g = growth_curve(t_norm);
        let goal = start_sz + g * (target_sz as f32 - start_sz);

        let mut guard = 0;
        while (sim.radius.max(sim.height) as f32) < goal && sim.cells < 95_000 && guard < 1200 {
            if !switched {
                if let Some(lim) = switch_at {
                    if sim.radius.max(sim.height) >= lim {
                        let (f2, s2) = kb_sticking(cold2);
                        sim.change(sig2, f2, s2);
                        switched = true;
                    }
                }
            }
            sim.step();
            guard += 1;
        }

        let r_f = (sim.radius as f32).max(5.0);
        let h_f = (sim.height as f32).max(3.0);
        let target_extent = (r_f.hypot(h_f) * 1.22).max(18.0);
        if cfg.preview_at.is_some() {
            smooth_extent = target_extent;
        } else {
            smooth_extent += (target_extent - smooth_extent) * 0.09;
        }

        let now = (sim.time as f32).max(1e-3);
        let vol = Volume3D {
            rings,
            layers,
            mirror: true,
            froze: &sim.froze,
            max_froze: now,
            active_window: (now * 0.08).max(0.2),
            radius: r_f + 1.0,
            z_min: -h_f - 0.5,
            z_max: h_f + 0.5,
            z_center: 0.0,
        };
        let cam = Camera3D {
            yaw: 0.4 + t_norm * 2.25,
            pitch: pitch0 + (pitch1 - pitch0) * ease_in_out(t_norm),
            extent: smooth_extent,
            fov_scale: 4.8,
            light_yaw: 0.5 * t_norm,
        };

        render_volume_3d(&mut fb, &vol, &cam, &cfg.palette);
        fb.finish(&cfg.palette, f_idx);
        emit(f_idx, total, &fb.rgb24)?;
    }
    Ok(())
}

// ============================================================================
// 5. FRONT-TRACKING EXACT BOUNDARY-INTEGRAL CRYSTAL + LAPLACE VAPOR CONTOURS
// ============================================================================

/// Fold arbitrary 2D point (x, y) into the [0°, 30°] fundamental wedge (1/12 of the hexagon).
#[inline]
fn fold_wedge_12(x: f32, y: f32) -> (f32, f32) {
    let r = x.hypot(y);
    let mut a = y.atan2(x).rem_euclid(PI / 3.0);
    if a > PI / 6.0 {
        a = PI / 3.0 - a;
    }
    (r * a.cos(), r * a.sin())
}

/// Signed distance to a closed 12-fold crystal represented by its [0°, 30°] polyline:
/// negative inside ice, positive outside in vapor.
fn front_sdf(pts: &[(f32, f32)], wx: f32, wy: f32) -> f32 {
    let (fx, fy) = fold_wedge_12(wx, wy);
    let mut min_d2 = f32::INFINITY;
    let mut inside = false;

    for seg in pts.windows(2) {
        let (ax, ay) = seg[0];
        let (bx, by) = seg[1];
        let ex = bx - ax;
        let ey = by - ay;
        let l2 = (ex * ex + ey * ey).max(1e-12);
        let t = (((fx - ax) * ex + (fy - ay) * ey) / l2).clamp(0.0, 1.0);
        let cx = ax + t * ex;
        let cy = ay + t * ey;
        let d2 = (fx - cx) * (fx - cx) + (fy - cy) * (fy - cy);
        if d2 < min_d2 {
            min_d2 = d2;
        }
    }

    // Point-in-wedge test: radial ray from origin through (fx, fy) hits the polyline once.
    // Find segment spanning the angle of (fx, fy).
    let angle = fy.atan2(fx);
    let r_pt = fx.hypot(fy);
    for seg in pts.windows(2) {
        let (ax, ay) = seg[0];
        let (bx, by) = seg[1];
        let a0 = ay.atan2(ax);
        let a1 = by.atan2(bx);
        let (lo, hi) = if a0 <= a1 { (a0, a1) } else { (a1, a0) };
        if angle >= lo - 1e-5 && angle <= hi + 1e-5 {
            // Intersect ray (cos a, sin a) with segment A->B.
            let (sa, ca) = angle.sin_cos();
            let det = (bx - ax) * sa - (by - ay) * ca;
            if det.abs() > 1e-9 {
                let u = (-ax * sa + ay * ca) / det;
                if u >= -1e-4 && u <= 1.0001 {
                    let ix = ax + u * (bx - ax);
                    let iy = ay + u * (by - ay);
                    let r_hit = ix.hypot(iy);
                    if r_pt <= r_hit {
                        inside = true;
                    }
                    break;
                }
            }
        }
    }
    let d = min_d2.sqrt();
    if inside { -d } else { d }
}

pub fn run_front(cfg: &RenderCfg, emit: FrameSink) -> Result<(), String> {
    let (slow, fast, sigma_far, init_r, target_r, spacing) = match cfg.variant.as_str() {
        "" | "star" => (0.04, 1.0, 0.05, 6.0, 56.0, 0.55),
        "sharp" => (0.015, 1.0, 0.05, 12.0, 96.0, 0.85),
        "bloom" => (0.12, 1.0, 0.05, 3.0, 34.0, 0.35),
        other => {
            return Err(format!(
                "unknown front variant '{other}' (expected: star, sharp, bloom)"
            ))
        }
    };

    let mut sim = front::Front::new(init_r, spacing, sigma_far, slow, fast);
    let mut rings: Vec<(f32, Vec<(f32, f32)>)> = Vec::new();
    let mut last_ring_r = init_r;

    let snapshot = |s: &front::Front| -> Vec<(f32, f32)> {
        s.x.iter().zip(s.y.iter()).map(|(&x, &y)| (x as f32, y as f32)).collect()
    };
    rings.push((0.0, snapshot(&sim)));

    let (total, frames) = frame_indices(cfg);
    let mut fb = Frame::new(cfg.width, cfg.height);
    let mut smooth_extent = (init_r as f32 * 2.4).max(16.0);

    // Precompute a compact 1/12-wedge Laplace air field grid each frame so rendering is instant!
    let air_n = 72usize;
    let mut air_grid = vec![sigma_far as f32; air_n * air_n];

    for &f_idx in &frames {
        let t_norm = f_idx as f32 / (total - 1).max(1) as f32;
        let g = growth_curve(t_norm);
        let goal_r = init_r + g as f64 * (target_r - init_r);

        let mut guard = 0;
        while sim.x[0] < goal_r && guard < 1200 {
            sim.step();
            if sim.x[0] - last_ring_r >= (target_r - init_r) / 14.0 {
                rings.push((sim.time as f32, snapshot(&sim)));
                last_ring_r = sim.x[0];
            }
            guard += 1;
        }

        let tip_r = sim.x[0] as f32;
        let target_extent = (tip_r * 1.48).max(16.0);
        if cfg.preview_at.is_some() {
            smooth_extent = target_extent;
        } else {
            smooth_extent += (target_extent - smooth_extent) * 0.10;
        }
        let extent = smooth_extent;
        let cur_pts = snapshot(&sim);

        // Evaluate exact boundary-integral supersaturation field on coarse 1/12-wedge grid (parallel).
        let max_coord = extent * 1.45;
        let grid_step = max_coord / (air_n - 1) as f32;
        {
            let sim_ref = &sim;
            let pts_ref = &cur_pts;
            let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4);
            let rows_per = air_n.div_ceil(threads);
            std::thread::scope(|scope| {
                for (tid, chunk) in air_grid.chunks_mut(rows_per * air_n).enumerate() {
                    let iy0 = tid * rows_per;
                    scope.spawn(move || {
                        for (dy, row) in chunk.chunks_mut(air_n).enumerate() {
                            let iy = iy0 + dy;
                            let fy = iy as f32 * grid_step;
                            for (ix, cell) in row.iter_mut().enumerate() {
                                let fx = ix as f32 * grid_step;
                                // Only points inside or near the [0°, 30°] wedge need exact query.
                                if fy > fx * 0.65 + grid_step * 2.0 {
                                    *cell = sigma_far as f32;
                                } else if front_sdf(pts_ref, fx, fy) < -grid_step * 0.5 {
                                    *cell = 0.0;
                                } else {
                                    *cell = sim_ref.air(fx as f64, fy as f64) as f32;
                                }
                            }
                        }
                    });
                }
            });
        }

        let sample_air = |wx: f32, wy: f32| -> f32 {
            let (fx, fy) = fold_wedge_12(wx, wy);
            let gx = (fx / grid_step).clamp(0.0, (air_n - 1) as f32);
            let gy = (fy / grid_step).clamp(0.0, (air_n - 1) as f32);
            let ix = (gx as usize).min(air_n - 2);
            let iy = (gy as usize).min(air_n - 2);
            let tx = gx - ix as f32;
            let ty = gy - iy as f32;
            let a = air_grid[iy * air_n + ix]
                + (air_grid[iy * air_n + ix + 1] - air_grid[iy * air_n + ix]) * tx;
            let b = air_grid[(iy + 1) * air_n + ix]
                + (air_grid[(iy + 1) * air_n + ix + 1] - air_grid[(iy + 1) * air_n + ix]) * tx;
            a + (b - a) * ty
        };

        let rot = 0.14 * t_norm;
        let (sr, cr) = rot.sin_cos();
        let light_angle = 0.7 + 1.3 * t_norm;
        let wf = cfg.width as f32;
        let hf = cfg.height as f32;
        let scale = 2.0 * extent / wf.min(hf);
        let pal = &cfg.palette;
        let eps = (scale * 1.4).max(0.08);
        let inv_sfar = 1.0 / (sigma_far as f32).max(1e-5);

        let ice_height = |wx: f32, wy: f32| -> (f32, f32, f32) {
            let sd = front_sdf(&cur_pts, wx, wy);
            let depth = (-sd / (tip_r * 0.22).max(2.0)).clamp(0.0, 1.0);
            let bevel = depth.powf(0.42);
            // Delicate sculpted internal growth rings from historical crystal snapshots!
            let mut ring_glow = 0.0f32;
            let ring_w = (scale * 1.8).max(0.18);
            for (_, rpts) in &rings {
                let d = front_sdf(rpts, wx, wy).abs();
                if d < ring_w * 2.5 {
                    ring_glow = ring_glow.max((-((d / ring_w).powi(2))).exp());
                }
            }
            (bevel + 0.14 * ring_glow, sd, ring_glow)
        };

        fb.render_parallel(|x, y| {
            let nx = (x as f32 / wf) * 2.0 - 1.0;
            let ny = (y as f32 / hf) * 2.0 - 1.0;
            let px = (x as f32 + 0.5 - 0.5 * wf) * scale;
            let py = -(y as f32 + 0.5 - 0.5 * hf) * scale;
            let wx = px * cr - py * sr;
            let wy = px * sr + py * cr;

            let bg = pal.backdrop(nx, ny);
            let (h0, sd, ring_glow) = ice_height(wx, wy);

            // Live exact supersaturation vapor field + delicate luminous contour isolines!
            let air = (sample_air(wx, wy) * inv_sfar).clamp(0.0, 1.15);
            let rad = (px * px + py * py).sqrt() / extent;
            let mist_mask = (1.0 - smoothstep(0.65, 1.45, rad)).clamp(0.0, 1.0);
            let iso_wave = (air * 11.0 * PI).sin().abs();
            let iso_line = (1.0 - smoothstep(0.0, 0.065, iso_wave)) * smoothstep(0.08, 0.92, air);
            let vapor_col = add(
                bg,
                add(
                    mul(pal.vapor_tint, 0.44 * air * air * mist_mask),
                    mul(pal.fresnel_tint, 0.16 * iso_line * mist_mask),
                ),
            );

            let aa = scale * 0.9;
            let cov = 1.0 - smoothstep(-aa, aa, sd);
            if cov <= 0.002 {
                return vapor_col;
            }

            let (hx1, _, _) = ice_height(wx + eps, wy);
            let (hx0, _, _) = ice_height(wx - eps, wy);
            let (hy1, _, _) = ice_height(wx, wy + eps);
            let (hy0, _, _) = ice_height(wx, wy - eps);
            let gx = (hx1 - hx0) / (2.0 * eps) * 3.2;
            let gy = (hy1 - hy0) / (2.0 * eps) * 3.2;

            let age = (wx.hypot(wy) / tip_r.max(1.0)).clamp(0.0, 1.0);
            let edge = (1.0 - smoothstep(0.0, tip_r * 0.12, -sd)).clamp(0.0, 1.0);
            // Corner tips have higher supersaturation -> brighter active growth luminescence!
            let fresh = (edge * edge * (0.45 + 0.55 * age)).clamp(0.0, 1.0);
            let ridge = ring_glow * 1.4 - 0.35 + 0.25 * (h0 - 0.5);

            let mut ice_col = shade_ice_2d(pal, gx, gy, age, fresh, edge, ridge, light_angle);
            ice_col = add(ice_col, mul(pal.fresnel_tint, 0.24 * ring_glow));
            mix(vapor_col, ice_col, cov)
        });

        fb.finish(&cfg.palette, f_idx);
        emit(f_idx, total, &fb.rgb24)?;
    }
    Ok(())
}

// ============================================================================
// 6. 3x3 NINE-SPECIMEN ATLAS ("ONE EQUATION, NINE SNOWFLAKES")
// ============================================================================

pub fn run_mosaic(cfg: &RenderCfg, emit: FrameSink) -> Result<(), String> {
    // 9 curated Reiter (beta, gamma) habits spanning plates, sectored plates, stars, and ferns.
    let specs: [(f64, f64); 9] = [
        (0.84, 0.0080), (0.68, 0.0040), (0.56, 0.0030),
        (0.46, 0.0020), (0.40, 0.0012), (0.35, 0.0008),
        (0.31, 0.0005), (0.27, 0.0003), (0.42, 0.0001),
    ];
    let size: i32 = 82;
    let target_arm: i32 = 72;
    let alpha = 2.44f64;

    let mut flakes: Vec<(reiter::Flake, f64, f64)> = specs
        .iter()
        .map(|&(b, g)| {
            let mut f = reiter::Flake::new(size, b);
            while reiter_arm(&f) < 6 && f.steps < 400 {
                f.step(alpha, g);
            }
            (f, b, g)
        })
        .collect();

    let (total, frames) = frame_indices(cfg);
    let mut fb = Frame::new(cfg.width, cfg.height);
    let mut smooth_extent = 28.0f32;

    for &f_idx in &frames {
        let t_norm = f_idx as f32 / (total - 1).max(1) as f32;
        let g = growth_curve(t_norm);
        let goal_arm = 6.0 + g * (target_arm as f32 - 6.0);

        for (flake, _b, gamma) in &mut flakes {
            let mut guard = 0;
            while (reiter_arm(flake) as f32) < goal_arm && guard < 1800 {
                flake.step(alpha, *gamma);
                guard += 1;
            }
        }

        let target_extent = (goal_arm * 1.18).max(28.0);
        if cfg.preview_at.is_some() {
            smooth_extent = target_extent;
        } else {
            smooth_extent += (target_extent - smooth_extent) * 0.12;
        }
        let extent = smooth_extent;
        let light_angle = 0.65 + 1.45 * t_norm;

        let w = cfg.width;
        let h = cfg.height;
        let wf = w as f32;
        let hf = h as f32;
        let tile_w = wf / 3.0;
        let tile_h = hf / 3.0;
        let tile_min = tile_w.min(tile_h);
        let scale = 2.0 * extent / tile_min;
        let pal = &cfg.palette;
        let rot = 0.10 * t_norm;
        let (sr, cr) = rot.sin_cos();

        fb.render_parallel(|x, y| {
            let fx = x as f32 + 0.5;
            let fy = y as f32 + 0.5;
            let col = ((fx / tile_w) as usize).min(2);
            let row = ((fy / tile_h) as usize).min(2);
            let idx = row * 3 + col;

            // Local coordinates inside tile [-1, 1].
            let lx = (fx - (col as f32 + 0.5) * tile_w) / (0.5 * tile_w);
            let ly = (fy - (row as f32 + 0.5) * tile_h) / (0.5 * tile_h);

            // Hairline museum-plate dividers between tiles.
            let near_vx = (fx - tile_w).abs().min((fx - 2.0 * tile_w).abs());
            let near_hy = (fy - tile_h).abs().min((fy - 2.0 * tile_h).abs());
            let bg = pal.backdrop(lx * 0.85, ly * 0.85);
            if near_vx < 0.70 || near_hy < 0.70 {
                return add(bg, mul(pal.fresnel_tint, 0.065));
            }

            let px = (fx - (col as f32 + 0.5) * tile_w) * scale;
            let py = -(fy - (row as f32 + 0.5) * tile_h) * scale;
            let wx = px * cr - py * sr;
            let wy = px * sr + py * cr;

            let (ref flake, beta, _) = flakes[idx];
            sample_reiter_pixel(
                flake,
                wx,
                wy,
                extent,
                scale,
                bg,
                pal,
                beta as f32,
                light_angle + 0.18 * idx as f32,
                true,
            )
        });

        fb.finish(&cfg.palette, f_idx);
        emit(f_idx, total, &fb.rgb24)?;
    }
    Ok(())
}

// ============================================================================
// 7. DIFFUSION-LIMITED AGGREGATION FROST CORAL
// ============================================================================

pub fn run_dla(cfg: &RenderCfg, emit: FrameSink) -> Result<(), String> {
    let (limit, stickiness, hits, seed) = match cfg.variant.as_str() {
        "" | "coral" => (175.0, 1.0, 1u32, 7u32),
        "frost" => (145.0, 1.0, 18u32, 13u32),
        "dense" => (150.0, 0.12, 1u32, 21u32),
        other => {
            return Err(format!(
                "unknown dla variant '{other}' (expected: coral, frost, dense)"
            ))
        }
    };

    let mut cluster = dla::Cluster::new(limit, stickiness, hits, seed);
    while cluster.radius < 14.0 {
        cluster.walk();
    }
    let start_r = cluster.radius as f32;

    let (total, frames) = frame_indices(cfg);
    let mut fb = Frame::new(cfg.width, cfg.height);
    let mut smooth_extent = 34.0f32;
    let size = cluster.size;
    let stride = 2 * size + 1;

    for &f_idx in &frames {
        let t_norm = f_idx as f32 / (total - 1).max(1) as f32;
        let g = growth_curve(t_norm);
        let goal_r = start_r + g * (limit as f32 - 2.0 - start_r);

        let mut guard = 0;
        while (cluster.radius as f32) < goal_r && guard < 40_000 {
            cluster.walk();
            guard += 1;
        }

        let target_extent = (cluster.radius as f32 * 1.18).max(34.0);
        if cfg.preview_at.is_some() {
            smooth_extent = target_extent;
        } else {
            smooth_extent += (target_extent - smooth_extent) * 0.10;
        }
        let extent = smooth_extent;
        let rot = 0.18 * t_norm;
        let (sr, cr) = rot.sin_cos();
        let light_angle = 0.5 + 1.5 * t_norm;

        let wf = cfg.width as f32;
        let hf = cfg.height as f32;
        let scale = 2.0 * extent / wf.min(hf);
        let pal = &cfg.palette;
        let now = (cluster.cells as f32).max(1.0);
        let inv_now = 1.0 / now;
        let active_w = (now * 0.045).max(35.0);
        let froze = &cluster.froze;

        const NEIGH: [(i32, i32); 7] = [(0, 0), (1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)];

        fb.render_parallel(|x, y| {
            let nx = (x as f32 / wf) * 2.0 - 1.0;
            let ny = (y as f32 / hf) * 2.0 - 1.0;
            let px = (x as f32 + 0.5 - 0.5 * wf) * scale;
            let py = -(y as f32 + 0.5 - 0.5 * hf) * scale;
            let wx = px * cr - py * sr;
            let wy = px * sr + py * cr;

            let bg = pal.backdrop(nx, ny);
            let (q0, r0) = xy_to_qr(wx, wy);

            let mut occ = 0.0f32;
            let mut gx = 0.0f32;
            let mut gy = 0.0f32;
            let mut age_sum = 0.0f32;
            let mut age_w = 0.0f32;
            let mut best_fresh = 0.0f32;

            for &(dq, dr) in &NEIGH {
                let q = q0 + dq;
                let r = r0 + dr;
                if q.abs() > size || r.abs() > size {
                    continue;
                }
                let idx = ((r + size) * stride + q + size) as usize;
                let fz = froze[idx];
                if fz >= 0.0 {
                    let (cx, cy) = qr_to_xy(q, r);
                    let dx = wx - cx;
                    let dy = wy - cy;
                    let d2 = dx * dx + dy * dy;
                    let k = (-1.9 * d2).exp();
                    occ += k;
                    gx += -3.8 * dx * k;
                    gy += -3.8 * dy * k;
                    age_sum += (fz * inv_now) * k;
                    age_w += k;
                    let fr = (1.0 - (now - fz) / active_w).clamp(0.0, 1.0);
                    best_fresh = best_fresh.max(fr * k);
                }
            }

            if occ < 0.02 {
                // Faint soft ambient radial mist so background feels deep.
                let rad = (px * px + py * py).sqrt() / extent;
                let haze = (1.0 - smoothstep(0.2, 1.25, rad)).clamp(0.0, 1.0);
                return add(bg, mul(pal.vapor_tint, 0.10 * haze * haze));
            }

            let cov = smoothstep(0.24, 0.62, occ);
            if cov <= 0.002 {
                return bg;
            }
            let age = (age_sum / age_w.max(1e-4)).clamp(0.0, 1.0);
            let edge = (1.0 - smoothstep(0.45, 1.35, occ)).clamp(0.0, 1.0);
            let ice = shade_ice_2d(pal, gx * 1.4, gy * 1.4, age, best_fresh.clamp(0.0, 1.0), edge, 0.0, light_angle);
            mix(bg, ice, cov)
        });

        fb.finish(&cfg.palette, f_idx);
        emit(f_idx, total, &fb.rgb24)?;
    }
    Ok(())
}
