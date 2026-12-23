//! Plates and columns, with every hexagon replaced by a circle.
//!
//! The same model as `cylinder.py`, with two refinements. The air goes on forever instead of
//! stopping at the edge of the grid, and thin edges evaporate more easily.

#[cfg(target_family = "wasm")]
mod web; // the functions the web page calls

use std::f64::consts::{PI, SQRT_2};

const X0: f64 = 0.145; // µm, in ordinary air
const V_KIN: f64 = 208.0; // µm/s at -15 °C. It only sets the clock
const GIBBS_THOMSON: f64 = 0.001; // µm. A layer this thin would evaporate even in moist air

/// How hard it is to start a new layer on the sides and on the faces, `cold` degrees below zero.
/// Libbrecht's fits (arXiv 2306.13087), for wide facets or for narrow ones.
pub fn barriers(cold: f64, narrow: bool) -> (f64, f64) {
    let dip = |depth: f64, at: f64, width: f64| match narrow {
        true => 1.0 - depth * (-(cold / at).log10().powi(2) / width).exp(),
        false => 1.0,
    };
    let sides = (0.015 * cold.powi(2) + 0.02 * cold.powf(0.6)) * dip(0.95, 14.4, 0.06);
    let faces = (0.02 * cold.powf(1.75) + 0.3) * dip(0.87, 4.5, 0.07);
    (sides / 100.0, faces / 100.0)
}

#[derive(Clone, Copy, PartialEq)]
enum Cell {
    Ice,
    Air,
    /// These touch the ice. On a facet it takes a barrier to start a new layer, and the extra
    /// supersaturation is what a facet this narrow needs just to keep from evaporating.
    Facet { barrier: f64, extra: f64 },
    Corner,
}

impl Cell {
    /// The share of the vapor that sticks, where 1 means every molecule that hits the ice.
    fn sticks(self, sigma: f64) -> f64 {
        match self {
            Cell::Facet { barrier, extra } if sigma > extra => {
                (-barrier / (sigma - extra)).exp() * (sigma - extra) / sigma
            }
            Cell::Corner => SQRT_2, // corners are rough, and a slope is longer than it is wide
            _ => 0.0,
        }
    }
}

pub struct Crystal {
    /// Cells outward from the axis, and up from the middle. The lower half is a mirror image.
    pub nr: usize,
    pub nz: usize,
    pub dx: f64, // size of a cell in µm
    pub sigma_far: f64,
    pub barriers: (f64, f64),
    pub froze: Vec<f32>, // when each cell froze, in seconds, or -1
    pub sigma: Vec<f64>,
    pub time: f64,
    pub radius: usize,
    pub height: usize,
    cells: Vec<Cell>,
    filled: Vec<f64>,
    uptake: f64, // how much vapor the whole crystal takes in
}

impl Crystal {
    pub fn new(nr: usize, nz: usize, dx: f64, sigma_far: f64, barriers: (f64, f64)) -> Self {
        let cells = nr * nz;
        let mut crystal = Crystal {
            nr, nz, dx, sigma_far, barriers, time: 0.0, radius: 0, height: 0, uptake: 0.0,
            froze: vec![-1.0; cells], sigma: vec![sigma_far; cells],
            cells: vec![Cell::Air; cells], filled: vec![0.0; cells],
        };
        crystal.seed((1.2 / dx).round() as usize, (0.9 / dx).round() as usize);
        crystal
    }

    /// Start from a stub of ice this many cells in radius and half this many tall.
    fn seed(&mut self, radius: usize, height: usize) {
        for r in 0..radius { for z in 0..height { self.freeze(r, z) } }
        self.look();
        self.settle(1e-5, 20000);
    }

    fn freeze(&mut self, r: usize, z: usize) {
        let i = r * self.nz + z;
        (self.cells[i], self.froze[i], self.sigma[i]) = (Cell::Ice, self.time as f32, 0.0);
        (self.radius, self.height) = (self.radius.max(r + 1), self.height.max(z + 1));
    }

