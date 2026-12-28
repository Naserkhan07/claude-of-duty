import * as THREE from 'three';
import { Accum, trs } from './util.js';
import { PALETTE } from './palette.js';
import { wasmInitOccluders, wasmInitChunks, wasmCullChunks, wasmAabbHidden } from '../core/wasm.js';

/**
 * WORLD — the assembler.
 *
 * Every module in src/world/ writes into one of these instead of touching the
 * scene, which is how a 120 m map of hundreds of thousands of triangles comes
 * out as ~100 draw calls:
 *
 *   add(key, geo, matrix, opts)   merge into the static batch for that surface
 *   proto(id, spec)               declare an instanced prop prototype
 *   place(id, matrix, masks)      add one instance
 *   box(surface, ...)             add an axis-aligned collision proxy
 *   light(light, opts)            register a punctual light with `render`
 *
 * Collision is authored separately from the visual mesh: proxies are cheap
 * boxes generated from the same numbers that built the geometry, so a doorway
 * is a real hole in the collision hull and the BVH stays in the low thousands
 * of triangles instead of chewing on every chamfer.
 */

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const _m = new THREE.Matrix4();
const _vp = new THREE.Matrix4();
const _planes = new Float32Array(24);
const _cam12 = new Float32Array(12);
const _frustum = new THREE.Frustum();
const _xm = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _sph = new THREE.Sphere();
const _q = new THREE.Quaternion();
const _one = new THREE.Vector3(1, 1, 1);
const _UP = new THREE.Vector3(0, 1, 0);

export class Assembler {
  constructor({ materials, rng, render, cell = 64, splitTris = 5000 }) {
    this.materials = materials;
    this.rng = rng;
    this.render = render;
    this._mats = new Map(); // palette key -> THREE.Material
    this._static = new Map(); // palette key -> Accum
    this._protos = new Map(); // id -> { geo, key, instances[], masks[], opts }
    this._collide = new Map(); // surface -> Accum
    this._geoCache = new Map(); // kit piece key -> BufferGeometry
    this.lights = [];
    this.meshes = [];
    this.staticDetail = [];
    this.lodGroups = [];
    this._lastCullPos = new THREE.Vector3(1e9, 1e9, 1e9);
    this._occMeshes = [];
    /** Side of a culling cell in metres, and the batch size worth splitting. */
    this.cell = cell;
    this.splitTris = splitTris;
    this.occlusionEnabled = true;
    /** Stretches or shrinks every near/far model switch (userData.owNear / owFar). */
    this.lodScale = 1;
    this._cullIdx = 0;
    this._cullPending = false;
    this.lodStats = { occluded: 0, visibleChunks: 0, totalChunks: 0 };
    /**
     * LEVEL -> WORLD. The map is authored around a street running down -Z, then
     * placed in the world so the canonical hero camera looks straight along it.
     * Baking the transform in here (rather than rotating a parent Object3D)
     * keeps every merged vertex, collision proxy, instance matrix, light and
     * LOD bounding sphere in true world space — physics, culling and the
     * world-space triplanar materials all stay honest.
     */
    this.xform = new THREE.Matrix4();
    this._identity = true;
    /** Filled by interiors.js: where a bare bulb wants a point light. */
    this.interiorLights = [];
    /** Filled by dressing.js: where a street lamp wants a point light. */
    this.lampAnchors = [];
    /**
     * Per-instance placement jitter, armed for the set-dressing pass:
     * { rng, yaw, scale }. Per-prop tilt and sink come from the prototype.
     */
    this.jitter = null;
    /**
     * Whether put() drops a contact fillet under skirted prototypes. Turn it
     * off around a stack — the second crate in a pile is standing on the first,
     * not on the ground, and a dust ring floating at 60 cm is worse than none.
     */
    this.skirts = true;
    this.stats = { staticTris: 0, instTris: 0, instances: 0, drawCalls: 0, collideTris: 0 };
  }

  // -------------------------------------------------------------- transform --
  /**
   * Place LEVEL space into WORLD space. The map is authored around a street
   * running down -Z; the transform rotates and offsets it so the street lies on
   * the canonical camera axis. Baking it into every vertex, proxy, instance
   * matrix and light (rather than rotating a parent Object3D) keeps physics,
   * culling and the world-space triplanar materials honest.
   */
  setTransform(ry, tx = 0, tz = 0) {
    _q.setFromAxisAngle(_UP, ry);
    _v.set(tx, 0, tz);
    _one.set(1, 1, 1);
    this.xform.compose(_v, _q, _one);
    this._identity = ry === 0 && tx === 0 && tz === 0;
    this.ry = ry;
    return this;
  }

