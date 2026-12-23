//! Phase field: a crystal whose surface is smeared out over a few cells.
//!
//! The same model as `phase.py`, with one more dial. `facets` makes flat surfaces slow to respond,
//! which is another way to get a crystal with facets. Only a quarter is computed, because the
//! left half is a mirror image of the right one, and the bottom of the top.

#[cfg(target_family = "wasm")]
mod web; // the functions the web page calls

const DX: f32 = 0.8; // size of a cell, compared with the thickness of the surface
const DT: f32 = 0.025;
const PUSH: f32 = 3.0; // how hard moist air drives the surface outward
const SPREAD: f32 = 0.6267 * PUSH; // how fast vapor spreads

pub struct Phase {
    pub n: usize,      // cells along each side of the quarter
    pub epsilon: f32,  // how much surface tension varies with direction
    pub facets: f32,   // how fast flat facets respond, compared with a rough surface
    pub density: f32,  // of ice, compared with the vapor
    pub phi: Vec<f32>, // -1 in vapor and 1 in ice, with a spare cell on every side
    pub u: Vec<f32>,   // how moist the air is
    pub froze: Vec<f32>, // when phi passed 0, or -1
    pub time: f32,
    pub reach: usize, // the ice fits in this many cells
    fold: Fold,
    tension: Vec<f32>, // A², where A is the surface tension
    twist: Vec<f32>,   // A times how fast A changes with the angle
    speed: Vec<f32>,
    spare: Vec<f32>,
}

/// Past epsilon = 1/35, 1 + epsilon * cos(6 * angle) has to give way near the corners to
/// size * cos(angle), or the equations blow up.
#[derive(Clone, Copy)]
struct Fold { cos_limit: f32, size: f32 }

impl Fold {
    fn new(epsilon: f32) -> Self {
        if epsilon <= 1.0 / 35.0 { return Fold { cos_limit: 2.0, size: 0.0 } } // never
        let a = |angle: f32| 1.0 + epsilon * (6.0 * angle).cos();
        let kink = |angle: f32| 6.0 * epsilon * (6.0 * angle).sin() / angle.tan() - a(angle);
        let limit = (1..1000).map(|i| i as f32 * 0.0005).find(|&angle| kink(angle) < 0.0).unwrap();
        Fold { cos_limit: limit.cos(), size: a(limit) / limit.cos() }
    }
}

impl Phase {
    pub fn new(n: usize, epsilon: f32, facets: f32, moisture: f32, density: f32) -> Self {
        let cells = (n + 2) * (n + 2);
        let mut phase = Phase {
            n, epsilon, facets, density, time: 0.0, reach: 8, fold: Fold::new(epsilon),
            phi: vec![-1.0; cells], u: vec![moisture; cells], froze: vec![-1.0; cells],
            tension: vec![1.0; cells], twist: vec![0.0; cells], speed: vec![1.0; cells],
            spare: vec![0.0; cells],
        };
        for i in 1..=n {
            for j in 1..=n {
                let r = (i as f32 - 0.5).hypot(j as f32 - 0.5);
                phase.phi[i * (n + 2) + j] = ((8.0 - r) * DX / 2f32.sqrt()).tanh();
            }
        }
        phase.finish();
        phase
    }

