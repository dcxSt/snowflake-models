//! What the web page can call.

use crate::*;

#[unsafe(no_mangle)]
extern "C" fn side_barrier(cold: f64, narrow: bool) -> f64 { barriers(cold, narrow).0 }
#[unsafe(no_mangle)]
extern "C" fn face_barrier(cold: f64, narrow: bool) -> f64 { barriers(cold, narrow).1 }
#[unsafe(no_mangle)]
extern "C" fn create(cells: usize, dx: f64, sigma_far: f64, side: f64, face: f64) -> *mut Crystal {
    Box::into_raw(Box::new(Crystal::new(cells, cells, dx, sigma_far, (side, face))))
}
#[unsafe(no_mangle)]
extern "C" fn discard(crystal: *mut Crystal) { drop(unsafe { Box::from_raw(crystal) }) }
#[unsafe(no_mangle)]
extern "C" fn change(crystal: &mut Crystal, sigma_far: f64, side: f64, face: f64) {
    (crystal.sigma_far, crystal.barriers) = (sigma_far, (side, face));
    crystal.look();
    crystal.settle(1e-5, 2000);
}
#[unsafe(no_mangle)]
extern "C" fn step(crystal: &mut Crystal) { crystal.step() }
#[unsafe(no_mangle)]
extern "C" fn froze(crystal: &Crystal) -> *const f32 { crystal.froze.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn sigma(crystal: &Crystal) -> *const f64 { crystal.sigma.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn time(crystal: &Crystal) -> f64 { crystal.time }
#[unsafe(no_mangle)]
extern "C" fn radius(crystal: &Crystal) -> usize { crystal.radius }
#[unsafe(no_mangle)]
extern "C" fn height(crystal: &Crystal) -> usize { crystal.height }
