//! Front tracking: the surface of a flat crystal as a chain of points, each moving at the speed
//! the physics asks for.
//!
//! The same model as `front.py`, plus the Gibbs-Thomson effect. The chain runs from the tip of an
//! arm to the middle of a side, and the other eleven twelfths are its rotated and mirrored copies.

#[cfg(target_family = "wasm")]
mod web; // the functions the web page calls

use std::f64::consts::{FRAC_PI_3, FRAC_PI_6, PI};

const X0: f64 = 0.145; // µm, in ordinary air
const V_KIN: f64 = 208.0; // µm/s, at -15 °C
const WALL: f64 = 1000.0; // µm. The supersaturation is fixed this far away
const GIBBS_THOMSON: f64 = 0.001; // µm
/// The cosine and sine of 0°, 60°, 120° ...
const TURNS: [(f64, f64); 6] = {
    let s = 0.866_025_403_784_438_6;
    [(1.0, 0.0), (0.5, s), (-0.5, s), (-1.0, 0.0), (-0.5, -s), (0.5, -s)]
};

pub struct Front {
    pub x: Vec<f64>, // µm. Point 0 is the tip, on the x axis
    pub y: Vec<f64>, // and the last one is the middle of a side, at an angle of 30°
    pub sigma: Vec<f64>, // supersaturation on each of the links between them
    pub sigma_far: f64,
    pub slow: f64, // alpha on a facet
    pub fast: f64, // alpha halfway between two facets
    pub spacing: f64,
    pub time: f64,
}

/// The angle between a direction and the nearest facet.
fn tilt(angle: f64) -> f64 {
    let a = (angle - FRAC_PI_6).rem_euclid(FRAC_PI_3);
    a.min(FRAC_PI_3 - a)
}

impl Front {
    pub fn new(radius: f64, spacing: f64, sigma_far: f64, slow: f64, fast: f64) -> Self {
        let n = (radius * FRAC_PI_6 / spacing).ceil().max(6.0) as usize;
        let angle = |i: usize| FRAC_PI_6 * i as f64 / n as f64;
        let mut front = Front {
            x: (0..=n).map(|i| radius * angle(i).cos()).collect(),
            y: (0..=n).map(|i| radius * angle(i).sin()).collect(),
            sigma: vec![], sigma_far, slow, fast, spacing, time: 0.0,
        };
        front.settle();
        front
    }

    /// The chance of sticking to a surface that faces this way: six sharp dips.
    pub fn alpha(&self, angle: f64) -> f64 {
        self.slow + (self.fast - self.slow) * (3.0 * tilt(angle)).sin()
    }

    /// The direction a link faces.
    fn facing(&self, i: usize) -> f64 {
        (self.x[i] - self.x[i + 1]).atan2(self.y[i + 1] - self.y[i])
    }

    /// The two links that meet at point i: which way each of them faces, and how long they are.
    fn bend(&self, i: usize) -> (f64, f64, f64, f64) {
        let last = self.x.len() - 1;
        let length = |i: usize| (self.x[i + 1] - self.x[i]).hypot(self.y[i + 1] - self.y[i]);
        // the neighbors of the two end points are mirror images
        let (before, a) = match i {
            0 => (-self.facing(0), length(0)),
            _ => (self.facing(i - 1), length(i - 1)),
        };
        let (after, b) = match i == last {
            true => (2.0 * FRAC_PI_6 - self.facing(last - 1), length(last - 1)),
            false => (self.facing(i), length(i)),
        };
        (before, after, a, b)
    }

    /// How link j and its eleven copies act on the vapor at a point: as a drain, and as a screen
    /// that stands in its way. `on_it` says if the point is the middle of the link itself.
    fn act(&self, j: usize, px: f64, py: f64, on_it: bool) -> (f64, f64) {
        let (mut drain, mut screen) = (0.0, 0.0);
        for k in 0..12 {
            let ((c, s), flip) = (TURNS[k / 2], if k % 2 == 0 { 1.0 } else { -1.0 });
            let turn = |x: f64, y: f64| (c * x - s * flip * y, s * x + c * flip * y);
            let (ax, ay) = turn(self.x[j], self.y[j]);
            let (bx, by) = turn(self.x[j + 1], self.y[j + 1]);
            let length = (bx - ax).hypot(by - ay);
            let (tx, ty) = ((bx - ax) / length, (by - ay) / length);
            let (nx, ny) = (ty * flip, -tx * flip); // points out of the ice
            let (ox, oy) = (0.5 * (ax + bx) - px, 0.5 * (ay + by) - py);
            let (d, r2) = (ox * nx + oy * ny, ox * ox + oy * oy);
            if on_it && k == 0 {
                drain += length * ((0.5 * length / WALL).ln() - 1.0);
            } else if r2 > 36.0 * length * length {
                drain += length * 0.5 * (r2 / (WALL * WALL)).ln();
                screen -= length * d / r2;
            } else {
                // close by, integrate along the link exactly
                let (a, b) = ((ax - px) * tx + (ay - py) * ty, (bx - px) * tx + (by - py) * ty);
                let angle = (b / d).atan() - (a / d).atan();
                let f = |t: f64| 0.5 * t * ((t * t + d * d) / (WALL * WALL)).ln() - t;
                drain += f(b) - f(a) + d * angle;
                screen -= angle;
            }
        }
        (drain / X0 / (2.0 * PI), screen / (2.0 * PI))
    }

