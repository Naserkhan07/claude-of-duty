import * as THREE from 'three';
import { SoldierBody } from '../avatar/body.js';
import { choices } from './loadouts.js';

const OFFSETS = [[-6.5, -5], [6.5, -7], [0.6, -13]];
const PLATE = 50;
const TOUGH = 2; // they are there to help, not to be carried

/**
 * The player's three team-mates in battle royale. In the air they are bodies
 * under canopies beside the player; on the ground they are ordinary soldiers of
 * team 0 who keep near the player and fight whoever they see.
 */
export class Squad {
  constructor(match, names) {
    this.m = match;
    this.men = names.map((name, i) => ({ name, variant: choices.squad[i] ?? match.ai.pickOperator(0), i, agent: null, body: null, dead: false, wait: 0, hp: 100, armour: PLATE }));
    this._t = 0;
    this._aim = new THREE.Vector3();
    this._p = new THREE.Vector3();
  }

  /** Living men who are not on the map as soldiers right now. */
  get stowed() {
    return this.men.reduce((n, o) => n + (!o.dead && !o.agent ? 1 : 0), 0);
  }

  get up() {
    return this.men.reduce((n, o) => n + (o.dead ? 0 : 1), 0);
  }

  stow(o) {
    const { ai } = this.m;
    const i = ai.agents.indexOf(o.agent);
    if (i >= 0) {
      o.agent.dispose();
      ai.agents.splice(i, 1);
    }
    o.agent = null;
    o.wait = 0.4;
  }

  stowAll() {
    for (const o of this.men) if (o.agent?.alive) this.stow(o);
  }

  lost(agent) {
    const o = this.men.find((x) => x.agent === agent);
    if (!o) return;
    o.dead = true;
    o.hp = o.armour = 0;
    o.agent = null;
    o.wait = 25;
  }

  /** The first man waiting to be bought back, if any. */
  get fallen() {
    return this.men.find((o) => o.dead);
  }

  revive(o) {
    o.dead = false;
    o.hp = 100;
    o.armour = PLATE;
    o.wait = 1;
    this.m.ui.banner.show(`${o.name.toUpperCase()} IS BACK`, '', 1.6);
  }

  _spawn(o, x, z, y) {
    const { ai, player } = this.m;
    o.agent = ai.spawnSoldier({ x, z, y, yaw: player.yaw + Math.PI, team: 0, name: o.name, variant: o.variant, hurry: true, health: (o.hp + o.armour) * TOUGH, damage: 15 });
  }

  /* ------------------------------------------------------------- in the air */

  air(dt, drop) {
    const p = this.m.player;
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    for (const o of this.men) {
      if (o.dead) continue;
      if (o.agent) this.stow(o);
      if (!o.body) {
        o.body = new SoldierBody(this.m.ctx, o.variant);
        o.chute = new THREE.Mesh(drop.chute.geometry, drop.chute.material);
        o.chute.frustumCulled = false;
        o.chute.visible = false;
        this.m.ctx.scene.add(o.chute);
        o.open = 0;
        o.lag = 0.5 + o.i * 0.35;
      }
      const [sx, bz] = OFFSETS[o.i];
      const k = drop.stage === 'chute' ? 2.4 : 1.5;
      const x = p.position.x + (c * sx + s * bz) * k;
      const z = p.position.z + (-s * sx + c * bz) * k;
      const y = p.position.y - 1.7 + 0.8 + o.i * 0.9;
      const t = this.m.time + o.i * 1.7;
      const chute = drop.stage === 'chute' && (o.lag -= dt) < 0;
      if (drop.stage !== 'chute') o.lag = 0.3 + o.i * 0.35;
      o.open = chute ? Math.min(1, o.open + dt * 2.6) : 0;
      this._aim.set(x - s * 20, y, z - c * 20);
      o.body.update(dt, {
        x: x + Math.sin(t) * 0.3, y, z: z + Math.cos(t * 0.8) * 0.3, yaw: p.yaw + Math.sin(t * 0.5) * 0.15, speed: 0, stance: 'stand', air: chute ? 'chute' : 'fall', airborne: true, aim: this._aim, aimWeight: 0,
      });
      o.chute.visible = chute;
      o.chute.position.set(x, y, z);
      o.chute.rotation.set(0, p.yaw, Math.sin(t * 1.3) * 0.05);
      o.chute.scale.set(0.15 + 0.85 * o.open, 0.5 + 0.5 * o.open, 0.15 + 0.85 * o.open);
    }
  }

  _land(o) {
    const at = o.chute.position;
    const g = this.m.ai.openCell(at.x, at.z, at.y, 8) ?? this.m.ai.openCell(at.x, at.z, 0, 8);
    o.body.dispose();
    o.chute.removeFromParent();
    o.body = o.chute = null;
    if (g) this._spawn(o, g.x, g.z, g.y);
    else o.wait = 1;
  }

  /* ----------------------------------------------------------- on the ground */

  update(dt) {
    const m = this.m;
    const me = m.player.feetPosition;
    const riding = !!m.player.driver;
    for (const o of this.men) {
      if (o.body) this._land(o);
      const a = o.agent;
      if (a) {
        const h = Math.max(0, a.health / TOUGH);
        o.hp = Math.min(100, h);
        o.armour = Math.max(0, h - 100);
        o.d = a.position.distanceTo(me);
        if (a.alive && o.d > 45 && a.lodIrrelevant) this.stow(o);
        continue;
      }
      o.wait -= dt;
      if (o.dead) {
        if (m.def.redeploys && m.zone.phase < 3 && o.wait <= 0) this.revive(o);
      } else if (o.wait <= 0 && !riding && !m.player.dead) {
        // catch up from behind, never in view
        o.wait = 1;
        const s = Math.sin(m.player.yaw), c = Math.cos(m.player.yaw);
        const p = m.ai.openCell(me.x + s * 7 + c * (o.i - 1) * 2.5, me.z + c * 7 - s * (o.i - 1) * 2.5, me.y, 5);
        if (p) this._spawn(o, p.x, p.z, p.y);
      }
    }
    this._t -= dt;
    if (this._t > 0) return;
    this._t = 0.7;
    const s = Math.sin(m.player.yaw), c = Math.cos(m.player.yaw);
    for (const o of this.men) {
      const a = o.agent;
      if (!a?.alive || a.state === 'combat' || o.d < 6) continue;
      const side = (o.i - 1) * 3.4 || 0.8;
      const ahead = o.i === 1 ? 5 : 1.5;
      const p = m.ai.openCell(me.x - s * ahead + c * side, me.z - c * ahead - s * side, me.y, 5);
      if (!p) continue;
      a.patrolPoints = [p];
      a.patrolIndex = 0;
      if (a.state === 'patrol') a.hasMoveTarget = false;
    }
  }

  dispose() {
    for (const o of this.men) {
      o.body?.dispose();
      o.chute?.removeFromParent();
    }
  }
}
