import { MAPS } from '../world/maps.js';
import { ROSTER } from '../ai/roster.js';
import { GAME_MODES } from '../game/match.js';
import { choices, SKILL } from '../game/loadouts.js';
import { BUNDLES, KINDS, PASS } from '../game/catalog.js';
import { changeSetting, resetSettings } from '../core/settings.js';
import { gunGeometry } from '../avatar/body.js';
import { levelFor } from '../weapons/attachments.js';
import { LobbyStage, GunShots } from './stage.js';
import { TouchControls, goFullscreen } from './touch.js';
import { FRONT_CSS } from './frontCss.js';
import { TIPS } from './words.js';
import { PAGES, TABS, esc, img } from './pages.js';

/** Which view of the lobby stands behind each tab. */
const SHOT = { LOADOUTS: 'gun', OPERATORS: 'solo', STORE: 'shop', 'BATTLE PASS': 'shop', BARRACKS: 'wide', SETTINGS: 'wide' };
const royale = (id) => !!GAME_MODES[id]?.total;

/** The menus between matches, laid over the lobby stage. Pages are in pages.js. */
export class Frontend {
  constructor(parent, ctx, onPlay) {
    this.ctx = ctx;
    this.onPlay = onPlay;
    this.tab = 'PLAY';
    this.sub = null; // an open chooser inside a tab
    this.look = null; // an item being tried on: [kind, id]
    this.stage = new LobbyStage(ctx);
    this.shots = new GunShots(ctx, gunGeometry);
    this.style = document.createElement('style');
    this.style.textContent = FRONT_CSS;
    document.head.appendChild(this.style);
    // `nr-host`: the HUD's blanket margin/padding reset leaves this subtree alone
    this.root = document.createElement('div');
    this.root.className = 'fe nr-host';
    this.root.hidden = true;
    parent.appendChild(this.root);
    this._v = this.stage._v.clone();
    this._listen();
  }

