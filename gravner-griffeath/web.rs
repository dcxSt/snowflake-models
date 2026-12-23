//! What the web page can call.

use crate::*;

#[unsafe(no_mangle)]
extern "C" fn create(rings: usize, layers: usize, mirror: bool, rho: f32) -> *mut Snowfake {
    let rule = Rule { beta: [[1.0; 4]; 2], kappa: [[0.1; 4]; 2], mu: [[0.0; 4]; 2], drift: 0.0 };
    Box::into_raw(Box::new(Snowfake::new(rings, layers, mirror, rho, rule)))
}
#[unsafe(no_mangle)]
extern "C" fn discard(flake: *mut Snowfake) { drop(unsafe { Box::from_raw(flake) }) }
/// The page writes its 25 numbers straight into the rule.
#[unsafe(no_mangle)]
extern "C" fn rule(flake: &mut Snowfake) -> *mut Rule { &mut flake.rule }
#[unsafe(no_mangle)]
extern "C" fn seed(flake: &mut Snowfake, radius: usize, layer: usize) { flake.seed(radius, layer) }
#[unsafe(no_mangle)]
extern "C" fn step(flake: &mut Snowfake) { flake.step() }
#[unsafe(no_mangle)]
extern "C" fn columns(flake: &Snowfake) -> *const [u32; 2] { flake.columns.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn column_count(flake: &Snowfake) -> usize { flake.columns.len() }
#[unsafe(no_mangle)]
extern "C" fn froze(flake: &Snowfake) -> *const f32 { flake.froze.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn vapor(flake: &Snowfake) -> *const f32 { flake.vapor.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn time(flake: &Snowfake) -> u32 { flake.tick }
#[unsafe(no_mangle)]
extern "C" fn radius(flake: &Snowfake) -> usize { flake.radius }
#[unsafe(no_mangle)]
extern "C" fn height(flake: &Snowfake) -> usize { flake.height }
