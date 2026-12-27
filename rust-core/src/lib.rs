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

struct OccState {
    occ_count: usize,
    chunk_count: usize,
    occ_bounds: Vec<f32>,
    chunk_bounds: Vec<f32>,
    planes: [f32; 24],
    vis_out: Vec<u8>,
}

static mut OCC: OccState = OccState {
    occ_count: 0,
    chunk_count: 0,
    occ_bounds: Vec::new(),
    chunk_bounds: Vec::new(),
    planes: [0.0; 24],
    vis_out: Vec::new(),
};

#[no_mangle]
pub extern "C" fn init_occluders(occ_count: usize) {
    unsafe {
        OCC.occ_count = occ_count;
        OCC.occ_bounds.resize(occ_count * 6, 0.0);
    }
}

#[no_mangle]
pub extern "C" fn occ_bounds_ptr() -> *mut f32 {
    unsafe { OCC.occ_bounds.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn init_chunks(chunk_count: usize) {
    unsafe {
        OCC.chunk_count = chunk_count;
        OCC.chunk_bounds.resize(chunk_count * 6, 0.0);
        OCC.vis_out.resize(chunk_count, 1);
    }
}

#[no_mangle]
pub extern "C" fn occ_chunks_ptr() -> *mut f32 {
    unsafe { OCC.chunk_bounds.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn occ_planes_ptr() -> *mut f32 {
    unsafe { OCC.planes.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn occ_vis_ptr() -> *mut u8 {
    unsafe { OCC.vis_out.as_mut_ptr() }
}

#[inline(always)]
fn seg_hits_any_occ(
    ox: f32, oy: f32, oz: f32,
    tx: f32, ty: f32, tz: f32,
    occ: &[f32], occ_count: usize,
) -> bool {
    let dx = tx - ox;
    let dy = ty - oy;
    let dz = tz - oz;
    let inv_x = if dx.abs() > 1e-8 { 1.0 / dx } else { 1e12_f32.copysign(dx) };
    let inv_y = if dy.abs() > 1e-8 { 1.0 / dy } else { 1e12_f32.copysign(dy) };
    let inv_z = if dz.abs() > 1e-8 { 1.0 / dz } else { 1e12_f32.copysign(dz) };

    for o in 0..occ_count {
        let base = o * 6;
        let bmin_x = occ[base];
        let bmin_y = occ[base + 1];
        let bmin_z = occ[base + 2];
        let bmax_x = occ[base + 3];
        let bmax_y = occ[base + 4];
        let bmax_z = occ[base + 5];

        let t0x = (bmin_x - ox) * inv_x;
        let t1x = (bmax_x - ox) * inv_x;
        let mut tmin = t0x.min(t1x);
        let mut tmax = t0x.max(t1x);

        let t0y = (bmin_y - oy) * inv_y;
        let t1y = (bmax_y - oy) * inv_y;
        tmin = tmin.max(t0y.min(t1y));
        tmax = tmax.min(t0y.max(t1y));

        let t0z = (bmin_z - oz) * inv_z;
        let t1z = (bmax_z - oz) * inv_z;
        tmin = tmin.max(t0z.min(t1z));
        tmax = tmax.min(t0z.max(t1z));

        if tmax >= tmin.max(0.001) && tmin < 0.985 {
            return true;
        }
    }
    false
}

#[no_mangle]
pub extern "C" fn cull_chunks(cx: f32, cy: f32, cz: f32, max_dist_sq: f32) -> i32 {
    unsafe {
        let nc = OCC.chunk_count;
        let no = OCC.occ_count;
        if nc == 0 {
            return 0;
        }
        let mut cam_in_occ = false;
        for o in 0..no {
            let b = o * 6;
            if cx >= OCC.occ_bounds[b] - 0.55
                && cx <= OCC.occ_bounds[b + 3] + 0.55
                && cy >= OCC.occ_bounds[b + 1] - 0.4
                && cy <= OCC.occ_bounds[b + 4] + 0.5
                && cz >= OCC.occ_bounds[b + 2] - 0.55
                && cz <= OCC.occ_bounds[b + 5] + 0.55
            {
                cam_in_occ = true;
                break;
            }
        }

        let mut occluded = 0i32;
        for i in 0..nc {
            let cb = i * 6;
            let min_x = OCC.chunk_bounds[cb];
            let min_y = OCC.chunk_bounds[cb + 1];
            let min_z = OCC.chunk_bounds[cb + 2];
            let max_x = OCC.chunk_bounds[cb + 3];
            let max_y = OCC.chunk_bounds[cb + 4];
            let max_z = OCC.chunk_bounds[cb + 5];

            // 1. 6-plane frustum test (p-vertex)
            let mut in_frustum = true;
            for p in 0..6 {
                let pb = p * 4;
                let nx = OCC.planes[pb];
                let ny = OCC.planes[pb + 1];
                let nz = OCC.planes[pb + 2];
                let d = OCC.planes[pb + 3];
                let px = if nx >= 0.0 { max_x } else { min_x };
                let py = if ny >= 0.0 { max_y } else { min_y };
                let pz = if nz >= 0.0 { max_z } else { min_z };
                if nx * px + ny * py + nz * pz + d < 0.0 {
                    in_frustum = false;
                    break;
                }
            }
            if !in_frustum {
                OCC.vis_out[i] = 0;
                continue;
            }

            // 2. Distance cutoff to nearest point on chunk AABB
            let kx = cx.clamp(min_x, max_x);
            let ky = cy.clamp(min_y, max_y);
            let kz = cz.clamp(min_z, max_z);
            let dx = kx - cx;
            let dy = ky - cy;
            let dz = kz - cz;
            let d2 = dx * dx + dy * dy + dz * dz;
            if d2 > max_dist_sq {
                OCC.vis_out[i] = 0;
                continue;
            }

            // 3. Always keep geometry within 12m (or when camera is inside an occluder)
            if d2 < 144.0 || cam_in_occ || no == 0 {
                OCC.vis_out[i] = 1;
                continue;
            }

            // 4. Multi-ray wall/building occlusion test (inner 65% core + center)
            let mx = 0.5 * (min_x + max_x);
            let my = 0.5 * (min_y + max_y);
            let mz = 0.5 * (min_z + max_z);
            let hx = (max_x - min_x) * 0.30;
            let hz = (max_z - min_z) * 0.30;
            let hy = ((max_y - min_y) * 0.35).max(0.2);
            let y_top = (my + hy).max(0.6);
            let y_mid = my.max(0.6);

            let blocked = seg_hits_any_occ(cx, cy, cz, mx, y_mid, mz, &OCC.occ_bounds, no)
                && seg_hits_any_occ(cx, cy, cz, mx, y_top, mz, &OCC.occ_bounds, no)
                && seg_hits_any_occ(cx, cy, cz, mx - hx, y_mid, mz - hz, &OCC.occ_bounds, no)
                && seg_hits_any_occ(cx, cy, cz, mx + hx, y_mid, mz - hz, &OCC.occ_bounds, no)
                && seg_hits_any_occ(cx, cy, cz, mx - hx, y_mid, mz + hz, &OCC.occ_bounds, no)
                && seg_hits_any_occ(cx, cy, cz, mx + hx, y_mid, mz + hz, &OCC.occ_bounds, no);

            if blocked {
                OCC.vis_out[i] = 0;
                occluded += 1;
            } else {
                OCC.vis_out[i] = 1;
            }
        }
        occluded
    }
}
