//! What the web page can call.

use crate::*;

/// Bit n of `rule` says whether a cell with n frozen neighbors freezes.
#[unsafe(no_mangle)]
extern "C" fn create(size: i32, rule: u32) -> *mut Crystal {
    Box::into_raw(Box::new(Crystal::new(size, std::array::from_fn(|n| rule >> n & 1 == 1))))
}
#[unsafe(no_mangle)]
extern "C" fn discard(crystal: *mut Crystal) { drop(unsafe { Box::from_raw(crystal) }) }
#[unsafe(no_mangle)]
extern "C" fn step(crystal: &mut Crystal) { crystal.step() }
#[unsafe(no_mangle)]
extern "C" fn froze(crystal: &Crystal) -> *const f32 { crystal.froze.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn count(crystal: &Crystal) -> *const u32 { crystal.count.as_ptr() }
