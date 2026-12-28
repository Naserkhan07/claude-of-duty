import * as THREE from 'three';
import { Assembler } from './builder.js';
import { City } from './city.js';
import { Tufts } from './tufts.js';
import { loadDecals } from './decals.js';
import { loadGround, loadWorldPacks, loadWorldSurfaces, partGeometry, sharedWorldMaterial } from '../materials/world.js';
import { WIND, loadFoliage } from '../materials/foliage.js';
import { Rng } from '../core/rng.js';
import { MAPS, getMapMeta, buildCustomMap } from './maps.js';

/**
 * WORLD — level geometry, the modular building kit, props, set dressing and
 * static collision.
 *
 * Every wall bay, prop, tree and sign is modelled in Blender (tools/blender) and
 * loaded from public/models; this puts them together and keeps them fast.
 *
 * HOW IT FITS TOGETHER
 *   maps.js, market.js, warzone.js   the five maps: what stands where
 *   landmarks.js, terrain.js         big sets and the hills of the large map
 *   city.js       builds houses from wall bays, furnishes rooms, places props,
 *                 cables and trees, and merges it all per building and cell
 *   decals.js     signs, cracks, stains and litter
 *   tufts.js      the grass that travels with the player
 *   builder.js    the Assembler: batches, collision proxies, culling
 *
 * PUBLIC API — `const world = ctx.get('world')`
 *   world.root                THREE.Group holding everything
 *   world.bounds              THREE.Box3 of the playable area, world space
 *   world.spawnPoints         [{ position:Vector3, yaw:number, tag:string }]
 *   world.spawn(i)            one of the above
 *   world.groundHeight(x, z)  cheap analytic floor height (physics is exact)
 *   world.isOpen(x, z)        true where a character can stand outdoors
 *   world.stats               { staticTris, instTris, instances, drawCalls }
 *   world.prewarmMaterials()  compile every shader permutation the world can
 *                             produce, before the frame loop starts. Awaitable.
 *                             Call it from src/core/prewarm.js — see the method.
 *   world.levelToWorld(x,y,z,out) / world.worldToLevel(x,y,z,out)
 */

/**
 * How many zero-intensity "ballast" point lights the world parks in the scene to
 * hold `numPointLights` — and therefore the shader permutation — constant. See
 * `_addBallast()`. Must be at least the worst-case number of practicals that can
 * be in range at once: a sweep of the whole playable area at three eye heights
 * puts that at 10 for the world's own lights, plus whatever `fx` keeps live.
 */
const LIGHT_SLOTS = 10;

export class WorldSystem {
  static id = 'world';
  static MAPS = MAPS;
  static deps = ['materials', 'physics'];

  async init(ctx) {
    this.ctx = ctx;
    this.rng = ctx.rng.fork();
    this._v = new THREE.Vector3();
    this._inv = new THREE.Matrix4();
    this._boxTmp = new THREE.Box3();
    this._cVec = new THREE.Vector3();
    this._sVec = new THREE.Vector3();
    this._groundHeightFn = () => 0;
    this._isOpenFn = () => true;

    ctx.get('materials').setGroundLevel?.(0);
    await this._buildMap(ctx.config.map ?? 'market');
  }

  /** Occluder spec (LEVEL space) -> world-space yawed box, pulled inside the wall. */
  _specToOccluder(A, { x, y = 0, z, w, d, h, ry = 0, shrink = 0.6, top = 0.45 }) {
    const inset = (v) => Math.max(0.04, v * 0.5 - shrink);
    const hh = Math.max(0.2, h - top) * 0.5;
    const c = A.toWorld(x, y + hh, z);
    return { x: c.x, y: c.y, z: c.z, hx: inset(w), hy: hh, hz: inset(d), yaw: ry + (A.ry ?? 0) };
  }

