//! Gravner and Griffeath's snowfakes: three-dimensional crystals from four simple steps.
//!
//! The same rule as `snowfake.py`. The arms of a snowfake are all alike and each one is its own
//! mirror image, so only 1/12 of the crystal is computed. When top and bottom match too, 1/24.

#[cfg(target_family = "wasm")]
mod web; // the functions the web page calls

/// Freezing, attachment and melting depend on how many frozen neighbors a cell has: up to 3 in
/// its own layer (they stop counting there) and up to 1 above or below. So each is a small table,
/// `table[above or below][in the layer]`.
pub type Table = [[f32; 4]; 2];

#[derive(Clone, Copy)]
#[repr(C)]
pub struct Rule {
    pub beta: Table,  // water a cell needs before it freezes for good
    pub kappa: Table, // share of the vapor that stays vapor at the surface
    pub mu: Table,    // share of the film that melts back into vapor
    pub drift: f32,   // how fast vapor blows past, from above
}

pub struct Snowfake {
    pub rule: Rule,
    pub rho: f32,
    /// The columns of the wedge, ring by ring: [q, r] with q >= r >= 0.
    pub columns: Vec<[u32; 2]>,
    pub layers: usize,
    pub mirror: bool, // layer 0 is the middle, and the lower half is a mirror image
    neighbors: Vec<[u32; 6]>,
    pub vapor: Vec<f32>,
    pub film: Vec<f32>,
    pub froze: Vec<f32>, // the tick at which each cell froze, or -1
    air: Vec<f32>,       // 1 in the air, 0 in the ice
    beside: Vec<f32>,    // frozen neighbors in the layer
    stacked: Vec<f32>,   // frozen neighbors above and below
    surface: Vec<u32>,   // cells that touch the ice
    listed: Vec<bool>,
    scratch: Vec<f32>,
    pub tick: u32,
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

impl Snowfake {
    pub fn new(rings: usize, layers: usize, mirror: bool, rho: f32, rule: Rule) -> Self {
        let mut columns = vec![];
        for n in 0..=rings as u32 {
            for r in 0..=n / 2 { columns.push([n - r, r]) }
        }
        let neighbors = columns.iter().enumerate().map(|(i, &[q, r])| {
            let (q, r) = (q as i32, r as i32);
            [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)].map(|(a, b)| {
                let j = place(fold(q + a, r + b));
                if j < columns.len() { j as u32 } else { i as u32 } // the far edge reflects
            })
        }).collect();
        let cells = columns.len() * layers;
        Snowfake {
            rule, rho, columns, layers, mirror, neighbors,
            vapor: vec![rho; cells], film: vec![0.0; cells], froze: vec![-1.0; cells],
            air: vec![1.0; cells], beside: vec![0.0; cells], stacked: vec![0.0; cells],
            surface: vec![], listed: vec![false; cells], scratch: vec![0.0; cells],
            tick: 0, radius: 0, height: 0,
        }
    }

    /// Freeze a hexagon of the seed.
    pub fn seed(&mut self, radius: usize, layer: usize) {
        for c in 0..self.columns.len() {
            let [q, r] = self.columns[c];
            if (q + r) as usize <= radius { self.film[c * self.layers + layer] = 1.0; self.freeze(c, layer); }
        }
        self.surface.retain(|&i| self.froze[i as usize] < 0.0);
    }

    fn below(&self, z: usize) -> Option<usize> {
        if z > 0 { Some(z - 1) } else if self.mirror { Some(1) } else { None }
    }

    fn freeze(&mut self, c: usize, z: usize) {
        let i = c * self.layers + z;
        if self.froze[i] >= 0.0 { return }
        self.froze[i] = self.tick as f32;
        self.air[i] = 0.0;
        self.film[i] += self.vapor[i];
        self.vapor[i] = 0.0;
        self.radius = self.radius.max((self.columns[c][0] + self.columns[c][1]) as usize);
        self.height = self.height.max(z);
        let mut touch = vec![];
        for n in self.neighbors[c] { touch.push((n as usize, z)) }
        if z + 1 < self.layers { touch.push((c, z + 1)) }
        if z > 0 { touch.push((c, z - 1)) }
        for (c, z) in touch {
            let i = c * self.layers + z;
            let is_ice = |c: usize, z: usize| 1.0 - self.air[c * self.layers + z];
            self.beside[i] = self.neighbors[c].iter().map(|&n| is_ice(n as usize, z)).sum();
            let above = if z + 1 < self.layers { is_ice(c, z + 1) } else { 0.0 };
            self.stacked[i] = above + self.below(z).map_or(0.0, |z| is_ice(c, z));
            if !self.listed[i] && self.froze[i] < 0.0 { self.listed[i] = true; self.surface.push(i as u32); }
        }
    }

    pub fn step(&mut self) {
        self.tick += 1;
        self.diffuse();
        let mut full = vec![];
        for &i in &self.surface {
            let i = i as usize;
            let up = self.stacked[i].min(1.0) as usize;
            let side = self.beside[i].min(3.0) as usize;
            // freeze: most of the vapor joins the film
            let kappa = self.rule.kappa[up][side];
            self.film[i] += (1.0 - kappa) * self.vapor[i];
            self.vapor[i] *= kappa;
            // attach: the cell turns to ice, for good
            if self.film[i] >= self.rule.beta[up][side] || (self.beside[i] >= 4.0 && up == 1) {
                full.push(i);
                continue;
            }
            // melt: a little of the film goes back to vapor
            let melt = self.rule.mu[up][side] * self.film[i];
            self.film[i] -= melt;
            self.vapor[i] += melt;
        }
        if full.is_empty() { return }
        for i in full { self.freeze(i / self.layers, i % self.layers) }
        self.surface.retain(|&i| self.froze[i as usize] < 0.0);
    }

