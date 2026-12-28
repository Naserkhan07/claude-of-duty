import { ProfileStore } from './profile.js';
import { ArenaMatch, GAME_MODES } from './match.js';
import { BattleRoyale } from './br.js';
import { OnlineMatch } from './online.js';
import { choices, LETHALS, SKILL, TACTICALS } from './loadouts.js';
import { ATTACH, SLOTS, UNLOCKS } from '../weapons/attachments.js';

export { GAME_MODES };

/**
 * Owns the running match. Choosing a mode only queues it: the match is built on
 * the first live frame afterwards, once the map, navigation and player are ready.
 * Rules live in match.js (small maps) and br.js (battle royale, resurgence).
 */
export class GameModeSystem {
  static id = 'modes';
  static deps = ['world', 'ai', 'player', 'ui', 'weapons', 'avatar'];

  constructor() {
    this.profile = new ProfileStore();
    this.modeId = 'tdm';
    this.match = null;
    this._pending = false;
    this._unsubs = [];
  }

  init(ctx) {
    this.ctx = ctx;
    ctx.get('weapons').setFinishes((id) => this.profile.finishOf(id));

    this._unsubs.push(
      ctx.events.on('damage:dealt', (e) => {
        if (!e?.killed || e.by || e.friendly || e.target === 'player' || e.target?.isPlayer) return;
        const gun = typeof e.weapon === 'string' ? null : ctx.get('weapons').activeId;
        const level = this.profile.kill({ gun, blast: e.weapon === 'FRAG GRENADE', headshot: !!e.headshot, distance: e.target?.position?.distanceTo?.(ctx.get('player').position) ?? 0 });
        if (level) this._levelUp(gun, level);
        this._killPerks(ctx);
      }),
      ctx.events.on('actor:death', (e) => {
        if (e?.actor && !this.match?.ended) this.match?.onKill(e.actor, e.actor.killer);
      }),
      ctx.events.on('player:death', () => {
        this.profile.addProgress({ deaths: 1 });
        if (!this.match?.ended) this.match?.onPlayerDeath(ctx.peek('ai')?.lastAttacker);
      }),
      ctx.events.on('player:respawn', () => {
        this.profile.addProgress({ xp: 15 });
        if (this.match && !this.match.zone) this.resupply();
      }),
      ctx.events.on('world:map', () => this.setMode(this.modeId))
    );
    this.setMode(new URLSearchParams(location.search).get('mode') ?? this.modeId);
  }

  /** The match decides what follows a death, so the redeploy screen stays away. */
  get ownsDeath() {
    return !!this.match && (this.match.ended || !!this.match.zone || !!this.match.def.waves);
  }

  setMode(id) {
    this.modeId = GAME_MODES[id] ? id : 'tdm';
    this.match?.dispose();
    this.match = null;
    // capture runs stage their own scenes and must stay empty
    this._pending = !this.ctx.config.deterministic;
    const ui = this.ctx.peek('ui');
    if (ui?.state) ui.state.mode = GAME_MODES[this.modeId].short;
    this.ctx.events.emit('modes:changed', { id: this.modeId });
  }

  _levelUp(gun, level) {
    const [slot, part] = UNLOCKS[gun][level - 2];
    const { banner } = this.ctx.get('ui');
    banner.show(`${this.ctx.get('weapons').states.get(gun).def.label} LEVEL ${level}`, `${SLOTS[slot]}: ${ATTACH[slot][part].name}`.toUpperCase(), 2.2);
  }

  /** Every gun gets the parts this class has for it, wherever it is picked up. */
  fitGuns() {
    const w = this.ctx.get('weapons');
    const { builds } = choices.current;
    for (const id of w.states.keys()) {
      const b = { ...builds[id] };
      for (const slot of Object.keys(b)) if (!this.profile.hasPart(id, slot, b[slot])) delete b[slot];
      w.fit(id, b);
    }
  }

