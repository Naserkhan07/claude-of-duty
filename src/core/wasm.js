/**
 * Rust WebAssembly bridge for BVH raycasting and AI NavGrid/A* pathfinding.
 * Zero per-frame allocations; falls back to JS automatically if not loaded.
 */

let _wasm = null;
let _loading = null;
let _buf = null;
let _u8 = null;
let _u16 = null;
let _i32 = null;
let _u32 = null;
let _f32 = null;

function views() {
  const b = _wasm.memory.buffer;
  if (b !== _buf) {
    _buf = b;
    _u8 = new Uint8Array(b);
    _u16 = new Uint16Array(b);
    _i32 = new Int32Array(b);
    _u32 = new Uint32Array(b);
    _f32 = new Float32Array(b);
  }
}

export async function loadWasmKernel() {
  if (_wasm) return _wasm;
  if (_loading) return _loading;
  _loading = (async () => {
    try {
      const resp = await fetch('/ow_wasm.wasm');
      if (!resp.ok) return null;
      const mod = WebAssembly.instantiateStreaming
        ? await WebAssembly.instantiateStreaming(resp, {})
        : await WebAssembly.instantiate(await resp.arrayBuffer(), {});
      _wasm = mod.instance.exports;
      views();
      console.info('[wasm] Rust kernel loaded (BVH + NavGrid + A*)');
      return _wasm;
    } catch (err) {
      console.warn('[wasm] fallback to JS kernel:', err?.message ?? err);
      return null;
    }
  })();
  return _loading;
}

export function wasmReady() {
  return _wasm !== null;
}

export function uploadBvhToWasm(world) {
  if (!_wasm || !world.triCount || !world.nodeCount) return false;
  const tc = world.triCount;
  const nc = world.nodeCount;
  _wasm.init_bvh(tc, nc);
  views();
  _f32.set(world.pos.subarray(0, tc * 9), _wasm.bvh_pos_ptr() >>> 2);
  _f32.set(world.nrm.subarray(0, tc * 3), _wasm.bvh_nrm_ptr() >>> 2);
  _u8.set(world.surface.subarray(0, tc), _wasm.bvh_surface_ptr() >>> 0);
  _u16.set(world.mask.subarray(0, tc), _wasm.bvh_mask_ptr() >>> 1);
  _i32.set(world.object.subarray(0, tc), _wasm.bvh_object_ptr() >>> 2);
  _u32.set(world.triIndex.subarray(0, tc), _wasm.bvh_tri_index_ptr() >>> 2);
  _f32.set(world.nodeBounds.subarray(0, nc * 6), _wasm.bvh_node_bounds_ptr() >>> 2);
  _i32.set(world.nodeMeta.subarray(0, nc * 2), _wasm.bvh_node_meta_ptr() >>> 2);
  if (world._taabb) _f32.set(world._taabb.subarray(0, tc * 6), _wasm.bvh_taabb_ptr() >>> 2);
  return true;
}

export function wasmBvhQueryAabb(minx, miny, minz, maxx, maxy, maxz, mask, candOut) {
  if (!_wasm) return -1;
  const n = _wasm.bvh_query_aabb(minx, miny, minz, maxx, maxy, maxz, mask >>> 0, candOut.length);
  if (n < 0) return -1;
  if (n > 0) {
    views();
    const base = _wasm.bvh_cand_ptr() >> 2;
    candOut.set(_i32.subarray(base, base + n));
  }
  return n;
}

export function wasmBvhRaycast(ox, oy, oz, dx, dy, dz, maxDist, mask, out, ignoreObject = -1) {
  if (!_wasm) return null;
  const hit = _wasm.bvh_raycast(ox, oy, oz, dx, dy, dz, maxDist, mask >>> 0, ignoreObject | 0);
  if (!hit) {
    out.hit = false;
    return false;
  }
  views();
  const base = _wasm.bvh_hit_out_ptr() >> 2;
  out.hit = true;
  out.t = _f32[base + 1];
  out.px = _f32[base + 2];
  out.py = _f32[base + 3];
  out.pz = _f32[base + 4];
  out.nx = _f32[base + 5];
  out.ny = _f32[base + 6];
  out.nz = _f32[base + 7];
  out.tri = _f32[base + 8] | 0;
  out.surface = _f32[base + 9] | 0;
  out.object = _f32[base + 10] | 0;
  out.frontFace = _f32[base + 11] > 0.5;
  out.body = null;
  return true;
}

