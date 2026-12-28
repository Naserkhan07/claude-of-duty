import * as THREE from 'three';
import { sharedWorldMaterial } from '../materials/world.js';
import { Match, CALLSIGNS } from './match.js';
import { GasZone } from './zone.js';
import { AirDrop, gear } from './drop.js';
import { LootField, RARITY } from './loot.js';
import { Contracts, CONTRACTS } from './contracts.js';
import { Squad } from './squad.js';
import { Scavengers } from './scavenge.js';
import { PERKS, choices } from './loadouts.js';
import { ATTACH, FITS, SLOTS, issued } from '../weapons/attachments.js';
import { TacMap } from '../ui/tacmap.js';
import { InventoryPanel } from '../ui/invPanel.js';
import { PIT, WARZONE_POIS } from '../world/warzone.js';

const PLATE = 50;
// carried at most, by backpack level
const ROOM = { plates: [5, 6, 7, 8], kits: [3, 4, 5, 6], boosts: [2, 3, 4, 5] };
const HELMET = [1, 0.92, 0.86, 0.8]; // share of a bullet that gets through, by level
const DRINK_TIME = 1.2;
const BOOST = { time: 25, heal: 4 };
const KIT_TIME = 2;
const KIT = ['pistol', 'smg', 'shotgun', 'ak'];

/** The smoke that stands around anyone outside the circle. */
const SMOKE = { duration: 2.4, rate: 4, radius: 1.5, rise: 1.3, dark: 0.028, life: 4.5, growth: 3.4, density: 2.4 };

/**
 * Battle royale and Resurgence.
 *
 * Up to twelve opponents are real soldiers around the player: they fight the
 * player and each other, and run from the gas. The rest of the roster is only a
 * number: `reserve` feeds the map as soldiers die or are left behind, and thins
 * out on a timer to stand in for the fights nobody can see.
 */
export class BattleRoyale extends Match {
  constructor(modes, def) {
    super(modes, def);
    const ctx = this.ctx;
    const world = ctx.get('world');
    const b = world.bounds;
    this.cx = (b.min.x + b.max.x) / 2;
    this.cz = (b.min.z + b.max.z) / 2;
    this.half = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2;
    this.big = world.mapId === 'warzone';
    this.zone = new GasZone(ctx, { x: this.cx, z: this.cz, r: this.half * 1.42, schedule: def.id, rng: this.rng });
    this.drop = new AirDrop(ctx);
    this.loot = new LootField(ctx, this.rng.fork());
    this.loot.scatter(this._anchors(world));
    const names = [...CALLSIGNS].sort(() => this.rng.float() - 0.5);
    this.squad = new Squad(this, names.splice(0, 3));
    this.names = names.slice(0, def.total - 4);
    this.reserve = this.names; // names not on the map right now
    this.cap = Math.max(4, Math.min(12, this.ai.targetBots ?? 9));
    this.inv = { slots: [{ id: 'pistol', rarity: 0 }, null], plates: 2, cash: 0, uav: 0, kits: 1, boosts: 0, helmet: 0, pack: 0 };
    this.player.armour = PLATE;
    this.weapons.setLoadout(['pistol']);
    this.weapons.stock('pistol', { reserve: 45 });
    this.modes.equip(false);
    this.stage = 'plane';
    this.usedPit = false;
    this.plating = 0;
    this.healing = 0;
    this.drinking = 0;
    this.boost = 0; // seconds left
    this.goal = null; // the player's own mark on the map
    this.shopAt = null;
    this.bots = new Scavengers(this);
    this.map = new TacMap(ctx);
    this.map.onPick = (x, z) => this._mark(x, z);
    this.bag = new InventoryPanel(ctx, () => this._bagRows(), (what, id) => this._bagDo(what, id));
    this._look = new THREE.Vector3();
    this._spawnT = 0;
    this._attrition = 14;
    this._gasT = 0;
    this._orderT = 0;
    this._stations();
    this.jobs = new Contracts(this);
    this.savedView = this.ui.minimap.viewSpan;
    if (this.big) this.ui.minimap.viewSpan = 430;
    this._pois(true);
    this.drop.startPlane({
      x: this.cx, z: this.cz, half: this.half, height: this.big ? 165 : 110, heading: this.rng.range(0, Math.PI * 2),
      onLand: () => this._landed(),
    });
  }

  get brief() {
    return 'SPACE TO JUMP';
  }

  get alive() {
    return this.foes + this.squad.up + (this.stage === 'dead' ? 0 : 1);
  }

  /** Everyone still standing who is not on the player's side. */
  get foes() {
    return this.reserve.length + this.ai.agents.reduce((n, a) => n + (a.alive && a.team !== 0 ? 1 : 0), 0);
  }

  inPit(p) {
    return this.big && Math.abs(p.x - PIT.x) < PIT.hw + 2 && Math.abs(p.z - PIT.z) < PIT.hd + 2;
  }

  /** Somebody worth a price: the furthest soldier already on the map. */
  bounty() {
    const me = this.player.feetPosition;
    return this.ai.agents.filter((a) => a.alive && a.team !== 0).sort((a, b) => b.position.distanceTo(me) - a.position.distanceTo(me))[0] ?? null;
  }

  showMarks() {
    if (this.stage === 'live' && !this.drop.active) this.ui.setObjectives([...this.stationMarks, ...this.jobs.marks, ...this._mine()]);
  }

  _anchors(world) {
    if (world.lootPoints?.length) {
      return world.lootPoints.map((p) => this.ai.openCell(p.x, p.z, p.y, p.y > 1 ? 1 : 5) ?? (p.y > 1 ? p.clone() : null)).filter(Boolean);
    }
    const out = [];
    for (let i = 0; i < 60; i++) {
      const p = this.ai.openCell(this.cx + this.rng.range(-1, 1) * this.half, this.cz + this.rng.range(-1, 1) * this.half, 0, 3);
      if (p) out.push(p);
    }
    return out;
  }

  _mine() {
    return this.goal ? [this.goal] : [];
  }

