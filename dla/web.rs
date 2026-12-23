//! What the web page can call.

use crate::*;

#[unsafe(no_mangle)]
extern "C" fn create(limit: f64, stickiness: f64, hits: u32, seed: u32) -> *mut Cluster {
    Box::into_raw(Box::new(Cluster::new(limit, stickiness, hits, seed)))
}
#[unsafe(no_mangle)]
extern "C" fn discard(cluster: *mut Cluster) { drop(unsafe { Box::from_raw(cluster) }) }
#[unsafe(no_mangle)]
extern "C" fn change(cluster: &mut Cluster, stickiness: f64, hits: u32) {
    (cluster.stickiness, cluster.hits) = (stickiness, hits)
}
#[unsafe(no_mangle)]
extern "C" fn walk(cluster: &mut Cluster) { cluster.walk() }
#[unsafe(no_mangle)]
extern "C" fn froze(cluster: &Cluster) -> *const f32 { cluster.froze.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn size(cluster: &Cluster) -> i32 { cluster.size }
#[unsafe(no_mangle)]
extern "C" fn cells(cluster: &Cluster) -> usize { cluster.cells }
#[unsafe(no_mangle)]
extern "C" fn radius(cluster: &Cluster) -> f64 { cluster.radius }
#[unsafe(no_mangle)]
extern "C" fn path(cluster: &Cluster) -> *const [f32; 3] { cluster.path.as_ptr() }
#[unsafe(no_mangle)]
extern "C" fn path_length(cluster: &Cluster) -> usize { cluster.path.len() }