export function wasmBvhRaycastAny(ox, oy, oz, dx, dy, dz, maxDist, mask) {
  if (!_wasm) return null;
  return _wasm.bvh_raycast_any(ox, oy, oz, dx, dy, dz, maxDist, mask >>> 0) !== 0;
}

export function wasmNavBuild(grid, worldMask) {
  if (!_wasm) return -1;
  _wasm.init_nav(grid.nx, grid.nz, grid.cell, grid.maxStep);
  const walk = _wasm.nav_build_grid(
    grid.minX,
    grid.minZ,
    grid.topY,
    grid.height,
    grid.crouchHeight,
    grid.radius,
    grid.maxSlope,
    worldMask >>> 0
  );
  views();
  const n = grid.nx * grid.nz;
  const fPtr = _wasm.nav_flags_ptr();
  const flPtr = _wasm.nav_floor_ptr() >> 2;
  const ePtr = _wasm.nav_enclosure_ptr();
  grid.flags.set(_u8.subarray(fPtr, fPtr + n));
  grid.floor.set(_f32.subarray(flPtr, flPtr + n));
  grid.enclosure.set(_u8.subarray(ePtr, ePtr + n));
  return walk;
}

export function wasmNavSyncFromGrid(grid) {
  if (!_wasm) return false;
  _wasm.init_nav(grid.nx, grid.nz, grid.cell, grid.maxStep);
  views();
  _u8.set(grid.flags, _wasm.nav_flags_ptr());
  _f32.set(grid.floor, _wasm.nav_floor_ptr() >> 2);
  _u8.set(grid.enclosure, _wasm.nav_enclosure_ptr());
  return true;
}

export function wasmNavFindPath(start, goal, maxNodes, rawOut) {
  if (!_wasm) return -1;
  const len = _wasm.nav_find_path(start | 0, goal | 0, maxNodes | 0);
  if (len <= 0) return 0;
  views();
  const p = _wasm.nav_path_out_ptr() >> 2;
  rawOut.length = len;
  for (let i = 0; i < len; i++) rawOut[i] = _i32[p + i];
  return len;
}

/** `boxes` holds 8 floats per occluder: centre xyz, half extents xyz, cos(yaw), sin(yaw). */
export function wasmInitOccluders(boxes) {
  if (!_wasm) return false;
  const count = (boxes.length / 8) | 0;
  _wasm.init_occluders(count);
  views();
  if (count > 0) _f32.set(boxes.subarray(0, count * 8), _wasm.occ_bounds_ptr() >>> 2);
  return true;
}

export function wasmInitChunks(chunkBoundsF32) {
  if (!_wasm) return false;
  const count = (chunkBoundsF32.length / 6) | 0;
  _wasm.init_chunks(count);
  views();
  if (count > 0) _f32.set(chunkBoundsF32.subarray(0, count * 6), _wasm.occ_chunks_ptr() >>> 2);
  return true;
}

const _cull = { occluded: 0, visPtr: 0, u8: null };

/**
 * Rasterise the occluders into the software depth buffer and test every chunk
 * against frustum, distance and occlusion. `cam12` is right xyz, up xyz,
 * forward xyz, tan(half fov x), tan(half fov y), near.
 * Returns null when the kernel is not loaded (the caller then draws everything).
 */
export function wasmCullChunks(cx, cy, cz, maxDistSq, planes24, cam12) {
  if (!_wasm || typeof _wasm.occ_cam_ptr !== 'function') return null;
  views();
  _f32.set(planes24, _wasm.occ_planes_ptr() >>> 2);
  _f32.set(cam12, _wasm.occ_cam_ptr() >>> 2);
  _cull.occluded = _wasm.cull_chunks(cx, cy, cz, maxDistSq);
  views();
  _cull.visPtr = _wasm.occ_vis_ptr();
  _cull.u8 = _u8;
  return _cull;
}

/** Is this world AABB fully hidden behind walls in the current frame's buffer? */
export function wasmAabbHidden(x0, y0, z0, x1, y1, z1) {
  return _wasm?.occ_test_aabb ? _wasm.occ_test_aabb(x0, y0, z0, x1, y1, z1) === 1 : false;
}