  /** The player's mark: where to land while in the air, a waypoint on foot. The same spot again removes it. */
  _mark(x, z) {
    const b = this.ctx.get('world').bounds;
    x = Math.max(b.min.x + 6, Math.min(b.max.x - 6, x));
    z = Math.max(b.min.z + 6, Math.min(b.max.z - 6, z));
    const same = this.goal && Math.hypot(this.goal.position.x - x, this.goal.position.z - z) < 6;
    const y = this.ai.groundAt(x, z, 60);
    this.goal = same ? null : { position: new THREE.Vector3(x, (Number.isFinite(y) ? y : 0) + 2, z), label: '▼', name: '' };
    this.ctx.peek('audio')?.playUi?.('hitmarker', 0.6);
    this._goalChanged();
  }

  _goalChanged() {
    const air = this.stage === 'plane' || this.stage === 'drop';
    if (this.goal) this.goal.name = air ? 'LANDING' : 'WAYPOINT';
    this.drop.goal = air && this.goal ? { x: this.goal.position.x, z: this.goal.position.z } : null;
    if (air) this._pois(true);
    else this.showMarks();
  }

  /** Wear the helmet and the pack that are in the inventory. */
  _wear() {
    this.player.helmetMul = HELMET[this.inv.helmet];
  }

  room(k) {
    return ROOM[k][this.inv.pack];
  }

  _bagRows() {
    const inv = this.inv;
    const me = this.player.feetPosition;
    const css = (r) => RARITY[Math.max(0, r)].css;
    this.reach = this.loot.items.filter((it) => !['opened', 'crate', 'safe', 'contract'].includes(it.kind) && !it.falling && it.pop <= 0 && Math.abs(it.y - me.y) < 1.8 && Math.hypot(it.x - me.x, it.z - me.z) < 3.4).slice(0, 9);
    const near = this.reach.map((it, i) => ({ id: i, text: this._label(it), sub: it.kind === 'gun' ? RARITY[it.rarity].name : it.kind === 'part' ? (this._takes(it) ? `Fits ${this._name(this._takes(it))}` : 'Does not fit') : '', css: css(it.rarity) }));
    const pack = [
      ['plates', 'Armour plates', '#4fb4ee', this.room('plates')], ['kits', 'Medkits', '#5fd38a', this.room('kits')], ['boosts', 'Energy drinks', '#4a9bff', this.room('boosts')], ['uav', 'UAV', '#b565ff', 0], ['cash', 'Cash', '#8fe08a', 0],
    ].filter(([k]) => inv[k] > 0).map(([id, text, c, max]) => ({ id, text, sub: id === 'cash' ? `$${inv.cash}` : max ? `${inv[id]} of ${max}` : inv[id], css: c }));
    const worn = inv.slots.flatMap((s, i) => {
      if (!s) return [];
      const st = this.weapons.states.get(s.id);
      const parts = Object.entries(st.build ?? issued(s.id)).filter(([, p]) => !LootField.plain(p)).map(([k, p]) => ({ id: `part:${i}:${k}`, text: ATTACH[k][p].name, sub: SLOTS[k], css: 'transparent' }));
      return [{ id: `gun:${i}`, text: this._name(s.id), sub: `${st.mag + (st.chambered ? 1 : 0)} / ${st.reserve}`, css: css(s.rarity) }, ...parts];
    });
    if (inv.helmet) worn.push({ id: 'helmet', text: `Helmet, level ${inv.helmet}`, sub: `${Math.round((1 - HELMET[inv.helmet]) * 100)}% less damage`, css: css(inv.helmet) });
    if (inv.pack) worn.push({ id: 'pack', text: `Backpack, level ${inv.pack}`, sub: 'More room', css: css(inv.pack) });
    for (const k of this.modes.perks) worn.push({ id: `perk:${k}`, text: PERKS[k].name, sub: PERKS[k].text, css: '#b565ff' });
    return [near, pack, worn.slice(0, 13)];
  }

  _bagDo(what, id) {
    const inv = this.inv;
    if (what === 'take') {
      const it = this.reach[+id];
      if (it && this.loot.items.includes(it)) this.take(it);
      return;
    }
    const [kind, a, b] = id.split(':');
    const p = this.player.feetPosition;
    // ahead of the feet, and not picked straight back up by walking over it
    const down = (o) => this.loot.add({ ...o, x: p.x - Math.sin(this.player.yaw) * 1.6, y: p.y, z: p.z - Math.cos(this.player.yaw) * 1.6, dropped: true });
    if (what === 'use') {
      if (kind === 'gun') this.weapons.setWeapon(inv.slots[+a].id);
      else if (['plates', 'kits', 'boosts', 'uav'].includes(kind)) {
        this.bag.close();
        this._use(kind);
      }
      return;
    }
    const one = { plates: { kind: 'plate', n: 1, rarity: 1 }, kits: { kind: 'medkit', rarity: 1 }, boosts: { kind: 'boost', rarity: 1 }, uav: { kind: 'uav', rarity: 3 } }[kind];
    if (one) {
      inv[kind]--;
      down(one);
    } else if (kind === 'cash') {
      const n = Math.min(500, inv.cash);
      inv.cash -= n;
      down({ kind: 'cash', n, rarity: 1 });
    } else if (kind === 'helmet' || kind === 'pack') {
      down({ kind, level: inv[kind], rarity: inv[kind] });
      inv[kind] = 0;
      this._wear();
      if (kind === 'pack') for (const [k, o] of [['plates', { kind: 'plate', n: 1, rarity: 1 }], ['kits', { kind: 'medkit', rarity: 1 }], ['boosts', { kind: 'boost', rarity: 1 }]]) {
        while (inv[k] > this.room(k)) {
          inv[k]--;
          down(o);
        }
      }
    } else if (kind === 'gun') {
      if (inv.slots.filter(Boolean).length < 2) return void this.ui.banner.show('KEEP ONE GUN', '', 1);
      down(this._held(+a));
      inv.slots[+a] = null;
      inv.slots.sort((x, y) => !x - !y);
      this._equip(0);
    } else if (kind === 'part') {
      const gun = inv.slots[+a].id;
      const build = this.weapons.states.get(gun).build ?? issued(gun);
      const bare = FITS[gun][b].find((q) => LootField.plain(q));
      if (!bare) return void this.ui.banner.show('THAT PART STAYS ON', '', 1);
      down({ kind: 'part', slot: b, part: build[b], rarity: 2 });
      this.weapons.fit(gun, { ...build, [b]: bare });
    }
  }

