import { el, setText, setStyle, damp, ease } from './util.js';
import { mountNeonLobby } from './neonLobby.js';

/**
 * Wraps the full NEON RECON 3D Lobby & all 16 attached pages inside the game UI lifecycle.
 */
export class DeployLobby {
  constructor(parent, ctx) {
    this.ctx = ctx;
    this.open = false;
    this._deploying = false;
    this.neon = mountNeonLobby({
      parent,
      ctx,
      onDeploy: (cfg) => this._handleDeploy(cfg),
    });
    this.neon.setActive(false);
  }

  async _handleDeploy({ mapId, modeId, weaponId, skinId, botCount }) {
    if (!this.open || this._deploying) return;
    this._deploying = true;
    try {
      const world = this.ctx.peek('world');
      if (world && mapId && world.mapId !== mapId) {
        await world.loadMap(mapId);
      }
      const modes = this.ctx.peek('modes');
      if (modes && modeId) modes.setMode?.(modeId);
      const ai = this.ctx.peek('ai');
      if (ai && botCount) ai.setBotCount?.(botCount);
      const wp = this.ctx.peek('weapons');
      if (wp) {
        if (weaponId) wp.setWeaponImmediate?.(weaponId);
        if (skinId) wp.setSkin?.(skinId);
      }
    } catch (err) {
      console.warn('[lobby] deploy prep error', err);
    }
    this._deploying = false;
    this._finishDeploy();
  }

  _finishDeploy() {
    this.open = false;
    this.neon.setActive(false);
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

  openPage(id) {
    return this.neon.openPage(id);
  }

  closePage() {
    return this.neon.closePage();
  }

  get stage() {
    return this.neon;
  }

  show() {
    if (this.open) return;
    this.open = true;
    this.neon.setActive(true);
    this.ctx.peek('render')?.setLobbyStage?.({ active: true, skipEngineRender: true });
    document.exitPointerLock?.();
    const t = this.ctx.time;
    if (t) t.scale = 0;
    this.ctx.peek('player')?.setControlEnabled?.(false);
    this.ctx.events?.emit?.('ui:lobby', { open: true });
  }

  deploy() {
    if (!this.open) return;
    const s = this.neon.getState?.() ?? {};
    const modeId = s.mode === 'ranked' ? 'domination' : s.mode === 'dropzone' ? 'br' : 'tdm';
    const botCount = s.mode === 'outbreak' ? 14 : (s.bots || 8);
    const WEAPON_MAP = { vx9: 'rifle', hal: 'sniper', wasp: 'smg', ogre: 'lmg', kr9: 'ak', moss: 'shotgun', fenn: 'suppressed', bulwark: 'pistol' };
    const SKIN_MAP = { std: 'default', ace: 'gold_ops', ember: 'crimson_carbon', frost: 'arctic_digital', regatta: 'emerald_viper', void: 'obsidian_chrome' };
    this._handleDeploy({
      mapId: s.map || 'market',
      modeId,
      weaponId: WEAPON_MAP[s.equip] || 'rifle',
      skinId: SKIN_MAP[s.skin] || 'default',
      botCount,
    });
  }

  sync() {}

  update() {}

  dispose() {
    this.ctx.peek('render')?.setLobbyStage?.(null);
    this.neon.dispose();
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
