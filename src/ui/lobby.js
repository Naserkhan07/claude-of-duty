import { el, setText, setStyle, damp, ease } from './util.js';
import { Frontend } from './frontend.js';
import { choices } from '../game/loadouts.js';

/** Opens and closes the menus, and turns the choices made there into a match. */
export class DeployLobby {
  constructor(parent, ctx) {
    this.ctx = ctx;
    this.open = false;
    this._deploying = false;
    this.front = new Frontend(parent, ctx, () => this.deploy());
    this._want = false;
  }

  async deploy() {
    if (!this.open || this._deploying) return;
    this._deploying = true;
    const { ctx } = this;
    try {
      const royale = choices.mode === 'br' || choices.mode === 'resurgence';
      const map = royale ? 'warzone' : choices.map;
      const world = ctx.peek('world');
      if (world && world.mapId !== map) await world.loadMap(map);
      ctx.peek('ai')?.setBotCount?.(choices.bots);
      this.front.tick('Fitting your guns');
      ctx.peek('modes')?.fitGuns();
      ctx.peek('weapons').setFinishes((id) => ctx.get('modes').profile.finishOf(id));
      ctx.peek('avatar')?.setLook?.(choices.chara, choices.outfit);
      const w = ctx.peek('weapons');
      if (w) {
        w.preferred = choices.current.primary; // drawn when the match starts
      }
      // last: it reads the bot count, the class and the finish set above
      ctx.peek('modes')?.setMode?.(choices.mode);
    } catch (err) {
      console.warn('[lobby] deploy prep error', err);
    }
    this._deploying = false;
    this._leave();
  }

  _leave() {
    this.open = this._want = false;
    this.front.show(false);
    this.ctx.peek('render')?.setLobbyStage?.(null);
    const t = this.ctx.time;
    if (t) t.scale = 1;
    const player = this.ctx.peek('player');
    player?.respawn?.(-1);
    player?.setControlEnabled?.(true);
    this.ctx.input.enabled = true;
    this.ctx.input.frozen = false;
    this.ctx.input?.requestPointerLock?.();
    this.ctx.events?.emit?.('ui:lobby', { open: false });
  }

  show() {
    if (this.open) return;
    this.open = this._want = true;
    document.exitPointerLock?.();
    const t = this.ctx.time;
    if (t) t.scale = 0;
    this.ctx.peek('player')?.setControlEnabled?.(false);
    this.ctx.events?.emit?.('ui:lobby', { open: true });
  }

  sync() {}

  update(dt) {
    // the figures need the soldiers' models, which arrive after this system starts
    if (this._want && this.ctx.peek('ai')?.kit && this.ctx.peek('modes')?.profile && this.ctx.peek('world')?.parts) {
      this._want = false;
      this.front.show(true);
      this.ctx.peek('render')?.setLobbyStage?.({ place: (cam) => this.front.stage.place(cam) });
    }
    if (this.open && !this._want) this.front.update(Math.min(dt || 0, 0.05));
  }

  dispose() {
    this.ctx.peek('render')?.setLobbyStage?.(null);
    this.front.dispose();
  }
}

/**
 * Killed-In-Action screen shown immediately when player HP drops to 0.
 * Redeploy spawns the player at a random ground location on the map.
 */
export class DeathScreen {
  constructor(parent, ctx, lobby) {
    this.ctx = ctx;
    this.lobby = lobby;
    this.root = el('div', 'ow-kia', parent);
    const box = el('div', 'ow-kia-box', this.root);
    el('div', 'ow-kia-kicker', box, 'STATUS // CRITICAL FAILURE');
    el('h1', 'ow-kia-title', box, 'KILLED IN ACTION');
    this.sub = el('div', 'ow-kia-sub', box, 'HEALTH DEPLETED TO 0 · OPERATOR DOWN');
    const btns = el('div', 'ow-btns', box);
    this.redeployBtn = el('button', 'ow-btn primary', btns, 'REDEPLOY');
    this.redeployBtn.type = 'button';
    this.redeployBtn.addEventListener('click', () => this.redeploy());
    this.lobbyBtn = el('button', 'ow-btn', btns, 'DEPLOYMENT LOBBY');
    this.lobbyBtn.type = 'button';
    this.lobbyBtn.addEventListener('click', () => {
      this.hide();
      this.lobby?.show?.();
    });
    el('div', 'ow-lobby-hint', box, 'PRESS R OR CLICK REDEPLOY FOR RANDOM GROUND SPAWN');

    this.open = false;
    this.shown = 0;
    setStyle(this.root, 'display', 'none');
  }

  show() {
    if (this.open) return;
    this.open = true;
    const world = this.ctx.peek('world');
    const ui = this.ctx.peek('ui');
    setText(this.sub, `THEATER: ${world?.mapMeta?.name ?? 'COMBAT ZONE'} · ELIMINATIONS: ${ui?.state?.scoreUs ?? 0}`);
    setStyle(this.root, 'display', '');
    document.exitPointerLock?.();
  }

  hide() { this.open = false; }

  redeploy() {
    if (!this.open) return;
    this.open = false;
    this.ctx.peek('player')?.respawn?.(-1);
    this.ctx.input?.requestPointerLock?.();
  }

  update(rawDt) {
    if (this.open && this.ctx.input?.pressed?.('KeyR')) this.redeploy();
    this.shown = damp(this.shown, this.open ? 1 : 0, 12, rawDt);
    if (this.shown < 0.004) {
      setStyle(this.root, 'display', 'none');
      setStyle(this.root, 'pointer-events', 'none');
      return;
    }
    setStyle(this.root, 'display', '');
    setStyle(this.root, 'pointer-events', this.open ? 'auto' : 'none');
    setStyle(this.root, 'opacity', ease.outQuad(this.shown).toFixed(3));
  }

  dispose() {
    this.root.remove();
  }
}