  /** Start using something carried. */
  _use(k) {
    const p = this.player;
    const inv = this.inv;
    if (this.plating > 0 || this.healing > 0 || this.drinking > 0 || !(inv[k] > 0)) return;
    if (k === 'plates' && p.armour < p.maxArmour) this.plating = 1.25;
    else if (k === 'kits' && p.health.value < p.health.max) this.healing = KIT_TIME;
    else if (k === 'boosts') this.drinking = DRINK_TIME;
    else if (k === 'uav') {
      inv.uav--;
      this.ai.uavUntil = this.ctx.time.elapsed + 20;
      this.ui.banner.show('UAV ONLINE', 'CONTACTS ON YOUR MAP', 1.6);
    }
  }

  _boosted(dt) {
    if (this.boost > 0) {
      this.boost -= dt;
      if (!this.player.dead) this.player.heal(BOOST.heal * dt);
    }
    const on = this.boost > 0;
    if (on === !!this.modes.boosted) return;
    this.modes.boosted = on;
    this.modes.applyPerks();
  }

  _panel() {
    const input = this.ctx.input;
    const ok = this.stage === 'live' && !this.player.dead && !this.player.driver;
    if (input.pressed('KeyN') && ok) {
      if (this.bag.open) this.bag.close();
      else if (!input.frozen) {
        this._closeShop();
        this.bag.show();
      }
    } else if (!ok) this.bag.close();
    this.bag.draw();
  }

  _chart() {
    const input = this.ctx.input;
    if (input.pressed('KeyM') && this.stage !== 'pit' && this.stage !== 'dead' && !this.player.dead) {
      if (this.map.open) this.map.close();
      else if (!input.frozen) {
        this._closeShop();
        const air = this.stage === 'plane' || this.stage === 'drop';
        this.map.show(`${air ? 'Click where you want to land' : 'Click to set a waypoint'}. M closes the map`);
      }
    } else if (this.player.dead || this.stage === 'pit') this.map.close();
    if (!this.map.open) return;
    const p = this.player.position;
    const d = this.drop;
    this.map.draw({
      zone: this.zone, places: this.big ? WARZONE_POIS : [], marks: [...this.stationMarks, ...(this.jobs?.marks ?? [])],
      squad: this.squad.men.filter((o) => o.agent?.alive).map((o) => o.agent.position),
      me: { x: p.x, z: p.z, yaw: d.stage === 'plane' ? Math.atan2(-d.dir.x, -d.dir.z) : this.player.yaw },
      path: d.stage === 'plane' ? [p.x, p.z, p.x + d.dir.x * d.left * 36, p.z + d.dir.z * d.left * 36] : null,
      pick: this.goal?.position ?? null,
    });
  }

  _pois(on) {
    if (!this.big) return void this.ui.setObjectives([...this.stationMarks, ...(this.jobs?.marks ?? []), ...this._mine()]);
    this.ui.setObjectives(on ? WARZONE_POIS.map(([name, x, z]) => ({ position: new THREE.Vector3(x, 14, z), label: '◆', name })).concat(this._mine()) : [...this.stationMarks, ...(this.jobs?.marks ?? []), ...this._mine()]);
  }

