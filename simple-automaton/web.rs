//! What the web page can call.

use crate::*;

#[unsafe(no_mangle)]
extern "C" fn create(size: i32, beta: f64) -> *mut Flake {
    Box::into_raw(Box::new(Flake::new(size, beta)))
}
#[unsafe(no_mangle)]
extern "C" fn discard(flake: *mut Flake) { drop(unsafe { Box::from_raw(flake) }) }
#[unsafe(no_mangle)]
extern "C" fn step(flake: &mut Flake, alpha: f64, gamma: f64) { flake.step(alpha, gamma) }
#[unsafe(no_mangle)]
extern "C" fn moisten(flake: &mut Flake, factor: f64) { flake.moisten(factor) }
#[unsafe(no_mangle)]
extern "C" fn breathe(flake: &mut Flake, q: f64, r: f64, reach: f64, amount: f64) {
    flake.breathe(q, r, reach, amount)
}
#[unsafe(no_mangle)]
extern "C" fn water(flake: &Flake) -> *const f64 { flake.water.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn froze(flake: &Flake) -> *const f32 { flake.froze.as_ptr() }
