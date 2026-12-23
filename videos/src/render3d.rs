//! Exact 3D hexagonal-prism DDA raytracer for 1/12-wedge and 1/24-wedge snowflakes.
//!
//! Directly queries the frozen arrays of `snowfake::Snowfake` and `kelly_boyer::Crystal`
//! without building triangle meshes: every ray steps cell-by-cell through the exact
//! hexagonal prism lattice, yielding razor-sharp facets, 3D ambient occlusion, and
//! backlit optical thickness transmission (Libbrecht dark-field macro look).

use crate::optics::{add, mix, mul, smoothstep, Frame, Palette, Rgb};

const SQRT3_2: f32 = 0.866_025_4;
const INV_SQRT3_2: f32 = 1.154_700_5;

/// Borrowed view into a 3D hexagonal-wedge snowflake (`snowfake` or `kelly_boyer`).
pub struct Volume3D<'a> {
    pub rings: usize,
    pub layers: usize,
    pub mirror: bool,
    pub froze: &'a [f32],
    pub max_froze: f32,
    pub active_window: f32,
    pub radius: f32,
    pub z_min: f32,
    pub z_max: f32,
    pub z_center: f32,
}

impl<'a> Volume3D<'a> {
    /// Fold an arbitrary axial hex cell (q, r) into the fundamental 1/12 wedge index.
    #[inline]
    fn fold_col(&self, q: i32, r: i32) -> Option<usize> {
        let a = q.unsigned_abs();
        let b = r.unsigned_abs();
        let c = (q + r).unsigned_abs();
        let (min_v, max_v) = {
            let mut arr = [a, b, c];
            if arr[0] > arr[1] {
                arr.swap(0, 1);
            }
            if arr[1] > arr[2] {
                arr.swap(1, 2);
            }
            if arr[0] > arr[1] {
                arr.swap(0, 1);
            }
            (arr[0] as usize, arr[2] as usize)
        };
        if max_v > self.rings {
            return None;
        }
        let col = max_v + (max_v / 2) * (max_v.saturating_sub(1) / 2) + min_v;
        Some(col)
    }

    #[inline]
    pub fn sample_froze(&self, q: i32, r: i32, z: i32) -> f32 {
        let lz = if self.mirror {
            let az = z.unsigned_abs() as usize;
            if az >= self.layers {
                return -1.0;
            }
            az
        } else {
            if z < 0 || z as usize >= self.layers {
                return -1.0;
            }
            z as usize
        };
        let Some(col) = self.fold_col(q, r) else {
            return -1.0;
        };
        let idx = col * self.layers + lz;
        if idx < self.froze.len() {
            self.froze[idx]
        } else {
            -1.0
        }
    }

    #[inline]
    pub fn is_ice(&self, q: i32, r: i32, z: i32) -> bool {
        self.sample_froze(q, r, z) >= 0.0
    }
}

/// Convert continuous 2D (x, y) to nearest axial hex coordinates (q, r).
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

#[inline]
fn dot3(a: [f32; 3], b: [f32; 3]) -> f32 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

#[inline]
fn norm3(v: [f32; 3]) -> [f32; 3] {
    let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt().max(1e-12);
    [v[0] / l, v[1] / l, v[2] / l]
}

#[inline]
fn cross3(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}

pub struct Camera3D {
    pub yaw: f32,        // azimuth around z axis (radians)
    pub pitch: f32,      // tilt from +z down toward xy plane (0 = top-down, PI/2 = edge-on)
    pub extent: f32,     // world radius fitted to min(width, height) / 2
    pub fov_scale: f32,  // perspective strength (smaller = more telephoto/macro)
    pub light_yaw: f32,  // subtle studio light azimuth offset
}

struct Hit {
    q: i32,
    r: i32,
    z: i32,
    t: f32,
    face_n: [f32; 3],
    froze: f32,
}