    pub fn step(&mut self) {
        let (n, w) = (self.n, self.n + 2);
        let m = (self.reach + 12).min(n - 1); // the surface is somewhere in here
        self.measure(m);
        self.spare.copy_from_slice(&self.phi);

        // The surface moves out where the air is moist, and surface tension smooths it.
        for i in 1..=m {
            let row = |i: usize| {
                let cells = i * w..i * w + m + 2;
                (&self.spare[cells.clone()], &self.tension[cells.clone()], &self.twist[cells])
            };
            let ((p0, a0, b0), (p1, a1, b1), (p2, a2, b2)) = (row(i - 1), row(i), row(i + 1));
            let (u, speed) = (&self.u[i * w..][..m + 2], &self.speed[i * w..][..m + 2]);
            let phi = &mut self.phi[i * w..][..m + 2];
            for j in 1..m + 1 {
                // twice what flows through each side of the cell
                let (x, y) = (p2[j] - p0[j], p1[j + 1] - p1[j - 1]);
                let east = (a1[j] + a2[j]) * (p2[j] - p1[j]) - 0.25 * (b1[j] + b2[j]) * (y + p2[j + 1] - p2[j - 1]);
                let west = (a1[j] + a0[j]) * (p1[j] - p0[j]) - 0.25 * (b1[j] + b0[j]) * (y + p0[j + 1] - p0[j - 1]);
                let north = (a1[j] + a1[j + 1]) * (p1[j + 1] - p1[j]) + 0.25 * (b1[j] + b1[j + 1]) * (x + p2[j + 1] - p0[j + 1]);
                let south = (a1[j] + a1[j - 1]) * (p1[j] - p1[j - 1]) + 0.25 * (b1[j] + b1[j - 1]) * (x + p2[j - 1] - p0[j - 1]);
                let smoothing = (east - west + north - south) * (0.5 / (DX * DX));
                let p = p1[j];
                let q = 1.0 - p * p;
                phi[j] = p + DT * speed[j] * (p * q + PUSH * u[j] * q * q + smoothing);
            }
        }

        // Vapor spreads, though not through ice, and some of it turns into ice.
        let flow = 0.5 * SPREAD * DT / (DX * DX);
        for i in 1..n {
            let row = |i: usize| (&self.u[i * w..][..w], &self.spare[i * w..][..w]);
            let ((u0, p0), (u1, p1), (u2, p2)) = (row(i - 1), row(i), row(i + 1));
            let (now, next) = (&self.phi[i * w..][..w], &mut self.speed[i * w..][..w]);
            for j in 1..w - 2 {
                let arrives = (2.0 - p1[j] - p2[j]) * (u2[j] - u1[j]) + (2.0 - p1[j] - p0[j]) * (u0[j] - u1[j])
                    + (2.0 - p1[j] - p1[j + 1]) * (u1[j + 1] - u1[j]) + (2.0 - p1[j] - p1[j - 1]) * (u1[j - 1] - u1[j]);
                next[j] = u1[j] + flow * arrives - 0.5 * self.density * (now[j] - p1[j]);
            }
        }
        for i in 1..n { self.u[i * w + 1..][..n - 1].copy_from_slice(&self.speed[i * w + 1..][..n - 1]) }
        self.time += DT;
        self.finish();
    }

    /// Find which way the surface faces in each cell, and how strong surface tension is there.
    fn measure(&mut self, m: usize) {
        let (w, e, fold, facets) = (self.n + 2, self.epsilon, self.fold, self.facets);
        for i in 1..=m + 1 {
            let row = |i: usize| &self.phi[i * w..][..m + 3];
            let (west, here, east) = (row(i - 1), row(i), row(i + 1));
            let (tension, twist) = (&mut self.tension[i * w..][..m + 3], &mut self.twist[i * w..][..m + 3]);
            let speed = &mut self.speed[i * w..][..m + 3];
            for j in 1..m + 2 {
                let (x, y) = (east[j] - west[j], here[j + 1] - here[j - 1]);
                let steep = x * x + y * y;
                let (c, s) = (x / (steep + 1e-20).sqrt(), y / (steep + 1e-20).sqrt()); // of the angle
                let (c3, s3) = (c * (4.0 * c * c - 3.0), s * (3.0 - 4.0 * s * s)); // of 3 * angle
                let (a, b) = (1.0 + e * (2.0 * c3 * c3 - 1.0), -12.0 * e * s3 * c3);
                // the angle from the nearest corner. They are at 0°, 60°, 120° and opposite those
                const H: f32 = 0.8660254;
                let near = |p: (f32, f32), q: (f32, f32)| if q.0.abs() > p.0.abs() { q } else { p };
                let turned = near((0.5 * c + H * s, 0.5 * s - H * c), (-0.5 * c + H * s, -0.5 * s - H * c));
                let (d, t) = near((c, s), turned);
                let sign = if d < 0.0 { -1.0 } else { 1.0 };
                let folded = d * sign > fold.cos_limit;
                let a = if folded { fold.size * d * sign } else { a };
                let b = if folded { -fold.size * t * sign } else { b };
                let surface = steep > 1e-12;
                tension[j] = if surface { a * a } else { 1.0 };
                twist[j] = if surface { a * b } else { 0.0 };
                speed[j] = if surface { (facets + (1.0 - facets) * c3.abs()) / (a * a) } else { 1.0 };
            }
        }
        for k in 0..w { // the mirror image has the opposite twist
            (self.tension[k], self.twist[k]) = (self.tension[w + k], -self.twist[w + k]);
            (self.tension[k * w], self.twist[k * w]) = (self.tension[k * w + 1], -self.twist[k * w + 1]);
        }
    }