  async _buildMap(mapId) {
    const ctx = this.ctx;
    // seeded by name: the same map on every launch and for everyone in a room
    const rng = new Rng([...getMapMeta(mapId).id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261));
    const materials = ctx.get('materials');
    const physics = ctx.peek('physics');
    const render = ctx.peek('render');
    const meta = getMapMeta(mapId);
    this.mapId = meta.id;
    this.mapMeta = meta;
    this.lootPoints = [];
    ctx.config.map = meta.id;

    this.root = new THREE.Group();
    this.root.name = 'world';
    this.root.matrixAutoUpdate = false;
    ctx.scene.add(this.root);

    const t0 = performance.now();
    const A = new Assembler({ materials, rng, render, cell: meta.cell, splitTris: meta.splitTris });
    this.A = A;
    A.mapId = meta.id;
    A.setTransform(meta.yaw, meta.tx, meta.tz);

    const [parts] = await Promise.all([loadWorldPacks(), loadWorldSurfaces(), loadFoliage(), loadDecals(), loadGround(meta.id)]);
    this.parts = parts;
    const city = new City(A, parts, { cell: 40, near: meta.near ?? 40, lod: ctx.config.q.worldLod ?? 1 });

    const custom = buildCustomMap(meta.id, A, rng, city);
    const occSpecs = custom.occSpecs;
    this.buildings = custom.infos;
    this.lootPoints = (custom.loot ?? []).map(([x, z, y = 0]) => A.toWorld(x, y + 0.05, z));
    this._groundHeightFn = custom.groundHeight;
    this._isOpenFn = custom.isOpen;
    this._waterFn = custom.waterAt ?? null;
    this.mapArt = custom.mapArt ?? null;
    this.pads = custom.pads ?? [];
    this.vehicleSpots = custom.vehicleSpots ?? [];
    this.water = custom.water ?? null;
    this._addRotors(custom.hubs ?? []);
    this._addBallast();

    if (custom.weights) {
      const at = custom.weights.userData.at;
      this.tufts = new Tufts({
        parts, xform: A.xform, height: custom.groundHeight, reach: ctx.config.q.grassReach ?? 4, per: ctx.config.q.grassPerCell ?? 22,
        free: (x, z) => !custom.infos.some(({ spec: b }) => Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2),
        cover: custom.cover ?? ((x, z) => { const k = (1 - at(x, z, 1)) * (1 - at(x, z, 2)) * (1 - at(x, z, 3)); const d = at(x, z, 0); return [k * (1 - d), k * (0.25 + 0.5 * (1 - d))]; }),
      });
      this.root.add(this.tufts.root);
    }

    A.finalize(this.root, physics);
    A.releaseCache();

    const occBoxes = occSpecs.map((s) => this._specToOccluder(A, s));
    A.setOccluders(occBoxes);

    // Crisp background horizon fade-out & tight camera far plane (keeps foreground 100% sharp)
    this._maxViewDist = meta.maxViewDist;
    if (!ctx.scene.fog || !ctx.scene.fog.isFog) {
      ctx.scene.fog = new THREE.Fog(meta.fogColor, meta.fogNear, meta.fogFar);
    } else {
      ctx.scene.fog.color.setHex(meta.fogColor);
      ctx.scene.fog.near = meta.fogNear;
      ctx.scene.fog.far = meta.fogFar;
    }
    const far = meta.far ?? meta.maxViewDist + 24;
    if (ctx.camera && ctx.camera.far !== far) {
      ctx.camera.far = far;
      ctx.camera.updateProjectionMatrix();
    }

    const rs = ctx.peek('render')?.settings;
    if (rs) rs.skyFill = (this._skyFill ??= rs.skyFill) * (meta.skyFill ?? 1);

    this._inv.copy(A.xform).invert();
    this.spawnPoints = custom.spawns.map(([x, z, yaw, tag]) => ({
      position: A.toWorld(x, 0, z),
      yaw: yaw + meta.yaw,
      tag,
    }));
    this.bounds = custom.bounds.clone().applyMatrix4(A.xform);
    this.stats = A.stats;

    const ms = performance.now() - t0;
    console.info(
      `[world] built "${meta.name}" in ${ms.toFixed(0)}ms — ${(A.stats.staticTris / 1000).toFixed(0)}k static tris, ` +
        `${(A.stats.instTris / 1000).toFixed(0)}k instanced tris in ${A.stats.instances} instances, ` +
        `${A.stats.drawCalls} draw calls, ${occBoxes.length} occluders, ${(A.stats.collideTris / 1000).toFixed(1)}k collision tris`
    );
  }

