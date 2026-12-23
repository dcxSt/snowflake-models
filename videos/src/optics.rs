//! Optical shading, dark-field palettes, HDR bloom, and filmic tone mapping.
//!
//! Inspired by Kenneth Libbrecht's dark-field macro-photography of snow crystals:
//! oblique dual-color illumination on translucent faceted ice over a velvety dark void.

use std::thread;

pub type Rgb = [f32; 3];

#[inline]
pub fn add(a: Rgb, b: Rgb) -> Rgb {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

#[inline]
pub fn mul(a: Rgb, s: f32) -> Rgb {
    [a[0] * s, a[1] * s, a[2] * s]
}

#[inline]
pub fn mix(a: Rgb, b: Rgb, t: f32) -> Rgb {
    let t = t.clamp(0.0, 1.0);
    [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
    ]
}

#[inline]
pub fn smoothstep(e0: f32, e1: f32, x: f32) -> f32 {
    let t = ((x - e0) / (e1 - e0)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// Curated dark-field microscopy palettes (all colors in linear HDR space).
#[derive(Clone, Copy, Debug)]
pub struct Palette {
    pub bg_center: Rgb,
    pub bg_edge: Rgb,
    pub vapor_tint: Rgb,
    pub ice_core: Rgb,
    pub ice_young: Rgb,
    pub key_light: Rgb,
    pub rim_light: Rgb,
    pub fresnel_tint: Rgb,
    pub active_glow: Rgb,
    pub bloom_strength: f32,
}

impl Palette {
    pub fn by_name(name: &str) -> Result<Self, String> {
        match name {
            // Kenneth Libbrecht studio macro: deep sapphire void, crisp ice-white ridges,
            // cool cobalt key + subtle rose-violet oblique dark-field backlight.
            "libbrecht" => Ok(Palette {
                bg_center: [0.008, 0.015, 0.036],
                bg_edge: [0.0018, 0.003, 0.009],
                vapor_tint: [0.055, 0.13, 0.28],
                ice_core: [0.24, 0.44, 0.72],
                ice_young: [0.76, 0.90, 1.08],
                key_light: [0.85, 1.02, 1.25],
                rim_light: [0.78, 0.32, 0.74],
                fresnel_tint: [0.58, 0.84, 1.25],
                active_glow: [1.15, 1.48, 1.95],
                bloom_strength: 0.42,
            }),
            // Monochrome silver-platinum darkfield: editorial, quiet, razor sharp.
            "frost" => Ok(Palette {
                bg_center: [0.011, 0.013, 0.018],
                bg_edge: [0.0025, 0.003, 0.0045],
                vapor_tint: [0.07, 0.095, 0.135],
                ice_core: [0.36, 0.42, 0.50],
                ice_young: [0.88, 0.94, 1.02],
                key_light: [1.05, 1.10, 1.18],
                rim_light: [0.55, 0.72, 0.95],
                fresnel_tint: [0.80, 0.90, 1.05],
                active_glow: [1.35, 1.50, 1.72],
                bloom_strength: 0.34,
            }),
            // Dual-LED blue/gold microscopy (Libbrecht's iconic warm-cool glass contrast).
            "amber" => Ok(Palette {
                bg_center: [0.009, 0.012, 0.028],
                bg_edge: [0.002, 0.0025, 0.007],
                vapor_tint: [0.05, 0.11, 0.22],
                ice_core: [0.22, 0.42, 0.68],
                ice_young: [0.95, 0.84, 0.66],
                key_light: [0.68, 0.96, 1.28],
                rim_light: [1.22, 0.72, 0.28],
                fresnel_tint: [1.15, 0.86, 0.54],
                active_glow: [1.75, 1.25, 0.68],
                bloom_strength: 0.44,
            }),
            // Obsidian & burnished champagne-gold: warm luxury darkroom aesthetic.
            "eclipse" => Ok(Palette {
                bg_center: [0.014, 0.011, 0.009],
                bg_edge: [0.003, 0.0025, 0.0022],
                vapor_tint: [0.11, 0.082, 0.052],
                ice_core: [0.42, 0.34, 0.25],
                ice_young: [1.02, 0.92, 0.76],
                key_light: [1.18, 1.04, 0.84],
                rim_light: [0.95, 0.56, 0.26],
                fresnel_tint: [1.12, 0.92, 0.62],
                active_glow: [1.85, 1.42, 0.82],
                bloom_strength: 0.38,
            }),
            // Polarized birefringence: crisp icy crystal with subtle teal/violet sheen.
            "prism" => Ok(Palette {
                bg_center: [0.007, 0.012, 0.022],
                bg_edge: [0.0018, 0.0025, 0.0055],
                vapor_tint: [0.045, 0.13, 0.17],
                ice_core: [0.24, 0.52, 0.62],
                ice_young: [0.86, 0.92, 1.08],
                key_light: [0.68, 1.15, 1.18],
                rim_light: [0.88, 0.44, 1.05],
                fresnel_tint: [0.76, 0.98, 1.20],
                active_glow: [1.28, 1.65, 1.80],
                bloom_strength: 0.44,
            }),
            other => Err(format!(
                "unknown palette '{other}' (expected: libbrecht, frost, amber, eclipse, prism)"
            )),
        }
    }

    /// Subtle darkroom radial backdrop with smooth falloff.
    #[inline]
    pub fn backdrop(&self, nx: f32, ny: f32) -> Rgb {
        let r2 = (nx * nx + ny * ny).min(2.0);
        let vig = (1.0 - 0.55 * r2).clamp(0.0, 1.0);
        mix(self.bg_edge, self.bg_center, vig * vig)
    }
}

/// Linear HDR framebuffer with multi-scale bloom and filmic RGB24 output.
pub struct Frame {
    pub width: usize,
    pub height: usize,
    pub hdr: Vec<Rgb>,
    half: Vec<Rgb>,
    half_tmp: Vec<Rgb>,
    quarter: Vec<Rgb>,
    quarter_tmp: Vec<Rgb>,
    pub rgb24: Vec<u8>,
}

impl Frame {
    pub fn new(width: usize, height: usize) -> Self {
        let hw = (width / 2).max(1);
        let hh = (height / 2).max(1);
        let qw = (hw / 2).max(1);
        let qh = (hh / 2).max(1);
        Frame {
            width,
            height,
            hdr: vec![[0.0; 3]; width * height],
            half: vec![[0.0; 3]; hw * hh],
            half_tmp: vec![[0.0; 3]; hw * hh],
            quarter: vec![[0.0; 3]; qw * qh],
            quarter_tmp: vec![[0.0; 3]; qw * qh],
            rgb24: vec![0u8; width * height * 3],
        }
    }

    /// Render every pixel in parallel across CPU cores.
    pub fn render_parallel<F>(&mut self, f: F)
    where
        F: Fn(usize, usize) -> Rgb + Sync,
    {
        let w = self.width;
        let h = self.height;
        let threads = thread::available_parallelism().map(|n| n.get()).unwrap_or(4).min(h);
        let rows_per = h.div_ceil(threads);
        thread::scope(|scope| {
            for (tid, chunk) in self.hdr.chunks_mut(rows_per * w).enumerate() {
                let y0 = tid * rows_per;
                let f = &f;
                scope.spawn(move || {
                    for (dy, row) in chunk.chunks_mut(w).enumerate() {
                        let y = y0 + dy;
                        for (x, px) in row.iter_mut().enumerate() {
                            *px = f(x, y);
                        }
                    }
                });
            }
        });
    }

    /// Apply two-scale optical bloom + ACES filmic tone mapping + sRGB + subtle dither.
    pub fn finish(&mut self, palette: &Palette, frame_idx: u32) {
        let w = self.width;
        let h = self.height;
        let hw = (w / 2).max(1);
        let hh = (h / 2).max(1);
        let qw = (hw / 2).max(1);
        let qh = (hh / 2).max(1);

        // 1. Extract bright highlights into half-res buffer (soft knee threshold).
        for y in 0..hh {
            let sy = (y * 2).min(h - 1);
            let sy1 = (sy + 1).min(h - 1);
            for x in 0..hw {
                let sx = (x * 2).min(w - 1);
                let sx1 = (sx + 1).min(w - 1);
                let a = self.hdr[sy * w + sx];
                let b = self.hdr[sy * w + sx1];
                let c = self.hdr[sy1 * w + sx];
                let d = self.hdr[sy1 * w + sx1];
                let avg = [
                    0.25 * (a[0] + b[0] + c[0] + d[0]),
                    0.25 * (a[1] + b[1] + c[1] + d[1]),
                    0.25 * (a[2] + b[2] + c[2] + d[2]),
                ];
                let lum = 0.2126 * avg[0] + 0.7152 * avg[1] + 0.0722 * avg[2];
                // Soft-knee highlight extraction so specular ridges and growth fronts glow softly.
                let knee = smoothstep(0.32, 1.35, lum);
                let gain = knee * (0.45 + 0.55 * lum.min(2.5));
                self.half[y * hw + x] = mul(avg, gain / (lum + 1e-4));
            }
        }

        // Tight bloom on half-res (3 box passes ~= Gaussian sigma ~5px at full res).
        let r_tight = (w / 180).max(3);
        blur_separable(&mut self.half, &mut self.half_tmp, hw, hh, r_tight);
        blur_separable(&mut self.half, &mut self.half_tmp, hw, hh, r_tight);

        // Downsample half -> quarter for wide atmospheric halo.
        for y in 0..qh {
            let sy = (y * 2).min(hh - 1);
            let sy1 = (sy + 1).min(hh - 1);
            for x in 0..qw {
                let sx = (x * 2).min(hw - 1);
                let sx1 = (sx + 1).min(hw - 1);
                let a = self.half[sy * hw + sx];
                let b = self.half[sy * hw + sx1];
                let c = self.half[sy1 * hw + sx];
                let d = self.half[sy1 * hw + sx1];
                self.quarter[y * qw + x] = [
                    0.25 * (a[0] + b[0] + c[0] + d[0]),
                    0.25 * (a[1] + b[1] + c[1] + d[1]),
                    0.25 * (a[2] + b[2] + c[2] + d[2]),
                ];
            }
        }
        let r_wide = (w / 68).max(6);
        blur_separable(&mut self.quarter, &mut self.quarter_tmp, qw, qh, r_wide);
        blur_separable(&mut self.quarter, &mut self.quarter_tmp, qw, qh, r_wide);
        blur_separable(&mut self.quarter, &mut self.quarter_tmp, qw, qh, r_wide);

        // Composite bloom, apply ACES Filmic tonemap + sRGB + subtle triangular dither in parallel.
        let strength = palette.bloom_strength;
        let hdr = &self.hdr;
        let half = &self.half;
        let quarter = &self.quarter;
        let threads = thread::available_parallelism().map(|n| n.get()).unwrap_or(4).min(h);
        let rows_per = h.div_ceil(threads);

        thread::scope(|scope| {
            for (tid, out_chunk) in self.rgb24.chunks_mut(rows_per * w * 3).enumerate() {
                let y0 = tid * rows_per;
                scope.spawn(move || {
                    for dy in 0..(out_chunk.len() / (w * 3)) {
                        let y = y0 + dy;
                        let fy_h = (y as f32 + 0.5) * 0.5 - 0.5;
                        let fy_q = (y as f32 + 0.5) * 0.25 - 0.5;
                        let row_off = dy * w * 3;
                        for x in 0..w {
                            let base = hdr[y * w + x];
                            let fx_h = (x as f32 + 0.5) * 0.5 - 0.5;
                            let fx_q = (x as f32 + 0.5) * 0.25 - 0.5;
                            let b1 = sample_bilinear(half, hw, hh, fx_h, fy_h);
                            let b2 = sample_bilinear(quarter, qw, qh, fx_q, fy_q);
                            let c = [
                                base[0] + strength * (0.62 * b1[0] + 0.48 * b2[0]),
                                base[1] + strength * (0.62 * b1[1] + 0.48 * b2[1]),
                                base[2] + strength * (0.62 * b1[2] + 0.48 * b2[2]),
                            ];

                            // Subtle radial micro-vignette so edges sit softly in darkroom shadow.
                            let ux = (x as f32 / w as f32) * 2.0 - 1.0;
                            let uy = (y as f32 / h as f32) * 2.0 - 1.0;
                            let vig = (1.0 - 0.14 * (ux * ux + uy * uy)).clamp(0.76, 1.0);

                            // Triangular dither in [-0.75/255, +0.75/255] to kill H.264 dark banding.
                            let d = hash_dither(x as u32, y as u32, frame_idx);
                            let idx = row_off + x * 3;
                            out_chunk[idx] = to_srgb_u8(aces(c[0] * vig), d);
                            out_chunk[idx + 1] = to_srgb_u8(aces(c[1] * vig), d);
                            out_chunk[idx + 2] = to_srgb_u8(aces(c[2] * vig), d);
                        }
                    }
                });
            }
        });
    }
}

#[inline]
fn aces(x: f32) -> f32 {
    let x = x.max(0.0);
    (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)
}

#[inline]
fn to_srgb_u8(linear: f32, dither: f32) -> u8 {
    let l = linear.clamp(0.0, 1.0);
    let s = if l <= 0.0031308 {
        12.92 * l
    } else {
        1.055 * l.powf(1.0 / 2.4) - 0.055
    };
    ((s * 255.0 + dither).clamp(0.0, 255.0)) as u8
}

#[inline]
fn hash_dither(x: u32, y: u32, f: u32) -> f32 {
    let mut h = x.wrapping_mul(374761393)
        ^ y.wrapping_mul(668265263)
        ^ f.wrapping_mul(2147483647);
    h = (h ^ (h >> 13)).wrapping_mul(1274126177);
    let u1 = ((h ^ (h >> 16)) & 0xffff) as f32 / 65535.0;
    let h2 = h.wrapping_mul(2246822519);
    let u2 = ((h2 ^ (h2 >> 16)) & 0xffff) as f32 / 65535.0;
    (u1 - u2) * 0.75 + 0.5
}

#[inline]
fn sample_bilinear(buf: &[Rgb], w: usize, h: usize, x: f32, y: f32) -> Rgb {
    let x = x.clamp(0.0, (w - 1) as f32);
    let y = y.clamp(0.0, (h - 1) as f32);
    let x0 = x as usize;
    let y0 = y as usize;
    let x1 = (x0 + 1).min(w - 1);
    let y1 = (y0 + 1).min(h - 1);
    let fx = x - x0 as f32;
    let fy = y - y0 as f32;
    let a = buf[y0 * w + x0];
    let b = buf[y0 * w + x1];
    let c = buf[y1 * w + x0];
    let d = buf[y1 * w + x1];
    let top = mix(a, b, fx);
    let bot = mix(c, d, fx);
    mix(top, bot, fy)
}

/// O(W*H) separable sliding-window box blur (horizontal + vertical).
fn blur_separable(buf: &mut [Rgb], tmp: &mut [Rgb], w: usize, h: usize, radius: usize) {
    let r = radius.min(w.saturating_sub(1)).min(h.saturating_sub(1));
    if r == 0 {
        return;
    }
    let inv = 1.0 / (2 * r + 1) as f32;

    // Horizontal pass: buf -> tmp
    for y in 0..h {
        let row = &buf[y * w..(y + 1) * w];
        let out = &mut tmp[y * w..(y + 1) * w];
        let mut acc = [0.0f32; 3];
        for k in -(r as isize)..=(r as isize) {
            let p = row[k.clamp(0, w as isize - 1) as usize];
            acc[0] += p[0];
            acc[1] += p[1];
            acc[2] += p[2];
        }
        for x in 0..w {
            out[x] = [acc[0] * inv, acc[1] * inv, acc[2] * inv];
            let sub = row[(x as isize - r as isize).max(0) as usize];
            let add_p = row[(x + r + 1).min(w - 1)];
            acc[0] += add_p[0] - sub[0];
            acc[1] += add_p[1] - sub[1];
            acc[2] += add_p[2] - sub[2];
        }
    }

    // Vertical pass: tmp -> buf
    for x in 0..w {
        let mut acc = [0.0f32; 3];
        for k in -(r as isize)..=(r as isize) {
            let p = tmp[k.clamp(0, h as isize - 1) as usize * w + x];
            acc[0] += p[0];
            acc[1] += p[1];
            acc[2] += p[2];
        }
        for y in 0..h {
            buf[y * w + x] = [acc[0] * inv, acc[1] * inv, acc[2] * inv];
            let sub = tmp[(y as isize - r as isize).max(0) as usize * w + x];
            let add_p = tmp[(y + r + 1).min(h - 1) * w + x];
            acc[0] += add_p[0] - sub[0];
            acc[1] += add_p[1] - sub[1];
            acc[2] += add_p[2] - sub[2];
        }
    }
}

/// Shade a 2D crystal surface point with Libbrecht dark-field dual-LED optics.
///
/// - `gx, gy`: gradient of the crystal height/thickness field (pointing inward/uphill)
/// - `age`: normalized freezing time in [0, 1] (0 = nucleus, 1 = latest tip)
/// - `fresh`: [0, 1] pulse for actively freezing growth front
/// - `edge`: [0, 1] thinness near the crystal perimeter (gives translucent bright bevels)
/// - `ridge`: [-1, 1] subtle internal growth-terrace oscillation
/// - `light_angle`: slowly rotating studio illumination angle (radians)
#[inline]
pub fn shade_ice_2d(
    pal: &Palette,
    gx: f32,
    gy: f32,
    age: f32,
    fresh: f32,
    edge: f32,
    ridge: f32,
    light_angle: f32,
) -> Rgb {
    // Construct 3D surface normal from height gradient.
    let nz = 0.52;
    let inv_len = 1.0 / (gx * gx + gy * gy + nz * nz).sqrt();
    let nx = -gx * inv_len;
    let ny = -gy * inv_len;
    let nz = nz * inv_len;

    // Two oblique studio lights + viewer straight above (0, 0, 1).
    let (sa, ca) = light_angle.sin_cos();
    let l1 = [0.68 * ca - 0.42 * sa, 0.68 * sa + 0.42 * ca, 0.60];
    let l1_inv = 1.0 / (l1[0] * l1[0] + l1[1] * l1[1] + l1[2] * l1[2]).sqrt();
    let l1 = [l1[0] * l1_inv, l1[1] * l1_inv, l1[2] * l1_inv];

    let l2 = [-0.74 * ca + 0.35 * sa, -0.74 * sa - 0.35 * ca, 0.48];
    let l2_inv = 1.0 / (l2[0] * l2[0] + l2[1] * l2[1] + l2[2] * l2[2]).sqrt();
    let l2 = [l2[0] * l2_inv, l2[1] * l2_inv, l2[2] * l2_inv];

    let ndl1 = (nx * l1[0] + ny * l1[1] + nz * l1[2]).max(0.0);
    let ndl2 = (nx * l2[0] + ny * l2[1] + nz * l2[2]).max(0.0);

    // Blinn-Phong half-vectors for crisp specular facet glints.
    let h1 = [l1[0], l1[1], l1[2] + 1.0];
    let h1_inv = 1.0 / (h1[0] * h1[0] + h1[1] * h1[1] + h1[2] * h1[2]).sqrt();
    let spec1 = ((nx * h1[0] + ny * h1[1] + nz * h1[2]) * h1_inv).max(0.0).powf(42.0);

    let h2 = [l2[0], l2[1], l2[2] + 1.0];
    let h2_inv = 1.0 / (h2[0] * h2[0] + h2[1] * h2[1] + h2[2] * h2[2]).sqrt();
    let spec2 = ((nx * h2[0] + ny * h2[1] + nz * h2[2]) * h2_inv).max(0.0).powf(28.0);

    // Steep slopes catch dark-field oblique light dramatically (like beveled glass edges).
    let slope = (1.0 - nz).clamp(0.0, 1.0);
    let fresnel = slope.powf(1.35);

    // Base translucent ice body color: deeper glass in older core, luminous near young tips.
    let body_t = (0.18 + 0.72 * age + 0.10 * ridge).clamp(0.0, 1.0);
    let body = mix(pal.ice_core, pal.ice_young, body_t);

    // Combine ambient transmission + oblique dual-LED diffuse + specular + translucent edge.
    let ambient = 0.22 + 0.24 * edge + 0.08 * ridge;
    let mut c = mul(body, ambient);
    c = add(c, mul(pal.key_light, (0.48 * ndl1 + 0.95 * spec1) * (0.45 + 0.55 * age)));
    c = add(c, mul(pal.rim_light, (0.36 * ndl2 + 0.62 * spec2) * (0.35 + 0.65 * slope + 0.25 * edge)));
    c = add(c, mul(pal.fresnel_tint, 0.55 * fresnel + 0.28 * edge * edge));

    // Active crystallization flash along freshly frozen tips.
    if fresh > 0.0 {
        c = add(c, mul(pal.active_glow, fresh * fresh * 0.82));
    }
    c
}
