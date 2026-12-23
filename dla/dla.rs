//! Diffusion-limited aggregation: walkers wander until they hit the crystal, and freeze there.
//!
//! `dla.py` lets them stop anywhere. Here they land on a hexagonal grid, which makes two more
//! experiments possible: letting walkers bounce off, and waiting for several to hit the same cell.

#[cfg(target_family = "wasm")]
mod web; // the functions the web page calls

use std::f64::consts::PI;

/// The neighbors of a cell. Cell (q, r) sits at x = q + r/2, y = r * sqrt(3)/2.
const NEAR: [(i32, i32); 6] = [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)];
const SIGHT: i32 = 25; // how far from the ice a cell still knows the distance to it

pub struct Cluster {
    pub limit: f64,      // the grid holds a crystal of this radius
    pub size: i32,       // which takes a grid of 2 * size + 1 cells on a side
    pub froze: Vec<f32>, // the order in which the cells froze, or -1
    pub cells: usize,
    pub radius: f64,
    pub stickiness: f64, // the chance that a walker stays where it hits
    pub hits: u32,       // how many have to hit a cell before it freezes
    pub path: Vec<[f32; 3]>, // of the last walker: x, y, and how far it jumped from there
    waiting: Vec<u32>,
    distance: Vec<u8>, // to the nearest ice, or a little less
    random: u64,
}

impl Cluster {
    pub fn new(limit: f64, stickiness: f64, hits: u32, seed: u32) -> Self {
        let size = ((limit + 10.0) / HEIGHT) as i32;
        let cells = (2 * size as usize + 1).pow(2);
        let mut cluster = Cluster {
            limit, size, stickiness, hits, froze: vec![-1.0; cells], cells: 0, radius: 0.0,
            path: vec![], waiting: vec![0; cells], distance: vec![SIGHT as u8; cells],
            random: (seed as u64 + 1) * 0x9E3779B97F4A7C15,
        };
        cluster.freeze(0, 0);
        cluster
    }

    fn place(&self, q: i32, r: i32) -> usize {
        ((r + self.size) * (2 * self.size + 1) + q + self.size) as usize
    }

    /// A random number between 0 and 1.
    fn chance(&mut self) -> f64 {
        self.random ^= self.random << 13;
        self.random ^= self.random >> 7;
        self.random ^= self.random << 17;
        (self.random >> 11) as f64 / (1u64 << 53) as f64
    }

    fn freeze(&mut self, q: i32, r: i32) {
        let here = self.place(q, r);
        self.froze[here] = self.cells as f32;
        self.cells += 1;
        let (x, y) = middle(q, r);
        self.radius = self.radius.max(length(x, y));
        for b in -2 * SIGHT..=2 * SIGHT {
            for a in -2 * SIGHT..=2 * SIGHT {
                let (x, y) = middle(a, b);
                let far = length(x, y) as i32;
                if far < SIGHT && (q + a).abs() <= self.size && (r + b).abs() <= self.size {
                    let there = self.place(q + a, r + b);
                    self.distance[there] = self.distance[there].min(far as u8);
                }
            }
        }
    }

