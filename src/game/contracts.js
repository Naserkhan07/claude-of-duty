import * as THREE from 'three';

export const CONTRACTS = {
  scavenger: { name: 'SCAVENGER', icon: 'S', goal: 'OPEN THE MARKED CACHES', time: 150, pay: 1500 },
  bounty: { name: 'BOUNTY', icon: 'B', goal: 'ELIMINATE THE TARGET', time: 180, pay: 2500 },
  recon: { name: 'RECON', icon: 'R', goal: 'HOLD THE UPLINK', time: 120, pay: 1800 },
  safes: { name: 'SAFECRACKER', icon: '$', goal: 'CRACK THREE SAFES', time: 210, pay: 1200 },
};
const KINDS = Object.keys(CONTRACTS);
const HOLD = 16; // seconds inside the recon circle
const DRILL = 9;

/** Jobs picked up from tablets lying around the map; one at a time. */
export class Contracts {
  constructor(match) {
    this.m = match;
    this.active = null;
    this.marks = [];
    this._scan = 0;
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(6.2, 6.5, 56).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffc23a, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide })
    );
    this.ring.visible = false;
    match.ctx.scene.add(this.ring);
    const n = match.big ? 22 : 4;
    for (let i = 0; i < n; i++) this._lay(KINDS[i % KINDS.length]);
  }

  /** Walkable ground between `a` and `b` metres from a point, inside the circle. */
  _spot(x, z, a, b) {
    const { rng, ai, zone } = this.m;
    for (let i = 0; i < 14; i++) {
      const t = rng.range(0, Math.PI * 2);
      const d = rng.range(a, b);
      const p = ai.openCell(x + Math.cos(t) * d, z + Math.sin(t) * d, 0, 4);
      if (p && zone.outside(p.x, p.z) < -3 && !this.m.inPit(p)) return p;
    }
    return null;
  }

  _lay(id) {
    const { cx, cz, half } = this.m;
    const p = this._spot(cx, cz, 4, half * 0.92);
    if (p) this.m.loot.add({ kind: 'contract', contract: id, rarity: 4, x: p.x, y: p.y, z: p.z });
  }

  take(it) {
    const m = this.m;
    const id = it.contract;
    const def = CONTRACTS[id];
    if (this.active) {
      m.ui.banner.show('ONE JOB AT A TIME', `FINISH ${this.active.def.name} FIRST`, 1.6);
      return false;
    }
    const me = m.player.feetPosition;
    const reach = m.big ? 1 : 0.35;
    const a = { id, def, t: def.time, done: 0, of: 1, things: [], pos: new THREE.Vector3() };
    if (id === 'scavenger' || id === 'safes') {
      a.of = 3;
      let from = me;
      for (let i = 0; i < 3; i++) {
        const p = this._spot(from.x, from.z, 18 * reach, 46 * reach) ?? m.ai.openCell(me.x + i * 3, me.z + 4, 0, 6);
        if (!p) continue;
        from = p;
        a.things.push(m.loot.add({ kind: id === 'safes' ? 'safe' : 'crate', cache: true, rarity: 3, x: p.x, y: p.y, z: p.z }));
      }
      a.of = a.things.length;
      if (!a.of) return false;
    } else if (id === 'recon') {
      const p = this._spot(me.x, me.z, 25 * reach, 60 * reach);
      if (!p) return false;
      a.pos.copy(p);
      this.ring.position.set(p.x, p.y + 0.08, p.z);
      this.ring.visible = true;
    } else {
      a.target = m.bounty();
      if (!a.target) {
        m.ui.banner.show('NO TARGET IN REACH', '', 1.4);
        return false;
      }
      a.target.wanted = true;
      a.pos.copy(a.target.position);
    }
    m.loot.remove(it);
    this.active = a;
    this._scan = 0;
    m.ui.banner.show(`${def.name} CONTRACT`, def.goal, 2.2);
    return true;
  }

  /** A contract cache or safe was used. Returns true when it was one of ours. */
  use(it) {
    const a = this.active;
    if (!a?.things.includes(it)) return false;
    if (it.kind === 'safe') {
      if (!it.drill) {
        it.drill = DRILL;
        this.m.ui.banner.show('DRILLING', 'KEEP THEM AWAY FROM THE SAFE', 1.6);
      }
      return true;
    }
    this._did(it);
    return true;
  }

  _did(it) {
    const a = this.active;
    const m = this.m;
    a.things.splice(a.things.indexOf(it), 1);
    if (it.kind === 'safe') {
      it.kind = 'opened';
      it.rarity = -1;
      m.loot.spill(it.x, it.y, it.z, [{ kind: 'cash', n: 900, rarity: 3 }, { kind: 'cash', n: 600, rarity: 1 }]);
    } else { m.loot.openCrate(it); m.modes.profile.addProgress({ crates: 1 }); }
    this._scan = 0;
    if (++a.done >= a.of) this._finish(true);
  }

  onKill(agent, killer) {
    const a = this.active;
    if (a?.target !== agent) return;
    const ours = killer === 'player' || killer?.team === 0;
    this._finish(true, ours ? 1 : 0.4);
  }

  _finish(ok, share = 1) {
    const a = this.active;
    const m = this.m;
    this.active = null;
    this.ring.visible = false;
    for (const it of a.things) m.loot.remove(it);
    if (a.target) a.target.wanted = false;
    if (ok) {
      const pay = Math.round((a.def.pay * share) / 100) * 100;
      m.inv.cash += pay;
      m.contracts = (m.contracts ?? 0) + 1;
      m.modes.profile.addProgress({ contracts: 1, xp: 500, cp: 250 });
      m.ctx.peek('audio')?.playUi?.('kill', 1);
      if (a.id === 'recon') m.inv.uav++;
      m.ui.banner.show('CONTRACT COMPLETE', `+$${pay}${a.id === 'recon' ? ' · +1 UAV' : ''}`, 2.4);
    } else m.ui.banner.show('CONTRACT FAILED', 'OUT OF TIME', 1.8);
    this._lay(a.id);
    this._scan = 0;
  }

  cancel() {
    if (this.active) this._finish(false);
  }

  update(dt) {
    const a = this.active;
    const m = this.m;
    const me = m.player.feetPosition;
    if (a) {
      a.t -= dt;
      for (const it of [...a.things]) {
        if (!it.drill) continue;
        it.drill -= dt;
        if (it.drill <= 0) this._did(it);
      }
      if (this.active === a && a.id === 'recon') {
        const inside = !m.player.dead && Math.hypot(me.x - a.pos.x, me.z - a.pos.z) < 6.4 && Math.abs(me.y - a.pos.y) < 6;
        a.done = Math.max(0, a.done + (inside ? dt : -dt * 0.3) / HOLD);
        if (a.done >= 1) this._finish(true);
      }
      if (this.active === a && a.target && !m.ai.agents.includes(a.target)) this._finish(true, 0.4);
      if (this.active === a && a.t <= 0) this._finish(false);
    }
    // markers: the job in hand, otherwise the closest tablets
    this._scan -= dt;
    if (this._scan > 0) return;
    this._scan = 0.5;
    const out = this.marks;
    out.length = 0;
    const put = (p, label, name, up = 1.6) => out.push({ position: new THREE.Vector3(p.x, p.y + up, p.z), label, name, color: '#ffc23a' });
    const b = this.active;
    if (b) {
      for (const it of b.things) put(it, b.def.icon, it.drill ? `${Math.ceil(it.drill)}s` : '');
      if (b.id === 'recon') put(b.pos, 'R', '', 2.4);
      if (b.target) {
        // where the target was a few seconds ago, not a wallhack
        if ((b.seen = (b.seen ?? 0) - 0.5) <= 0) {
          b.seen = 5;
          b.pos.copy(b.target.position);
        }
        put(b.pos, 'B', b.target.name?.toUpperCase() ?? '', 2.6);
      }
    } else {
      m.loot.items
        .filter((i) => i.kind === 'contract')
        .map((i) => [Math.hypot(i.x - me.x, i.z - me.z), i])
        .filter(([d]) => d < 130)
        .sort((x, y) => x[0] - y[0])
        .slice(0, 3)
        .forEach(([, i]) => put(i, CONTRACTS[i.contract].icon, ''));
    }
    m.showMarks();
  }

  /** What the HUD strip under the map says. */
  get hud() {
    const a = this.active;
    if (!a) return null;
    return {
      name: a.def.name, icon: a.def.icon, goal: a.def.goal, t: a.t, k: a.id === 'recon' ? a.done : a.done / a.of,
      count: a.id === 'recon' ? `${Math.round(a.done * 100)}%` : a.of > 1 ? `${a.done}/${a.of}` : a.target?.name?.toUpperCase() ?? '',
    };
  }

  dispose() {
    this.ring.removeFromParent();
    this.ring.geometry.dispose();
    this.ring.material.dispose();
  }
}