    fn ice(&self, r: isize, z: isize) -> bool {
        let z = if z < 0 { -1 - z } else { z };
        r >= 0 && self.cells[r as usize * self.nz + z as usize] == Cell::Ice
    }

    /// Find out what kind of surface each cell touches.
    fn look(&mut self) {
        for r in 0..=self.radius.min(self.nr - 2) {
            for z in 0..=self.height.min(self.nz - 2) {
                let (i, r, z) = (r * self.nz + z, r as isize, z as isize);
                if self.cells[i] == Cell::Ice { continue }
                let across = self.ice(r - 1, z) || self.ice(r + 1, z);
                let along = self.ice(r, z - 1) || self.ice(r, z + 1);
                self.cells[i] = match (across, along) {
                    (true, true) => Cell::Corner,
                    (false, false) => Cell::Air,
                    (true, false) => {
                        let d = if self.ice(r - 1, z) { -1 } else { 1 };
                        self.facet(self.barriers.0, |k| self.ice(r + d, z + k) && !self.ice(r, z + k))
                    }
                    (false, true) => {
                        let d = if self.ice(r, z - 1) { -1 } else { 1 };
                        self.facet(self.barriers.1, |k| {
                            let r = if r + k < 0 { -1 - r - k } else { r + k }; // across the axis
                            self.ice(r, z + d) && !self.ice(r, z)
                        })
                    }
                }
            }
        }
    }

    /// Walk along a facet both ways to see how wide it is. Past ten cells it hardly matters.
    fn facet(&self, barrier: f64, goes_on: impl Fn(isize) -> bool) -> Cell {
        let left = (1..10).take_while(|&k| goes_on(-k)).count();
        let right = (1..10).take_while(|&k| goes_on(k)).count();
        let width = (left + right + 1) as f64 * self.dx;
        Cell::Facet { barrier, extra: 2.0 * GIBBS_THOMSON / width }
    }

    /// Let the vapor settle. Every cell becomes the average of its neighbors, over and over, and
    /// the ones that touch the ice lose some of theirs to it.
    fn settle(&mut self, tolerance: f64, most: usize) {
        let (nr, nz) = (self.nr, self.nz);
        for _ in 0..most {
            self.fill_edge();
            let mut change: f64 = 0.0;
            for color in 0..2 {
                for r in 0..nr - 1 {
                    let outward = 1.0 + 0.5 / (r as f64 + 0.5); // that side of the cell is longer
                    for z in ((r + color) % 2..nz - 1).step_by(2) {
                        let i = r * nz + z;
                        let (cell, here) = (self.cells[i], self.sigma[i]);
                        if cell == Cell::Ice { continue }
                        // ice counts as having the same supersaturation as the cell itself
                        let look = |j: usize| if self.cells[j] == Cell::Ice { here } else { self.sigma[j] };
                        let inside = if r > 0 { look(i - nz) } else { here };
                        let below = if z > 0 { look(i - 1) } else { here };
                        let sum = outward * look(i + nz) + (2.0 - outward) * inside + below + look(i + 1);
                        let new = match cell {
                            // overshoot to get there sooner, but not past zero
                            Cell::Air => (here + 1.8 * (sum / 4.0 - here)).max(0.0),
                            _ => sum / (4.0 + cell.sticks(here) * self.dx / X0),
                        };
                        change = change.max((new - here).abs());
                        self.sigma[i] = new;
                    }
                }
            }
            if change < tolerance * self.sigma_far { break }
        }
    }

