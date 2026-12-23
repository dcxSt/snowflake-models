//! What the web page can call.

use crate::*;

#[unsafe(no_mangle)]
extern "C" fn create(radius: f64, spacing: f64, sigma_far: f64, slow: f64, fast: f64) -> *mut Front {
    Box::into_raw(Box::new(Front::new(radius, spacing, sigma_far, slow, fast)))
}
#[unsafe(no_mangle)]
extern "C" fn discard(front: *mut Front) { drop(unsafe { Box::from_raw(front) }) }
#[unsafe(no_mangle)]
extern "C" fn change(front: &mut Front, sigma_far: f64, slow: f64, fast: f64) {
    (front.sigma_far, front.slow, front.fast) = (sigma_far, slow, fast);
    front.settle();
}
#[unsafe(no_mangle)]
extern "C" fn step(front: &mut Front) { front.step() }
/// Put the points this far apart from now on, in µm.
#[unsafe(no_mangle)]
extern "C" fn space(front: &mut Front, spacing: f64) { front.spacing = spacing }
#[unsafe(no_mangle)]
extern "C" fn air(front: &Front, x: f64, y: f64) -> f64 { front.air(x, y) }
#[unsafe(no_mangle)]
extern "C" fn points(front: &Front) -> usize { front.x.len() }
#[unsafe(no_mangle)]
extern "C" fn x(front: &Front) -> *const f64 { front.x.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn y(front: &Front) -> *const f64 { front.y.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn sigma(front: &Front) -> *const f64 { front.sigma.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn alpha(front: &Front, angle: f64) -> f64 { front.alpha(angle) }
#[unsafe(no_mangle)]
extern "C" fn time(front: &Front) -> f64 { front.time }
