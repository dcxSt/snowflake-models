//! Kelly and Boyer's model: the grid of the snowfakes, with rules derived from the physics.
//!
//! The same model as `kelly_boyer.py`. Only 1/24 of the crystal is computed, since the arms are
//! all alike, each arm is its own mirror image, and so are top and bottom.

#[cfg(target_family = "wasm")]
mod web; // the functions the web page calls

const X0: f64 = 0.145; // µm, in ordinary air
const V_KIN: f64 = 208.0; // µm/s, at -15 °C

/// How well a surface catches the molecules that hit it.
#[derive(Clone, Copy)]
pub enum Sticking {
    Fixed(f64),
    /// The chance of starting a new layer, which gets better in moister air: exp(-barrier / sigma)
    Barrier(f64),
}

impl Sticking {
    fn alpha(self, sigma: f64) -> f64 {
        match self {
            Sticking::Fixed(alpha) => alpha,
            Sticking::Barrier(barrier) => (-barrier / sigma.max(1e-12)).exp(),
        }
    }
}

pub struct Crystal {
    pub dx: f64,        // size of a cell in µm
    pub sigma_far: f64, // supersaturation far away
    pub face: Sticking, // the flat top and bottom
    pub side: Sticking, // the six sides. Corners between the two always have alpha = 1
    /// The columns of the wedge, ring by ring: [q, r] with q >= r >= 0.
    pub columns: Vec<[u32; 2]>,
    pub rings: usize,
    pub layers: usize, // layer 0 is the middle
    pub air: usize,    // how much air to compute around the crystal, at the least
    neighbors: Vec<[u32; 6]>,
    pub sigma: Vec<f64>,
    pub filled: Vec<f64>,
    pub froze: Vec<f32>, // when each cell froze, in seconds, or -1
    surface: Vec<u32>,   // cells that touch the ice
    beside: Vec<u8>,     // frozen neighbors in the layer
    stacked: Vec<u8>,    // frozen neighbors above and below
    uptake: f64,         // how much vapor the whole crystal takes in
    pub time: f64,
    pub cells: usize, // frozen so far, counting every copy
    pub radius: usize,
    pub height: usize,
}

/// The cell of the wedge that (q, r) is a rotated or mirrored copy of.
fn fold(q: i32, r: i32) -> [u32; 2] {
    let mut c = [q.unsigned_abs(), r.unsigned_abs(), (q + r).unsigned_abs()];
    c.sort();
    [c[1], c[0]]
}

/// Its place in the list of columns. Ring n holds n/2 + 1 of them.
fn place([q, r]: [u32; 2]) -> usize {
    let n = (q + r) as usize;
    n + (n / 2) * (n.saturating_sub(1) / 2) + r as usize
}