    /// Seen from the edge of the grid the crystal is a point that takes in vapor. There the
    /// supersaturation is what it is far away, less a bit that falls off as 1 / distance.
    fn fill_edge(&mut self) {
        let (nr, nz) = (self.nr, self.nz);
        let mut uptake = 0.0;
        for r in 0..=self.radius.min(nr - 2) {
            for z in 0..=self.height.min(nz - 2) {
                let i = r * nz + z;
                let area = 4.0 * PI * (r as f64 + 0.5) * self.dx * self.dx; // both halves
                uptake += self.cells[i].sticks(self.sigma[i]) * self.sigma[i] * area;
            }
        }
        // The edge depends on the uptake and the uptake on the edge. In a hurry they chase each other.
        self.uptake += 0.05 * (uptake - self.uptake);
        let reach = self.uptake / (4.0 * PI * X0 * self.dx);
        let at = |r: usize, z: usize| self.sigma_far - reach / (r as f64 + 0.5).hypot(z as f64 + 0.5);
        let edge = (0..nz).map(|z| (nr - 1, z)).chain((0..nr).map(|r| (r, nz - 1)));
        for (r, z) in edge { self.sigma[r * nz + z] = at(r, z).max(0.0) }
    }

    /// Grow until one more cell is full. Then let the vapor settle again.
    pub fn step(&mut self) {
        let speeds: Vec<(usize, f64)> = (0..self.cells.len())
            .map(|i| (i, self.cells[i].sticks(self.sigma[i]) * V_KIN * self.sigma[i] / self.dx))
            .filter(|&(_, speed)| speed > 0.0).collect();
        let wait = speeds.iter().map(|&(i, v)| (1.0 - self.filled[i]) / v).fold(f64::INFINITY, f64::min);
        if self.radius + 2 > self.nr || self.height + 2 > self.nz || !wait.is_finite() { return }
        self.time += wait;
        for (i, v) in speeds {
            self.filled[i] += v * wait;
            if self.filled[i] > 1.0 - 1e-9 { self.freeze(i / self.nz, i % self.nz) }
        }
        self.look();
        self.settle(1e-4, 300);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Height over width of a crystal grown to 8 µm in air of 1% supersaturation.
    fn shape(cold: f64, narrow: bool) -> f64 {
        let mut crystal = Crystal::new(26, 26, 0.5, 0.01, barriers(cold, narrow));
        while crystal.radius < 16 && crystal.height < 16 { crystal.step() }
        crystal.height as f64 / crystal.radius as f64
    }

    #[test]
    fn wide_facets_change_their_mind_once() {
        for cold in [1.0, 5.0, 8.0] { assert!(shape(cold, false) < 0.95) }
        for cold in [15.0, 20.0, 30.0] { assert!(shape(cold, false) > 1.3) }
    }

    #[test]
    fn narrow_facets_give_plates_columns_plates_columns() {
        assert!(shape(2.0, true) < 0.7);
        assert!(shape(5.0, true) > 1.1);
        assert!(shape(15.0, true) < 0.4);
        assert!(shape(30.0, true) > 2.0);
    }

    #[test]
    fn a_small_grid_does_as_well_as_a_large_one() {
        let [small, large] = [36, 72].map(|cells| {
            let mut crystal = Crystal::new(cells, cells, 0.5, 0.16, barriers(12.0, false));
            while crystal.radius < 24 && crystal.height < 24 { crystal.step() }
            crystal.time
        });
        assert!((small / large - 1.0).abs() < 0.08, "{small} {large}");
    }

    #[test]
    fn a_ball_takes_in_as_much_as_the_exact_solution_says() {
        let (cells, dx, radius) = (40, 0.5, 20);
        let mut crystal = Crystal::new(cells, cells, dx, 0.1, (0.0, 0.0));
        for r in 0..radius {
            for z in 0..radius {
                if (r as f64 + 0.5).hypot(z as f64 + 0.5) < radius as f64 { crystal.freeze(r, z) }
            }
        }
        crystal.look();
        crystal.settle(1e-6, 20000);
        // alpha = 1 everywhere, so the air is what holds it back: 4 pi R sigma X0 / (1 + X0 / R)
        let r = radius as f64 * dx;
        let exact = 4.0 * PI * r * 0.1 * X0 / (1.0 + X0 / r);
        // slightly too much, because this ball is made of steps
        assert!((crystal.uptake / exact - 1.022).abs() < 0.01);
    }
}