  /** LEVEL -> WORLD for a point. Writes into `out` (a THREE.Vector3). */
  toWorld(x, y, z, out = new THREE.Vector3()) {
    return out.set(x, y, z).applyMatrix4(this.xform);
  }

  /** Compose the level transform onto a level-space matrix (shared scratch). */
  _x(matrix) {
    if (this._identity) return matrix ?? null;
    if (!matrix) return this.xform;
    return _xm.copy(this.xform).multiply(matrix);
  }

  // ------------------------------------------------------------- materials --
  mat(key) {
    let m = this._mats.get(key);
    if (m) return m;
    const def = PALETTE[key];
    if (!def) {
      console.warn(`[world] unknown palette key "${key}"`);
      return this.mat('concrete');
    }
    m = this.materials.get(def.name, def.opts);
    this._mats.set(key, m);
    return m;
  }

  surfaceOf(key) {
    return PALETTE[key]?.surface ?? 'concrete';
  }

  // --------------------------------------------------------- static batch --
  /** Merge transformed geometry into lean West/East + Z-band spatial chunks for low draw calls + WASM occlusion culling. */
  add(key, geo, matrix = null, opts = null) {
    const xm = this._x(matrix);
    // Square cells, so a chunk is small enough to actually hide behind a building.
    // Unplaced geometry (the ground sheets) stays whole.
    let bucket = key;
    if (matrix && xm && key !== 'sand' && key !== 'road_dust') {
      const ix = Math.floor(xm.elements[12] / this.cell);
      const iz = Math.floor(xm.elements[14] / this.cell);
      bucket = `${key}#${opts?.detail ? 'd' : 's'}${ix},${iz}`;
    } else if (opts?.detail) {
      bucket = `${key}#d`;
    }
    let entry = this._static.get(bucket);
    if (!entry) {
      entry = {
        key,
        detail: !!opts?.detail,
        cullable: key !== 'sand' && key !== 'road_dust',
        acc: new Accum(`world:${bucket}`),
      };
      this._static.set(bucket, entry);
    }
    entry.acc.add(geo, xm, opts);
    return this;
  }

  /** Convenience: a transformed box merged into the static batch. */
  addBox(key, geo, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, opts = null) {
    return this.add(key, geo, trs(_m, x, y, z, ry, sx, sy, sz), opts);
  }

  /**
   * Geometry cache for kit pieces that repeat (window frames, sills, steps).
   * Merged data is copied, so everything here is freed by releaseCache() once
   * the level is built.
   */
  cache(key, factory) {
    let g = this._geoCache.get(key);
    if (!g) {
      g = factory();
      this._geoCache.set(key, g);
    }
    return g;
  }

  /** Merge a one-off geometry and free it immediately. */
  addOnce(key, geo, matrix = null, opts = null) {
    this.add(key, geo, matrix, opts);
    geo.dispose();
    return this;
  }

  releaseCache() {
    for (const g of this._geoCache.values()) g.dispose();
    this._geoCache.clear();
  }

  // ------------------------------------------------------------ instanced --
  /**
   * @param {string} id
   * @param {object} spec { geo, key, castShadow, chunk, maxDist, collide }
   */
  proto(id, spec) {
    if (this._protos.has(id)) return id;
    this._protos.set(id, {
      id,
      geo: spec.geo,
      /**
       * How far a loose object of this kind is allowed to be knocked out of
       * true, in radians, and how far to sink it so the raised corner does not
       * float. 0 (the default) means "this prop is fixed" — a lamp post, a
       * bullet pock, a bottle standing on a table — and `put()` leaves it alone.
       */
      tilt: spec.tilt ?? 0,
      sink: spec.sink ?? 0,
      key: spec.key,
      /**
       * Radius, in metres, of the swept dust fillet `put()` should drop under
       * every instance of this prototype. Nothing in the frame currently
       * touches anything: a crate meets the road on a razor-straight polygon
       * edge with no darkening, no piled grit and no transition, which is what
       * makes props read as decals pasted on. A low mound of the ground's own
       * material against the base fixes it geometrically (so the AO pass and
       * the sun both see it) rather than by painting a shadow.
       */
      skirt: spec.skirt ?? 0,
      castShadow: spec.castShadow !== false,
      receiveShadow: spec.receiveShadow !== false,
      chunk: spec.chunk !== false,
      maxDist: spec.maxDist ?? 0,
      matrices: [],
      masks: [],
      noPrepass: !!spec.noPrepass,
    });
    return id;
  }

