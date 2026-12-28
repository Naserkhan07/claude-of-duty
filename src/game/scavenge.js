import { RARITY } from './loot.js';

const REACH = 1.7;
const SEARCH = 30; // metres
const TOUGHEST = 150;
const HEAL_AFTER = 3; // seconds without being hit

/**
 * What the opponents in battle royale do between fights: pick things up, open
 * crates, patch themselves up, and get out of the gas. The order of priorities
 * (zone, heal, fight, loot), the claim on an item, the deadline for reaching it
 * and the "never again" list follow br_bots.gsc of T6-Battle-Royale by SoyRA (MIT).
 */
export class Scavengers {
  constructor(match) {
    this.m = match;
    /** By name, so that a man who is off the map for a while keeps his things. */
    this.bags = new Map();
    this._t = 0;
    this.stats = { taken: 0, healed: 0, fled: 0, crates: 0 };
  }

  bag(a) {
    let b = this.bags.get(a.name);
    if (!b) {
      const { loot, rng } = this.m;
      b = { gun: { ...loot.gun(0, 0, 0), rarity: 0 }, plates: 0, kits: rng.float() < 0.3 ? 1 : 0, cash: rng.int(0, 5) * 100, grenades: 0, helmet: 0 };
      this.bags.set(a.name, b);
    }
    if (b.agent !== a) {
      Object.assign(b, { agent: a, hp: a.health, hurt: -99, item: null, skip: new Set(), damage: a.weaponDamage });
      a.weaponDamage = b.damage * RARITY[b.gun.rarity].damage;
    }
    return b;
  }

  /** Everything a dead man had on him. */
  spill(a) {
    const b = this.bags.get(a.name);
    if (!b) return null;
    this.bags.delete(a.name);
    this._drop(b);
    const out = [{ kind: 'gun', id: b.gun.id, rarity: b.gun.rarity }, { kind: 'ammo', rarity: 0 }];
    if (b.plates) out.push({ kind: 'plate', n: b.plates, rarity: 1 });
    if (b.kits) out.push({ kind: 'medkit', rarity: 1 });
    if (b.cash) out.push({ kind: 'cash', n: b.cash, rarity: 1 });
    if (b.helmet) out.push({ kind: 'helmet', level: b.helmet, rarity: b.helmet });
    if (b.grenades) out.push({ kind: 'grenade', rarity: 0 });
    return out;
  }

  /** Busy with an errand of its own: patrol orders have to wait. */
  busy(a) {
    return a.marching > 0 || !!this.bags.get(a.name)?.item;
  }

  _drop(b) {
    if (b.item?.claim === b) b.item.claim = null;
    b.item = null;
  }

  _wants(b, a, it) {
    switch (it.kind) {
      case 'gun': return it.rarity > b.gun.rarity;
      case 'plate': return a.health <= TOUGHEST - 50 || b.plates < 2;
      case 'medkit': return b.kits < 2;
      case 'cash': return true;
      case 'helmet': return it.level > b.helmet;
      case 'grenade': return b.grenades < 1;
      case 'crate': return !it.cache;
      default: return false;
    }
  }

  _take(b, a, it) {
    const { loot } = this.m;
    this.stats.taken++;
    if (it.kind === 'crate') {
      this.stats.crates++;
      loot.openCrate(it);
      return;
    }
    if (it.kind === 'gun') {
      const old = b.gun;
      b.gun = { kind: 'gun', id: it.id, rarity: it.rarity };
      a.weaponDamage = b.damage * RARITY[it.rarity].damage;
      loot.add({ kind: 'gun', id: old.id, rarity: old.rarity, x: it.x, y: it.y, z: it.z });
    } else if (it.kind === 'plate') {
      if (a.health <= TOUGHEST - 50) b.hp = a.health += 50;
      else b.plates++;
    } else if (it.kind === 'medkit') b.kits++;
    else if (it.kind === 'helmet') {
      b.hp = a.health += (it.level - b.helmet) * 10;
      b.helmet = it.level;
    } else if (it.kind === 'cash') b.cash += it.n;
    else if (it.kind === 'grenade') b.grenades++;
    loot.remove(it);
  }

