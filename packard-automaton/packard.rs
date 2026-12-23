//! Packard's snowflake: the rule of `packard.py` and all of its siblings.

#[cfg(target_family = "wasm")]
mod web; // the functions the web page calls

/// The neighbors of a cell. Cell (q, r) sits at x = q + r/2, y = r * sqrt(3)/2.
const NEAR: [(i32, i32); 6] = [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)];

pub struct Crystal {
    /// Whether a cell freezes when it has 0, 1, 2... 6 frozen neighbors.
    pub freezes_on: [bool; 7],
    pub size: i32,       // the crystal can grow to this radius
    pub froze: Vec<f32>, // the step at which each cell froze, or -1
    pub count: Vec<u32>, // how many cells were frozen after each step
    neighbors: Vec<u8>,
    fresh: Vec<usize>, // cells that froze in the last step
}

impl Crystal {
    pub fn new(size: i32, freezes_on: [bool; 7]) -> Self {
        let width = 2 * size as usize + 3; // with a spare cell on every side
        let middle = (width * width) / 2;
        let mut crystal = Crystal {
            freezes_on, size, count: vec![1], fresh: vec![middle],
            froze: vec![-1.0; width * width], neighbors: vec![0; width * width],
        };
        crystal.froze[middle] = 0.0;
        crystal
    }

    pub fn step(&mut self) {
        let width = 2 * self.size + 3;
        // Nothing can have changed for a cell unless one of its neighbors just froze.
        let touched: Vec<usize> = self.fresh.iter().flat_map(|&i| {
            NEAR.map(|(q, r)| (i as i32 + r * width + q) as usize)
        }).collect();
        for &i in &touched { self.neighbors[i] += 1 }
        self.fresh.clear();
        let step = self.count.len() as f32;
        for i in touched {
            if self.froze[i] < 0.0 && self.freezes_on[self.neighbors[i] as usize] {
                self.froze[i] = step;
                self.fresh.push(i);
            }
        }
        self.count.push(self.count.last().unwrap() + self.fresh.len() as u32);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn grow(steps: i32, on: &[usize]) -> Crystal {
        let mut crystal = Crystal::new(steps, std::array::from_fn(|n| on.contains(&n)));
        for _ in 0..steps { crystal.step() }
        crystal
    }

    /// The share of the hexagon of this radius that is frozen.
    fn density(steps: i32, on: &[usize]) -> f64 {
        *grow(steps, on).count.last().unwrap() as f64 / (3 * steps * (steps + 1) + 1) as f64
    }

    #[test]
    fn counts_match_oeis_a151723() {
        assert_eq!(grow(11, &[1]).count, [1, 7, 13, 31, 37, 55, 85, 127, 133, 151, 181, 235]);
    }

    #[test]
    fn densities_match_gravner_and_griffeath() {
        assert!((density(511, &[1, 3]) - 5.0 / 6.0).abs() < 0.002);
        assert!((density(511, &[1, 3, 4]) - 21.0 / 22.0).abs() < 0.002);
        assert!((density(511, &[1]) - 0.6353).abs() < 0.03);
    }

    #[test]
    fn the_rim_is_solid_after_2_to_the_n_minus_1_steps() {
        for on in [&[1][..], &[1, 3], &[1, 4], &[1, 3, 4], &[1, 4, 5, 6]] {
            for steps in [7, 15, 31] {
                let crystal = grow(steps, on);
                let width = 2 * steps + 3;
                for r in 0..=steps { // one side of the hexagon
                    let i = (r + steps + 1) * width + steps - r + steps + 1;
                    assert!(crystal.froze[i as usize] >= 0.0, "{on:?} {steps} {r}");
                }
            }
        }
    }
}