impl Crystal {
    pub fn new(rings: usize, layers: usize, dx: f64, sigma_far: f64, face: Sticking, side: Sticking) -> Self {
        let mut columns = vec![];
        for n in 0..=rings as u32 {
            for r in 0..=n / 2 { columns.push([n - r, r]) }
        }
        let neighbors = columns.iter().enumerate().map(|(i, &[q, r])| {
            let (q, r) = (q as i32, r as i32);
            [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)].map(|(a, b)| {
                let j = place(fold(q + a, r + b));
                if j < columns.len() { j as u32 } else { i as u32 }
            })
        }).collect();
        let n = columns.len() * layers;
        let mut crystal = Crystal {
            dx, sigma_far, face, side, columns, rings, layers, air: 12, neighbors,
            sigma: vec![sigma_far; n], filled: vec![0.0; n], froze: vec![-1.0; n], surface: vec![],
            beside: vec![0; n], stacked: vec![0; n], uptake: 0.0,
            time: 0.0, cells: 0, radius: 0, height: 0,
        };
        for (q, z) in [(0, 0), (1, 0), (0, 1), (1, 1)] { crystal.freeze(place([q, 0]), z) } // 21 cells
        crystal.surface.retain(|&i| crystal.froze[i as usize] < 0.0);
        crystal.settle(1e-6, 5000);
        crystal
    }

    /// Move it to other weather.
    pub fn change(&mut self, sigma_far: f64, face: Sticking, side: Sticking) {
        let ratio = sigma_far / self.sigma_far;
        for s in &mut self.sigma { *s *= ratio } // not the answer yet, but closer to it
        self.uptake *= ratio;
        (self.sigma_far, self.face, self.side) = (sigma_far, face, side);
        self.settle(1e-3, 200);
    }

    fn copies(&self, c: usize, z: usize) -> usize {
        let [q, r] = self.columns[c];
        (if q == 0 { 1 } else if r == 0 || q == r { 6 } else { 12 }) * if z > 0 { 2 } else { 1 }
    }

    fn freeze(&mut self, c: usize, z: usize) {
        let h = self.layers;
        self.froze[c * h + z] = self.time as f32;
        self.sigma[c * h + z] = 0.0;
        self.cells += self.copies(c, z);
        self.radius = self.radius.max((self.columns[c][0] + self.columns[c][1]) as usize);
        self.height = self.height.max(z);
        let mut touch: Vec<_> = self.neighbors[c].iter().map(|&n| (n as usize, z)).collect();
        if z + 1 < h { touch.push((c, z + 1)) }
        if z > 0 { touch.push((c, z - 1)) }
        for (c, z) in touch {
            let i = c * h + z;
            let is_ice = |c: usize, z: usize| (self.froze[c * h + z] >= 0.0) as u8;
            self.beside[i] = self.neighbors[c].iter().map(|&n| is_ice(n as usize, z)).sum();
            // the layer below the middle one is a copy of the layer above it
            self.stacked[i] = is_ice(c, (z + 1).min(h - 1)) + is_ice(c, if z > 0 { z - 1 } else { 1 });
            if self.froze[i] < 0.0 && !self.surface.contains(&(i as u32)) { self.surface.push(i as u32) }
        }
    }

    /// How fast a surface cell drains its vapor (K in the paper), given its frozen neighbors.
    fn drain(&self, i: usize) -> f64 {
        let k = self.dx / X0;
        let sideways = k * 2.0 / 3f64.sqrt();
        match (self.beside[i], self.stacked[i]) {
            (0, _) => k * self.face.alpha(self.sigma[i]),
            (1 | 2, 0) => sideways * self.side.alpha(self.sigma[i]),
            _ => sideways, // a corner or a hollow, where molecules always find a hold
        }
    }

    /// How much less vapor there is at a point far out, for every unit that the crystal takes in.
    ///
    /// From there the crystal looks like a spheroid, a squashed or stretched ball, as wide and as
    /// tall as it is itself. The answer is the same all over any larger spheroid with the same foci,
    /// so find the one that goes through the point. (Very far away this is 1/distance.)
    fn shadow(&self, c: usize, z: usize) -> f64 {
        let [q, r] = self.columns[c].map(|a| a as f64);
        let (across, up) = (q * q + r * r + q * r, (z * z) as f64);
        let foci = (self.radius as f64 + 0.5).powi(2) - (self.height as f64 + 0.5).powi(2);
        let b = across + up - foci;
        let tall = ((b + (b * b + 4.0 * foci * up).sqrt()) / 2.0).sqrt();
        let f = foci.abs().sqrt().max(1e-6);
        let sum = if foci > 0.0 { (f / tall).atan() / f } else { (f / tall).atanh() / f };
        sum * 3f64.sqrt() / 2.0 / (4.0 * std::f64::consts::PI) // (sqrt(3)/2 is the volume of a cell)
    }

    /// Let the vapor settle: every cell becomes the average of its neighbors, over and over,
    /// except that cells touching the ice lose some of theirs to it.
    fn settle(&mut self, tolerance: f64, most: usize) -> usize {
        let h = self.layers;
        let mut touches = vec![false; self.sigma.len()];
        for &i in &self.surface { touches[i as usize] = true }
        // Compute only the air near the crystal, up to this ring and this layer.
        let rim = self.rings.min(self.radius * 6 / 5 + self.air);
        let lid = (h - 1).min(self.height * 6 / 5 + self.air);
        let [inner, outer] = [rim, rim + 1].map(|ring| place([ring as u32, 0]));
        let edge: Vec<_> = (0..outer)
            .flat_map(|c| (if c < inner { lid } else { 0 }..=lid).map(move |z| (c, z)))
            .map(|(c, z)| (c * h + z, self.shadow(c, z))).collect();
        for sweep in 1..=most {
            let uptake: f64 = self.surface.iter().map(|&i| {
                let i = i as usize;
                self.drain(i) * self.sigma[i] * self.copies(i / h, i % h) as f64
            }).sum();
            // The edge depends on the uptake and the uptake on the edge. In a hurry they chase each other.
            self.uptake += 0.05 * (uptake - self.uptake);
            for &(i, shadow) in &edge { self.sigma[i] = (self.sigma_far - self.uptake * shadow).max(0.0) }

            let mut change: f64 = 0.0;
            for c in 0..inner {
                let near = self.neighbors[c].map(|n| n as usize * h);
                for z in 0..lid {
                    let i = c * h + z;
                    if self.froze[i] >= 0.0 { continue }
                    let s = &self.sigma;
                    let old = s[i];
                    let sum = 2.0 / 3.0 * near.iter().map(|&n| s[n + z]).sum::<f64>()
                        + s[i + 1] + s[if z > 0 { i - 1 } else { i + 1 }];
                    let new = if touches[i] {
                        // a neighbor that is ice sends back what it doesn't keep
                        let bounce = (self.beside[i] as f64 * 2.0 / 3.0 + self.stacked[i] as f64) * old;
                        (sum + bounce) / (6.0 + self.drain(i))
                    } else {
                        // Overshooting a little gets there sooner, but it must not pass zero.
                        (old + 1.7 * (sum / 6.0 - old)).max(0.0)
                    };
                    change = change.max((new - old).abs());
                    self.sigma[i] = new;
                }
            }
            if change < tolerance * self.sigma_far { return sweep }
        }
        most
    }

    /// Grow until one more cell is full. Then let the vapor settle again.
    pub fn step(&mut self) -> usize {
        // a cell that drains K * sigma fills up at K * sigma * X0 * v_kin / dx² per second
        let speed = |s: &Self, i: usize| s.drain(i) * s.sigma[i] * X0 * V_KIN / (s.dx * s.dx);
        let wait = self.surface.iter().map(|&i| i as usize)
            .map(|i| (1.0 - self.filled[i]) / speed(self, i)).fold(f64::INFINITY, f64::min);
        if !wait.is_finite() { return 0 }
        self.time += wait;
        let mut full = vec![];
        for k in 0..self.surface.len() {
            let i = self.surface[k] as usize;
            self.filled[i] += speed(self, i) * wait;
            if self.filled[i] > 1.0 - 1e-9 { full.push(i) }
        }
        for i in full { self.freeze(i / self.layers, i % self.layers) }
        self.surface.retain(|&i| self.froze[i as usize] < 0.0);
        self.settle(1e-3, 200)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn grow(sigma_far: f64, face: Sticking, side: Sticking) -> Crystal {
        let mut crystal = Crystal::new(24, 16, 1.0, sigma_far, face, side);
        while crystal.radius < 12 && crystal.height < 8 { crystal.step(); }
        crystal
    }

    #[test]
    fn ten_times_the_humidity_is_the_same_film_ten_times_faster() {
        let [dry, moist] = [0.01, 0.1].map(|s| grow(s, Sticking::Fixed(0.1), Sticking::Fixed(0.7)));
        assert!((dry.time / moist.time - 10.0).abs() < 1e-3);
        for (a, b) in dry.froze.iter().zip(&moist.froze) { assert!((a - 10.0 * b).abs() < 0.01 || a == b) }
    }

    #[test]
    fn a_little_air_and_a_rough_answer_are_enough() {
        // With five times as much air around it, and settled a hundred times more carefully, this
        // crystal gets there in 28.7 seconds with 4357 cells.
        let mut crystal = Crystal::new(50, 40, 1.0, 0.05, Sticking::Barrier(0.026), Sticking::Barrier(0.0019));
        while crystal.radius < 24 { crystal.step(); }
        assert!((crystal.cells as f64 / 4357.0 - 1.0).abs() < 0.03, "{}", crystal.cells);
        assert!((crystal.time / 28.7 - 1.0).abs() < 0.02, "{}", crystal.time);
    }

    #[test]
    fn vapor_never_drops_below_zero() {
        // a column at -31 °C
        let mut crystal = Crystal::new(40, 40, 1.0, 0.08, Sticking::Barrier(0.0845), Sticking::Barrier(0.1239));
        let mut last = 0.0;
        while crystal.height < 24 {
            crystal.step();
            assert!(crystal.sigma.iter().all(|&s| s >= 0.0));
            assert!(crystal.time > last);
            last = crystal.time;
        }
    }

    #[test]
    fn a_barrier_makes_the_shape_depend_on_humidity() {
        // barriers for narrow facets at -15 °C
        let [dry, moist] = [0.01, 0.16].map(|s| grow(s, Sticking::Barrier(0.026), Sticking::Barrier(0.0019)));
        assert!(dry.height <= 1 && moist.height >= 2, "{} {}", dry.height, moist.height);
        assert_ne!(dry.cells, moist.cells);
    }
}