  has(id) {
    return this._protos.has(id);
  }

  /** Add an instance. `masks` scales the geometry's [wear, grime, ao]. */
  place(id, matrix, masks = null) {
    const p = this._protos.get(id);
    if (!p) {
      console.warn(`[world] no prop prototype "${id}"`);
      return this;
    }
    p.matrices.push(this._x(matrix).clone());
    p.masks.push(masks ? [masks[0], masks[1], masks[2]] : null);
    return this;
  }

  /**
   * Place with loose transform arguments — the common case.
   *
   * When `jitter` is armed (dressing.js does it for the whole set-dressing pass)
   * every prop declared as loose gets knocked out of true: a little yaw, a
   * little tilt on both horizontal axes and a little scale. Nothing in a real
   * street is square to anything else, and the identical-clone read is the
   * loudest tell in an instanced prop cloud — a barrel dropped by hand is never
   * plumb, and two barrels are never the same size.
   */
  put(id, x, y, z, ry = 0, s = 1, masks = null, rx = 0, rz = 0) {
    const j = this.jitter;
    const p = this._protos.get(id);
    if (j) {
      if (p && p.tilt > 0) {
        const r = j.rng;
        ry += r.range(-j.yaw, j.yaw);
        rx += r.range(-p.tilt, p.tilt);
        rz += r.range(-p.tilt, p.tilt);
        s *= 1 + r.range(-j.scale, j.scale);
        y -= p.sink;
      }
    }
    trs(_m, x, y, z, ry, s, s, s, rx, rz);
    this.place(id, _m, masks);
    // Ground it. The fillet is never tilted and never rotated with the prop:
    // it is a pile of dust, not part of the object.
    if (this.skirts && p && p.skirt > 0 && this._protos.has('dust_skirt')) {
      const rr = p.skirt * s;
      trs(_m, x, y + 0.004, z, (x * 2.7 + z * 1.9) % 6.283, rr, 1, rr);
      this.place('dust_skirt', _m, null);
    }
    return this;
  }

  putS(id, x, y, z, ry, sx, sy, sz, masks = null, rx = 0, rz = 0) {
    trs(_m, x, y, z, ry, sx, sy, sz, rx, rz);
    return this.place(id, _m, masks);
  }

  count(id) {
    return this._protos.get(id)?.matrices.length ?? 0;
  }

  // ------------------------------------------------------------ collision --
  /** Axis-aligned (or Y-rotated) box collision proxy. */
  box(surface, cx, cy, cz, sx, sy, sz, ry = 0) {
    let a = this._collide.get(surface);
    if (!a) {
      a = new Accum(`collide:${surface}`);
      this._collide.set(surface, a);
    }
    a.add(UNIT_BOX, this._x(trs(_m, cx, cy, cz, ry, sx, sy, sz)));
    return this;
  }

  /** Register real triangles as collision (ramps, terrain, odd shapes). */
  collideGeo(surface, geo, matrix = null) {
    let a = this._collide.get(surface);
    if (!a) {
      a = new Accum(`collide:${surface}`);
      this._collide.set(surface, a);
    }
    a.add(geo, this._x(matrix));
    return this;
  }

  /** A wall slab given in panel space, placed by the panel's matrix. */
  slabBox(surface, panelMatrix, x, y, w, h, t) {
    trs(_m, x, y, t * 0.5, 0, w, h, t);
    _m.premultiply(panelMatrix);
    let a = this._collide.get(surface);
    if (!a) {
      a = new Accum(`collide:${surface}`);
      this._collide.set(surface, a);
    }
    a.add(UNIT_BOX, this._x(_m));
    return this;
  }

  /** Register a punctual light. Position is in LEVEL space. */
  light(light, opts) {
    if (!this._identity) light.position.applyMatrix4(this.xform);
    this.lights.push({ light, opts });
    return this;
  }

  /**
   * Take over a finished mesh (terrain, water) in world space. It is culled like
   * any other batch unless it asks to stay with `userData.owAlways`.
   */
  own(mesh) {
    mesh.updateMatrix();
    (this._owned ??= []).push(mesh);
    return this;
  }