    /// How sharply each link curves, in 1/µm.
    fn curves(&self) -> Vec<f64> {
        let at = |i: usize| { let (p, q, a, b) = self.bend(i); (q - p) / (0.5 * (a + b)) };
        (0..self.x.len() - 1).map(|i| 0.5 * (at(i) + at(i + 1))).collect()
    }

    /// Solve for the vapor. Laplace's equation can be turned into an equation for the surface
    /// alone: the supersaturation on one link depends on that on all the others.
    pub fn settle(&mut self) {
        let n = self.x.len() - 1;
        let alpha: Vec<f64> = (0..n).map(|i| self.alpha(self.facing(i))).collect();
        let curves = self.curves();
        let mut m = vec![0.0; n * (n + 1)]; // the equations, with what is known in the last column
        for i in 0..n {
            let (px, py) = (0.5 * (self.x[i] + self.x[i + 1]), 0.5 * (self.y[i] + self.y[i + 1]));
            let mut known = self.sigma_far;
            for j in 0..n {
                let (drain, screen) = self.act(j, px, py, i == j);
                m[i * (n + 1) + j] = if i == j { 0.5 } else { 0.0 } - screen - drain * alpha[j];
                known -= drain * alpha[j] * GIBBS_THOMSON * curves[j];
            }
            m[i * (n + 1) + n] = known;
        }
        self.sigma = solve(m, n);
        for i in 0..n { self.sigma[i] -= GIBBS_THOMSON * curves[i] } // what is left to drive growth
    }

    /// The supersaturation anywhere in the air. (Inside the ice it comes out as zero.)
    pub fn air(&self, px: f64, py: f64) -> f64 {
        let curves = self.curves();
        self.sigma_far + (0..self.sigma.len()).map(|j| {
            let (drain, screen) = self.act(j, px, py, false);
            let at_the_ice = self.sigma[j] + GIBBS_THOMSON * curves[j];
            drain * self.alpha(self.facing(j)) * self.sigma[j] + screen * at_the_ice
        }).sum::<f64>()
    }

    /// Grow a little, then let the vapor settle. Where the facets are slow the surface can only
    /// creep, but then the vapor hardly changes either, so it can wait for a few moves.
    pub fn step(&mut self) {
        // The Gibbs-Thomson effect wears down a ripple as short as two links in about this long.
        // Wait any longer, and it goes too far and turns the ripple into a bigger one.
        let k = PI / self.spacing;
        let patience = 1.0 / (V_KIN * GIBBS_THOMSON * k * k) * (1.0 / self.fast + 1.0 / (X0 * k));
        let (start, until) = (self.x[0], self.time + patience);
        for _ in 0..10 {
            self.creep(until - self.time);
            if self.x[0] - start > 0.1 * self.spacing || self.time >= until { break }
        }
        self.respace();
        self.settle();
    }

