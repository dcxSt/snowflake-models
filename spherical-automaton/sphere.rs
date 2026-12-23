//! A ball of ice grows from vapor, one thin shell at a time. The same model as `sphere.py`.

#[cfg(target_family = "wasm")]
mod web; // the functions the web page calls

const X0: f64 = 0.145; // µm, in ordinary air
const V_KIN: f64 = 208.0; // µm/s, at -15 °C

pub struct Ball {
    pub alpha: f64,     // the chance that a molecule hitting the ice sticks
    pub sigma_far: f64, // supersaturation far from the ball
    pub dr: f64,        // thickness of a shell, in µm
    pub ice: usize,     // how many shells are ice
    pub sigma: Vec<f64>, // supersaturation in each shell
    pub time: f64,
}

impl Ball {
    pub fn new(alpha: f64, sigma_far: f64, dr: f64, ice: usize, shells: usize) -> Self {
        let mut ball = Ball { alpha, sigma_far, dr, ice, sigma: vec![0.0; shells], time: 0.0 };
        ball.settle();
        ball
    }

    /// Work out the vapor around the ball. Say it is 1 at the surface, which gives the next shell
    /// out, and the next. Then scale the lot so that it fits the air far away.
    pub fn settle(&mut self) {
        let (i, last, dr) = (self.ice, self.sigma.len() - 1, self.dr);
        let s = &mut self.sigma;
        s[..i].fill(0.0);
        s[i] = 1.0;
        s[i + 1] = 1.0 + self.alpha * dr / X0; // the ice takes its share of what comes in
        for k in i + 1..last {
            let ratio = 1.0 / (k as f64 + 0.5); // dr / r
            s[k + 1] = (2.0 * s[k] - (1.0 - ratio) * s[k - 1]) / (1.0 + ratio);
        }
        // past the last shell the shortfall keeps shrinking in proportion to 1 / distance
        let shortfall = (i as f64 * dr).powi(2) * self.alpha / (X0 * (last as f64 + 0.5) * dr);
        let scale = self.sigma_far / (s[last] + shortfall);
        for value in &mut s[i..] { *value *= scale }
    }

    pub fn radius(&self) -> f64 { self.ice as f64 * self.dr }

    /// How fast it is growing, in µm/s.
    pub fn speed(&self) -> f64 { self.alpha * V_KIN * self.sigma[self.ice] }

    /// Freeze one more shell. The crystal sets the clock.
    pub fn step(&mut self) {
        self.time += self.dr / self.speed();
        self.ice += 1;
        self.settle();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn speed_matches_the_exact_solution() {
        for alpha in [1.0, 0.1, 0.01] {
            for radius in [1.0, 10.0, 100.0] {
                let ball = Ball::new(alpha, 0.1, 0.01, (radius / 0.01) as usize, 20000);
                let limit = X0 / radius;
                let exact = alpha * limit / (alpha + limit) * V_KIN * 0.1;
                // the error is about the thickness of a shell over the radius
                assert!((ball.speed() / exact - 1.0).abs() < 0.002 + 0.015 / radius);
            }
        }
    }

    #[test]
    fn a_hundred_times_less_sticky_is_only_twice_as_slow() {
        let race = |alpha| {
            let mut ball = Ball::new(alpha, 0.1, 0.1, 10, 400);
            while ball.ice < 200 { ball.step() }
            ball.time // to grow from 1 to 20 µm
        };
        assert!((race(0.01) / race(1.0) - 2.36).abs() < 0.02);
    }
}
