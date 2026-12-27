import * as THREE from 'three';
import { RIG } from '../ai/rig.js';

const SKIN_AURA = {
  default: 0xffc830,
  gold_ops: 0xffd22b,
  crimson_carbon: 0xff2b44,
  arctic_digital: 0x7beeff,
  emerald_viper: 0x26f28a,
  obsidian_chrome: 0xc29eff,
};

function makeSnowCourtyardTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');

  // Snowy stone courtyard with subtle paving seams + warm crimson/amber lantern bounce
  const g = ctx.createRadialGradient(S / 2, S * 0.45, 20, S / 2, S / 2, S * 0.72);
  g.addColorStop(0.0, '#726f86');
  g.addColorStop(0.35, '#59637e');
  g.addColorStop(0.7, '#424c68');
  g.addColorStop(1.0, '#2a334c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // Subtle courtyard flagstone grid
  ctx.strokeStyle = 'rgba(20, 26, 44, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= S; i += 48) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(S, i); ctx.stroke();
  }

  // Snow patches & warm red/orange lantern glow spots near buildings
  let seed = 4049;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 65; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 18 + rand() * 52;
    const sg = ctx.createRadialGradient(x, y, 2, x, y, r);
    const warm = i % 5 === 0;
    sg.addColorStop(0, warm ? 'rgba(255, 110, 68, 0.28)' : 'rgba(225, 236, 250, 0.34)');
    sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function makeSoftSmokeTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S / 2);
  g.addColorStop(0.0, 'rgba(255, 42, 62, 0.72)');
  g.addColorStop(0.45, 'rgba(218, 18, 42, 0.42)');
  g.addColorStop(1.0, 'rgba(120, 0, 18, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Call of Duty Mobile Season 1 (Heist) inspired 3D Nighttime Snowy Courtyard Lobby Stage:
 * - Twilight indigo sky, full moon, hazy skyscraper skyline, misty pagoda, fireworks
 * - Flanking snowy traditional temple buildings, hanging red lanterns, glowing porch windows
 * - Foreground left pillar lantern & railing, right smiling snowman beside red wall
 * - Dense crimson smoke plume behind the centered rigged 3D Operator Hero
 */
export class LobbyStage3D {
  constructor(ctx) {
    this.ctx = ctx;
    this.active = false;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x49608f, 0.012);
    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 160);
    // Framed from roughly mid-thigh up like CODM lobby
    this.camera.position.set(0, 1.42, 2.78);
    this.camera.lookAt(0, 1.24, 0);

    this.heroYaw = 0.06;
    this.targetYaw = 0.06;
    this._t = 0;
    this._skinId = 'default';
    this._heroBuilt = false;
    this._heroBones = null;

    this._buildSky();
    this._buildLighting();
    this._buildCourtyard();
    this._buildRedSmoke();
    this._buildSnowAndFireworks();
  }

  _buildSky() {
    const geo = new THREE.SphereGeometry(95, 28, 18);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vPos;
        uniform float uTime;
        void main() {
          float h = clamp(vPos.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 low = vec3(0.34, 0.43, 0.65);
          vec3 mid = vec3(0.24, 0.36, 0.62);
          vec3 top = vec3(0.11, 0.19, 0.40);
          vec3 col = mix(low, mid, smoothstep(0.42, 0.62, h));
          col = mix(col, top, smoothstep(0.60, 0.92, h));

          // Soft twilight horizon haze & subtle pink-red lantern ambient bounce
          float haze = exp(-pow((h - 0.50) * 10.0, 2.0));
          col += vec3(0.20, 0.16, 0.28) * haze * 0.45;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this._skyMat = mat;
    this.scene.add(new THREE.Mesh(geo, mat));

    // Glowing full moon in upper-right sky
    const moon = new THREE.Mesh(
      new THREE.CircleGeometry(1.75, 24),
      new THREE.MeshBasicMaterial({ color: 0xfffce8, fog: false })
    );
    moon.position.set(5.4, 5.4, -26);
    this.scene.add(moon);
    const moonHalo = new THREE.Mesh(
      new THREE.CircleGeometry(3.4, 24),
      new THREE.MeshBasicMaterial({ color: 0xbcd4ff, transparent: true, opacity: 0.28, fog: false })
    );
    moonHalo.position.set(5.4, 5.4, -26.2);
    this.scene.add(moonHalo);

    // Faint modern high-rise skyline beneath moon in distance
    const cityMat = new THREE.MeshStandardMaterial({ color: 0x3b527c, roughness: 0.9 });
    for (const [x, w, h] of [[2.8, 2.2, 8.5], [5.4, 2.6, 11], [8.2, 2.2, 8], [11.0, 2.8, 9.5]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 2.2), cityMat);
      b.position.set(x, h * 0.42, -30);
      this.scene.add(b);
    }
  }

  _buildLighting() {
    this.scene.add(new THREE.HemisphereLight(0x88b0e8, 0x3b2632, 1.55));

    // Moon cool fill from upper right
    const moonLight = new THREE.DirectionalLight(0xcbe0ff, 1.85);
    moonLight.position.set(4.0, 6.0, 3.5);
    this.scene.add(moonLight);

    // Crimson smoke rim light behind operator's left shoulder
    const smokeGlow = new THREE.PointLight(0xff2238, 2.6, 6.5, 1.5);
    smokeGlow.position.set(-0.9, 1.4, -0.9);
    this.scene.add(smokeGlow);
    this._accentLight = smokeGlow;

    // Warm orange lantern fill from left & right eaves
    const lanternLeft = new THREE.PointLight(0xff7828, 3.8, 12, 1.6);
    lanternLeft.position.set(-2.4, 1.8, -1.8);
    this.scene.add(lanternLeft);

    const lanternRight = new THREE.PointLight(0xff8430, 4.2, 14, 1.6);
    lanternRight.position.set(2.8, 2.4, -3.5);
    this.scene.add(lanternRight);
  }

  _addRedLantern(x, y, z, scale = 1) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.16 * scale, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3b26 })
    );
    body.scale.set(1, 1.25, 1);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * scale, 0.08 * scale, 0.05 * scale, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd044 })
    );
    cap.position.y = 0.19 * scale;
    const bot = cap.clone();
    bot.position.y = -0.19 * scale;
    g.add(body, cap, bot);
    this.scene.add(g);
  }

  _buildCourtyard() {
    // Snowy courtyard street ground
    const floorTex = makeSnowCourtyardTexture();
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 70),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78, metalness: 0.08 })
    );
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);

    // Subtle platform ring under hero boots
    this._auraRingMat = new THREE.MeshBasicMaterial({ color: SKIN_AURA.default, transparent: true, opacity: 0.7 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.62, 40), this._auraRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.015, 0);
    this.scene.add(ring);
    this._auraRing = ring;

    // 4-Tier Traditional Chinese Pagoda silhouette in misty left-center background
    const pagodaMat = new THREE.MeshStandardMaterial({ color: 0x30456d, roughness: 0.85 });
    const roofSnowMat = new THREE.MeshStandardMaterial({ color: 0xe6effa, roughness: 0.9 });
    const px = -3.4, pz = -18;
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 6.8, 2.6), pagodaMat);
    base.position.set(px, 3.4, pz);
    this.scene.add(base);
    for (let t = 0; t < 4; t++) {
      const w = 4.0 - t * 0.65;
      const y = 2.6 + t * 1.7;
      const eave = new THREE.Mesh(new THREE.ConeGeometry(w * 0.72, 0.85, 4), pagodaMat);
      eave.rotation.y = Math.PI / 4;
      eave.position.set(px, y, pz);
      this.scene.add(eave);
      const snow = new THREE.Mesh(new THREE.ConeGeometry(w * 0.68, 0.3, 4), roofSnowMat);
      snow.rotation.y = Math.PI / 4;
      snow.position.set(px, y + 0.3, pz);
      this.scene.add(snow);
    }
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 1.5, 6), pagodaMat);
    spire.position.set(px, 9.4, pz);
    this.scene.add(spire);

    // Right-side 2-story traditional building with snowy curved roofs + glowing orange windows
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x2c3448, roughness: 0.85 });
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x452222, roughness: 0.8 });
    const winMat = new THREE.MeshBasicMaterial({ color: 0xffaa42 });
    const rightBldg = new THREE.Mesh(new THREE.BoxGeometry(7.2, 6.2, 16), wallMat);
    rightBldg.position.set(6.4, 3.1, -6.5);
    this.scene.add(rightBldg);

    // Glowing orange lattice windows along right building
    for (let i = 0; i < 4; i++) {
      const wz = -1.8 - i * 3.1;
      const w1 = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.5), winMat);
      w1.rotation.y = -Math.PI / 2;
      w1.position.set(2.78, 1.8, wz);
      this.scene.add(w1);
      // Wooden lattice crossbars over window
      for (const barY of [1.45, 1.8, 2.15]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 1.4), timberMat);
        bar.position.set(2.76, barY, wz);
        this.scene.add(bar);
      }
      const w2 = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.25), winMat);
      w2.rotation.y = -Math.PI / 2;
      w2.position.set(2.78, 4.2, wz);
      this.scene.add(w2);
      // Hanging red lanterns under eaves
      this._addRedLantern(2.4, 2.85, wz, 0.85);
      this._addRedLantern(2.4, 5.2, wz, 0.85);
    }
    // Curved snowy eaves along right building
    for (const ey of [3.0, 5.8]) {
      const eave = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 16.4), timberMat);
      eave.position.set(2.35, ey, -6.5);
      eave.rotation.z = 0.28;
      this.scene.add(eave);
      const esnow = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.14, 16.4), roofSnowMat);
      esnow.position.set(2.35, ey + 0.14, -6.5);
      esnow.rotation.z = 0.28;
      this.scene.add(esnow);
    }

    // Low red courtyard wall on right foreground + vertical red sign plaque
    const redWallMat = new THREE.MeshStandardMaterial({ color: 0x73232c, roughness: 0.78 });
    const cWall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.35, 0.35), redWallMat);
    cWall.position.set(2.3, 0.68, -2.1);
    cWall.rotation.y = -0.25;
    this.scene.add(cWall);

    // Smiling Snowman on right foreground next to red wall
    const sm = new THREE.Group();
    sm.position.set(1.32, 0, -1.65);
    sm.rotation.y = -0.28;
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xeaf2fa, roughness: 0.88 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0xb8242e, roughness: 0.65 });
    const coalMat = new THREE.MeshBasicMaterial({ color: 0x181c24 });
    const sBot = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), snowMat);
    sBot.position.y = 0.25;
    const sMid = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), snowMat);
    sMid.position.y = 0.62;
    const sHead = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), snowMat);
    sHead.position.y = 0.9;
    const scarf = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.08, 12), scarfMat);
    scarf.position.y = 0.76;
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.16, 12), scarfMat);
    hat.position.y = 1.06;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.12, 8), new THREE.MeshBasicMaterial({ color: 0xff7a22 }));
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.9, 0.16);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), coalMat);
    eyeL.position.set(-0.048, 0.94, 0.135);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.048;
    const btn1 = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), scarfMat);
    btn1.position.set(0, 0.64, 0.2);
    const btn2 = btn1.clone();
    btn2.position.y = 0.54;
    sm.add(sBot, sMid, sHead, scarf, hat, nose, eyeL, eyeR, btn1, btn2);
    this.scene.add(sm);

    // Left foreground glowing square pillar lantern & wooden railing + left street eaves
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x3a241e, roughness: 0.85 });
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 0.12), woodMat);
    rail.position.set(-2.2, 0.92, -1.6);
    rail.rotation.y = 0.15;
    this.scene.add(rail);

    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.05, 0.22), woodMat);
    post.position.set(-1.35, 0.52, -1.8);
    this.scene.add(post);
    const lanternGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.34, 0.28),
      new THREE.MeshBasicMaterial({ color: 0xffb35a })
    );
    lanternGlass.position.set(-1.35, 1.2, -1.8);
    this.scene.add(lanternGlass);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.16, 4), woodMat);
    lanternCap.rotation.y = Math.PI / 4;
    lanternCap.position.set(-1.35, 1.44, -1.8);
    this.scene.add(lanternCap);

    // Left street building pushed further left so sky & pagoda stay visible
    const leftBldg = new THREE.Mesh(new THREE.BoxGeometry(4.5, 4.6, 16), wallMat);
    leftBldg.position.set(-7.5, 2.3, -8.5);
    this.scene.add(leftBldg);
    for (let i = 0; i < 4; i++) {
      this._addRedLantern(-2.6, 2.9, -2.5 - i * 3.2, 0.9);
    }

    // Center hero turntable
    this.heroGroup = new THREE.Group();
    this.heroGroup.position.set(0, 0, 0);
    this.heroGroup.rotation.y = this.heroYaw;
    this.scene.add(this.heroGroup);
  }

  _buildRedSmoke() {
    // Tight crimson smoke plume tucked behind hero's left shoulder without hiding the pagoda
    const tex = makeSoftSmokeTexture();
    this._smokeSprites = [];
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        color: i % 2 ? 0xff2b3e : 0xd91028,
      });
      const sp = new THREE.Sprite(mat);
      const scale = 0.78 + (i % 3) * 0.28;
      sp.scale.set(scale, scale, 1);
      const bx = -0.45 + Math.sin(i * 1.4) * 0.26;
      const by = 0.8 + (i / 12) * 0.95;
      const bz = -0.65 - (i % 3) * 0.18;
      sp.position.set(bx, by, bz);
      this.scene.add(sp);
      this._smokeSprites.push({ sp, bx, by, bz, phase: i * 0.7 });
    }
  }

  _buildSnowAndFireworks() {
    // Gently falling snow motes
    const N = 120;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3 + 0] = (Math.random() - 0.5) * 12;
      pos[i * 3 + 1] = Math.random() * 5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 8 - 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this._snow = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xebf4ff, size: 0.045, transparent: true, opacity: 0.75 })
    );
    this.scene.add(this._snow);

    // Upper-left firework burst + upper-center-left flare burst
    const fwN = 56;
    const fwPos = new Float32Array(fwN * 3);
    const fwDirs = new Float32Array(fwN * 3);
    for (let i = 0; i < fwN; i++) {
      const a = (i / fwN) * Math.PI * 2;
      const r = 0.4 + (i % 4) * 0.42;
      fwDirs[i * 3 + 0] = Math.cos(a) * r;
      fwDirs[i * 3 + 1] = Math.sin(a) * r;
      fwDirs[i * 3 + 2] = 0;
    }
    const fwGeo = new THREE.BufferGeometry();
    fwGeo.setAttribute('position', new THREE.BufferAttribute(fwPos, 3));
    const fwMat = new THREE.PointsMaterial({ color: 0xfff0be, size: 0.14, transparent: true, opacity: 0.9, fog: false });
    const fwPts = new THREE.Points(fwGeo, fwMat);
    fwPts.position.set(-4.8, 5.2, -16);
    this.scene.add(fwPts);
    this._fw = { pts: fwPts, dirs: fwDirs, mat: fwMat };

    const flare = new THREE.Mesh(
      new THREE.CircleGeometry(0.38, 16),
      new THREE.MeshBasicMaterial({ color: 0xffefc2, transparent: true, opacity: 0.95, fog: false })
    );
    flare.position.set(-1.3, 4.3, -15);
    this.scene.add(flare);
    this._flare = flare;
  }

  _ensureHero() {
    if (this._heroBuilt) return;
    const ai = this.ctx.peek('ai');
    if (!ai?.variant) return;
    try {
      const v = ai.variant('vanguard');
      if (!v) return;
      const { bones, skeleton, root } = RIG.createSkeleton();
      const boneMap = new Map();
      for (const b of bones) {
        boneMap.set(b.name, b);
        b.matrixAutoUpdate = true;
      }
      const mats = (Array.isArray(v.materials) ? v.materials : [v.materials]).map((m) => {
        if (!m) return new THREE.MeshStandardMaterial({ color: 0x9aaec2, roughness: 0.62 });
        return new THREE.MeshStandardMaterial({
          color: m.color ? m.color.clone().multiplyScalar(1.45) : new THREE.Color(0xb8c4d0),
          map: m.map ?? null,
          normalMap: m.normalMap ?? null,
          roughnessMap: m.roughnessMap ?? null,
          metalnessMap: m.metalnessMap ?? null,
          roughness: m.roughness ?? 0.64,
          metalness: Math.min(0.7, m.metalness ?? 0.25),
        });
      });
      const mesh = new THREE.SkinnedMesh(v.geometry, mats);
      mesh.frustumCulled = false;
      mesh.bind(skeleton);
      this.heroGroup.add(root);
      this.heroGroup.add(mesh);
      this._heroBones = boneMap;
      this._heroBaseSpineQ = boneMap.get('Spine1')?.quaternion.clone() ?? null;
      this._heroBaseHeadQ = boneMap.get('Head')?.quaternion.clone() ?? null;
      this._heroBuilt = true;
    } catch (err) {
      console.warn('[lobby3d] hero fallback', err);
    }
  }

  setSkin(skinId) {
    this._skinId = skinId || 'default';
    const col = SKIN_AURA[this._skinId] ?? SKIN_AURA.default;
    this._auraRingMat.color.setHex(col);
  }

  spinBy(deltaX) {
    this.targetYaw += deltaX * 0.008;
  }

  show() {
    this._ensureHero();
    this.active = true;
    this.ctx.peek('render')?.setLobbyStage?.(this);
  }

  hide() {
    this.active = false;
    this.ctx.peek('render')?.setLobbyStage?.(null);
  }

  update(dt, rawTime = 0) {
    this._ensureHero();
    this._t += Math.min(0.05, dt || 1 / 60);
    const t = this._t;
    this._skyMat.uniforms.uTime.value = rawTime || t;

    this.heroYaw += (this.targetYaw - this.heroYaw) * Math.min(1, dt * 10);
    this.heroGroup.rotation.y = this.heroYaw + Math.sin(t * 0.65) * 0.04;

    if (this._heroBones) {
      const sp = this._heroBones.get('Spine1');
      const hd = this._heroBones.get('Head');
      if (sp && this._heroBaseSpineQ) {
        sp.quaternion.copy(this._heroBaseSpineQ);
        sp.rotateX(Math.sin(t * 2.0) * 0.022);
      }
      if (hd && this._heroBaseHeadQ) {
        hd.quaternion.copy(this._heroBaseHeadQ);
        hd.rotateY(Math.sin(t * 0.75) * 0.075);
      }
    }

    // Billowing crimson smoke drift
    for (const s of this._smokeSprites) {
      s.sp.position.x = s.bx + Math.sin(t * 0.9 + s.phase) * 0.14;
      s.sp.position.y = s.by + Math.cos(t * 0.7 + s.phase) * 0.08;
    }

    // Snowfall
    const sp = this._snow.geometry.attributes.position.array;
    for (let i = 0; i < sp.length; i += 3) {
      sp[i + 1] -= dt * 0.45;
      sp[i] += Math.sin(t + i) * dt * 0.06;
      if (sp[i + 1] < 0) sp[i + 1] = 5;
    }
    this._snow.geometry.attributes.position.needsUpdate = true;

    // Firework burst + flare pulse
    const fwT = (t * 0.42) % 1;
    const fp = this._fw.pts.geometry.attributes.position.array;
    const fd = this._fw.dirs;
    const rad = fwT * 2.3;
    for (let i = 0; i < fp.length; i += 3) {
      fp[i] = fd[i] * rad;
      fp[i + 1] = fd[i + 1] * rad - fwT * fwT * 0.45;
      fp[i + 2] = 0;
    }
    this._fw.pts.geometry.attributes.position.needsUpdate = true;
    this._fw.mat.opacity = Math.max(0, 1 - fwT * 1.2);
    if (this._flare) {
      const f = 0.85 + Math.sin(t * 4.5) * 0.15;
      this._flare.scale.set(f, f, 1);
    }
  }

  dispose() {
    this.hide();
    this.scene.traverse((o) => {
      if (o.isSkinnedMesh) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m?.dispose?.());
        return;
      }
      o.geometry?.dispose?.();
      if (Array.isArray(o.material)) o.material.forEach((m) => m?.dispose?.());
      else o.material?.dispose?.();
    });
  }
}