/// Ray-cylinder intersection for a tight bounding cylinder (radius R, z in [z0, z1]).
#[inline]
fn intersect_cylinder(
    o: [f32; 3],
    d: [f32; 3],
    rad: f32,
    z0: f32,
    z1: f32,
) -> Option<(f32, f32)> {
    let mut t_min = 0.0f32;
    let mut t_max = 1e9f32;

    // Z slab
    if d[2].abs() < 1e-7 {
        if o[2] < z0 || o[2] > z1 {
            return None;
        }
    } else {
        let inv = 1.0 / d[2];
        let mut tz0 = (z0 - o[2]) * inv;
        let mut tz1 = (z1 - o[2]) * inv;
        if tz0 > tz1 {
            std::mem::swap(&mut tz0, &mut tz1);
        }
        t_min = t_min.max(tz0);
        t_max = t_max.min(tz1);
        if t_min > t_max {
            return None;
        }
    }

    // XY cylinder
    let a = d[0] * d[0] + d[1] * d[1];
    if a < 1e-9 {
        if o[0] * o[0] + o[1] * o[1] > rad * rad {
            return None;
        }
    } else {
        let b = o[0] * d[0] + o[1] * d[1];
        let c = o[0] * o[0] + o[1] * o[1] - rad * rad;
        let disc = b * b - a * c;
        if disc < 0.0 {
            return None;
        }
        let s = disc.sqrt();
        let tr0 = (-b - s) / a;
        let tr1 = (-b + s) / a;
        t_min = t_min.max(tr0);
        t_max = t_max.min(tr1);
        if t_min > t_max {
            return None;
        }
    }
    Some((t_min, t_max))
}

/// Exact 4-slab hexagonal prism DDA traversal.
fn trace_crystal(vol: &Volume3D, o: [f32; 3], d: [f32; 3], t0: f32, t1: f32) -> Option<Hit> {
    // 4 slab normals of a hexagonal prism:
    // n0 = (1, 0, 0)         -> neighbor (+1, 0, 0) / (-1, 0, 0)
    // n1 = (0.5, sqrt3/2, 0) -> neighbor (0, +1, 0) / (0, -1, 0)
    // n2 = (-0.5, sqrt3/2,0) -> neighbor (-1,+1, 0) / (+1,-1, 0)
    // n3 = (0, 0, 1)         -> neighbor (0, 0, +1) / (0, 0, -1)
    let dn0 = d[0];
    let dn1 = 0.5 * d[0] + SQRT3_2 * d[1];
    let dn2 = -0.5 * d[0] + SQRT3_2 * d[1];
    let dn3 = d[2];

    let mut t = t0 + 1e-4;
    let p0 = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
    let (mut q, mut r) = xy_to_qr(p0[0], p0[1]);
    let mut z = p0[2].round() as i32;

    let f0 = vol.sample_froze(q, r, z);
    if f0 >= 0.0 {
        // Started inside ice on the bounding cylinder boundary.
        let n = norm3([-d[0], -d[1], -d[2]]);
        return Some(Hit { q, r, z, t, face_n: n, froze: f0 });
    }

    let max_steps = ((vol.radius * 3.2) as usize + vol.layers * 3 + 48).min(700);
    for _ in 0..max_steps {
        let (cx, cy) = qr_to_xy(q, r);
        let cz = z as f32;
        let rx = o[0] + d[0] * t - cx;
        let ry = o[1] + d[1] * t - cy;
        let rz = o[2] + d[2] * t - cz;

        // Distance along each of the 4 slab axes from the current prism center.
        let u0 = rx;
        let u1 = 0.5 * rx + SQRT3_2 * ry;
        let u2 = -0.5 * rx + SQRT3_2 * ry;
        let u3 = rz;

        let mut best_dt = f32::INFINITY;
        let mut step_dq = 0i32;
        let mut step_dr = 0i32;
        let mut step_dz = 0i32;
        let mut hit_n = [0.0f32, 0.0, 1.0];

        // Slab 0
        if dn0.abs() > 1e-7 {
            let (bound, dq, nx) = if dn0 > 0.0 { (0.5, 1, -1.0) } else { (-0.5, -1, 1.0) };
            let dt = (bound - u0) / dn0;
            if dt >= -1e-4 && dt < best_dt {
                best_dt = dt;
                step_dq = dq;
                step_dr = 0;
                step_dz = 0;
                hit_n = [nx, 0.0, 0.0];
            }
        }
        // Slab 1
        if dn1.abs() > 1e-7 {
            let (bound, dr, s) = if dn1 > 0.0 { (0.5, 1, -1.0) } else { (-0.5, -1, 1.0) };
            let dt = (bound - u1) / dn1;
            if dt >= -1e-4 && dt < best_dt {
                best_dt = dt;
                step_dq = 0;
                step_dr = dr;
                step_dz = 0;
                hit_n = [0.5 * s, SQRT3_2 * s, 0.0];
            }
        }
        // Slab 2
        if dn2.abs() > 1e-7 {
            let (bound, dq, dr, s) = if dn2 > 0.0 {
                (0.5, -1, 1, -1.0)
            } else {
                (-0.5, 1, -1, 1.0)
            };
            let dt = (bound - u2) / dn2;
            if dt >= -1e-4 && dt < best_dt {
                best_dt = dt;
                step_dq = dq;
                step_dr = dr;
                step_dz = 0;
                hit_n = [-0.5 * s, SQRT3_2 * s, 0.0];
            }
        }
        // Slab 3 (Z)
        if dn3.abs() > 1e-7 {
            let (bound, dz, nz) = if dn3 > 0.0 { (0.5, 1, -1.0) } else { (-0.5, -1, 1.0) };
            let dt = (bound - u3) / dn3;
            if dt >= -1e-4 && dt < best_dt {
                best_dt = dt;
                step_dq = 0;
                step_dr = 0;
                step_dz = dz;
                hit_n = [0.0, 0.0, nz];
            }
        }

        if !best_dt.is_finite() {
            break;
        }
        t += best_dt.max(1e-5);
        if t > t1 {
            break;
        }
        q += step_dq;
        r += step_dr;
        z += step_dz;

        let froze = vol.sample_froze(q, r, z);
        if froze >= 0.0 {
            return Some(Hit { q, r, z, t, face_n: hit_n, froze });
        }
    }
    None
}