  _listen() {
    const { root } = this;
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]');
      if (!b || b.disabled) return;
      const [a, ...v] = b.dataset.a.split('|');
      this.ctx.peek('audio')?.playUi?.('hitmarker', 0.35);
      this[`_${a}`]?.(...v);
    });
    root.addEventListener('change', (e) => this._field(e.target, true));
    root.addEventListener('input', (e) => this._field(e.target, false));
    root.addEventListener('submit', (e) => {
      e.preventDefault();
      this[`_${e.target.dataset.form}`]?.(Object.fromEntries(new FormData(e.target)));
    });
    // anywhere that is not a control turns the operator or the gun
    let last = null;
    root.addEventListener('pointerdown', (e) => {
      if (e.target !== root && e.target.tagName !== 'MAIN' && !e.target.classList.contains('turn')) return;
      last = [e.clientX, e.clientY];
      root.setPointerCapture(e.pointerId);
    });
    root.addEventListener('pointermove', (e) => {
      if (!last) return;
      this.stage.turn(e.clientX - last[0], e.clientY - last[1]);
      last = [e.clientX, e.clientY];
    });
    for (const n of ['pointerup', 'pointercancel']) root.addEventListener(n, () => { last = null; });
    this._key = (e) => {
      if (this.root.hidden || this.busy || e.code !== 'Escape') return;
      if (this.asking) this._no();
      else if (this.sub || this.look) this._back();
      else if (this.tab !== 'PLAY') this._tab('PLAY');
    };
    addEventListener('keydown', this._key);
  }

  get profile() { return this.ctx.get('modes').profile; }
  get net() { return this.ctx.peek('net'); }
  gunName(id) { return this.ctx.get('weapons').states.get(id)?.def.label ?? id.toUpperCase(); }
  /** The gun a gunsmith page is about. */
  get smithGun() { return this.sub?.startsWith('smith-') ? choices.current[this.sub.slice(6)] : null; }

  show(on) {
    this.root.hidden = !on;
    if (!on) { this.stage.show(false); return; }
    this.sub = this.look = null;
    this.busy = this.asking = false;
    if (!this._netOff && this.net) {
      this._netOff = this.net.onChange(() => {
        if (this.net.lastError) { this.toast(this.net.lastError); this.net.lastError = null; }
        if (this.tab === 'ONLINE' && !this.asking) this.render();
      });
    }
    this._dress();
    this._frame();
    this.stage.show(true);
    this.render();
  }

  /** Bring the figures, guns and finish in line with what is chosen or being tried on. */
  _dress() {
    const c = choices.current;
    const w = this.ctx.get('weapons');
    const p = this.profile;
    const [kind, id] = this.look ?? [];
    for (const g of [c.primary, c.secondary]) {
      const b = { ...c.builds[g] };
      for (const s of Object.keys(b)) if (!p.hasPart(g, s, b[s])) delete b[s];
      w.fit(g, b);
    }
    const gun = this.smithGun ?? c.primary;
    w.setSkin(kind === 'skin' ? id : p.finishOf(gun));
    this.stage.dress({ operator: ROSTER[choices.chara] ? choices.chara : 'rook', outfit: kind === 'fit' ? id : p.owns('fit', choices.outfit) ? choices.outfit : 'base', gun, squad: choices.squad });
  }

  /** Point the camera at whatever this page is about. */
  _frame() {
    const gun = this.smithGun ?? (this.look?.[0] === 'skin' ? choices.current.primary : null);
    const shot = this.smithGun ? 'smith' : gun ? 'item' : SHOT[this.tab] ?? 'line';
    if (this.stage.shot !== shot || this._shotTab !== this.tab) this.stage.setShot(shot, 'ready');
    this._shotTab = this.tab;
    if (gun) this.stage.showGun(gun);
  }

  _go() { this._dress(); this._frame(); this.render(); }

  update(dt) {
    this.stage.update(dt);
    if (this.tab !== 'PLAY' || this.sub) return;
    for (const n of this.root.querySelectorAll('.tag')) {
      const p = this.stage.label(+n.dataset.i, this.ctx.camera, this._v);
      n.style.left = `${(p.x * 0.5 + 0.5) * 100}%`;
      n.style.top = `${(0.5 - p.y * 0.5) * 100}%`;
    }
  }

  /* ---------------------------------------------------------- navigation -- */

  _tab(t) {
    this.tab = t;
    this.sub = this.look = null;
    this._go();
    if (t === 'ONLINE') this.net?.refreshRooms?.();
  }

  _sub(id) { this.sub = this.sub === id ? null : id; this.look = null; this._go(); }
  _back() {
    if (this.look) this.look = null;
    else this.sub = null;
    this._go();
  }

  _try(kind, id) { this.look = this.look?.[0] === kind && this.look[1] === id ? null : [kind, id]; this._go(); }

  /** One yes-or-no question over the page. */
  ask(title, text, yes, run) {
    this.asking = run;
    const d = document.createElement('div');
    d.className = 'ask';
    d.setAttribute('role', 'dialog');
    d.innerHTML = `<div><h2>${title}</h2><small>${text}</small><div class="row"><button class="btn" data-a="no">Cancel</button><button class="btn gold" data-a="yes">${yes}</button></div></div>`;
    this.root.appendChild(d);
    d.querySelector('.gold').focus();
  }

  _no() { this.asking = null; this.root.querySelector('.ask')?.remove(); }
  _yes() { const run = this.asking; this._no(); run?.(); }

  /* ---------------------------------------------------------------- play -- */

  _mode(id) { choices.mode = id; this.sub = null; choices.save(); this.render(); }
  _map(id) { choices.map = id; this.sub = null; choices.save(); this.render(); }
  _skill(id) { choices.skill = SKILL[id] ? id : 'regular'; choices.save(); this.render(); }
  _slot(i) { this.sub = `squad-${i}`; this.render(); }
  _mate(i, id) {
    const at = choices.squad.indexOf(id);
    if (at >= 0) choices.squad[at] = choices.squad[+i];
    choices.squad[+i] = id;
    choices.save();
    this._go();
  }

  _play() {
    if (this.busy) return;
    if (this.net?.room) this._follow(this.net.room);
    this.busy = true;
    if (TouchControls.wanted()) goFullscreen();
    const map = MAPS[royale(choices.mode) ? 'warzone' : choices.map] ?? MAPS.market;
    const d = document.createElement('div');
    d.className = 'load';
    d.style.backgroundImage = `url(${img('map', map.id)})`;
    d.innerHTML = `<h1>${map.name}</h1><h3>${GAME_MODES[choices.mode].name}</h3><div class="bar"><i></i></div><div class="row sp"><small>${TIPS[Math.floor(Math.random() * TIPS.length)]}</small><small class="step">Loading the map</small></div>`;
    this.root.appendChild(d);
    // let the screen paint before the load blocks
    requestAnimationFrame(() => setTimeout(() => this.onPlay(), 60));
  }

  tick(text) { const n = this.root.querySelector('.load .step'); if (n) n.textContent = text; }

  /* ------------------------------------------------------------ loadouts -- */

  _cls(i) { choices.cls = +i; this.sub = null; choices.save(); this._go(); }
  _set(slot, v, i) {
    const c = choices.current;
    if (slot === 'perk') {
      const at = c.perks.indexOf(v);
      if (at >= 0) c.perks[at] = c.perks[+i];
      c.perks[+i] = v;
    } else {
      if (slot === 'primary' && c.secondary === v) c.secondary = v === 'pistol' ? 'smg' : 'pistol';
      c[slot] = v;
    }
    this.sub = null;
    choices.save();
    this._go();
  }

  _part(slot, part) {
    const id = this.smithGun;
    if (!this.profile.hasPart(id, slot, part)) return this.toast(`Reach level ${levelFor(id, slot, part)} with the ${this.gunName(id)}`);
    const { builds } = choices.current;
    builds[id] = { ...builds[id], [slot]: part };
    choices.save();
    this._go();
  }

  _bench(slot) { this.benchSlot = slot; this.look = null; this._go(); }
  _strip() { delete choices.current.builds[this.smithGun]; choices.save(); this._go(); this.toast('Back to the issued parts'); }
  _rename() { this.renaming = !this.renaming; this.render(); this.root.querySelector('[name=clsname]')?.select(); }
  _reset() {
    this.ask('Reset this class?', 'Its guns, parts, perks and name go back to how they were issued.', 'Reset class', () => { choices.reset(choices.cls); this._go(); });
  }

  /** Put a finish on: the gun on the bench, or every gun. */
  _finish(id, all) {
    const gun = this.smithGun ?? choices.current.primary;
    if (!this.profile.owns('skin', id, gun)) { this.look = ['skin', id]; this._go(); return; }
    this.profile.setFinish(gun, id, !!all);
    this.look = null;
    this._go();
    if (all) this.toast(`${KINDS.skin[id].name} on every gun`);
  }

  /* ----------------------------------------------- operators and the store -- */

  _op(id) { choices.chara = id; choices.save(); this._go(); }
  _fit(id) {
    if (!this.profile.owns('fit', id)) { this.look = ['fit', id]; this._go(); return; }
    choices.outfit = id;
    this.look = null;
    choices.save();
    this._go();
  }

  _emote(id) { this.stage.emote(id); }

  _buy(kind, id) {
    const it = KINDS[kind][id];
    if (this.profile.data.cp < it.price) return this.toast(`You need ${it.price - this.profile.data.cp} more CP`);
    this.ask(`Buy ${it.name}?`, `${it.price} CP. You have ${this.profile.data.cp.toLocaleString('en-US')}.`, 'Buy', () => { const r = this.profile.buy(kind, id); this.toast(r.ok ? `${r.name} is yours` : r.reason); this._go(); });
  }

  _bundle(id) {
    const b = BUNDLES.find((x) => x.id === id);
    const price = this.profile.bundlePrice(b);
    if (!price) return this.toast('You already own everything in it');
    if (this.profile.data.cp < price) return this.toast(`You need ${price - this.profile.data.cp} more CP`);
    this.ask(`Buy ${b.name}?`, `${price} CP for everything in it you do not own yet. You have ${this.profile.data.cp.toLocaleString('en-US')}.`, 'Buy', () => { const r = this.profile.buyBundle(id); this.toast(r.ok ? `${r.name} is yours` : r.reason); this._go(); });
  }

  /** Use something that is already owned. */
  _use(kind, id) {
    if (kind === 'skin') return this._finish(id, 'all');
    if (kind === 'fit') { this._fit(id); return this.toast(`${ROSTER[choices.chara].name} is wearing ${KINDS.fit[id].name}`); }
    this._wear(kind, id);
  }

  _wear(kind, id) {
    if (!this.profile.owns(kind, id)) return this.toast(this.how(KINDS[kind][id]));
    this.profile.data[kind] = id;
    this.profile.save();
    this.render();
  }

  /** How a locked item is come by, in words. */
  how(it, gun = null) {
    if (it.from === 'shop') return `${it.price} CP in the store`;
    if (it.from === 'pass') return `Battle pass tier ${it.tier}`;
    if (it.from === 'gun') return `${it.kills} kills with the ${gun ? this.gunName(gun) : 'gun'}`;
    return 'Free';
  }

  _tier(t) {
    const got = this.profile.claimTiers(+t);
    if (got.length) this._paid(got);
    const p = PASS[+t - 1];
    this.look = p.kind ? [p.kind, p.id] : null;
    if (!got.length && !p.kind) this.toast(choices.claimed.includes(p.t) ? 'You already have this one' : `Reach tier ${p.t} for ${p.cp} CP`);
    this._go();
  }

  _tiers() { const got = this.profile.claimTiers(); if (got.length) this._paid(got); this._go(); }
  _paid(got) {
    const cp = got.reduce((n, p) => n + (p.cp ?? 0), 0);
    this.toast([cp && `+${cp} CP`, ...got.filter((p) => p.id).map((p) => KINDS[p.kind][p.id].name)].filter(Boolean).join(', '));
  }

  /* ---------------------------------------------------- goals and records -- */

  _claim(key) { const g = this.profile.claimGoal(key); if (g) this.toast(`+${g.cp} CP, +${g.xp} XP`); this.render(); }
  _claimall() {
    let cp = 0, xp = 0;
    for (let g = this.profile.ready(); g.length; g = this.profile.ready()) { const r = this.profile.claimGoal(g[0].key); cp += r.cp; xp += r.xp; }
    if (cp) this.toast(`+${cp} CP, +${xp} XP`);
    this.render();
  }

  async _copy() {
    const code = this.profile.exportCode();
    try { await navigator.clipboard.writeText(code); this.toast('Backup code copied'); } catch { this.root.querySelector('[name=code]').value = code; this.toast('Copy the code from the box'); }
  }

  _restore() {
    const code = this.root.querySelector('[name=code]').value;
    if (!code.trim()) return this.toast('Paste a backup code into the box first');
    this.ask('Load this backup?', 'It replaces the progress saved here.', 'Load backup', () => { this.toast(this.profile.importCode(code) ? 'Progress restored' : 'That code could not be read. Copy the whole of it and try again.'); this._go(); });
  }

  /* -------------------------------------------------------------- online -- */

  _join(id, locked) {
    const go = (pw) => { const r = this.net.rooms.find((x) => x.id === id); if (r) this._follow(r); this.net.joinRoom(id, pw); };
    if (!locked) return go('');
    this.ask('Room password', '<input name="roompw" type="password" aria-label="Room password" autocomplete="off">', 'Join', () => go(this._pw));
    this._pw = '';
    this.root.querySelector('[name=roompw]').focus();
  }

  /** Play then starts the room's map and mode. */
  _follow(r) { if (GAME_MODES[r.mode]) choices.mode = r.mode; if (MAPS[r.map] && r.map !== 'warzone') choices.map = r.map; choices.save(); }
  _leave() { this.net.leaveRoom(); this.render(); }
  _server(f) { this.toast(this.net.setAddress(f.addr) ? 'Looking for the server' : 'That is not an address. It looks like 192.168.1.20:8080'); }
  _rooms() { this.net.refreshRooms(); this.toast('Looking for rooms'); }
  _host(f) {
    const r = { name: (f.room || `${this.profile.data.callsign}'S ROOM`).slice(0, 30).toUpperCase(), region: 'LOCAL', map: f.map, mode: f.mode, maxPlayers: +f.size, password: f.pw, isPrivate: !!f.pw };
    this._follow(r);
    this.net.createRoom(r);
  }

  _say(f) { const n = this.root.querySelector('[name=say]'); n.value = ''; this.net.sendChat(f.say); }

  /* ------------------------------------------------------------ settings -- */

  _opt(key, v) { changeSetting(this.ctx, key, v === 'true' ? true : v === 'false' ? false : v); this.render(); }
  _defaults() { resetSettings(this.ctx); this.render(); this.toast('Settings are back to normal'); }

  _field(n, done) {
    const d = this.profile.data;
    if (n.type === 'range') {
      const out = n.parentNode.querySelector('em');
      if (out) out.textContent = n.dataset.unit === '%' ? `${n.value}%` : n.value;
      if (n.name === 'bots') { choices.bots = +n.value; if (done) choices.save(); } else changeSetting(this.ctx, n.name, +n.value);
      return;
    }
    if (n.name === 'roompw') this._pw = n.value;
    if (!done) return;
    const word = (len) => n.value.trim().toUpperCase().replace(/[^A-Z0-9 _.-]/g, '').slice(0, len);
    if (n.name === 'callsign') { if (word(16)) { d.callsign = word(16); this.profile.save(); } this.render(); }
    if (n.name === 'clan') { this.profile.setClan(n.value); this.render(); }
    if (n.name === 'clsname') { if (word(14)) { choices.current.name = word(14); choices.save(); } this.renaming = false; this.render(); }
  }

  toast(text) {
    this.root.querySelector('.toast')?.remove();
    const d = document.createElement('div');
    d.className = 'toast';
    d.setAttribute('role', 'status');
    d.textContent = text;
    this.root.appendChild(d);
    clearTimeout(this._tt);
    this._tt = setTimeout(() => d.remove(), 2600);
  }

  /* ---------------------------------------------------------------- draw -- */

  render() {
    if (this.root.hidden || this.busy) return;
    const p = this.profile, d = p.data, r = p.getRank();
    const dot = { CHALLENGES: p.ready().length > 0, 'BATTLE PASS': PASS.some((x) => x.t <= r.bpTier && !choices.claimed.includes(x.t)) };
    // what a redraw must not lose: scroll positions, and anything half typed
    const page = `${this.tab}/${this.sub}`;
    const rolls = page === this._page ? [...this.root.querySelectorAll('[data-roll]')].map((n) => [n.dataset.roll, n.scrollTop, n.scrollLeft]) : [];
    const typed = page === this._page ? [...this.root.querySelectorAll('main input:not([type=range]),main select,main textarea')].filter((n) => !n.dataset.live).map((n) => [n.name, n.value]) : [];
    const focus = document.activeElement?.closest?.('.fe') ? document.activeElement : null;
    const back = focus && page === this._page ? [focus.name && `[name="${focus.name}"]`, focus.dataset.a && `[data-a="${CSS.escape(focus.dataset.a)}"]`].find(Boolean) : null;
    const say = this.root.querySelector('.toast');
    this.root.innerHTML = `<header><div class="logo">CLAUDE OF <i>DUTY</i></div><nav>${TABS.map((t) => `<button data-a="tab|${t}" class="${t === this.tab ? 'on' : ''}"${t === this.tab ? ' aria-current="page"' : ''}>${t}${dot[t] ? '<sup class="dot"></sup>' : ''}</button>`).join('')}</nav>
      <div class="me"><button class="who" data-a="tab|BARRACKS">${KINDS.emblem[d.emblem]?.svg ?? KINDS.emblem.chevron.svg}<div><b>${d.clan.tag ? `[${esc(d.clan.tag)}] ` : ''}${esc(d.callsign)}</b><small>${r.cur.name[0]}${r.cur.name.slice(1).toLowerCase()}</small></div></button><span class="cp">${d.cp.toLocaleString('en-US')} CP</span>
      <button class="gear ${this.tab === 'SETTINGS' ? 'on' : ''}" data-a="tab|SETTINGS" aria-label="Settings"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg></button></div></header><main>${PAGES[this.tab](this)}</main>`;
    this._page = page;
    for (const [k, top, left] of rolls) { const n = this.root.querySelector(`[data-roll="${k}"]`); if (n) [n.scrollTop, n.scrollLeft] = [top, left]; }
    for (const [k, v] of typed) { const n = this.root.querySelector(`main [name="${k}"]`); if (n && !n.dataset.live) n.value = v; }
    if (back) this.root.querySelector(back)?.focus({ preventScroll: true });
    if (say) this.root.appendChild(say);
    for (const n of this.root.querySelectorAll('.chat')) n.scrollTop = n.scrollHeight;
    if (!rolls.length) this.root.querySelector('.strip .now')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }

  dispose() {
    removeEventListener('keydown', this._key);
    this._netOff?.();
    this.stage.dispose();
    this.root.remove();
    this.style.remove();
  }
}