  // ------------------------------------------------------------- finalize --
  /** Build the meshes, add them to `root`, register collision with physics. */
  finalize(root, physics) {
    this.city?.finish();
    // --- merged static geometry ---
    for (const entry of this._static.values()) {
      const { key, detail, cullable, acc } = entry;
      if (acc.empty) continue;
      const geo = acc.build();
      if (detail || cullable) geo.computeBoundingBox();
      const mesh = new THREE.Mesh(geo, this.mat(key));
      mesh.name = `world_${key}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.userData.surface = this.surfaceOf(key);
      mesh.userData.collision = false; // proxies own collision
      mesh.updateMatrix();
      root.add(mesh);
      this.meshes.push(mesh);
      if (detail) {
        mesh.userData.owStaticLod = 28;
        this.staticDetail.push(mesh);
      }
      if ((detail || cullable) && geo.boundingBox) {
        mesh.userData.owWorldBox = geo.boundingBox;
        this._occMeshes.push(mesh);
      }
      this.stats.staticTris += geo.index.count / 3;
      this.stats.drawCalls++;
    }

    for (const mesh of this._owned ?? []) {
      root.add(mesh);
      this.meshes.push(mesh);
      if (!mesh.userData.owAlways) {
        mesh.userData.owWorldBox = mesh.boundingBox ?? mesh.geometry.boundingBox;
        this._occMeshes.push(mesh);
      }
      this.stats.staticTris += mesh.geometry.index.count / 3;
      this.stats.drawCalls++;
    }

    // --- instanced props ---
    for (const p of this._protos.values()) {
      const n = p.matrices.length;
      if (n === 0) {
        p.geo.dispose();
        continue;
      }
      const buckets = new Map();
      // Partition prop batches into 2D spatial quadrants so frustum & occlusion culling
      // skip behind-camera and behind-wall prop clouds cleanly.
      // Only batches heavy enough to be worth an extra draw call are split.
      const protoTris = (p.geo.index ? p.geo.index.count : p.geo.getAttribute('position').count) / 3;
      if (p.chunk && n >= 6 && n * protoTris > this.splitTris) {
        for (let i = 0; i < n; i++) {
          const m = p.matrices[i];
          const k = `${Math.floor(m.elements[12] / this.cell)},${Math.floor(m.elements[14] / this.cell)}`;
          let b = buckets.get(k);
          if (!b) buckets.set(k, (b = []));
          b.push(i);
        }
      } else {
        buckets.set(0, [...Array(n).keys()]);
      }

      const mat = this.mat(p.key);
      const geoR = p.geo.boundingSphere?.radius ?? 1.0;
      for (const list of buckets.values()) {
        const im = new THREE.InstancedMesh(p.geo, mat, list.length);
        im.name = `prop_${p.id}`;
        im.castShadow = p.castShadow;
        im.receiveShadow = p.receiveShadow;
        im.matrixAutoUpdate = false;
        im.userData.surface = this.surfaceOf(p.key);
        im.userData.collision = false;
        if (p.noPrepass) im.userData.owNoPrepass = true;
        let needColor = false;
        for (let j = 0; j < list.length; j++) if (p.masks[list[j]]) needColor = true;
        if (needColor) {
          const arr = new Float32Array(list.length * 3);
          for (let j = 0; j < list.length; j++) {
            const mk = p.masks[list[j]] ?? [1, 1, 1];
            arr[j * 3] = mk[0];
            arr[j * 3 + 1] = mk[1];
            arr[j * 3 + 2] = mk[2];
          }
          im.instanceColor = new THREE.InstancedBufferAttribute(arr, 3);
        }
        for (let j = 0; j < list.length; j++) im.setMatrixAt(j, p.matrices[list[j]]);
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
        im.computeBoundingBox();
        if (im.boundingBox) {
          im.userData.owWorldBox = im.boundingBox;
          this._occMeshes.push(im);
        }
        im.updateMatrix();
        root.add(im);
        this.meshes.push(im);
        this.stats.drawCalls++;
        this.stats.instances += list.length;
        const tri = (p.geo.index ? p.geo.index.count : p.geo.getAttribute('position').count) / 3;
        this.stats.instTris += tri * list.length;
        if (p.maxDist > 0) {
          im.userData.owLodDist = p.maxDist;
          if (list.length >= 16) {
            const origMat = new Float32Array(im.instanceMatrix.array);
            const origCol = im.instanceColor ? new Float32Array(im.instanceColor.array) : null;
            const centers = new Float32Array(list.length * 3);
            for (let j = 0; j < list.length; j++) {
              const o = j * 16;
              centers[j * 3] = origMat[o + 12];
              centers[j * 3 + 1] = origMat[o + 13];
              centers[j * 3 + 2] = origMat[o + 14];
            }
            im.userData.owCull = {
              origMat,
              origCol,
              centers,
              count: list.length,
              maxDistSq: (p.maxDist + geoR) ** 2,
            };
          }
          this.lodGroups.push(im);
        }
      }
      p.matrices.length = 0;
      p.masks.length = 0;
    }

    // --- collision proxies ---
    this.collisionRoot = new THREE.Group();
    this.collisionRoot.name = 'world_collision';
    this.collisionRoot.visible = false;
    root.add(this.collisionRoot);
    this.handles = [];
    for (const [surface, acc] of this._collide) {
      if (acc.empty) continue;
      const geo = acc.build();
      const mesh = new THREE.Mesh(geo, INVISIBLE);
      mesh.name = `collide_${surface}`;
      mesh.visible = false;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      this.collisionRoot.add(mesh);
      this.stats.collideTris += geo.index.count / 3;
      if (physics) this.handles.push(physics.addStatic(mesh, surface));
    }
    if (physics) physics.rebuildStatic();

    // --- lights ---
    for (const { light, opts } of this.lights) {
      root.add(light);
      this.render?.addLight?.(light, opts);
    }

    // Upload cullable chunk AABBs into Rust WASM for frustum + wall-occlusion culling
    const nc = this._occMeshes.length;
    const cb = new Float32Array(nc * 6);
    for (let i = 0; i < nc; i++) {
      const b = this._occMeshes[i].userData.owWorldBox;
      const o = i * 6;
      cb[o] = b.min.x;
      cb[o + 1] = b.min.y;
      cb[o + 2] = b.min.z;
      cb[o + 3] = b.max.x;
      cb[o + 4] = b.max.y;
      cb[o + 5] = b.max.z;
    }
    this._occBounds = cb;
    wasmInitChunks(cb);
    this.lodStats.totalChunks = nc;

    return this;
  }

  /**
   * Upload solid occluder boxes to the WASM depth rasteriser. Each is
   * { x, y, z, hx, hy, hz, yaw } in WORLD space and must sit INSIDE the wall it
   * stands for: anything outside the real wall would hide visible geometry.
   */
  setOccluders(boxes) {
    const arr = new Float32Array(boxes.length * 8);
    boxes.forEach((b, i) => {
      arr.set([b.x, b.y, b.z, b.hx, b.hy, b.hz, Math.cos(b.yaw), Math.sin(b.yaw)], i * 8);
    });
    this.occluders = boxes;
    this._occOccluders = arr;
    wasmInitOccluders(arr);
  }

  /** True when a world-space box is hidden behind walls this frame. */
  isHidden(x0, y0, z0, x1, y1, z1) {
    return this.occlusionEnabled && wasmAabbHidden(x0, y0, z0, x1, y1, z1);
  }

  syncWasm() {
    if (this._occBounds) wasmInitChunks(this._occBounds);
    if (this._occOccluders) wasmInitOccluders(this._occOccluders);
  }

  /**
   * Frustum + distance + wall-occlusion culling in Rust WASM. Must run after the
   * camera has its final transform for the frame. Conservative by construction
   * (see rust-core/src/lib.rs); `tools/occlusion-check.mjs` proves it per pixel.
   */
  updateLod(camera, maxViewDist = 112) {
    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;
    const first = this._lastCullPos.x > 1e8;

    const nc = this._occMeshes.length;
    if (nc > 0) {
      _vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      _frustum.setFromProjectionMatrix(_vp);
      const pl = _frustum.planes;
      for (let i = 0; i < 6; i++) {
        const o = i * 4;
        _planes[o] = pl[i].normal.x;
        _planes[o + 1] = pl[i].normal.y;
        _planes[o + 2] = pl[i].normal.z;
        _planes[o + 3] = pl[i].constant;
      }
      const me = camera.matrixWorld.elements;
      _cam12.set([me[0], me[1], me[2], me[4], me[5], me[6], -me[8], -me[9], -me[10]]);
      _cam12[10] = Math.tan((camera.getEffectiveFOV() * Math.PI) / 360);
      _cam12[9] = _cam12[10] * camera.aspect;
      _cam12[11] = camera.near;
      const res = wasmCullChunks(cx, cy, cz, maxViewDist * maxViewDist, _planes, _cam12);
      if (res) {
        const { occluded, visPtr, u8 } = res;
        let visCount = 0;
        for (let i = 0; i < nc; i++) {
          const m = this._occMeshes[i];
          let v = u8[visPtr + i] === 1;
          if (v && m.userData.owStaticLod) {
            if (m.userData.owWorldBox.distanceToPoint(camera.position) > m.userData.owStaticLod) v = false;
          }
          if (v && m.userData.owLodDist && m.boundingSphere) {
            const d = _v.copy(camera.position).distanceTo(m.boundingSphere.center) - m.boundingSphere.radius;
            if (d > m.userData.owLodDist) v = false;
          }
          const { owNear, owFar } = m.userData;
          if (v && (owNear || owFar)) {
            const d = m.userData.owWorldBox.distanceToPoint(camera.position);
            v = owNear ? d < owNear * this.lodScale : d >= owFar * this.lodScale;
          }
          m.visible = v;
          if (v) visCount++;
        }
        this.lodStats.occluded = occluded;
        this.lodStats.visibleChunks = visCount;
      }
    }

    const dxCam = cx - this._lastCullPos.x;
    const dyCam = cy - this._lastCullPos.y;
    const dzCam = cz - this._lastCullPos.z;
    const distSq = dxCam * dxCam + dyCam * dyCam + dzCam * dzCam;

    if (first || distSq > 5.0) {
      this._lastCullPos.set(cx, cy, cz);
      this._cullPending = true;
      this._cullIdx = 0;
    }
    if (!this._cullPending) return;

    const total = this.lodGroups.length;
    const budget = first ? total : 12;
    let done = 0;
    while (this._cullIdx < total && done < budget) {
      const im = this.lodGroups[this._cullIdx++];
      done++;
      const s = im.boundingSphere;
      if (!s) continue;
      _sph.copy(s);
      const maxD = im.userData.owLodDist;
      const d = _v.copy(camera.position).distanceTo(_sph.center) - _sph.radius;
      if (d >= maxD) {
        im.visible = false;
        continue;
      }
      const cull = im.userData.owCull;
      if (!cull) {
        continue;
      }
      const { origMat, origCol, centers, count, maxDistSq } = cull;
      const dstMat = im.instanceMatrix.array;
      const dstCol = im.instanceColor?.array ?? null;
      let vis = 0;
      for (let j = 0; j < count; j++) {
        const c3 = j * 3;
        const dx = centers[c3] - cx;
        const dy = centers[c3 + 1] - cy;
        const dz = centers[c3 + 2] - cz;
        if (dx * dx + dy * dy + dz * dz <= maxDistSq) {
          if (vis !== j || im.count !== count) {
            const sOff = j * 16;
            const dOff = vis * 16;
            for (let k = 0; k < 16; k++) dstMat[dOff + k] = origMat[sOff + k];
            if (dstCol && origCol) {
              const v3 = vis * 3;
              dstCol[v3] = origCol[c3];
              dstCol[v3 + 1] = origCol[c3 + 1];
              dstCol[v3 + 2] = origCol[c3 + 2];
            }
          }
          vis++;
        }
      }
      if (vis !== im.count) {
        im.count = vis;
        if (vis > 0) {
          im.instanceMatrix.clearUpdateRanges?.();
          im.instanceMatrix.addUpdateRange?.(0, vis * 16);
          im.instanceMatrix.needsUpdate = true;
          if (im.instanceColor) {
            im.instanceColor.clearUpdateRanges?.();
            im.instanceColor.addUpdateRange?.(0, vis * 3);
            im.instanceColor.needsUpdate = true;
          }
        }
      }
      if (vis === 0) im.visible = false;
    }
    if (this._cullIdx >= total) this._cullPending = false;
  }

  dispose() {
    this.releaseCache();
    for (const m of this.meshes) {
      if (m.userData?.owCull) m.userData.owCull = null;
      // instanced meshes share a prototype geometry — the prototype frees it
      if (!m.isInstancedMesh) m.geometry?.dispose();
      m.parent?.remove(m);
    }
    for (const c of this.collisionRoot?.children ?? []) c.geometry?.dispose();
    this.meshes.length = 0;
    this.staticDetail.length = 0;
    this.lodGroups.length = 0;
    this._occMeshes.length = 0;
    for (const p of this._protos.values()) p.geo?.dispose();
    this._protos.clear();
    this._static.clear();
    this._collide.clear();
  }
}

/** Collision proxies are never drawn; they still need a material object. */
const INVISIBLE = new THREE.MeshBasicMaterial({ visible: false });
