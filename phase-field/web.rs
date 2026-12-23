//! What the web page can call.

use crate::*;

#[unsafe(no_mangle)]
extern "C" fn create(n: usize, epsilon: f32, facets: f32, moisture: f32, density: f32) -> *mut Phase {
    Box::into_raw(Box::new(Phase::new(n, epsilon, facets, moisture, density)))
}
#[unsafe(no_mangle)]
extern "C" fn discard(phase: *mut Phase) { drop(unsafe { Box::from_raw(phase) }) }
#[unsafe(no_mangle)]
extern "C" fn step(phase: &mut Phase) { phase.step() }
#[unsafe(no_mangle)]
extern "C" fn phi(phase: &Phase) -> *const f32 { phase.phi.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn u(phase: &Phase) -> *const f32 { phase.u.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn froze(phase: &Phase) -> *const f32 { phase.froze.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn time(phase: &Phase) -> f32 { phase.time }
#[unsafe(no_mangle)]
extern "C" fn reach(phase: &Phase) -> usize { phase.reach }
