//! What the web page can call.

use crate::*;

#[unsafe(no_mangle)]
extern "C" fn create(alpha: f64, sigma_far: f64, dr: f64, ice: usize, shells: usize) -> *mut Ball {
    Box::into_raw(Box::new(Ball::new(alpha, sigma_far, dr, ice, shells)))
}
#[unsafe(no_mangle)]
extern "C" fn discard(ball: *mut Ball) { drop(unsafe { Box::from_raw(ball) }) }
#[unsafe(no_mangle)]
extern "C" fn change(ball: &mut Ball, alpha: f64, sigma_far: f64) {
    (ball.alpha, ball.sigma_far) = (alpha, sigma_far);
    ball.settle();
}
#[unsafe(no_mangle)]
extern "C" fn step(ball: &mut Ball) { ball.step() }
#[unsafe(no_mangle)]
extern "C" fn sigma(ball: &Ball) -> *const f64 { ball.sigma.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn radius(ball: &Ball) -> f64 { ball.radius() }
#[unsafe(no_mangle)]
extern "C" fn speed(ball: &Ball) -> f64 { ball.speed() }
#[unsafe(no_mangle)]
extern "C" fn time(ball: &Ball) -> f64 { ball.time }