/// Compute smooth local surface normal and ambient occlusion by querying immediate 3D neighbors.
fn local_normal_and_ao(vol: &Volume3D, q: i32, r: i32, z: i32, face_n: [f32; 3]) -> ([f32; 3], f32) {
    const HEX_OFFSETS: [(i32, i32, f32, f32); 6] = [
        (1, 0, 1.0, 0.0),
        (0, 1, 0.5, SQRT3_2),
        (-1, 1, -0.5, SQRT3_2),
        (-1, 0, -1.0, 0.0),
        (0, -1, -0.5, -SQRT3_2),
        (1, -1, 0.5, -SQRT3_2),
    ];

    let mut gx = 0.0f32;
    let mut gy = 0.0f32;
    let mut gz = 0.0f32;
    let mut occ = 0.0f32;
    let mut total = 0.0f32;

    // Check 1-ring + 2-ring neighborhood for smooth bevel normals & cavity AO.
    for dz in -1..=1 {
        let wz = if dz == 0 { 1.0 } else { 0.65 };
        for &(dq, dr, dx, dy) in &HEX_OFFSETS {
            total += wz;
            if vol.is_ice(q + dq, r + dr, z + dz) {
                gx -= dx * wz;
                gy -= dy * wz;
                gz -= dz as f32 * wz;
                occ += wz;
            }
        }
        if dz != 0 {
            total += 1.2;
            if vol.is_ice(q, r, z + dz) {
                gz -= dz as f32 * 1.2;
                occ += 1.2;
            }
        }
    }

    // Second-shell cavity check (for hollow columns & dendritic valleys).
    let mut far_occ = 0.0f32;
    for &(dq, dr, _, _) in &HEX_OFFSETS {
        if vol.is_ice(q + 2 * dq, r + 2 * dr, z) {
            far_occ += 1.0;
        }
        if vol.is_ice(q + 2 * dq, r + 2 * dr, z + 2) {
            far_occ += 0.6;
        }
        if vol.is_ice(q + 2 * dq, r + 2 * dr, z - 2) {
            far_occ += 0.6;
        }
    }

    let glen = (gx * gx + gy * gy + gz * gz).sqrt();
    let smooth_n = if glen > 1e-4 {
        [gx / glen, gy / glen, gz / glen]
    } else {
        face_n
    };
    // Blend exact crisp hexagonal prism face normal (0.58) with smooth bevel normal (0.42).
    let n = norm3([
        0.58 * face_n[0] + 0.42 * smooth_n[0],
        0.58 * face_n[1] + 0.42 * smooth_n[1],
        0.58 * face_n[2] + 0.42 * smooth_n[2],
    ]);

    let near_crowd = occ / total;
    let far_crowd = far_occ / (6.0 * 2.2);
    let ao = (1.0 - 0.58 * smoothstep(0.20, 0.85, near_crowd))
        * (1.0 - 0.34 * smoothstep(0.15, 0.80, far_crowd));
    (n, ao.clamp(0.18, 1.0))
}

