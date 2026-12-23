//! Reiter's automaton: the rule of `reiter.py`, fast enough to watch.

#[cfg(target_family = "wasm")]
mod web; // the functions the web page calls

/// The neighbors of a cell. Cell (q, r) sits at x = q + r/2, y = r * sqrt(3)/2.
const NEAR: [(i32, i32); 6] = [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)];

pub struct Flake {
    /// The world is a hexagon with this many rings of cells. Beyond it the air never changes.
    pub size: i32,
    pub water: Vec<f64>,
    pub froze: Vec<f32>, // the step at which each cell froze, or -1
    pub steps: u32,
    free: Vec<f64>, // 0 in cells that are ice or touch it, and 1 where vapor can move
    vapor: Vec<f64>,
}

/// The hexagon is stored in a square, with a spare cell on every side.
fn place(size: i32, q: i32, r: i32) -> usize {
    ((r + size + 1) * (2 * size + 3) + q + size + 1) as usize
}

/// The part of a row that lies inside the hexagon.
fn row(size: i32, r: i32) -> std::ops::RangeInclusive<i32> {
    (-size).max(-size - r)..=size.min(size - r)
}

impl Flake {
    pub fn new(size: i32, beta: f64) -> Self {
        let cells = (2 * size as usize + 3).pow(2);
        let mut flake = Flake {
            size, steps: 0,
            water: vec![beta; cells], froze: vec![-1.0; cells],
            free: vec![1.0; cells], vapor: vec![beta; cells],
        };
        flake.water[place(size, 0, 0)] = 1.0;
        flake.freeze(0, 0);
        flake
    }

    fn freeze(&mut self, q: i32, r: i32) {
        self.froze[place(self.size, q, r)] = self.steps as f32;
        self.free[place(self.size, q, r)] = 0.0;
        for (a, b) in NEAR { self.free[place(self.size, q + a, r + b)] = 0.0 }
    }

    /// `alpha` is how fast vapor spreads, and `gamma` the extra water that reaches the surface.
    pub fn step(&mut self, alpha: f64, gamma: f64) {
        let size = self.size;
        self.steps += 1;
        for i in 0..self.water.len() { self.vapor[i] = self.water[i] * self.free[i] }
        for r in -size..=size {
            let cells = row(size, r);
            let (first, count) = (*cells.start(), cells.count());
            let slice = |q, r| &self.vapor[place(size, first + q, r)..][..count];
            let here = slice(0, r);
            let [a, b, c, d, e, f] = NEAR.map(|(q, up)| slice(q, r + up));
            let water = &mut self.water[place(size, first, r)..][..count];
            let free = &self.free[place(size, first, r)..][..count];
            for i in 0..count {
                let around = a[i] + b[i] + c[i] + d[i] + e[i] + f[i];
                let spread = here[i] + alpha / 12.0 * (around - 6.0 * here[i]);
                water[i] = (1.0 - free[i]) * (water[i] + gamma) + spread;
            }
        }
        for r in -size..=size {
            for q in row(size, r) {
                let i = place(size, q, r);
                if self.water[i] >= 1.0 && self.froze[i] < 0.0 { self.freeze(q, r) }
            }
        }
    }

    /// Change the weather: multiply all the vapor that is still free to move.
    pub fn moisten(&mut self, factor: f64) {
        for i in 0..self.water.len() {
            if self.free[i] > 0.0 { self.water[i] *= factor }
        }
    }

    /// Breathe on it: add vapor to the air within `reach` cells of a point, up to 0.6.
    pub fn breathe(&mut self, q: f64, r: f64, reach: f64, amount: f64) {
        for s in -self.size..=self.size {
            for p in row(self.size, s) {
                let (a, b, i) = (p as f64 - q, s as f64 - r, place(self.size, p, s));
                let nearness = 1.0 - (a * a + a * b + b * b).sqrt() / reach;
                if nearness > 0.0 && self.free[i] > 0.0 && self.water[i] < 0.6 {
                    self.water[i] = (self.water[i] + amount * nearness).min(0.6);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn first_ring_freezes_on_step_5() {
        let mut flake = Flake::new(20, 0.35);
        let beside_the_seed = place(20, 1, 0);
        for expected in [0.564, 0.71, 0.84, 0.96, 1.07] {
            flake.step(2.44, 0.001);
            assert!((flake.water[beside_the_seed] - expected).abs() < 0.006);
        }
        assert_eq!(flake.froze[beside_the_seed], 5.0);
    }

    #[test]
    fn arms_grow_one_cell_every_13_steps() {
        let mut flake = Flake::new(120, 0.35);
        while flake.froze[place(120, 60, 0)] < 0.0 { flake.step(2.44, 0.001) }
        for q in 20..60 {
            assert_eq!(flake.froze[place(120, q + 1, 0)] - flake.froze[place(120, q, 0)], 13.0);
        }
    }

    #[test]
    fn without_vapor_it_stays_a_hexagon() {
        let mut flake = Flake::new(12, 0.0);
        for _ in 0..1050 { flake.step(2.44, 0.01) } // one ring every 100 steps
        for r in -12..=12 {
            for q in row(12, r) {
                let ring = q.abs().max(r.abs()).max((q + r).abs());
                assert_eq!(flake.froze[place(12, q, r)] >= 0.0, ring <= 10);
            }
        }
    }
}