    /// Move every point outward, for at most this many seconds.
    fn creep(&mut self, longest: f64) {
        let last = self.x.len() - 1;
        let mut moves = vec![];
        let mut dt = longest.min(0.5);
        for i in 0..=last {
            let (before, after, a, b) = self.bend(i);
            let sigma = 0.5 * (self.sigma[i.saturating_sub(1)] + self.sigma[i.min(last - 1)]);
            let middle = 0.5 * (before + after);
            // Between the two links the surface takes every direction from `before` to `after`.
            // Where it bulges the slowest of them wins, and in a dent the fastest.
            let speed = |angle: f64| self.alpha(angle) / (angle - middle).cos();
            let mut best = speed(before);
            let bulge = after > before;
            let mut consider = |v: f64| if (v < best) == bulge { best = v };
            consider(speed(after));
            let (low, high) = (before.min(after), before.max(after));
            for k in -8..=8 {
                let special = FRAC_PI_6 * k as f64; // a facet, or the fast direction between two
                if special > low && special < high { consider(speed(special)) }
            }
            let v = best * V_KIN * sigma;
            moves.push((v, middle));
            // steps run sideways along the facets, and may not overtake the points
            let sideways = 3.0 * self.fast * V_KIN * sigma.abs();
            dt = dt.min(0.4 * a.min(b) / sideways.max(1e-9));
        }
        for (i, (v, angle)) in moves.into_iter().enumerate() {
            self.x[i] += v * dt * angle.cos();
            self.y[i] += v * dt * angle.sin();
        }
        self.y[0] = 0.0;
        let along = self.x[last] * FRAC_PI_6.cos() + self.y[last] * FRAC_PI_6.sin();
        (self.x[last], self.y[last]) = (along * FRAC_PI_6.cos(), along * FRAC_PI_6.sin());
        self.time += dt;
    }

    /// Points drift apart in some places and crowd in others, so add and remove some.
    fn respace(&mut self) {
        let mut i = 0;
        while i + 1 < self.x.len() {
            let length = (self.x[i + 1] - self.x[i]).hypot(self.y[i + 1] - self.y[i]);
            if length > 1.6 * self.spacing {
                self.x.insert(i + 1, 0.5 * (self.x[i] + self.x[i + 1]));
                self.y.insert(i + 1, 0.5 * (self.y[i] + self.y[i + 1]));
            } else if length < 0.5 * self.spacing && self.x.len() > 7 {
                let gone = if i + 2 == self.x.len() { i } else { i + 1 };
                if gone == 0 { i += 1; continue }
                self.x.remove(gone);
                self.y.remove(gone);
            } else {
                i += 1;
            }
        }
    }
}

/// Gaussian elimination.
fn solve(mut m: Vec<f64>, n: usize) -> Vec<f64> {
    let w = n + 1;
    for k in 0..n {
        let best = (k..n).max_by(|&a, &b| m[a * w + k].abs().total_cmp(&m[b * w + k].abs())).unwrap();
        if best != k { for j in k..w { m.swap(k * w + j, best * w + j) } }
        let (top, rest) = m.split_at_mut((k + 1) * w);
        let pivot = &top[k * w..];
        for row in rest.chunks_exact_mut(w) {
            let f = row[k] / pivot[k];
            for j in k..w { row[j] -= f * pivot[j] }
        }
    }
    let mut x = vec![0.0; n];
    for k in (0..n).rev() {
        x[k] = (m[k * w + n] - (k + 1..n).map(|j| m[k * w + j] * x[j]).sum::<f64>()) / m[k * w + k];
    }
    x
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_circle_matches_the_exact_solution() {
        for alpha in [1.0, 0.01] {
            let circle = Front::new(5.0, 0.1, 0.1, alpha, alpha);
            let limit = X0 / (5.0 * (WALL / 5.0).ln());
            let melts = GIBBS_THOMSON / 5.0; // what a curved surface needs just to stay as it is
            let exact = (0.1 - melts) / (1.0 + alpha / limit);
            for sigma in &circle.sigma { assert!((sigma / exact - 1.0).abs() < 0.002) }
            // from there it rises like a logarithm, to 0.1 at the wall
            for r in [6.0f64, 20.0, 200.0] {
                let there = 0.1 - (0.1 - melts - exact) * (WALL / r).ln() / (WALL / 5.0).ln();
                assert!((circle.air(r * 0.8, r * 0.6) / there - 1.0).abs() < 0.002);
            }
            assert!(circle.air(1.0, 2.0).abs() < 1e-3);
        }
    }

    /// How far the middle of a side has fallen behind that of a perfect hexagon.
    fn lag(slow: f64, spacing: f64, size: f64) -> f64 {
        let mut front = Front::new(5.0, spacing, 0.05, slow, 1.0);
        while front.x[0] < size { front.step() }
        let last = front.x.len() - 1;
        1.0 - front.x[last].hypot(front.y[last]) / (size * FRAC_PI_6.cos())
    }

    #[test]
    fn slow_facets_stay_flat_until_the_crystal_is_too_big() {
        assert!(lag(0.1, 0.5, 10.0) < 0.01);
        assert!(lag(0.1, 0.5, 40.0) > 0.15); // well past 1.7 / 0.1 = 17 µm
        assert!(lag(0.01, 1.0, 20.0) < 0.001);
    }
}