/// Estimate backlit optical translucency by sampling how thin the crystal is along the view ray.
fn optical_thinness(vol: &Volume3D, hit_p: [f32; 3], d: [f32; 3]) -> f32 {
    let mut ice_samples = 0.0f32;
    let steps = 8;
    let step_len = 1.65;
    for k in 1..=steps {
        let s = k as f32 * step_len;
        let px = hit_p[0] + d[0] * s;
        let py = hit_p[1] + d[1] * s;
        let pz = hit_p[2] + d[2] * s;
        let (q, r) = xy_to_qr(px, py);
        let z = pz.round() as i32;
        if vol.is_ice(q, r, z) {
            ice_samples += 1.0;
        }
    }
    // Thin plates (1-3 layers) transmit bright backlight; thick trunks absorb more.
    (-0.26 * ice_samples).exp()
}

/// Render a 3D crystal into `frame` using exact hexagonal prism raytracing with 2×2 AA on the crystal.
pub fn render_volume_3d(frame: &mut Frame, vol: &Volume3D, cam: &Camera3D, pal: &Palette) {
    let w = frame.width as f32;
    let h = frame.height as f32;
    let min_dim = w.min(h);

    // Camera basis (world z is the crystal c-axis).
    let (sy, cy) = cam.yaw.sin_cos();
    let (sp, cp) = cam.pitch.sin_cos();
    let dist = cam.extent * cam.fov_scale;
    let eye = [dist * sp * cy, dist * sp * sy, dist * cp + vol.z_center];
    let target = [0.0, 0.0, vol.z_center];
    let forward = norm3([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
    // Stable up vector even near top-down pitch.
    let world_up = if sp < 0.05 { [-cy, -sy, 0.0] } else { [0.0, 0.0, 1.0] };
    let right = norm3(cross3(forward, world_up));
    let up = norm3(cross3(right, forward));

    // Studio dark-field lighting rig attached gently to the camera frame + slow drift.
    let (sl, cl) = cam.light_yaw.sin_cos();
    let key_dir = norm3([
        right[0] * (-0.58 * cl + 0.25 * sl) + up[0] * 0.62 - forward[0] * 0.45,
        right[1] * (-0.58 * cl + 0.25 * sl) + up[1] * 0.62 - forward[1] * 0.45,
        right[2] * (-0.58 * cl + 0.25 * sl) + up[2] * 0.62 - forward[2] * 0.45,
    ]);
    let rim_dir = norm3([
        right[0] * (0.72 * cl - 0.20 * sl) - up[0] * 0.48 + forward[0] * 0.35,
        right[1] * (0.72 * cl - 0.20 * sl) - up[1] * 0.48 + forward[1] * 0.35,
        right[2] * (0.72 * cl - 0.20 * sl) - up[2] * 0.48 + forward[2] * 0.35,
    ]);
    let fill_dir = norm3([
        right[0] * 0.25 + up[0] * 0.85 - forward[0] * 0.35,
        right[1] * 0.25 + up[1] * 0.85 - forward[1] * 0.35,
        right[2] * 0.25 + up[2] * 0.85 - forward[2] * 0.35,
    ]);

    let bound_r = vol.radius + 2.2;
    let bound_z0 = vol.z_min - 1.2;
    let bound_z1 = vol.z_max + 1.2;
    let fov_half = cam.extent / dist;

    // 2×2 rotated-grid MSAA offsets inside a pixel (only executed when ray hits bounding cylinder!).
    const AA: [(f32, f32); 4] = [
        (-0.375, -0.125),
        (0.125, -0.375),
        (0.375, 0.125),
        (-0.125, 0.375),
    ];

    let inv_max = 1.0 / vol.max_froze.max(1.0);
    let active_w = vol.active_window.max(1e-4);

    let wu = frame.width;
    let hu = frame.height;
    let mut hit_tag = vec![0u32; wu * hu];

    let trace_primary = |px: f32, py: f32, bg: Rgb| -> (Rgb, u32) {
        let sx = (px - 0.5 * w) / (0.5 * min_dim);
        let sy_c = -(py - 0.5 * h) / (0.5 * min_dim);
        let dir = norm3([
            forward[0] + (right[0] * sx + up[0] * sy_c) * fov_half,
            forward[1] + (right[1] * sx + up[1] * sy_c) * fov_half,
            forward[2] + (right[2] * sx + up[2] * sy_c) * fov_half,
        ]);

        let Some((t0, t1)) = intersect_cylinder(eye, dir, bound_r, bound_z0, bound_z1) else {
            return (bg, 0);
        };
        let Some(hit) = trace_crystal(vol, eye, dir, t0, t1) else {
            let span = ((t1 - t0) / (2.0 * bound_r)).clamp(0.0, 1.0);
            return (add(bg, mul(pal.vapor_tint, 0.08 * span * span)), 0);
        };

        let hit_p = [
            eye[0] + dir[0] * hit.t,
            eye[1] + dir[1] * hit.t,
            eye[2] + dir[2] * hit.t,
        ];
        let (n, ao) = local_normal_and_ao(vol, hit.q, hit.r, hit.z, hit.face_n);
        let thin = optical_thinness(vol, hit_p, dir);
        let view = [-dir[0], -dir[1], -dir[2]];

        let age = (hit.froze * inv_max).clamp(0.0, 1.0);
        let fresh = (1.0 - (vol.max_froze - hit.froze) / active_w).clamp(0.0, 1.0);
        let ridge = (age * std::f32::consts::TAU * 7.0).sin() * 0.5 + 0.5;

        let ndv = dot3(n, view).max(0.0);
        let fresnel = (1.0 - ndv).powf(2.6);

        let ndl_key = dot3(n, key_dir).max(0.0);
        let ndl_rim = dot3(n, rim_dir).max(0.0);
        let ndl_fill = 0.5 + 0.5 * dot3(n, fill_dir);

        let h_key = norm3([key_dir[0] + view[0], key_dir[1] + view[1], key_dir[2] + view[2]]);
        let spec_smooth = dot3(n, h_key).max(0.0).powf(46.0);
        let spec_facet = dot3(hit.face_n, h_key).max(0.0).powf(96.0);

        let h_rim = norm3([rim_dir[0] + view[0], rim_dir[1] + view[1], rim_dir[2] + view[2]]);
        let spec_rim = dot3(n, h_rim).max(0.0).powf(28.0);

        let body = mix(pal.ice_core, pal.ice_young, (0.18 + 0.72 * age + 0.10 * ridge).clamp(0.0, 1.0));
        let mut c = mul(body, (0.13 + 0.19 * ndl_fill + 0.36 * thin) * ao);
        c = add(c, mul(pal.key_light, 0.60 * ndl_key * ao + 0.82 * spec_smooth + 0.82 * spec_facet));
        c = add(c, mul(pal.rim_light, 0.42 * ndl_rim * ao + 0.58 * spec_rim + 0.36 * fresnel * (0.35 + 0.65 * thin)));
        c = add(c, mul(pal.fresnel_tint, (0.68 * fresnel + 0.24 * thin * fresnel) * (0.40 + 0.60 * ao)));

        if fresh > 0.0 {
            c = add(c, mul(pal.active_glow, fresh * fresh * 0.76));
        }
        // Tag encodes hit presence + quantized depth & face orientation so edges trigger AA.
        let face_id = ((hit.face_n[0] * 3.0 + hit.face_n[1] * 5.0 + hit.face_n[2] * 7.0) * 10.0) as i32 as u32 & 0xff;
        let depth_bin = ((hit.t * 0.35) as u32) & 0x7fff;
        (c, 1 | (face_id << 1) | (depth_bin << 9))
    };

    // Pass 1: 1 primary ray per pixel (parallel).
    let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).min(hu);
    let rows_per = hu.div_ceil(threads);
    std::thread::scope(|scope| {
        for (tid, (hdr_chunk, tag_chunk)) in frame
            .hdr
            .chunks_mut(rows_per * wu)
            .zip(hit_tag.chunks_mut(rows_per * wu))
            .enumerate()
        {
            let y0 = tid * rows_per;
            let trace_ref = &trace_primary;
            scope.spawn(move || {
                for dy in 0..(hdr_chunk.len() / wu) {
                    let y = y0 + dy;
                    let ny = (y as f32 / h) * 2.0 - 1.0;
                    for x in 0..wu {
                        let nx = (x as f32 / w) * 2.0 - 1.0;
                        let bg = pal.backdrop(nx, ny);
                        let (col, tag) = trace_ref(x as f32 + 0.5, y as f32 + 0.5, bg);
                        hdr_chunk[dy * wu + x] = col;
                        tag_chunk[dy * wu + x] = tag;
                    }
                }
            });
        }
    });

    // Pass 2: 2x2 rotated-grid supersampling only on silhouette & facet-boundary pixels.
    let tags = &hit_tag;
    std::thread::scope(|scope| {
        for (tid, hdr_chunk) in frame.hdr.chunks_mut(rows_per * wu).enumerate() {
            let y0 = tid * rows_per;
            let trace_ref = &trace_primary;
            scope.spawn(move || {
                for dy in 0..(hdr_chunk.len() / wu) {
                    let y = y0 + dy;
                    let ny = (y as f32 / h) * 2.0 - 1.0;
                    for x in 0..wu {
                        let t0 = tags[y * wu + x];
                        let t_l = tags[y * wu + x.saturating_sub(1)];
                        let t_r = tags[y * wu + (x + 1).min(wu - 1)];
                        let t_u = tags[y.saturating_sub(1) * wu + x];
                        let t_d = tags[(y + 1).min(hu - 1) * wu + x];
                        if t0 == t_l && t0 == t_r && t0 == t_u && t0 == t_d {
                            continue;
                        }
                        let nx = (x as f32 / w) * 2.0 - 1.0;
                        let bg = pal.backdrop(nx, ny);
                        let cx = x as f32 + 0.5;
                        let cy_p = y as f32 + 0.5;
                        let mut acc = [0.0f32; 3];
                        for &(ox, oy) in &AA {
                            let (s, _) = trace_ref(cx + ox, cy_p + oy, bg);
                            acc[0] += s[0];
                            acc[1] += s[1];
                            acc[2] += s[2];
                        }
                        hdr_chunk[dy * wu + x] = [acc[0] * 0.25, acc[1] * 0.25, acc[2] * 0.25];
                    }
                }
            });
        }
    });
}
