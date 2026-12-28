#![allow(static_mut_refs)]

use core::f32::INFINITY;

const SQRT2: f32 = core::f32::consts::SQRT_2;

struct BvhState {
    tri_count: usize,
    node_count: usize,
    pos: Vec<f32>,
    nrm: Vec<f32>,
    surface: Vec<u8>,
    mask: Vec<u16>,
    object: Vec<i32>,
    tri_index: Vec<u32>,
    node_bounds: Vec<f32>,
    node_meta: Vec<i32>,
    taabb: Vec<f32>,
    cand: Vec<i32>,
    stack_node: Vec<i32>,
    stack_t: Vec<f32>,
    /// Output slot: [hit(0/1), t, px, py, pz, nx, ny, nz, tri, surface, object, frontFace(0/1)]
    hit_out: [f32; 12],
}

static mut BVH: BvhState = BvhState {
    tri_count: 0,
    node_count: 0,
    pos: Vec::new(),
    nrm: Vec::new(),
    surface: Vec::new(),
    mask: Vec::new(),
    object: Vec::new(),
    tri_index: Vec::new(),
    node_bounds: Vec::new(),
    node_meta: Vec::new(),
    taabb: Vec::new(),
    cand: Vec::new(),
    stack_node: Vec::new(),
    stack_t: Vec::new(),
    hit_out: [0.0; 12],
};

struct NavState {
    nx: usize,
    nz: usize,
    cell: f32,
    max_step: f32,
    flags: Vec<u8>,
    floor: Vec<f32>,
    enclosure: Vec<u8>,
    g_score: Vec<f32>,
    came: Vec<i32>,
    visit_stamp: Vec<i32>,
    stamp: i32,
    heap_idx: Vec<i32>,
    heap_key: Vec<f32>,
    path_out: Vec<i32>,
}

static mut NAV: NavState = NavState {
    nx: 0,
    nz: 0,
    cell: 0.8,
    max_step: 0.45,
    flags: Vec::new(),
    floor: Vec::new(),
    enclosure: Vec::new(),
    g_score: Vec::new(),
    came: Vec::new(),
    visit_stamp: Vec::new(),
    stamp: 0,
    heap_idx: Vec::new(),
    heap_key: Vec::new(),
    path_out: Vec::new(),
};

#[no_mangle]
pub extern "C" fn init_bvh(tri_count: usize, node_count: usize) {
    unsafe {
        BVH.tri_count = tri_count;
        BVH.node_count = node_count;
        BVH.pos.resize(tri_count * 9, 0.0);
        BVH.nrm.resize(tri_count * 3, 0.0);
        BVH.surface.resize(tri_count, 0);
        BVH.mask.resize(tri_count, 0);
        BVH.object.resize(tri_count, 0);
        BVH.tri_index.resize(tri_count, 0);
        BVH.node_bounds.resize(node_count * 6, 0.0);
        BVH.node_meta.resize(node_count * 2, 0);
        BVH.taabb.resize(tri_count * 6, 0.0);
        if BVH.cand.len() < 4096 {
            BVH.cand.resize(4096, 0);
        }
        if BVH.stack_node.len() < 512 {
            BVH.stack_node.resize(512, 0);
            BVH.stack_t.resize(512, 0.0);
        }
    }
}