  /** Put the chosen class into effect. Its guns only where a match does not hand out its own. */
  equip(guns = true) {
    const { ctx } = this;
    const c = choices.current;
    const w = ctx.get('weapons');
    this.perks = new Set(c.perks);
    this.boosted = false;
    this.applyPerks();
    w.lethal = LETHALS[c.lethal] ?? LETHALS.frag;
    ctx.get('ai').skill = SKILL[choices.skill] ?? SKILL.regular;
    this.fitGuns();
    this.tactical = c.tactical;
    if (guns) {
      w.setLoadout([c.primary, c.secondary]);
      w.setWeaponImmediate(c.primary);
    }
    this.resupply();
  }

  /** Make the held perks count. Called again when one is picked up in battle royale. */
  applyPerks() {
    const { ctx, perks } = this;
    const p = ctx.get('player');
    p.movement.sprintMul = (perks.has('double_time') ? 1.1 : 1) * (this.boosted ? 1.06 : 1);
    p.blastMul = perks.has('blast_suit') ? 0.5 : 1;
    ctx.get('ai').playerStealth = perks.has('cold_trail') ? 0.5 : 1;
    ctx.get('weapons').maxGrenades = (choices.current.lethal === 'charge' ? 1 : 3) + (perks.has('bandolier') ? 2 : 0);
  }

  /** What every new life starts with. */
  resupply() {
    this.tacticals = TACTICALS[this.tactical]?.count ?? 0;
    this.ctx.get('weapons').refillGrenades();
    if (this.perks?.has('plated') && !this.ctx.peek('net')?.fighting) this.ctx.get('player').armour = Math.max(50, this.ctx.get('player').armour);
  }

  _killPerks(ctx) {
    if (!this.match) return;
    if (this.perks?.has('quick_fix')) ctx.get('player').heal(35);
    if (this.perks?.has('scavenger')) {
      const w = ctx.get('weapons');
      const s = w.states.get(w.activeId);
      if (s) s.reserve += s.def.magSize;
    }
  }

  _useTactical(ctx) {
    const p = ctx.get('player');
    if (!(this.tacticals > 0) || p.dead || this.match?.ended) return;
    if (this.tactical === 'stim') {
      if (p.health.value >= 100) return;
      p.heal(100);
      ctx.peek('net')?.heal();
      ctx.peek('ui')?.banner.show('STIM', '', 0.8);
    } else if (this.tactical === 'plate') {
      if (ctx.peek('net')?.fighting) return void ctx.peek('ui')?.banner.show('NO PLATES ONLINE', '', 0.8);
      if (p.armour >= 150) return;
      p.armour = Math.min(150, p.armour + 50);
      ctx.peek('ui')?.banner.show('PLATE FITTED', '', 0.8);
    } else {
      ctx.get('ai').uavUntil = Math.max(ctx.get('ai').uavUntil ?? 0, ctx.time.elapsed + 8);
      ctx.peek('ui')?.banner.show('PULSE SENSOR', 'CONTACTS ON YOUR MAP', 1.2);
    }
    this.tacticals--;
    ctx.peek('audio')?.playUi?.('kill', 0.5);
  }

  update(dt, ctx) {
    if (ctx.time.scale === 0) return;
    if (this._pending && ctx.peek('ai')?.grid) {
      this._pending = false;
      const def = GAME_MODES[this.modeId];
      const net = ctx.peek('net');
      this.match = net?.room?.mode === def.id ? new OnlineMatch(this, def, net) : def.total ? new BattleRoyale(this, def) : new ArenaMatch(this, def);
    }
    if (ctx.input.enabled && !ctx.input.frozen && ctx.input.pressed('KeyX')) ctx.peek('net')?.pingAhead?.('TARGET');
    if (ctx.input.enabled && !ctx.input.frozen && ctx.input.pressed('KeyH')) this._useTactical(ctx);
    this.match?.update(dt);
  }

  dispose() {
    this.match?.dispose();
    for (const u of this._unsubs) u();
    this._unsubs.length = 0;
  }
}