  _stations() {
    const spots = this.big ? [[2, 2], [-76, -66], [90, -59], [-75, 100], [90, 91]] : [[0, 0]];
    this.stationMat = sharedWorldMaterial();
    this.stationGeo = gear(this.ctx, 'station');
    this.stations = spots.map(([x, z]) => this.ai.openCell(x, z, 0, 10)).filter(Boolean);
    this.stationMesh = new THREE.InstancedMesh(this.stationGeo, this.stationMat, this.stations.length);
    this.stationMesh.frustumCulled = false;
    this.stations.forEach((p, i) => this.stationMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
    this.ctx.scene.add(this.stationMesh);
    this.stationMarks = this.stations.map((p) => ({ position: new THREE.Vector3(p.x, p.y + 2.4, p.z), label: '$', name: '' }));
  }

  /* ---------------------------------------------------------- landing -- */

  _landed() {
    this.stage = 'live';
    this.goal = this.drop.goal = null; // arrived
    this._pois(false);
    this.ui.minimap.viewSpan = this.savedView;
    this.ui.banner.show(this.deaths ? 'BACK IN THE FIGHT' : 'LOOT UP', `${this.alive} OPERATORS LEFT`, 2);
  }

  _redeploy() {
    const z = this.zone;
    const at = z.closing ? z.next : z.cur;
    const a = this.rng.range(0, Math.PI * 2);
    const r = Math.min(at.r * 0.6, 60);
    this.player.revive();
    this.ai.playerHidden = false;
    this.stage = 'drop';
    this._pois(true);
    this.drop.startFall(at.x + Math.cos(a) * r, 120, at.z + Math.sin(a) * r, () => this._landed());
  }

  /* ----------------------------------------------------------- roster -- */

  onKill(agent, killer) {
    this.jobs.onKill(agent, killer);
    if (agent.team === 0) this.squad.lost(agent);
    if (killer === 'player') {
      this.kills++;
      if (this.stage !== 'pit') this.inv.cash += 300;
    }
    if (this.stage === 'pit') return;
    const p = agent.position;
    // opponents leave what they had collected; team-mates a plain set
    this.loot.spill(p.x, p.y, p.z, this.bots.spill(agent) ?? [this.loot.gun(0, 0, 0), { kind: 'ammo', rarity: 0 }, { kind: 'plate', n: 1, rarity: 1 }]);
  }

  _roster(dt) {
    const me = this.player.feetPosition;
    const live = this.ai.agents.filter((a) => a.alive && a.team !== 0);
    // men the player has left behind go back to being a name
    for (const a of live) {
      if (a.position.distanceTo(me) > 125 && a.lodIrrelevant && live.length > 2 && !a.wanted) this._recall(a);
    }
    this._spawnT -= dt;
    if (this._spawnT <= 0 && live.length < Math.max(4, this.cap - this.squad.up) && this.reserve.length) {
      this._spawnT = 0.6;
      // they come in threes, like the player's own squad
      if (!this._trio?.left) this._trio = { team: 100 + (this._id = (this._id ?? 0) + 1), left: 3, at: null };
      const trio = this._trio;
      const p = trio.at ? this.ai.openCell(trio.at.x + this.rng.range(-4, 4), trio.at.z + this.rng.range(-4, 4), trio.at.y, 4) : this._cell(me);
      if (p) {
        trio.left--;
        trio.at ??= p;
        const name = this.reserve.pop();
        const a = this.ai.spawnSoldier({
          x: p.x, z: p.z, y: p.y, name, team: trio.team, hurry: true,
          variant: this.ai.pickOperator(this.rng.int(0, 1)), health: 100 + (this.rng.float() < 0.5 ? PLATE : 0), damage: 13,
        });
        if (a) {
          a.trio = trio;
          this._order(a);
        } else this.reserve.push(name);
      } else trio.left = 0;
    }
    // fights out of sight
    this._attrition -= dt;
    if (this._attrition <= 0 && this.reserve.length > 1) {
      this._attrition = this.rng.range(6, 12);
      const out = this.reserve.shift();
      const by = this.reserve[this.rng.int(0, this.reserve.length - 1)];
      this.ui.killfeed.push({ attacker: by, victim: out, attackerFriendly: false });
    }
  }

  _recall(a) {
    this.reserve.push(a.name);
    a.dispose();
    this.ai.agents.splice(this.ai.agents.indexOf(a), 1);
  }

  /** Ground out of the player's sight, inside the circle. */
  _cell(me) {
    const z = this.zone;
    const near = Math.min(42, Math.max(10, z.cur.r * 0.7));
    const phys = this.ctx.get('physics');
    const eye = this.player.eyePosition;
    const s = Math.sin(this.player.yaw);
    const c = Math.cos(this.player.yaw);
    for (let i = 0; i < 10; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const d = this.rng.range(near, near + 48);
      const p = this.ai.openCell(me.x + Math.cos(a) * d, me.z + Math.sin(a) * d, 0, 4);
      if (!p || z.outside(p.x, p.z) > -4) continue;
      if (this.inPit(p)) continue;
      const ahead = -(p.x - eye.x) * s - (p.z - eye.z) * c > 0;
      if (ahead && phys.lineOfSight(eye, new THREE.Vector3(p.x, p.y + 1.3, p.z), phys.MASK.SIGHT)) continue;
      return p;
    }
    return null;
  }

  _order(a) {
    if (a.team === 0 || this.bots.busy(a)) return;
    const n = this.zone.next;
    // a trio moves as one: the goal is shared and changes every so often
    const goal = a.trio?.goal;
    if (goal && this.time - goal.t < 22) {
      a.patrolPoints = goal.pts;
      a.patrolIndex = 0;
      return;
    }
    const pts = [];
    for (let i = 0; i < 3; i++) {
      const t = this.rng.range(0, Math.PI * 2);
      const r = Math.sqrt(this.rng.float()) * n.r * 0.85;
      let x = n.x + Math.cos(t) * r;
      let z = n.z + Math.sin(t) * r;
      // keep them in the player's part of the map while the circle is still huge
      const me = this.player.feetPosition;
      const d = Math.hypot(x - me.x, z - me.z);
      if (d > 70) {
        x = me.x + ((x - me.x) / d) * 60;
        z = me.z + ((z - me.z) / d) * 60;
      }
      const p = this.ai.openCell(x, z, 0, 6);
      if (p) pts.push(p);
    }
    if (pts.length) a.patrolPoints = pts;
    if (pts.length && a.trio) a.trio.goal = { t: this.time, pts };
    a.patrolIndex = 0;
  }

  /* ------------------------------------------------------- the player -- */

  onPlayerDeath(by) {
    this.deaths++;
    this.healing = this.plating = this.drinking = this.boost = 0;
    this.map.close();
    this.bag.close();
    this.loot.focus = null;
    this.hud.shop(null);
    this.shopAt = null;
    this.weapons.menuOpen = false;
    if (this.stage === 'pit') {
      this._lose('LOST IN THE PIT', by);
      return;
    }
    const early = this.zone.phase < 3;
    if (this.def.redeploys && early) {
      this.stage = 'waiting';
      this.wait = 5;
      this.ui.banner.show('REDEPLOYING', 'REDEPLOYS END WHEN THE CIRCLE GETS SMALL', 3);
    } else if (this.def.gulag && this.big && early && !this.usedPit) {
      this.usedPit = true;
      this.stage = 'waiting';
      this.toPit = true;
      this.wait = 2.6;
      this.ui.banner.show('YOU ARE DOWN', 'WIN A ONE ON ONE TO COME BACK', 2.6);
    } else this._lose('ELIMINATED', by);
  }

  _lose(title, by) {
    const place = this.alive;
    this.stage = 'dead';
    this.finish(false, `#${place}`, `${title}${by?.name ? ` BY ${by.name.toUpperCase()}` : ''} · ${this.def.name}`, [['CASH', `$${this.inv.cash}`]]);
  }

  _enterPit() {
    this.stage = 'pit';
    this.toPit = false;
    this.jobs.cancel();
    this.squad.stowAll();
    for (const a of [...this.ai.agents]) if (a.alive) this._recall(a);
    this.ai.clearAgents();
    this.player.revive();
    this.player.armour = 0;
    const kit = KIT[this.rng.int(0, KIT.length - 1)];
    this.weapons.setLoadout([kit]);
    this.weapons.stock(kit, {});
    const x = PIT.x;
    this.player.teleport({ x: x - PIT.hw + 2.2, y: 1.75, z: PIT.z }, -Math.PI / 2);
    this.player.frozen = true;
    this.weapons.disarmed = true;
    this.ai.playerHidden = true;
    const name = this.reserve.pop() ?? 'Warden';
    this.rival = this.ai.spawnSoldier({ x: x + PIT.hw - 2.2, z: PIT.z, y: 0, yaw: -Math.PI / 2, team: 99, name, health: 100, damage: 12, variant: this.ai.pickOperator(1) });
    this.count = 3.2;
    this.pitLeft = 35;
  }

  _pit(dt) {
    if (this.count > 0) {
      this.count -= dt;
      this.ui.setPrompt({ key: String(Math.max(1, Math.ceil(this.count))), text: 'THE PIT', sub: 'ONE ON ONE · WINNER REDEPLOYS' });
      if (this.count <= 0) {
        this.player.frozen = false;
        this.weapons.disarmed = false;
        this.ai.playerHidden = false;
        this.ui.clearPrompt();
        if (this.rival) {
          this.rival.hurry = true;
          this.rival.patrolPoints = [new THREE.Vector3(PIT.x - PIT.hw + 3, 0, PIT.z + 3), new THREE.Vector3(PIT.x + PIT.hw - 3, 0, PIT.z - 3)];
        }
      }
      return;
    }
    this.pitLeft -= dt;
    this.ui.setMatch({ timeLeft: Math.max(0, this.pitLeft) });
    if (!this.rival?.alive || (this.pitLeft <= 0 && this.player.health.value >= this.rival.health)) {
      if (this.rival?.alive) this._recall(this.rival);
      this.rival = null;
      this.ui.banner.show('YOU WON THE PIT', 'REDEPLOYING', 2);
      this.inv.slots = [{ id: 'pistol', rarity: 0 }, null];
      this.inv.plates = 2;
      this.inv.helmet = this.inv.pack = 0;
      this._wear();
      this._equip(0);
      this.weapons.stock('pistol', { reserve: 45 });
      this.player.armour = PLATE;
      this._redeploy();
    } else if (this.pitLeft <= 0) this._lose('OUT OF TIME IN THE PIT', this.rival);
  }

  _equip(i) {
    const ids = this.inv.slots.filter(Boolean).map((s) => s.id);
    this.weapons.setLoadout(ids);
    if (this.inv.slots[i]) this.weapons.setWeapon(this.inv.slots[i].id);
  }

  /** The slot being held, with its live ammunition, as something to drop. */
  _held(i) {
    const s = this.inv.slots[i];
    const st = this.weapons.states.get(s.id);
    return { kind: 'gun', id: s.id, rarity: s.rarity, rounds: st.mag + (st.chambered ? 1 : 0), reserve: st.reserve };
  }

  take(it) {
    const inv = this.inv;
    const p = this.player.feetPosition;
    const sound = () => this.ctx.peek('audio')?.play?.('reload', null, { phase: 'magin' });
    if (it.kind === 'contract') return this.jobs.take(it);
    if (it.kind === 'crate' || it.kind === 'safe') {
      if (!this.jobs.use(it)) {
        this.loot.openCrate(it);
        this.modes.profile.addProgress({ crates: 1 });
      }
      sound();
      return true;
    }
    if (it.kind === 'gun') {
      let i = inv.slots.findIndex((s) => s?.id === it.id);
      if (i < 0) i = inv.slots.indexOf(null);
      if (i < 0) i = Math.max(0, inv.slots.findIndex((s) => s.id === this.weapons.activeId));
      const old = inv.slots[i] && this._held(i);
      inv.slots[i] = { id: it.id, rarity: it.rarity };
      this.weapons.stock(it.id, { rounds: it.rounds, reserve: it.reserve, rarity: it.rarity, damageMul: RARITY[it.rarity].damage });
      this.loot.remove(it);
      this._equip(i);
      if (old) this.loot.add({ ...old, x: it.x, y: it.y, z: it.z });
      sound();
      return true;
    }
    if (it.kind === 'ammo') {
      for (const s of inv.slots) if (s) this.weapons.states.get(s.id).reserve += this.weapons.states.get(s.id).def.magSize * 2;
    } else if (it.kind === 'plate') {
      if (inv.plates >= this.room('plates')) return false;
      inv.plates = Math.min(this.room('plates'), inv.plates + it.n);
    } else if (it.kind === 'cash') inv.cash += it.n;
    else if (it.kind === 'grenade') {
      if (this.weapons.grenades >= this.weapons.maxGrenades) return false;
      this.weapons.grenades++;
    } else if (it.kind === 'medkit') {
      if (inv.kits >= this.room('kits')) return false;
      inv.kits++;
    } else if (it.kind === 'boost') {
      if (inv.boosts >= this.room('boosts')) return false;
      inv.boosts++;
    } else if (it.kind === 'helmet' || it.kind === 'pack') {
      const old = inv[it.kind];
      if (old >= it.level) return false;
      inv[it.kind] = it.level;
      this._wear();
      if (old) this.loot.add({ kind: it.kind, level: old, rarity: old, x: it.x, y: it.y, z: it.z });
    } else if (it.kind === 'perk') {
      if (this.modes.perks.has(it.perk)) return false;
      this.modes.perks.add(it.perk);
      this.modes.applyPerks();
      this.ui.banner.show(PERKS[it.perk].name, PERKS[it.perk].text.toUpperCase(), 1.8);
    } else if (it.kind === 'part') {
      const id = this._takes(it);
      if (!id) return false;
      const build = this.weapons.states.get(id).build ?? issued(id);
      const old = build[it.slot];
      this.weapons.fit(id, { ...build, [it.slot]: it.part });
      if (old && !LootField.plain(old)) this.loot.add({ kind: 'part', slot: it.slot, part: old, rarity: 2, x: it.x, y: it.y, z: it.z });
    } else if (it.kind === 'uav') inv.uav++;
    this.loot.remove(it);
    this.ctx.peek('audio')?.playUi?.('hitmarker', 0.5);
    void p;
    return true;
  }

  /** The carried gun a part goes on, the one in hand first. */
  _takes(it) {
    const ids = this.inv.slots.filter(Boolean).map((s) => s.id).sort((a, b) => (b === this.weapons.activeId) - (a === this.weapons.activeId));
    return ids.find((id) => FITS[id][it.slot]?.includes(it.part) && (this.weapons.states.get(id).build ?? issued(id))[it.slot] !== it.part) ?? null;
  }

  _label(it) {
    switch (it.kind) {
      case 'gun': return this._name(it.id);
      case 'part': return LootField.partName(it);
      case 'perk': return PERKS[it.perk].name;
      case 'plate': return it.n > 1 ? `ARMOUR PLATES x${it.n}` : 'ARMOUR PLATE';
      case 'cash': return `$${it.n}`;
      case 'medkit': return 'MEDKIT';
      case 'boost': return 'ENERGY DRINK';
      case 'helmet': return `HELMET LEVEL ${it.level}`;
      case 'pack': return `BACKPACK LEVEL ${it.level}`;
      case 'ammo': return 'AMMUNITION';
      case 'grenade': return 'GRENADE';
      case 'contract': return CONTRACTS[it.contract].name;
      case 'crate': return it.supply ? 'SUPPLY DROP' : 'CRATE';
      default: return it.kind.toUpperCase();
    }
  }

  _shop() {
    const gone = this.squad.fallen;
    return [
      ...(gone ? [{ name: `BRING BACK ${gone.name.toUpperCase()}`, price: 2000, buy: () => this.squad.revive(gone) }] : []),
      { name: 'ARMOUR PLATES x3', price: 800, buy: () => { this.inv.plates = Math.min(this.room('plates'), this.inv.plates + 3); } },
      { name: 'MEDKITS x2', price: 600, buy: () => { this.inv.kits = Math.min(this.room('kits'), this.inv.kits + 2); } },
      { name: 'UAV', price: 1500, buy: () => { this.inv.uav++; } },
      { name: 'AMMUNITION', price: 400, buy: () => this.take({ kind: 'ammo' }) },
      { name: 'LEGENDARY WEAPON', price: 3000, buy: () => { const p = this.player.feetPosition; this.loot.spill(p.x, p.y, p.z, [{ ...this.loot.gun(0, 0, 0), rarity: 4 }]); } },
      { name: `YOUR ${choices.current.name} CLASS`, price: 5000, buy: () => this._class() },
      { name: 'SUPPLY DROP', price: 4000, buy: () => this._supply(this.player.feetPosition) },
    ];
  }

  /** Both guns of the chosen class, one grade above what lies around. */
  _class() {
    const c = choices.current;
    this.inv.slots = [{ id: c.primary, rarity: 3 }, { id: c.secondary, rarity: 3 }];
    for (const s of this.inv.slots) this.weapons.stock(s.id, { rarity: 3, damageMul: RARITY[3].damage, reserve: this.weapons.states.get(s.id).def.magSize * 4 });
    this._equip(0);
  }

  _supply(near) {
    const p = this.ai.openCell(near.x + this.rng.range(-9, 9), near.z + this.rng.range(-9, 9), 0, 8);
    if (!p) return;
    const mark = { position: new THREE.Vector3(p.x, 3, p.z), label: '▼', name: 'SUPPLY' };
    this.loot.add({
      kind: 'crate', supply: true, rarity: 4, x: p.x, y: 70, z: p.z, floor: p.y, falling: true,
      onLand: (it) => {
        this.ctx.peek('fx')?.addSmokeColumn?.(it.x, it.y, it.z, {});
        this.ctx.events.emit('player:land', { velocity: 9, surface: 'dirt', position: new THREE.Vector3(it.x, it.y, it.z) });
      },
    });
    this.stationMarks.push(mark);
    this.ui.banner.show('SUPPLY DROP INBOUND', 'LOOK FOR THE SMOKE', 2.4);
  }

  _live(dt) {
    const input = this.ctx.input;
    const p = this.player;
    const inv = this.inv;
    const pos = p.feetPosition;
    let prompt = null;

    // things you simply walk over
    const auto = (it) => !it.dropped && it.pop <= 0 && (['cash', 'ammo', 'plate', 'grenade'].includes(it.kind) || (it.kind === 'medkit' && inv.kits < this.room('kits')) || (it.kind === 'boost' && inv.boosts < this.room('boosts')));
    const under = p.driver ? null : this.loot.items.find((it) => Math.abs(it.x - pos.x) < 1.3 && Math.hypot(it.x - pos.x, it.z - pos.z) < 1.3 && Math.abs(it.y - pos.y) < 1.6 && auto(it));
    if (under) this.take(under);
    const near = p.driver ? null : this.loot.nearest(pos, this.ctx.camera.getWorldDirection(this._look));
    const walk = near && auto(near);
    if (walk) prompt = null;
    else if (near?.kind === 'part') {
      const id = this._takes(near);
      prompt = { key: id ? 'F' : '×', text: LootField.partName(near), sub: id ? `FITS YOUR ${this._name(id)}` : 'DOES NOT FIT YOUR GUNS' };
    } else if (near?.kind === 'perk') {
      const have = this.modes.perks.has(near.perk);
      prompt = { key: have ? '×' : 'F', text: PERKS[near.perk].name, sub: have ? 'YOU ALREADY HAVE IT' : PERKS[near.perk].text.toUpperCase() };
    } else if (near?.kind === 'helmet' || near?.kind === 'pack') {
      const better = near.level > inv[near.kind];
      prompt = { key: better ? 'F' : '×', text: this._label(near), sub: !better ? 'YOURS IS AS GOOD' : near.kind === 'helmet' ? `${Math.round((1 - HELMET[near.level]) * 100)}% LESS BULLET DAMAGE` : `ROOM FOR ${ROOM.plates[near.level]} PLATES, ${ROOM.kits[near.level]} MEDKITS` };
    } else if (near && ['medkit', 'boost', 'plate', 'cash', 'ammo', 'grenade'].includes(near.kind)) {
      const full = { medkit: ['kits'], boost: ['boosts'], plate: ['plates'] }[near.kind];
      prompt = full && inv[full[0]] >= this.room(full[0]) ? { key: '×', text: this._label(near), sub: 'NO ROOM LEFT' } : { key: 'F', text: this._label(near), sub: '' };
    } else if (near) {
      const r = RARITY[Math.max(0, near.rarity)];
      prompt = near.kind === 'gun'
        ? { key: 'F', text: this._name(near.id), sub: r.name }
        : near.kind === 'contract' ? { key: 'F', text: `${CONTRACTS[near.contract].name} CONTRACT`, sub: `${CONTRACTS[near.contract].goal} · $${CONTRACTS[near.contract].pay}` }
          : near.kind === 'safe' ? near.drill ? { key: '…', text: 'DRILLING', sub: '', progress: 1 - near.drill / 9 } : { key: 'F', text: 'SAFE', sub: '' }
          : near.kind === 'crate' ? { key: 'F', text: near.supply ? 'SUPPLY DROP' : near.cache ? 'CONTRACT CACHE' : 'CRATE', sub: '' } : { key: 'F', text: 'UAV', sub: '' };
    }
    const shop = this.stations.find((s) => Math.hypot(s.x - pos.x, s.z - pos.z) < 2.6);
    const ride = !near && !shop ? this.ctx.peek('vehicles')?.near(pos) : null;
    if (ride) prompt = { key: 'F', text: ride.spec.name, sub: '', verb: 'to drive' };
    if (shop && !near) prompt = { key: 'F', text: 'BUY STATION', sub: `$${inv.cash}`, verb: 'to open' };
    if (!shop && this.shopAt) this._closeShop();

    if (input.pressed('KeyF')) {
      if (this.shopAt) this._closeShop();
      else if (near) this.take(near);
      else if (ride) this.ctx.get('vehicles').enter(ride);
      else if (shop) {
        this.shopAt = shop;
        this.weapons.menuOpen = true;
      }
    }
    this.loot.focus = walk || this.map.open || this.bag.open || this.shopAt ? null : near;
    if (near && prompt) {
      prompt.verb = near.kind === 'crate' || near.kind === 'safe' ? 'to open' : near.kind === 'gun' && inv.slots.every(Boolean) ? 'to swap' : 'to pick up';
      if (near.rarity >= 0) prompt.color = RARITY[near.rarity].css;
    }
    if (this.shopAt) {
      const rows = this._shop();
      rows.forEach((r, i) => {
        if (input.pressed(`Digit${i + 1}`) && inv.cash >= r.price) {
          inv.cash -= r.price;
          r.buy();
          this.ctx.peek('audio')?.playUi?.('kill', 0.6);
        }
      });
      this.hud.shop(rows, inv.cash);
      prompt = null;
    } else if (!this.avatar.wheelOpen) {
      for (const [key, k] of [['Digit4', 'plates'], ['Digit5', 'uav'], ['Digit6', 'kits'], ['Digit7', 'boosts']]) if (input.pressed(key)) this._use(k);
    }
    if (this.plating > 0) {
      this.plating -= dt;
      prompt = { key: '4', text: 'FITTING PLATE', sub: '', progress: 1 - Math.max(0, this.plating) / 1.25 };
      if (this.plating <= 0) {
        inv.plates--;
        p.armour = Math.min(p.maxArmour, p.armour + PLATE);
        this.ctx.peek('audio')?.play?.('reload', null, { phase: 'magin', heavy: true });
      }
    }
    this.ui.health.healing = this.healing > 0 ? Math.min(100, p.maxHealth ?? 100) * (1 - this.healing / KIT_TIME) : 0;
    if (this.healing > 0) {
      this.healing -= dt;
      prompt = { key: '6', text: 'USING MEDKIT', sub: '', progress: 1 - Math.max(0, this.healing) / KIT_TIME };
      if (this.healing <= 0) {
        inv.kits--;
        p.heal(100);
        this.ctx.peek('audio')?.playUi?.('regen', 0.8);
      }
    }
    if (this.drinking > 0) {
      this.drinking -= dt;
      prompt = { key: '7', text: 'DRINKING', sub: '', progress: 1 - Math.max(0, this.drinking) / DRINK_TIME };
      if (this.drinking <= 0) {
        inv.boosts--;
        this.boost = BOOST.time;
        this.ui.banner.show('ENERGY DRINK', `FASTER AND HEALING FOR ${BOOST.time} S`, 1.4);
      }
    }
    // jumped off something tall: the canopy works again
    if (p.airborne && !this.drop.active && input.pressed('Space') && pos.y > 7) {
      const g = this.ai.groundAt(pos.x, pos.z, pos.y);
      if (pos.y - g > 7) this.drop.startFall(pos.x, pos.y, pos.z, null, true);
    }
    if (prompt) this.ui.setPrompt(prompt);
    else if (this._prompted) this.ui.clearPrompt();
    this._prompted = !!prompt;
  }

  _closeShop() {
    this.shopAt = null;
    this.weapons.menuOpen = false;
    this.hud.shop(null);
  }

  _name(id) {
    return this.weapons.states.get(id)?.def.label ?? id.toUpperCase();
  }

  /** Outside the circle: thick smoke and drifting embers all round. */
  _choke(dt, out) {
    if (!out) return;
    this._smokeT = (this._smokeT ?? 0) - dt;
    if (this._smokeT > 0) return;
    this._smokeT = 0.4;
    const p = this.player.feetPosition;
    this._side = -(this._side ?? 1);
    const a = this.player.yaw + this._side * this.rng.range(0.08, 1); // left and right of the view in turn
    const d = this.rng.range(6, 22);
    const x = p.x - Math.sin(a) * d;
    const z = p.z - Math.cos(a) * d;
    const y = this.ai.groundAt(x, z, p.y + 2);
    const fx = this.ctx.peek('fx');
    fx?.addSmokeColumn(x, y, z, SMOKE);
    if (this.rng.float() < 0.7) fx?.sparks?.(x, y + 0.3, z);
  }

  _gas(dt) {
    const z = this.zone;
    const moved = this.stage !== 'plane' && z.update(dt);
    // five beeps before it starts to move
    const s = Math.ceil(z.t);
    if (this.stage !== 'plane' && !z.closing && !z.done && z.t <= 5 && s !== this._beep) this.ctx.peek('audio')?.playUi?.('grenade_warn', 0.4);
    this._beep = s;
    if (moved === 'closing') this.ui.banner.show('THE GAS IS MOVING', 'GET INSIDE THE WHITE CIRCLE', 2.4);
    if (moved === 'waiting') {
      if (z.phase === 1 || z.phase === 2) this._supply({ x: z.next.x, z: z.next.z });
      for (const a of this.ai.agents) if (a.alive) this._order(a);
    }
    const pos = this.player.feetPosition;
    const out = this.stage === 'live' && !this.player.dead ? Math.max(0, z.outside(pos.x, pos.z)) : 0;
    this._choke(dt, out);
    this._gasT += dt;
    if (this._gasT >= 0.5) {
      this._gasT = 0;
      if (out) this.player.applyDamage(z.damage * 0.5, null, { type: 'gas' });
      if (this.stage !== 'pit') {
        for (const a of this.ai.agents) {
          if (!a.alive || z.outside(a.position.x, a.position.z) <= 0) continue;
          a.killer = 'gas';
          a.applyDamage(z.damage * 0.5, 'torso', a.eye, null);
        }
      }
    }
    this.hud.zone(z, out);
    const mz = this.ui.minimap.zone ?? (this.ui.minimap.zone = {});
    mz.x = z.cur.x; mz.z = z.cur.z; mz.r = z.cur.r;
    mz.nx = z.next.x; mz.nz = z.next.z; mz.nr = z.next.r;
  }

  update(dt) {
    this.time += dt;
    this.drop.update(dt);
    this.loot.update(dt, this.player.position);
    if (this.ended) {
      this.map.close();
      this.bag.close();
      return;
    }
    this._chart();
    this._panel();
    this._boosted(dt);
    this._gas(dt);
    if (this.ended) return; // the gas can finish it
    if (this.stage === 'waiting') {
      this.wait -= dt;
      if (this.wait <= 0) {
        if (this.toPit) this._enterPit();
        else this._redeploy();
      }
    } else if (this.stage === 'pit') this._pit(dt);
    else if (this.stage === 'live') this._live(dt);
    if (this.stage === 'drop' && this.drop.active && this.drop.stage !== 'plane') this.squad.air(dt, this.drop);
    else if (this.stage === 'live' && !this.drop.active) this.squad.update(dt);
    if (this.stage === 'live') this.jobs.update(dt);
    if (this.stage !== 'live' || this.player.dead) this.loot.focus = null;
    if (this.stage === 'live' || this.stage === 'drop' || this.stage === 'waiting') {
      this._roster(dt);
      this.bots.update(dt);
      this._orderT -= dt;
      if (this._orderT <= 0) {
        this._orderT = 1.5;
        const l = this.ai.agents.filter((a) => a.alive && a.team !== 0 && a.state !== 'combat');
        const a = l[Math.floor(this.time / 1.5) % Math.max(1, l.length)];
        if (a) this._order(a);
      }
    }
    if (this.stage === 'plane' || (this.stage === 'drop' && this.drop.active)) {
      const s = this.drop.stage;
      this.ui.setPrompt({ key: 'SPACE', verb: '', text: s === 'plane' ? 'JUMP' : s === 'fall' ? 'OPEN PARACHUTE' : 'CUT PARACHUTE', sub: s === 'plane' ? (this.goal ? 'M: MAP · JUMPS BY ITSELF NEAR YOUR LANDING SPOT' : `M: CHOOSE WHERE TO LAND · AUTO JUMP IN ${Math.ceil(this.drop.left)}`) : `${Math.round(this.drop.height)} M${this.goal ? ' · STEERING TO YOUR LANDING SPOT' : ''}` });
      this._prompted = true;
    } else if (this.stage === 'live' && this.drop.active) this.stage = 'drop';
    if (this.stage === 'plane' && this.drop.stage !== 'plane' && this.drop.active) this.stage = 'drop';
    if (this.stage === 'drop' && !this.drop.active) this.stage = 'live';
    const alive = this.alive;
    this.total = Math.max(this.total ?? 0, alive);
    this.hud.royale({ alive, total: this.total, kills: this.kills, cash: this.inv.cash, squads: Math.ceil(this.foes / 3) + (this.stage === 'dead' ? 0 : 1) });
    this.hud.squad(this.squad.men);
    this.hud.contract(this.jobs.hud);
    this.hud.altitude(this.drop.active && this.stage !== 'pit' ? this.drop : null);
    if (this.stage !== 'pit') this.hud.inventory(this.inv, this.weapons.activeId, (id) => this._name(id), [...this.modes.perks]);
    this.ui.setMatch({ scoreUs: this.kills, scoreThem: alive, ...(this.stage === 'pit' ? {} : { timeLeft: this.time }) });
    if (this.foes <= 0 && !this.player.dead && this.stage === 'live') {
      this.finish(true, 'VICTORY', `LAST ONE STANDING · ${this.def.name}`, [['CASH', `$${this.inv.cash}`]]);
    }
  }

  dispose() {
    super.dispose();
    this.map.dispose();
    this.bag.dispose();
    this.player.helmetMul = 1;
    this.modes.boosted = false;
    this.jobs.dispose();
    this.squad.dispose();
    this.drop.dispose();
    this.zone.dispose();
    this.loot.dispose();
    this.stationMesh.removeFromParent();
    this.stationMesh.dispose();
    this.stationGeo.dispose();
    this.ui.minimap.zone = null;
    this.ui.minimap.viewSpan = this.savedView;
  }
}