    /// Release one walker on a circle around the crystal, and follow it until it sticks.
    pub fn walk(&mut self) {
        if self.radius >= self.limit { return }
        let start = self.radius + 5.0;
        let angle = 2.0 * PI * self.chance();
        let (mut x, mut y) = (start * angle.cos(), start * angle.sin());
        self.path.clear();
        loop {
            let far = length(x, y);
            if far > start + 1.0 {
                // It has strayed. Sooner or later it comes back to the circle, so put it where it
                // would have arrived.
                self.path.push([x as f32, y as f32, 0.0]);
                let spread = (far - start) / (far + start) * (PI * (self.chance() - 0.5)).tan();
                let (s, c) = (2.0 * spread.atan()).sin_cos();
                (x, y) = ((x * c - y * s) * start / far, (x * s + y * c) * start / far);
                continue;
            }
            let (q, r) = cell(x, y);
            let here = self.place(q, r);
            let gap = self.distance[here] as f64;
            if gap >= 2.0 {
                // Nothing is closer than `gap`, so jump that far in one go. (Not quite that far,
                // since the walker may not be in the middle of its cell.)
                self.path.push([x as f32, y as f32, gap as f32 - 1.2]);
                let (s, c) = (2.0 * PI * self.chance()).sin_cos();
                (x, y) = (x + (gap - 1.2) * c, y + (gap - 1.2) * s);
                continue;
            }
            // Next to the ice. Take a single step, which may run into it.
            (x, y) = middle(q, r);
            self.path.push([x as f32, y as f32, 0.0]);
            let (a, b) = NEAR[(self.chance() * 6.0) as usize];
            if self.froze[self.place(q + a, r + b)] < 0.0 {
                (x, y) = middle(q + a, r + b);
            } else if self.chance() < self.stickiness {
                self.waiting[here] += 1;
                if self.waiting[here] >= self.hits { self.freeze(q, r) }
                return;
            }
        }
    }
}

const HEIGHT: f64 = 0.8660254037844386; // of a row of cells

fn length(x: f64, y: f64) -> f64 { (x * x + y * y).sqrt() }

fn middle(q: i32, r: i32) -> (f64, f64) { (q as f64 + r as f64 / 2.0, r as f64 * HEIGHT) }

/// The cell that a point lies in.
fn cell(x: f64, y: f64) -> (i32, i32) {
    let (q, r) = (x - y / HEIGHT / 2.0, y / HEIGHT);
    let (a, b, c) = (q.round(), r.round(), (-q - r).round());
    // a + b + c should be 0. If rounding spoiled that, fix the one that moved the most.
    let (da, db, dc) = ((a - q).abs(), (b - r).abs(), (c + q + r).abs());
    if da > db && da > dc { ((-b - c) as i32, b as i32) }
    else if db > dc { (a as i32, (-a - c) as i32) }
    else { (a as i32, b as i32) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn grows_with_the_dimension_of_dla() {
        let (mut small, mut large) = (0.0, 0.0);
        for seed in 0..12 {
            let mut cluster = Cluster::new(160.0, 1.0, 1, seed);
            while cluster.radius < 20.0 { cluster.walk() }
            small += cluster.cells as f64;
            while cluster.radius < 160.0 { cluster.walk() }
            large += cluster.cells as f64;
        }
        let dimension = (large / small).ln() / 8f64.ln();
        assert!((dimension - 1.71).abs() < 0.08, "{dimension}");
    }

    #[test]
    fn bouncing_off_makes_it_compact() {
        let cells = |stickiness| {
            let mut cluster = Cluster::new(40.0, stickiness, 1, 1);
            while cluster.radius < 40.0 { cluster.walk() }
            cluster.cells
        };
        assert!(cells(0.02) > 2 * cells(1.0));
    }

    #[test]
    fn waiting_for_more_hits_quiets_the_noise() {
        // compare the longest arm with the shortest, over the six sixths of the crystal
        let unevenness = |hits| {
            let mut cluster = Cluster::new(60.0, 1.0, hits, 1);
            while cluster.radius < 60.0 { cluster.walk() }
            let mut arms = [0.0f64; 6];
            for q in -60..=60 {
                for r in -60..=60 {
                    let (x, y) = middle(q, r);
                    if cluster.froze[cluster.place(q, r)] < 0.0 { continue }
                    let sixth = (y.atan2(x) / (PI / 3.0) + 6.0) as usize % 6;
                    arms[sixth] = arms[sixth].max(length(x, y));
                }
            }
            60.0 / arms.into_iter().fold(60.0, f64::min)
        };
        assert!(unevenness(1) > 1.2);
        assert!(unevenness(50) < 1.2);
    }
}