    /// Vapor evens out with the six neighbors in the layer, then with the ones above and below.
    /// Ice sends back whatever hits it. (Ice cells hold no vapor, and `air` is 0 there and 1
    /// elsewhere, so there is nothing to test for and the loops run several cells at a time.)
    fn diffuse(&mut self) {
        let h = self.layers;
        for (c, out) in self.scratch.chunks_exact_mut(h).enumerate() {
            let column = |c: usize| &self.vapor[c * h..][..h];
            let [i, j, k, l, m, n] = self.neighbors[c].map(|n| column(n as usize));
            let (me, air, beside) = (column(c), &self.air[c * h..][..h], &self.beside[c * h..][..h]);
            for z in 0..h {
                let sum = i[z] + j[z] + k[z] + l[z] + m[z] + n[z];
                out[z] = air[z] * (sum + me[z] * (1.0 + beside[z])) / 7.0;
            }
        }
        for (c, out) in self.vapor.chunks_exact_mut(h).enumerate() {
            let me = &self.scratch[c * h..][..h];
            let (air, stacked) = (&self.air[c * h..][..h], &self.stacked[c * h..][..h]);
            let mix = |z: usize, below: f32, above: f32| {
                air[z] * (me[z] * (4.0 + 1.5 * stacked[z]) + 1.5 * (below + above)) / 7.0
            };
            out[0] = mix(0, if self.mirror { me[1] } else { me[0] }, me[1]);
            for z in 1..h - 1 { out[z] = mix(z, me[z - 1], me[z + 1]) }
            out[h - 1] = mix(h - 1, me[h - 2], me[h - 1]);
            if self.rule.drift > 0.0 {
                // a share of the vapor moves down a layer, unless there is ice in the way
                for z in 0..h {
                    let leaves = if z > 0 { air[z - 1] } else { 1.0 };
                    let arrives = if z + 1 < h { out[z + 1] } else { self.rho };
                    out[z] += air[z] * self.rule.drift * (arrives - leaves * out[z]);
                }
            }
        }
    }

    /// All the water there is, which should never change.
    pub fn water(&self) -> f64 {
        let mut total = 0.0;
        for (c, &[q, r]) in self.columns.iter().enumerate() {
            let copies = if q == 0 { 1.0 } else if r == 0 || q == r { 6.0 } else { 12.0 };
            for z in 0..self.layers {
                let i = c * self.layers + z;
                let twice = if self.mirror && z > 0 { 2.0 } else { 1.0 };
                total += copies * twice * (self.vapor[i] + self.film[i]) as f64;
            }
        }
        total
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PLATE: Rule = Rule {
        beta: [[0.0, 2.0, 2.0, 1.0], [2.5, 2.0, 1.0, 1.0]],
        kappa: [[0.1; 4]; 2],
        mu: [[0.001; 4]; 2],
        drift: 0.0,
    };

    #[test]
    fn no_water_is_made_or_lost() {
        let mut flake = Snowfake::new(40, 20, true, 0.1, PLATE);
        flake.seed(2, 0);
        let before = flake.water();
        for _ in 0..2000 { flake.step() }
        assert!(flake.radius > 10);
        assert!((flake.water() / before - 1.0).abs() < 1e-3);
    }

    #[test]
    fn vapor_spreads_alike_in_every_direction() {
        let mut flake = Snowfake::new(30, 40, true, 0.0, PLATE);
        flake.vapor[0] = 1.0;
        for _ in 0..50 { flake.step() }
        let (mut across, mut up) = (0.0, 0.0);
        for (c, &[q, r]) in flake.columns.iter().enumerate() {
            let copies = if q == 0 { 1.0 } else if r == 0 || q == r { 6.0 } else { 12.0 };
            for z in 0..40 {
                let v = copies * if z > 0 { 2.0 } else { 1.0 } * flake.vapor[c * 40 + z];
                across += v * (q * q + r * r + q * r) as f32 / 2.0; // along one of the two axes
                up += v * (z * z) as f32;
            }
        }
        for spread in [across, up] { assert!((spread / 50.0 - 3.0 / 7.0).abs() < 0.001) }
    }

    #[test]
    fn half_a_crystal_and_a_whole_one_agree() {
        let mut half = Snowfake::new(30, 15, true, 0.1, PLATE);
        let mut whole = Snowfake::new(30, 29, false, 0.1, PLATE);
        half.seed(2, 0);
        whole.seed(2, 14);
        for _ in 0..1500 { half.step(); whole.step() }
        for c in 0..half.columns.len() {
            for z in 0..15 {
                assert_eq!(half.froze[c * 15 + z], whole.froze[c * 29 + 14 + z]);
                assert_eq!(half.froze[c * 15 + z], whole.froze[c * 29 + 14 - z]);
            }
        }
    }
}
