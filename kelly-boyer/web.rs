//! What the web page can call.

use crate::*;

fn sticking(fixed: bool, number: f64) -> Sticking {
    if fixed { Sticking::Fixed(number) } else { Sticking::Barrier(number) }
}
#[unsafe(no_mangle)]
extern "C" fn create(
    rings: usize, layers: usize, dx: f64, sigma_far: f64, fixed: bool, face: f64, side: f64,
) -> *mut Crystal {
    let (face, side) = (sticking(fixed, face), sticking(fixed, side));
    Box::into_raw(Box::new(Crystal::new(rings, layers, dx, sigma_far, face, side)))
}
#[unsafe(no_mangle)]
extern "C" fn discard(crystal: *mut Crystal) { drop(unsafe { Box::from_raw(crystal) }) }
#[unsafe(no_mangle)]
extern "C" fn change(crystal: &mut Crystal, sigma_far: f64, fixed: bool, face: f64, side: f64) {
    crystal.change(sigma_far, sticking(fixed, face), sticking(fixed, side));
}
#[unsafe(no_mangle)]
extern "C" fn step(crystal: &mut Crystal) { crystal.step(); }
#[unsafe(no_mangle)]
extern "C" fn columns(crystal: &Crystal) -> *const [u32; 2] { crystal.columns.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn column_count(crystal: &Crystal) -> usize { crystal.columns.len() }
#[unsafe(no_mangle)]
extern "C" fn froze(crystal: &Crystal) -> *const f32 { crystal.froze.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn cells(crystal: &Crystal) -> usize { crystal.cells }
#[unsafe(no_mangle)]
extern "C" fn time(crystal: &Crystal) -> f64 { crystal.time }
#[unsafe(no_mangle)]
extern "C" fn radius(crystal: &Crystal) -> usize { crystal.radius }
#[unsafe(no_mangle)]
extern "C" fn height(crystal: &Crystal) -> usize { crystal.height }