#[no_mangle]
pub extern "C" fn bvh_pos_ptr() -> *mut f32 { unsafe { BVH.pos.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn bvh_nrm_ptr() -> *mut f32 { unsafe { BVH.nrm.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn bvh_surface_ptr() -> *mut u8 { unsafe { BVH.surface.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn bvh_mask_ptr() -> *mut u16 { unsafe { BVH.mask.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn bvh_object_ptr() -> *mut i32 { unsafe { BVH.object.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn bvh_tri_index_ptr() -> *mut u32 { unsafe { BVH.tri_index.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn bvh_node_bounds_ptr() -> *mut f32 { unsafe { BVH.node_bounds.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn bvh_node_meta_ptr() -> *mut i32 { unsafe { BVH.node_meta.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn bvh_hit_out_ptr() -> *mut f32 { unsafe { BVH.hit_out.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn bvh_taabb_ptr() -> *mut f32 { unsafe { BVH.taabb.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn bvh_cand_ptr() -> *mut i32 { unsafe { BVH.cand.as_mut_ptr() } }

#[inline(always)]
fn ray_aabb(
    ox: f32, oy: f32, oz: f32,
    ix: f32, iy: f32, iz: f32,
    minx: f32, miny: f32, minz: f32,
    maxx: f32, maxy: f32, maxz: f32,
    tmax: f32,
) -> f32 {
    let t0x = (minx - ox) * ix;
    let t1x = (maxx - ox) * ix;
    let mut lo = if t0x < t1x { t0x } else { t1x };
    let mut hi = if t0x < t1x { t1x } else { t0x };

    let t0y = (miny - oy) * iy;
    let t1y = (maxy - oy) * iy;
    let lo1 = if t0y < t1y { t0y } else { t1y };
    let hi1 = if t0y < t1y { t1y } else { t0y };
    if lo1 > lo { lo = lo1; }
    if hi1 < hi { hi = hi1; }

    let t0z = (minz - oz) * iz;
    let t1z = (maxz - oz) * iz;
    let lo2 = if t0z < t1z { t0z } else { t1z };
    let hi2 = if t0z < t1z { t1z } else { t0z };
    if lo2 > lo { lo = lo2; }
    if hi2 < hi { hi = hi2; }

    if hi < 0.0 || lo > hi || lo > tmax {
        INFINITY
    } else if lo < 0.0 {
        0.0
    } else {
        lo
    }
}

#[inline(always)]
fn ray_triangle(
    ox: f32, oy: f32, oz: f32,
    dx: f32, dy: f32, dz: f32,
    ax: f32, ay: f32, az: f32,
    bx: f32, by: f32, bz: f32,
    cx: f32, cy: f32, cz: f32,
) -> (f32, bool) {
    let e1x = bx - ax;
    let e1y = by - ay;
    let e1z = bz - az;
    let e2x = cx - ax;
    let e2y = cy - ay;
    let e2z = cz - az;
    let px = dy * e2z - dz * e2y;
    let py = dz * e2x - dx * e2z;
    let pz = dx * e2y - dy * e2x;
    let det = e1x * px + e1y * py + e1z * pz;
    if det > -1e-12 && det < 1e-12 {
        return (-1.0, false);
    }
    let inv = 1.0 / det;
    let tx = ox - ax;
    let ty = oy - ay;
    let tz = oz - az;
    let u = (tx * px + ty * py + tz * pz) * inv;
    if u < -1e-6 || u > 1.000001 {
        return (-1.0, false);
    }
    let qx = ty * e1z - tz * e1y;
    let qy = tz * e1x - tx * e1z;
    let qz = tx * e1y - ty * e1x;
    let v = (dx * qx + dy * qy + dz * qz) * inv;
    if v < -1e-6 || u + v > 1.000001 {
        return (-1.0, false);
    }
    let t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    (t, det > 0.0)
}

#[no_mangle]
pub extern "C" fn bvh_raycast(
    ox: f32, oy: f32, oz: f32,
    dx: f32, dy: f32, dz: f32,
    max_dist: f32,
    mask: u32,
    ignore_object: i32,
) -> i32 {
    unsafe {
        BVH.hit_out[0] = 0.0;
        if BVH.node_count == 0 || BVH.tri_count == 0 {
            return 0;
        }
        let ix = 1.0 / if dx != 0.0 { dx } else { 1e-30 };
        let iy = 1.0 / if dy != 0.0 { dy } else { 1e-30 };
        let iz = 1.0 / if dz != 0.0 { dz } else { 1e-30 };

        let nb = &BVH.node_bounds;
        let meta = &BVH.node_meta;
        let idx = &BVH.tri_index;
        let pos = &BVH.pos;
        let tri_mask = &BVH.mask;
        let tri_obj = &BVH.object;
        let stack_node = &mut BVH.stack_node;
        let stack_t = &mut BVH.stack_t;

        let mut best = max_dist;
        let mut best_tri: i32 = -1;
        let mut best_front = true;

        if ray_aabb(ox, oy, oz, ix, iy, iz, nb[0], nb[1], nb[2], nb[3], nb[4], nb[5], best) == INFINITY {
            return 0;
        }

        let mut sp: usize = 0;
        stack_node[0] = 0;
        stack_t[0] = 0.0;
        sp += 1;

        let mask16 = mask as u16;
        while sp > 0 {
            sp -= 1;
            if stack_t[sp] >= best {
                continue;
            }
            let mut node = stack_node[sp] as usize;
            loop {
                let count = meta[node * 2 + 1];
                if count > 0 {
                    let start = meta[node * 2] as usize;
                    let end = start + (count as usize);
                    for i in start..end {
                        let tri = idx[i] as usize;
                        if (tri_mask[tri] & mask16) == 0 {
                            continue;
                        }
                        if ignore_object >= 0 && tri_obj[tri] == ignore_object {
                            continue;
                        }
                        let p = tri * 9;
                        let (t, front) = ray_triangle(
                            ox, oy, oz, dx, dy, dz,
                            pos[p], pos[p + 1], pos[p + 2],
                            pos[p + 3], pos[p + 4], pos[p + 5],
                            pos[p + 6], pos[p + 7], pos[p + 8],
                        );
                        if t >= 0.0 && t < best {
                            best = t;
                            best_tri = tri as i32;
                            best_front = front;
                        }
                    }
                    break;
                }
                let l = meta[node * 2] as usize;
                let r = l + 1;
                let lo = l * 6;
                let ro = r * 6;
                let tl = ray_aabb(ox, oy, oz, ix, iy, iz, nb[lo], nb[lo + 1], nb[lo + 2], nb[lo + 3], nb[lo + 4], nb[lo + 5], best);
                let tr = ray_aabb(ox, oy, oz, ix, iy, iz, nb[ro], nb[ro + 1], nb[ro + 2], nb[ro + 3], nb[ro + 4], nb[ro + 5], best);
                if tl == INFINITY && tr == INFINITY {
                    break;
                }
                if tl <= tr {
                    if tr != INFINITY && sp < stack_node.len() {
                        stack_node[sp] = r as i32;
                        stack_t[sp] = tr;
                        sp += 1;
                    }
                    node = l;
                } else {
                    if tl != INFINITY && sp < stack_node.len() {
                        stack_node[sp] = l as i32;
                        stack_t[sp] = tl;
                        sp += 1;
                    }
                    node = r;
                }
            }
        }

        if best_tri < 0 {
            return 0;
        }
        let bt = best_tri as usize;
        let mut nx = BVH.nrm[bt * 3];
        let mut ny = BVH.nrm[bt * 3 + 1];
        let mut nz = BVH.nrm[bt * 3 + 2];
        if nx * dx + ny * dy + nz * dz > 0.0 {
            nx = -nx;
            ny = -ny;
            nz = -nz;
        }
        BVH.hit_out[0] = 1.0;
        BVH.hit_out[1] = best;
        BVH.hit_out[2] = ox + dx * best;
        BVH.hit_out[3] = oy + dy * best;
        BVH.hit_out[4] = oz + dz * best;
        BVH.hit_out[5] = nx;
        BVH.hit_out[6] = ny;
        BVH.hit_out[7] = nz;
        BVH.hit_out[8] = best_tri as f32;
        BVH.hit_out[9] = BVH.surface[bt] as f32;
        BVH.hit_out[10] = BVH.object[bt] as f32;
        BVH.hit_out[11] = if best_front { 1.0 } else { 0.0 };
        1
    }
}

#[no_mangle]
pub extern "C" fn bvh_raycast_any(
    ox: f32, oy: f32, oz: f32,
    dx: f32, dy: f32, dz: f32,
    max_dist: f32,
    mask: u32,
) -> i32 {
    unsafe {
        if BVH.node_count == 0 || BVH.tri_count == 0 {
            return 0;
        }
        let ix = 1.0 / if dx != 0.0 { dx } else { 1e-30 };
        let iy = 1.0 / if dy != 0.0 { dy } else { 1e-30 };
        let iz = 1.0 / if dz != 0.0 { dz } else { 1e-30 };

        let nb = &BVH.node_bounds;
        let meta = &BVH.node_meta;
        let idx = &BVH.tri_index;
        let pos = &BVH.pos;
        let tri_mask = &BVH.mask;
        let stack = &mut BVH.stack_node;

        if ray_aabb(ox, oy, oz, ix, iy, iz, nb[0], nb[1], nb[2], nb[3], nb[4], nb[5], max_dist) == INFINITY {
            return 0;
        }
        let mut sp: usize = 0;
        stack[0] = 0;
        sp += 1;
        let mask16 = mask as u16;

        while sp > 0 {
            sp -= 1;
            let node = stack[sp] as usize;
            let count = meta[node * 2 + 1];
            if count > 0 {
                let start = meta[node * 2] as usize;
                let end = start + (count as usize);
                for i in start..end {
                    let tri = idx[i] as usize;
                    if (tri_mask[tri] & mask16) == 0 {
                        continue;
                    }
                    let p = tri * 9;
                    let (t, _) = ray_triangle(
                        ox, oy, oz, dx, dy, dz,
                        pos[p], pos[p + 1], pos[p + 2],
                        pos[p + 3], pos[p + 4], pos[p + 5],
                        pos[p + 6], pos[p + 7], pos[p + 8],
                    );
                    if t >= 0.0 && t <= max_dist {
                        return 1;
                    }
                }
            } else {
                let l = meta[node * 2] as usize;
                let r = l + 1;
                let lo = l * 6;
                let ro = r * 6;
                if ray_aabb(ox, oy, oz, ix, iy, iz, nb[lo], nb[lo + 1], nb[lo + 2], nb[lo + 3], nb[lo + 4], nb[lo + 5], max_dist) != INFINITY
                    && sp < stack.len()
                {
                    stack[sp] = l as i32;
                    sp += 1;
                }
                if ray_aabb(ox, oy, oz, ix, iy, iz, nb[ro], nb[ro + 1], nb[ro + 2], nb[ro + 3], nb[ro + 4], nb[ro + 5], max_dist) != INFINITY
                    && sp < stack.len()
                {
                    stack[sp] = r as i32;
                    sp += 1;
                }
            }
        }
        0
    }
}

#[no_mangle]
pub extern "C" fn bvh_query_aabb(
    minx: f32, miny: f32, minz: f32,
    maxx: f32, maxy: f32, maxz: f32,
    mask: u32,
    max_out: usize,
) -> i32 {
    unsafe {
        if BVH.node_count == 0 || BVH.tri_count == 0 {
            return 0;
        }
        let nb = &BVH.node_bounds;
        if nb[0] > maxx || nb[3] < minx || nb[1] > maxy || nb[4] < miny || nb[2] > maxz || nb[5] < minz {
            return 0;
        }
        let meta = &BVH.node_meta;
        let idx = &BVH.tri_index;
        let ta = &BVH.taabb;
        let tri_mask = &BVH.mask;
        let stack = &mut BVH.stack_node;
        let cand = &mut BVH.cand;
        let cap = cand.len().min(max_out);
        let mask16 = mask as u16;

        let mut sp: usize = 0;
        stack[0] = 0;
        sp += 1;
        let mut n: usize = 0;

        while sp > 0 {
            sp -= 1;
            let node = stack[sp] as usize;
            let count = meta[node * 2 + 1];
            if count > 0 {
                let start = meta[node * 2] as usize;
                let end = start + (count as usize);
                for i in start..end {
                    let tri = idx[i] as usize;
                    if (tri_mask[tri] & mask16) == 0 {
                        continue;
                    }
                    let b = tri * 6;
                    if ta[b] > maxx || ta[b + 3] < minx { continue; }
                    if ta[b + 1] > maxy || ta[b + 4] < miny { continue; }
                    if ta[b + 2] > maxz || ta[b + 5] < minz { continue; }
                    if n >= cap {
                        return -1;
                    }
                    cand[n] = tri as i32;
                    n += 1;
                }
                continue;
            }
            let l = meta[node * 2] as usize;
            let r = l + 1;
            let lo = l * 6;
            let ro = r * 6;
            if !(nb[lo] > maxx || nb[lo + 3] < minx || nb[lo + 1] > maxy || nb[lo + 4] < miny || nb[lo + 2] > maxz || nb[lo + 5] < minz)
                && sp < stack.len()
            {
                stack[sp] = l as i32;
                sp += 1;
            }
            if !(nb[ro] > maxx || nb[ro + 3] < minx || nb[ro + 1] > maxy || nb[ro + 4] < miny || nb[ro + 2] > maxz || nb[ro + 5] < minz)
                && sp < stack.len()
            {
                stack[sp] = r as i32;
                sp += 1;
            }
        }
        n as i32
    }
}

/* ------------------------------------------------------------------ */
/* NavGrid build + A* in WASM                                          */
/* ------------------------------------------------------------------ */

#[no_mangle]
pub extern "C" fn init_nav(nx: usize, nz: usize, cell: f32, max_step: f32) {
    unsafe {
        let n = nx * nz;
        NAV.nx = nx;
        NAV.nz = nz;
        NAV.cell = cell;
        NAV.max_step = max_step;
        NAV.flags.resize(n, 0);
        NAV.floor.resize(n, -INFINITY);
        NAV.enclosure.resize(n, 0);
        NAV.g_score.resize(n, 0.0);
        NAV.came.resize(n, -1);
        NAV.visit_stamp.resize(n, 0);
        NAV.stamp = 0;
        let cap = n.min(65536);
        NAV.heap_idx.resize(cap, 0);
        NAV.heap_key.resize(cap, 0.0);
        NAV.path_out.resize(n.min(16384), 0);
    }
}

#[no_mangle]
pub extern "C" fn nav_flags_ptr() -> *mut u8 { unsafe { NAV.flags.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn nav_floor_ptr() -> *mut f32 { unsafe { NAV.floor.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn nav_enclosure_ptr() -> *mut u8 { unsafe { NAV.enclosure.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn nav_path_out_ptr() -> *mut i32 { unsafe { NAV.path_out.as_mut_ptr() } }

#[no_mangle]
pub extern "C" fn nav_build_grid(
    min_x: f32,
    min_z: f32,
    top_y: f32,
    height: f32,
    crouch_height: f32,
    radius: f32,
    max_slope: f32,
    world_mask: u32,
) -> usize {
    unsafe {
        let nx = NAV.nx;
        let nz = NAV.nz;
        let cell = NAV.cell;
        let mut walk = 0usize;
        for iz in 0..nz {
            let z = min_z + (iz as f32) * cell;
            for ix in 0..nx {
                let i = iz * nx + ix;
                NAV.flags[i] = 0;
                NAV.floor[i] = -INFINITY;
                NAV.enclosure[i] = 0;
                let x = min_x + (ix as f32) * cell;
                if bvh_raycast(x, top_y, z, 0.0, -1.0, 0.0, top_y + 30.0, world_mask, -1) == 0 {
                    continue;
                }
                let fy = BVH.hit_out[3];
                let ny = BVH.hit_out[6];
                NAV.floor[i] = fy;
                if ny < max_slope {
                    continue;
                }
                let mut flag: u8 = 1;
                if bvh_raycast(x, fy + 0.25, z, 0.0, 1.0, 0.0, height - 0.2, world_mask, -1) != 0 {
                    let up_dist = BVH.hit_out[1];
                    if up_dist > crouch_height - 0.25 {
                        flag = 2;
                    } else {
                        continue;
                    }
                }
                let mut blocked: u8 = 0;
                let dirs = [(1.0f32, 0.0f32), (-1.0, 0.0), (0.0, 1.0), (0.0, -1.0)];
                for &(dx, dz) in &dirs {
                    if bvh_raycast_any(x, fy + 0.95, z, dx, 0.0, dz, radius + 0.06, world_mask) != 0 {
                        blocked += 1;
                    }
                }
                if blocked >= 3 {
                    continue;
                }
                NAV.flags[i] = flag;
                NAV.enclosure[i] = blocked;
                walk += 1;
            }
        }
        walk
    }
}

#[inline(always)]
fn heap_push(heap_n: &mut usize, idx: &mut [i32], key: &mut [f32], item: i32, k: f32) {
    let n = *heap_n;
    if n >= idx.len() {
        return;
    }
    let mut c = n;
    *heap_n = n + 1;
    idx[c] = item;
    key[c] = k;
    while c > 0 {
        let p = (c - 1) >> 1;
        if key[p] <= key[c] {
            break;
        }
        idx.swap(p, c);
        key.swap(p, c);
        c = p;
    }
}

#[inline(always)]
fn heap_pop(heap_n: &mut usize, idx: &mut [i32], key: &mut [f32]) -> i32 {
    let top = idx[0];
    let n = *heap_n - 1;
    *heap_n = n;
    if n > 0 {
        idx[0] = idx[n];
        key[0] = key[n];
        let mut c = 0usize;
        loop {
            let l = c * 2 + 1;
            let r = l + 1;
            let mut m = c;
            if l < n && key[l] < key[m] { m = l; }
            if r < n && key[r] < key[m] { m = r; }
            if m == c { break; }
            idx.swap(m, c);
            key.swap(m, c);
            c = m;
        }
    }
    top
}

#[no_mangle]
pub extern "C" fn nav_find_path(start: i32, goal: i32, max_nodes: i32) -> i32 {
    unsafe {
        if start < 0 || goal < 0 {
            return 0;
        }
        let nx = NAV.nx as i32;
        let nz = NAV.nz as i32;
        if start == goal {
            NAV.path_out[0] = goal;
            return 1;
        }
        let gx = goal % nx;
        let gz = goal / nx;
        let cell = NAV.cell;
        let max_step = NAV.max_step;

        NAV.stamp += 1;
        let stamp = NAV.stamp;
        let mut heap_n = 0usize;
        let s_u = start as usize;
        NAV.g_score[s_u] = 0.0;
        NAV.came[s_u] = -1;
        NAV.visit_stamp[s_u] = stamp;
        heap_push(&mut heap_n, &mut NAV.heap_idx, &mut NAV.heap_key, start, 0.0);

        const DX: [i32; 8] = [1, -1, 0, 0, 1, 1, -1, -1];
        const DZ: [i32; 8] = [0, 0, 1, -1, 1, -1, 1, -1];

        let mut expanded = 0i32;
        let mut found = false;
        while heap_n > 0 && expanded < max_nodes {
            let cur = heap_pop(&mut heap_n, &mut NAV.heap_idx, &mut NAV.heap_key);
            if cur == goal {
                found = true;
                break;
            }
            expanded += 1;
            let cxi = cur % nx;
            let czi = cur / nx;
            let c_u = cur as usize;
            let cg = NAV.g_score[c_u];
            let cy = NAV.floor[c_u];

            for d in 0..8 {
                let dx = DX[d];
                let dz = DZ[d];
                let ix = cxi + dx;
                let iz = czi + dz;
                if ix < 0 || iz < 0 || ix >= nx || iz >= nz {
                    continue;
                }
                let ni = (iz * nx + ix) as usize;
                let flag = NAV.flags[ni];
                if flag == 0 {
                    continue;
                }
                if dx != 0 && dz != 0 {
                    let i1 = (czi * nx + (cxi + dx)) as usize;
                    let i2 = ((czi + dz) * nx + cxi) as usize;
                    if NAV.flags[i1] == 0 || NAV.flags[i2] == 0 {
                        continue;
                    }
                }
                let dy = NAV.floor[ni] - cy;
                if dy.abs() > max_step {
                    continue;
                }
                let mut cost = (if dx != 0 && dz != 0 { SQRT2 } else { 1.0 }) * cell;
                cost += dy.abs() * 2.2;
                if flag == 2 {
                    cost += cell * 1.6;
                }
                cost += (NAV.enclosure[ni] as f32) * cell * 0.25;
                let g = cg + cost;
                if NAV.visit_stamp[ni] == stamp && g >= NAV.g_score[ni] {
                    continue;
                }
                NAV.visit_stamp[ni] = stamp;
                NAV.g_score[ni] = g;
                NAV.came[ni] = cur;
                let hx = (ix - gx).abs() as f32;
                let hz = (iz - gz).abs() as f32;
                let h = (hx.max(hz) + (SQRT2 - 1.0) * hx.min(hz)) * cell;
                heap_push(&mut heap_n, &mut NAV.heap_idx, &mut NAV.heap_key, ni as i32, g + h * 1.06);
            }
        }

        if !found {
            return 0;
        }
        let mut count = 0usize;
        let max_len = NAV.path_out.len();
        let mut cur = goal;
        while cur >= 0 && count < max_len {
            NAV.path_out[count] = cur;
            count += 1;
            cur = NAV.came[cur as usize];
        }
        NAV.path_out[..count].reverse();
        count as i32
    }
}

// ===========================================================================
// Occlusion culling: conservative software depth buffer
// ===========================================================================
//
// Every solid building / container is a yawed box. Each frame the boxes are
// rasterised into a small grid of view-space depths, then every chunk AABB is
// tested against it. Both halves are conservative, so nothing visible is ever
// hidden:
//
//   * a pixel is only covered by a box when the rays through all FOUR of its
//     corners hit that box. The projection of a convex body is convex, so four
//     covered corners mean the whole pixel is covered. The depth stored is the
//     farthest of the four entry depths, which bounds the entry depth over the
//     pixel because the front of a convex body bulges toward the eye.
//   * a chunk is only hidden when EVERY pixel its screen rectangle touches is
//     nearer than the chunk's nearest corner.
//
// Boxes go in nearest first, and one whose whole rectangle is already nearer
// than its nearest corner is skipped: it could not change a single pixel. In a
// city that is most of them. Rays are tested four at a time.

const OCC_W: usize = 128;
const OCC_H: usize = 72;
const OCC_FAR: f32 = 1.0e9;

struct OccState {
    occ_count: usize,
    chunk_count: usize,
    /// per occluder: centre xyz, half extents xyz, cos(yaw), sin(yaw)
    occ_boxes: Vec<f32>,
    chunk_bounds: Vec<f32>,
    planes: [f32; 24],
    /// right xyz, up xyz, forward xyz, tan(half fov x), tan(half fov y), near
    cam: [f32; 12],
    eye: [f32; 3],
    vis_out: Vec<u8>,
    depth: [f32; OCC_W * OCC_H],
    row_a: [f32; OCC_W + 4],
    row_b: [f32; OCC_W + 4],
    /// boxes in range this frame, by the depth of their nearest point
    order: Vec<(f32, u32)>,
    drawn: i32,
}

static mut OCC: OccState = OccState {
    occ_count: 0,
    chunk_count: 0,
    occ_boxes: Vec::new(),
    chunk_bounds: Vec::new(),
    planes: [0.0; 24],
    cam: [0.0; 12],
    eye: [0.0; 3],
    vis_out: Vec::new(),
    depth: [OCC_FAR; OCC_W * OCC_H],
    row_a: [OCC_FAR; OCC_W + 4],
    row_b: [OCC_FAR; OCC_W + 4],
    order: Vec::new(),
    drawn: 0,
};

#[no_mangle]
pub extern "C" fn init_occluders(occ_count: usize) {
    unsafe {
        OCC.occ_count = occ_count;
        OCC.occ_boxes.resize(occ_count * 8, 0.0);
    }
}

#[no_mangle]
pub extern "C" fn occ_bounds_ptr() -> *mut f32 { unsafe { OCC.occ_boxes.as_mut_ptr() } }

#[no_mangle]
pub extern "C" fn init_chunks(chunk_count: usize) {
    unsafe {
        OCC.chunk_count = chunk_count;
        OCC.chunk_bounds.resize(chunk_count * 6, 0.0);
        OCC.vis_out.resize(chunk_count, 1);
    }
}

#[no_mangle]
pub extern "C" fn occ_chunks_ptr() -> *mut f32 { unsafe { OCC.chunk_bounds.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn occ_planes_ptr() -> *mut f32 { unsafe { OCC.planes.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn occ_cam_ptr() -> *mut f32 { unsafe { OCC.cam.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn occ_vis_ptr() -> *mut u8 { unsafe { OCC.vis_out.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn occ_drawn() -> i32 { unsafe { OCC.drawn } }

/// Screen rectangle (in continuous pixel units) and nearest view depth of eight
/// camera-relative points. None when any point is at or behind the near plane.
#[inline]
fn project8(pts: &[[f32; 3]; 8], cam: &[f32; 12]) -> Option<(f32, f32, f32, f32, f32)> {
    let (mut x0, mut y0, mut x1, mut y1, mut zmin) = (OCC_FAR, OCC_FAR, -OCC_FAR, -OCC_FAR, OCC_FAR);
    for p in pts {
        let z = p[0] * cam[6] + p[1] * cam[7] + p[2] * cam[8];
        if z <= cam[11] {
            return None;
        }
        let x = (p[0] * cam[0] + p[1] * cam[1] + p[2] * cam[2]) / (z * cam[9]);
        let y = (p[0] * cam[3] + p[1] * cam[4] + p[2] * cam[5]) / (z * cam[10]);
        let sx = (x * 0.5 + 0.5) * OCC_W as f32;
        let sy = (y * 0.5 + 0.5) * OCC_H as f32;
        x0 = x0.min(sx);
        x1 = x1.max(sx);
        y0 = y0.min(sy);
        y1 = y1.max(sy);
        zmin = zmin.min(z);
    }
    Some((x0, y0, x1, y1, zmin))
}

/// Entry depths of the rays through grid corners gx0..=gx1 of one row, OCC_FAR
/// on a miss. `d0` is the ray at x = -1 and `dx` its change per corner, in the box
/// frame; the ray has a forward component of 1, so `t` IS the view depth.
/// Writes up to three corners past gx1.
#[inline(always)]
unsafe fn corner_row(row: *mut f32, gx0: usize, gx1: usize, d0: &[f32; 3], dx: &[f32; 3], o: &[f32; 3], h: &[f32; 3]) {
    use core::arch::wasm32::*;
    let tiny = f32x4_splat(1e-7);
    let mut gx = gx0;
    while gx <= gx1 {
        let g = gx as f32;
        let n = f32x4(g, g + 1.0, g + 2.0, g + 3.0);
        let mut t0 = f32x4_splat(0.0);
        let mut t1 = f32x4_splat(OCC_FAR);
        for k in 0..3 {
            let d = f32x4_add(f32x4_splat(d0[k]), f32x4_mul(f32x4_splat(dx[k]), n));
            // a ray along the face: nudge it, the slab then passes or fails as it should
            let d = v128_bitselect(tiny, d, f32x4_lt(f32x4_abs(d), tiny));
            let inv = f32x4_div(f32x4_splat(1.0), d);
            let a = f32x4_mul(f32x4_splat(-h[k] - o[k]), inv);
            let b = f32x4_mul(f32x4_splat(h[k] - o[k]), inv);
            t0 = f32x4_pmax(t0, f32x4_pmin(a, b));
            t1 = f32x4_pmin(t1, f32x4_pmax(a, b));
        }
        let r = v128_bitselect(t0, f32x4_splat(OCC_FAR), f32x4_gt(t1, t0));
        v128_store(row.add(gx) as *mut v128, r);
        gx += 4;
    }
}

unsafe fn raster_occluders(max_dist: f32) {
    let cam = OCC.cam;
    let eye = OCC.eye;
    OCC.depth.fill(OCC_FAR);
    OCC.drawn = 0;
    let order = &mut *core::ptr::addr_of_mut!(OCC.order);
    order.clear();
    for i in 0..OCC.occ_count {
        let b = &OCC.occ_boxes[i * 8..i * 8 + 8];
        let ctr = [b[0] - eye[0], b[1] - eye[1], b[2] - eye[2]];
        let rad = (b[3] * b[3] + b[4] * b[4] + b[5] * b[5]).sqrt();
        let fz = ctr[0] * cam[6] + ctr[1] * cam[7] + ctr[2] * cam[8];
        if fz < -rad || fz - rad > max_dist {
            continue;
        }
        // off to the side: the rectangle would be empty
        let rx = ctr[0] * cam[0] + ctr[1] * cam[1] + ctr[2] * cam[2];
        if fz > 0.0 && (rx.abs() - rad) > (fz + rad) * cam[9] {
            continue;
        }
        order.push((fz - rad, i as u32));
    }
    order.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
    for &(_, i) in order.iter() {
        let b = i as usize * 8;
        let ctr = [OCC.occ_boxes[b] - eye[0], OCC.occ_boxes[b + 1] - eye[1], OCC.occ_boxes[b + 2] - eye[2]];
        let h = [OCC.occ_boxes[b + 3], OCC.occ_boxes[b + 4], OCC.occ_boxes[b + 5]];
        let (c, s) = (OCC.occ_boxes[b + 6], OCC.occ_boxes[b + 7]);
        // eye in the box frame
        let o = [-(c * ctr[0] - s * ctr[2]), -ctr[1], -(s * ctr[0] + c * ctr[2])];
        if o[0].abs() <= h[0] + 0.05 && o[1].abs() <= h[1] + 0.05 && o[2].abs() <= h[2] + 0.05 {
            continue; // the camera is inside: it hides nothing
        }
        let mut pts = [[0.0f32; 3]; 8];
        for (k, p) in pts.iter_mut().enumerate() {
            let lx = if k & 1 == 0 { -h[0] } else { h[0] };
            let ly = if k & 2 == 0 { -h[1] } else { h[1] };
            let lz = if k & 4 == 0 { -h[2] } else { h[2] };
            *p = [ctr[0] + c * lx + s * lz, ctr[1] + ly, ctr[2] - s * lx + c * lz];
        }
        // A box crossing the near plane has no finite rectangle; scan the grid.
        let (x0, y0, x1, y1, zmin) = match project8(&pts, &cam) {
            Some(r) => r,
            None => (0.0, 0.0, OCC_W as f32, OCC_H as f32, 0.0),
        };
        if x1 <= 0.0 || y1 <= 0.0 || x0 >= OCC_W as f32 || y0 >= OCC_H as f32 {
            continue;
        }
        let gx0 = x0.max(0.0).ceil() as usize;
        let gx1 = (x1.min(OCC_W as f32)).floor() as usize;
        let gy0 = y0.max(0.0).ceil() as usize;
        let gy1 = (y1.min(OCC_H as f32)).floor() as usize;
        if gx1 <= gx0 || gy1 <= gy0 {
            continue;
        }
        let depth = core::ptr::addr_of_mut!(OCC.depth) as *mut f32;
        let mut open = false;
        'scan: for gy in gy0..gy1 {
            for gx in gx0..gx1 {
                if *depth.add(gy * OCC_W + gx) > zmin {
                    open = true;
                    break 'scan;
                }
            }
        }
        if !open {
            continue; // everything it covers is covered by something nearer
        }
        OCC.drawn += 1;
        // camera axes in the box frame, scaled to one grid step
        let turn = |v: [f32; 3], k: f32| [(c * v[0] - s * v[2]) * k, v[1] * k, (s * v[0] + c * v[2]) * k];
        let fwd = turn([cam[6], cam[7], cam[8]], 1.0);
        let right = turn([cam[0], cam[1], cam[2]], cam[9]);
        let up = turn([cam[3], cam[4], cam[5]], cam[10]);
        let dx = [right[0] * 2.0 / OCC_W as f32, right[1] * 2.0 / OCC_W as f32, right[2] * 2.0 / OCC_W as f32];
        let start = |gy: usize| {
            let ny = gy as f32 / OCC_H as f32 * 2.0 - 1.0;
            [fwd[0] - right[0] + up[0] * ny, fwd[1] - right[1] + up[1] * ny, fwd[2] - right[2] + up[2] * ny]
        };
        let mut a = core::ptr::addr_of_mut!(OCC.row_a) as *mut f32;
        let mut n = core::ptr::addr_of_mut!(OCC.row_b) as *mut f32;
        corner_row(a, gx0, gx1, &start(gy0), &dx, &o, &h);
        for gy in gy0..gy1 {
            corner_row(n, gx0, gx1, &start(gy + 1), &dx, &o, &h);
            for gx in gx0..gx1 {
                let far = (*a.add(gx)).max(*a.add(gx + 1)).max(*n.add(gx)).max(*n.add(gx + 1));
                let px = depth.add(gy * OCC_W + gx);
                if far < *px {
                    *px = far;
                }
            }
            core::mem::swap(&mut a, &mut n);
        }
    }
}

/// True when the world-space AABB is entirely behind the current depth buffer.
#[inline]
unsafe fn aabb_hidden(min: [f32; 3], max: [f32; 3]) -> bool {
    let e = OCC.eye;
    let mut pts = [[0.0f32; 3]; 8];
    for (k, p) in pts.iter_mut().enumerate() {
        *p = [
            (if k & 1 == 0 { min[0] } else { max[0] }) - e[0],
            (if k & 2 == 0 { min[1] } else { max[1] }) - e[1],
            (if k & 4 == 0 { min[2] } else { max[2] }) - e[2],
        ];
    }
    let cam = OCC.cam;
    let (x0, y0, x1, y1, z) = match project8(&pts, &cam) {
        Some(r) => r,
        None => return false,
    };
    if x1 <= 0.0 || y1 <= 0.0 || x0 >= OCC_W as f32 || y0 >= OCC_H as f32 {
        return false; // the frustum test owns this case
    }
    let px0 = x0.max(0.0).floor() as usize;
    let py0 = y0.max(0.0).floor() as usize;
    let px1 = (x1.ceil() as usize).min(OCC_W);
    let py1 = (y1.ceil() as usize).min(OCC_H);
    let zt = z - 0.05;
    for y in py0..py1 {
        for x in px0..px1 {
            if OCC.depth[y * OCC_W + x] >= zt {
                return false;
            }
        }
    }
    true
}

/// Query for moving things (soldiers, loot, vehicles) against this frame's buffer.
#[no_mangle]
pub extern "C" fn occ_test_aabb(x0: f32, y0: f32, z0: f32, x1: f32, y1: f32, z1: f32) -> i32 {
    unsafe { aabb_hidden([x0, y0, z0], [x1, y1, z1]) as i32 }
}

#[no_mangle]
pub extern "C" fn cull_chunks(cx: f32, cy: f32, cz: f32, max_dist_sq: f32) -> i32 {
    unsafe {
        OCC.eye = [cx, cy, cz];
        raster_occluders(max_dist_sq.sqrt());
        let mut occluded = 0i32;
        for i in 0..OCC.chunk_count {
            let cb = i * 6;
            let min = [OCC.chunk_bounds[cb], OCC.chunk_bounds[cb + 1], OCC.chunk_bounds[cb + 2]];
            let max = [OCC.chunk_bounds[cb + 3], OCC.chunk_bounds[cb + 4], OCC.chunk_bounds[cb + 5]];

            // 1. frustum (p-vertex)
            let mut inside = true;
            for p in 0..6 {
                let pb = p * 4;
                let n = [OCC.planes[pb], OCC.planes[pb + 1], OCC.planes[pb + 2]];
                let mut d = OCC.planes[pb + 3];
                for k in 0..3 {
                    d += n[k] * if n[k] >= 0.0 { max[k] } else { min[k] };
                }
                if d < 0.0 {
                    inside = false;
                    break;
                }
            }
            if !inside {
                OCC.vis_out[i] = 0;
                continue;
            }

            // 2. distance to the nearest point of the chunk
            let dx = cx.clamp(min[0], max[0]) - cx;
            let dy = cy.clamp(min[1], max[1]) - cy;
            let dz = cz.clamp(min[2], max[2]) - cz;
            if dx * dx + dy * dy + dz * dz > max_dist_sq {
                OCC.vis_out[i] = 0;
                continue;
            }

            // 3. occlusion
            if OCC.drawn > 0 && aabb_hidden(min, max) {
                OCC.vis_out[i] = 0;
                occluded += 1;
            } else {
                OCC.vis_out[i] = 1;
            }
        }
        occluded
    }
}