  _pick(b, a) {
    const { loot, zone, player } = this.m;
    const me = player.feetPosition;
    let best = null;
    let bd = SEARCH;
    for (const it of loot.items) {
      if (it.kind === 'opened' || it.falling || it.pop > 0 || (it.claim && it.claim !== b && it.claim.agent?.alive) || b.skip.has(it)) continue;
      if (Math.abs(it.y - a.position.y) > 1.6) continue;
      const d = Math.hypot(it.x - a.position.x, it.z - a.position.z);
      if (d >= bd || !this._wants(b, a, it)) continue;
      if (zone.outside(it.x, it.z) > -4 || Math.hypot(it.x - me.x, it.z - me.z) < 5) continue;
      bd = d;
      best = it;
    }
    return best;
  }

  _one(a, now) {
    const m = this.m;
    const b = this.bag(a);
    if (a.health < b.hp - 0.5) b.hurt = now;
    b.hp = a.health;
    const x = a.position.x;
    const z = a.position.z;
    // in reach: taken on the way, whatever else is going on
    for (const it of m.loot.items) {
      if (it.kind === 'crate' || it.kind === 'opened' || it.falling || it.pop > 0 || Math.abs(it.y - a.position.y) > 1.6) continue;
      if (Math.hypot(it.x - x, it.z - z) < REACH && this._wants(b, a, it)) {
        if (b.item === it) this._drop(b);
        this._take(b, a, it);
        break;
      }
    }
    // 1. the gas comes before any fight
    if (m.zone.outside(x, z) > -1) {
      this._drop(b);
      if (a.marching > 0.5) {
        a.marching = 2;
        return;
      }
      const n = m.zone.next;
      const d = Math.hypot(x - n.x, z - n.z) || 1;
      const r = n.r * 0.4;
      const p = m.ai.openCell(n.x + ((x - n.x) / d) * r, n.z + ((z - n.z) / d) * r, 0, 10);
      if (p) {
        a.march(p);
        this.stats.fled++;
      }
      return;
    }
    if (a.marching > 0 && m.zone.outside(x, z) > -6) {
      a.marching = 1.5; // well inside before stopping
      return;
    }
    if (a.hasTarget) {
      this._drop(b);
      return;
    }
    // 2. patch up
    if (b.kits > 0 && a.health < 60 && now - b.hurt > HEAL_AFTER) {
      b.kits--;
      b.hp = a.health = Math.min(100, a.health + 50);
      this.stats.healed++;
      return;
    }
    if (b.plates > 0 && a.health <= TOUGHEST - 50 && now - b.hurt > HEAL_AFTER) {
      b.plates--;
      b.hp = a.health += 50;
      return;
    }
    // 3. loot
    if (a.state !== 'patrol' && a.state !== 'idle') return;
    if (!b.item) {
      const it = this._pick(b, a);
      if (!it) return;
      b.item = it;
      it.claim = b;
      b.until = now + 8 + Math.hypot(it.x - x, it.z - z) / 3;
      a.visit(a.position.clone().set(it.x, it.y, it.z));
      return;
    }
    const it = b.item;
    const gone = !m.loot.items.includes(it) || it.kind === 'opened';
    if (!gone && it.kind === 'crate' && Math.hypot(it.x - x, it.z - z) < REACH + 0.4) this._take(b, a, it);
    else if (!gone && now < b.until) return;
    if (!gone) b.skip.add(it);
    this._drop(b);
    m._order(a);
  }

  update(dt) {
    this._t -= dt;
    if (this._t > 0) return;
    this._t = 0.25;
    for (const a of this.m.ai.agents) if (a.alive && a.team !== 0 && a.name && a !== this.m.rival) this._one(a, this.m.time);
  }
}