    /// Note which cells turned to ice, and copy the mirror image into the spare cells.
    fn finish(&mut self) {
        let w = self.n + 2;
        let near = (self.reach + 2).min(self.n);
        for i in 1..=near {
            for j in 1..=near {
                let k = i * w + j;
                if self.phi[k] > 0.0 && self.froze[k] < 0.0 {
                    self.froze[k] = self.time;
                    self.reach = self.reach.max(i).max(j);
                }
            }
        }
        for a in [&mut self.phi, &mut self.u] {
            a.copy_within(w..2 * w, 0);
            for k in 0..w { a[k * w] = a[k * w + 1] }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// How far the ice reaches at this angle.
    fn radius(phase: &Phase, angle: f32) -> f32 {
        let (s, c) = angle.to_radians().sin_cos();
        let ice = |r: f32| phase.phi[(r * c + 1.0) as usize * (phase.n + 2) + (r * s + 1.0) as usize] > 0.0;
        (0..).map(|r| r as f32 * 0.25).take_while(|&r| ice(r)).last().unwrap()
    }

    #[test]
    fn a_surface_at_rest_is_a_tanh() {
        // a wide disc in air that pulls neither way is nearly a flat surface at rest
        let mut phase = Phase::new(60, 0.0, 1.0, 0.0, 1.0);
        for i in 1..=60 {
            for j in 1..=60 { // start from a sharp edge, 40 cells out
                let inside = (i as f32 - 0.5).hypot(j as f32 - 0.5) < 40.0;
                phase.phi[i * 62 + j] = if inside { 1.0 } else { -1.0 };
            }
        }
        phase.reach = 40;
        phase.finish();
        for _ in 0..400 { phase.step() }
        let row = &phase.phi[62 + 1..][..60];
        let middle = row.iter().position(|&p| p < 0.0).unwrap();
        let shift = row[middle - 1] / (row[middle - 1] - row[middle]);
        for k in -4..=4 {
            let x = (k as f32 + 1.0 - shift) * DX;
            let found = row[(middle as i32 + k) as usize];
            assert!((found + (x / 2f32.sqrt()).tanh()).abs() < 0.03, "{k}: {found}");
        }
    }

    #[test]
    fn six_arms_need_a_sense_of_direction() {
        let grow = |epsilon, facets| {
            let mut phase = Phase::new(90, epsilon, facets, 0.8, 1.6);
            while phase.reach < 60 { phase.step() }
            radius(&phase, 60.0) / radius(&phase, 30.0) // from a corner to the middle of a side
        };
        assert!((grow(0.0, 1.0) - 1.0).abs() < 0.1);
        assert!(grow(0.2, 1.0) > 1.3);
        assert!((grow(0.0, 0.05) - 1.155).abs() < 0.03); // slow facets alone give a hexagon
    }
}