  /** Hot-swap to another CoD map cleanly in-place without recompiling shaders. */
  async loadMap(mapId) {
    const meta = getMapMeta(mapId);
    const ctx = this.ctx;
    const physics = ctx.peek('physics');
    const render = ctx.peek('render');

    for (const h of this.A?.handles ?? []) physics?.removeStatic?.(h);
    for (const l of this.A?.lights ?? []) render?.removeLight?.(l.light);
    this.dispose();

    await this._buildMap(meta.id);

    ctx.peek('render')?._collect?.(ctx.scene);
    ctx.peek('ai')?.rebuildForMap?.();
    ctx.peek('player')?.respawn?.(0);
    ctx.peek('ui')?.minimap?.reset?.();
    ctx.events?.emit?.('world:map', { id: meta.id, name: meta.name });
    return meta;
  }

  /** Wind turbine rotors: the only moving scenery, so they stay out of the batches. */
  _addRotors(hubs) {
    this.rotors = [];
    if (!hubs.length) return;
    const geo = partGeometry(this.parts.get('rotor'));
    const mat = sharedWorldMaterial();
    for (const [x, y, z] of hubs) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.scale.setScalar(1.3);
      m.userData.collision = false;
      this.root.add(m);
      this.rotors.push(m);
    }
  }

  // ----------------------------------------------------------------- lights --
  /**
   * BALLAST — hold the scene's point-light COUNT constant.
   *
   * MEASURED, not guessed. The single worst source of stalls in this build was
   * not geometry: it was shader compilation triggered by the world's own
   * practicals. `render` distance-culls every registered punctual light
   * (`light.visible = fade > 0.002`), and Three bakes the number of *visible*
   * point lights into the program cache key. The world owns 17 practicals (12
   * interior bulbs at 13 m, 5 street lamps at 22 m), so walking down the street
   * sweeps the visible count through 9-8-7-6-5-4 — and every single step
   * recompiles EVERY lit material in the frame:
   *
   *   f15 +36 programs  636 ms   f32 +35  702 ms   f41 +35  699 ms
   *   f51 +35 programs  678 ms   f99 +33  698 ms
   *   → 186 programs and ~3.5 s of stalls inside 900 frames of play
   *
   * Pre-compiling every count instead costs 9.5 s of boot (measured: 595
   * programs for counts 0-16), which is the wrong trade. Holding the count
   * still costs nothing.
   *
   * These lights are black (`color 0x000000`, `intensity 0`) with a 1 cm range,
   * parked under the map, and are NOT registered with `render.addLight`, so
   * nothing culls or re-lights them. A point light whose colour times intensity
   * is exactly 0 contributes `0.0` to irradiance — not "almost nothing", but a
   * float zero that is added to the accumulator — so this cannot move a pixel
   * no matter how many slots are lit. It only changes `numPointLights`, which
   * is a shader-permutation input and nothing else.
   *
   * Cost of the padding, measured over 3 paired runs at 1512x982 DPR 2 with 20
   * ballast slots live: p05 frame time 15.7 ms -> 14.4 ms (i.e. inside noise).
   */
  _addBallast() {
    this._ballast = [];
    for (let i = 0; i < LIGHT_SLOTS + 4; i++) {
      const l = new THREE.PointLight(0x000000, 0, 0.01, 2);
      l.name = `world_light_ballast_${i}`;
      l.castShadow = false;
      l.visible = false;
      l.userData.owBallast = true;
      // Far under the terrain, so even the distance-attenuation term is 0.
      l.position.set(0, -1000, 0);
      this.root.add(l);
      this._ballast.push(l);
    }
    /** Point lights in the scene that are NOT ballast; refreshed periodically. */
    this._pointLights = [];
    this._pointLightsFrame = -1e9;
    this._lastRenderLightsLen = -1;
    this._lightTarget = this.ctx?.config?.q?.maxPointLights ?? LIGHT_SLOTS;
    this._lightRanges = new Map(); // light -> the cull radius `render` gave it
    this._camPos = new THREE.Vector3();
    this._collectPointLight = (o) => {
      if (o.isPointLight === true && o.userData.owBallast !== true) this._pointLights.push(o);
    };
  }

  /**
   * Top the visible point-light count up to a fixed target. Runs in lateUpdate,
   * after every subsystem has finished moving lights and the camera, and before
   * `render` draws — so the count Three sees is the same every frame.
   *
   * The count has to be PREDICTED rather than read off `light.visible`, because
   * `render._cullLights()` runs inside `render.render()` — i.e. after this. Using
   * last frame's flags is right on 99% of frames and off by one on exactly the
   * frames where a light crosses its cull radius, which are exactly the frames
   * that used to stall. So mirror the renderer's own test here. Getting the
   * prediction wrong can only cost a permutation, never a pixel: the ballast
   * lights are black, and a black light is a no-op however many are lit.
   */
  _stabiliseLightCount(ctx) {
    const list = this._pointLights;
    if (!list) return;
    const render = this._render ?? (this._render = ctx.peek('render'));
    const rLen = render?.lights?.length ?? 0;
    // Refresh immediately whenever render's registered light count changes (e.g. FX LightPool).
    if (this._lastRenderLightsLen !== rLen || ctx.time.frame - this._pointLightsFrame >= 90) {
      this._pointLightsFrame = ctx.time.frame;
      this._lastRenderLightsLen = rLen;
      list.length = 0;
      ctx.scene.traverse(this._collectPointLight);
      this._lightRanges.clear();
      for (const e of render?.lights ?? []) {
        if (e.light?.isPointLight === true) this._lightRanges.set(e.light, e.range);
      }
    }

    ctx.camera.getWorldPosition(this._camPos);
    const maxTarget = this.ctx?.config?.q?.maxPointLights ?? LIGHT_SLOTS;
    const fxSlots = maxTarget <= 6 ? 2 : 4;
    const maxPractical = Math.max(0, maxTarget - fxSlots);
    let fixedCount = 0;
    let practicalCount = 0;
    for (let i = 0; i < list.length; i++) {
      const l = list[i];
      const range = this._lightRanges.get(l);
      if (range === undefined) {
        if (l.visible === true) fixedCount++;
        continue;
      }
      if (range > 30) {
        // FX pooled flash lights stay permanently visible (intensity 0 when idle).
        fixedCount++;
        continue;
      }
      const d = l.position.distanceTo(this._camPos);
      if (1 - THREE.MathUtils.smoothstep(d, range * 0.75, range * 1.15) > 0.002) {
        if (practicalCount < maxPractical) practicalCount++;
      }
    }

    this._lightTarget = maxTarget;
    const want = Math.max(0, maxTarget - (fixedCount + practicalCount));
    const pool = this._ballast;
    for (let i = 0; i < pool.length; i++) {
      const v = i < want;
      if (pool[i].visible !== v) pool[i].visible = v;
    }
  }

  // ---------------------------------------------------------------- runtime --
  update(dt, ctx) {
    WIND.value += dt;
    for (const r of this.rotors ?? []) r.rotation.z += dt * 0.7;
    if (this.water) {
      const o = this.water.normalMap.offset;
      o.x = (o.x + dt * 0.012) % 1;
      o.y = (o.y + dt * 0.019) % 1;
    }
  }

  /**
   * See further from the air. `k` 0 is the map's own ground-level range, 1 the
   * view from the transport plane; the haze and the far plane move together.
   */
  setAltitudeView(k) {
    const m = this.mapMeta;
    const { fog } = this.ctx.scene;
    const cam = this.ctx.camera;
    fog.near = m.fogNear + (180 - m.fogNear) * k;
    fog.far = m.fogFar + (1000 - m.fogFar) * k;
    this._maxViewDist = m.maxViewDist + (620 - m.maxViewDist) * k;
    cam.far = Math.max(m.far ?? 0, this._maxViewDist + 24);
    cam.updateProjectionMatrix();
  }

  lateUpdate(dt, ctx) {
    // Culling reads the FINAL camera: in update() the player has not moved it yet,
    // and a frame-old frustum pops geometry at the screen edge on fast turns.
    ctx.camera.updateMatrixWorld();
    this.A?.updateLod(ctx.camera, this._maxViewDist ?? 112);
    this.tufts?.update(ctx.camera);
    this._stabiliseLightCount(ctx);
  }

  // --------------------------------------------------------------- pre-warm --
  /**
   * Compile every shader permutation the world can produce, before the frame
   * loop starts. See `src/core/prewarm.js` — that module asks each subsystem for
   * exactly this hook, because `renderer.compileAsync(scene, camera)` alone
   * reaches only the forward lit variant of a material, not the two override
   * passes the world's geometry also goes through every frame:
   *
   *   - the CSM cascades render the whole scene with `csm.depthMaterial`
   *   - the prepass renders it again with the gbuffer's ShaderMaterial
   *
   * Both are separate programs, and each one has its own permutations for plain
   * geometry, instanced geometry and instanced geometry with an instanceColor —
   * which is precisely the mix the world puts in front of them.
   *
   * Pixel-neutral by construction: it compiles, it does not draw. The only
   * mutations are `scene.overrideMaterial` and the ballast light visibility,
   * both restored in the `finally`.
   */
  async prewarmMaterials(ctx = this.ctx) {
    const render = ctx.peek?.('render') ?? ctx.get?.('render');
    const renderer = render?.renderer;
    if (!renderer) return { ok: false, reason: 'no renderer' };
    const scene = ctx.scene;
    const camera = ctx.camera;
    const before = renderer.info.programs?.length ?? 0;
    const t0 = performance.now();

    // Every lit material must carry render's CSM/AO/SSR injection before it is
    // compiled, or the program we warm is not the program the frame will use.
    render.patchMaterials?.(this.root);

    // Compile at the count the frame loop will actually run at, not at whatever
    // the distance cull happens to have left visible during boot.
    this._stabiliseLightCount(ctx);

    const prevOverride = scene.overrideMaterial;
    try {
      // 1. forward lit pass (skipped if caller already compiled it via render.prewarmMaterials).
      if (!ctx?.skipForwardPrewarm) {
        await this._compile(renderer, scene, camera);
      }
      // 2. the shadow cascades (if enabled) and 3. the depth/normal/velocity prepass.
      const overrides = [];
      if (render.csm?.enabled && render.csm?.depthMaterial) overrides.push(render.csm.depthMaterial);
      if (render.needsPrepass && render.gbuffer?.material) overrides.push(render.gbuffer.material);
      for (const over of overrides) {
        scene.overrideMaterial = over;
        await this._compile(renderer, scene, camera);
      }
    } finally {
      scene.overrideMaterial = prevOverride;
    }

    return {
      ok: true,
      ms: Math.round(performance.now() - t0),
      compiled: (renderer.info.programs?.length ?? 0) - before,
      lightTarget: this._lightTarget,
    };
  }

  async _compile(renderer, scene, camera) {
    try {
      await renderer.compileAsync(scene, camera);
    } catch {
      try {
        renderer.compile(scene, camera);
      } catch {
        /* a driver we cannot pre-warm on; boot must still proceed */
      }
    }
  }

  // ---------------------------------------------------------------- queries --
  spawn(i = 0) {
    const n = this.spawnPoints.length;
    return this.spawnPoints[((i % n) + n) % n];
  }

  levelToWorld(x, y, z, out = new THREE.Vector3()) {
    return out.set(x, y, z).applyMatrix4(this.A.xform);
  }

  worldToLevel(x, y, z, out = new THREE.Vector3()) {
    return out.set(x, y, z).applyMatrix4(this._inv);
  }

  /** Analytic floor height. Physics owns the exact answer; this is a hint. */
  groundHeight(x, z) {
    const p = this.worldToLevel(x, 0, z, this._v);
    return this._groundHeightFn ? this._groundHeightFn(p.x, p.z) : 0;
  }

  /** Height of open water at a point, or -Infinity on dry land. */
  waterAt(x, z) {
    if (!this._waterFn) return -Infinity;
    const p = this.worldToLevel(x, 0, z, this._v);
    return this._waterFn(p.x, p.z);
  }

  /** True where a character can stand outdoors (street, pavement, alley). */
  isOpen(x, z, margin = 0.4) {
    const p = this.worldToLevel(x, 0, z, this._v);
    return this._isOpenFn ? this._isOpenFn(p.x, p.z, margin) : true;
  }

  dispose() {
    this.tufts?.dispose();
    this.tufts = null;
    this.A?.dispose();
    this.root?.parent?.remove(this.root);
    if (this.rotors?.length) {
      this.rotors[0].geometry.dispose();
    }
    this.rotors = [];
    for (const l of this._ballast ?? []) l.parent?.remove(l);
    this._ballast = null;
    this._pointLights = null;
  }
}

