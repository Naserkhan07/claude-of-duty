import * as THREE from 'three';
import { ProfileStore } from './profile.js';

export const GAME_MODES = {
  tdm: { id: 'tdm', name: 'TEAM DEATHMATCH', tag: 'TDM · RESPAWN WAVES', bots: 8 },
  domination: { id: 'domination', name: 'DOMINATION', tag: 'DOM · CAPTURE A/B/C', bots: 10 },
  br: { id: 'br', name: 'BATTLE ROYALE', tag: 'BR · SHRINKING ZONE', bots: 12 },
};

/**
 * Coordinates game modes (`tdm`, `domination`, `br`), live mission progress,
 * world ping shortcuts (`Z`), and team chat toggle (`Enter` / `T`).
 */
export class GameModeSystem {
  static id = 'modes';
  static deps = ['world', 'ai', 'player', 'ui', 'weapons'];

  constructor() {
    this.profile = new ProfileStore();
    this.modeId = 'tdm';
    this.flags = [];
    this.brRadius = 62;
    this.brTimer = 0;
    this._stormTick = 0;
    this._unsubs = [];
  }

  init(ctx) {
    this.ctx = ctx;

    // Apply saved weapon finish from Inventory immediately at boot
    const skin = this.profile.data.equippedSkin;
    if (skin && skin !== 'default') ctx.peek('weapons')?.setSkin?.(skin);

    this._unsubs.push(
      ctx.events.on('damage:dealt', (e) => {
        if (!e || e.target === 'player' || e.target?.isPlayer) return;
        if (e.killed) {
          this.profile.addProgress({
            kills: 1,
            headshots: e.headshot ? 1 : 0,
            xp: e.headshot ? 175 : 125,
            cp: e.headshot ? 90 : 60,
          });
        }
      }),
      ctx.events.on('player:death', () => {
        this.profile.addProgress({ deaths: 1 });
      }),
      ctx.events.on('player:respawn', () => {
        this.profile.addProgress({ actions: 1, xp: 15 });
      }),
      ctx.events.on('world:map', () => {
        this._setupObjectives();
      })
    );

    this.setMode(this.modeId);
  }

  setMode(id) {
    const m = GAME_MODES[id] ?? GAME_MODES.tdm;
    this.modeId = m.id;
    const ui = this.ctx.peek('ui');
    if (ui?.state) ui.state.mode = m.id.toUpperCase();
    const ai = this.ctx.peek('ai');
    ai?.setBotCount?.(m.bots);
    this._setupObjectives();
    this.ctx.events.emit('modes:changed', { id: this.modeId });
  }

  _setupObjectives() {
    const world = this.ctx.peek('world');
    const ui = this.ctx.peek('ui');
    if (!world || !ui) return;
    const meta = world.mapMeta;

    if (this.modeId === 'domination') {
      const a = world.levelToWorld(0, 1.4, -18);
      const b = world.levelToWorld(0, 1.4, 0);
      const c = world.levelToWorld(0, 1.4, 18);
      this.flags = [
        { label: 'A', name: 'ALPHA', position: a, progress: 0, owner: 'neutral' },
        { label: 'B', name: 'BRAVO', position: b, progress: 0, owner: 'neutral' },
        { label: 'C', name: 'CHARLIE', position: c, progress: 0, owner: 'neutral' },
      ];
      ui.setObjectives(this.flags.map((f) => ({ position: f.position, label: f.label, name: f.name })));
    } else if (this.modeId === 'br') {
      this.flags = [];
      this.brRadius = meta?.id === 'shipment' ? 34 : 52;
      this.brTimer = 0;
      const center = world.levelToWorld(0, 1.5, 0);
      ui.setObjectives([{ position: center, label: 'SAFE', name: 'ZONE' }]);
    } else {
      this.flags = [];
      ui.setObjectives([]);
    }
  }

  update(dt, ctx) {
    if (ctx.time.scale === 0) return;

    // Quick tactical world ping with KeyZ when live
    if (ctx.input.enabled && !ctx.input.frozen && ctx.input.pressed('KeyG') === false) {
      if (ctx.input.pressed('KeyX')) {
        ctx.peek('net')?.pingAhead?.('TARGET');
      }
    }

    const player = ctx.peek('player');
    const ui = ctx.peek('ui');
    if (!player || player.dead) return;

    if (this.modeId === 'domination' && this.flags.length) {
      const pPos = player.feetPosition;
      let near = null;
      for (const f of this.flags) {
        const d = Math.hypot(pPos.x - f.position.x, pPos.z - f.position.z);
        if (d < 4.5 && f.owner !== 'us') {
          near = f;
          f.progress = Math.min(1, f.progress + dt * 0.45);
          if (f.progress >= 1) {
            f.owner = 'us';
            if (ui?.state) ui.state.scoreUs += 5;
            ui?.banner?.show?.(`CAPTURED ${f.name}`, '+200 XP · OBJECTIVE SECURED');
            this.profile.addProgress({ captures: 1, actions: 1, xp: 200, cp: 100 });
          }
          break;
        }
      }
      if (near && near.owner !== 'us') {
        ui?.setPrompt?.({ key: near.label, text: `CAPTURING ${near.name}`, sub: 'HOLD ZONE', progress: near.progress });
      } else {
        ui?.clearPrompt?.();
      }
    } else if (this.modeId === 'br') {
      this.brTimer += dt;
      this.brRadius = Math.max(12, this.brRadius - dt * 0.45);
      const world = ctx.peek('world');
      const center = world?.levelToWorld?.(0, 0, 0) ?? new THREE.Vector3();
      const d = Math.hypot(player.feetPosition.x - center.x, player.feetPosition.z - center.z);
      if (d > this.brRadius) {
        this._stormTick += dt;
        ui?.setPrompt?.({ key: '!', text: 'OUTSIDE SAFE ZONE', sub: `MOVE TO CENTER (${Math.round(this.brRadius)}M)`, progress: 1 });
        if (this._stormTick >= 0.75) {
          this._stormTick = 0;
          player.applyDamage(8, center);
        }
      } else {
        ui?.clearPrompt?.();
      }
    }
  }

  dispose() {
    for (const u of this._unsubs) u();
    this._unsubs.length = 0;
  }
}
