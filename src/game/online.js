import { LADDER, Match } from './match.js';
import { MODE_TEXT } from '../ui/words.js';

/** A round against real people. The server decides everything; this shows it. */
export class OnlineMatch extends Match {
  constructor(modes, def, net) {
    super(modes, def);
    this.net = net;
    this.rung = 0;
    this.modes.equip(def.id !== 'gungame');
    this.player.armour = 0;
    if (def.id === 'gungame') this.weapons.setLoadout([LADDER[0]]);
    const on = (t, fn) => this.ctx.events.on(t, fn);
    this._offs = [
      on('net:match', (m) => this._score(m)),
      on('net:died', (m) => this._died(m)),
      on('net:wait', (m) => { this._retry = m.wait + 0.5; this.ui.banner.show('ROUND OVER', `THE NEXT ONE STARTS IN ${m.wait} S`, 2.5); }),
      on('net:lost', () => this.finish(false, 'CONNECTION LOST', 'THE SERVER STOPPED ANSWERING')),
    ];
    this.board = document.createElement('div');
    this.board.className = 'ow-board';
    this.ui.root.appendChild(this.board);
    net.startFighting([...(modes.perks ?? [])]);
  }

  get brief() { return MODE_TEXT[this.def?.id]?.toUpperCase(); }

  _me(m) { return m.players.find((p) => p.id === this.net.clientId); }

  _score(m) {
    const me = this._me(m);
    if (me) { this.kills = me.k; this.deaths = me.d; this._team = me.team; }
    const teams = this.def.teams;
    const others = m.players.filter((p) => p !== me);
    const us = teams ? m.score[this._team ?? 0] : me?.rung ?? 0;
    const them = teams ? m.score[1 - (this._team ?? 0)] : Math.max(0, ...others.map((p) => p.rung));
    this.ui.setMatch({ scoreUs: us, scoreThem: them, timeLeft: m.left });
    const rows = [...m.players].sort((a, b) => b.k - a.k).slice(0, 10).map((p) => {
      const row = document.createElement('p');
      row.className = p === me ? 'me' : teams && p.team === this._team ? 'us' : '';
      for (const t of [p.name, `${p.k} / ${p.d}`]) row.appendChild(document.createElement('span')).textContent = t; // names are text, never markup
      return row;
    });
    if (m.phase === 'wait') { const w = document.createElement('p'); w.textContent = 'Waiting for another player'; rows.push(w); }
    this.board.replaceChildren(...rows);
    if (m.phase === 'live' && this._phase === 'wait') this.ui.banner.show('FIGHT', this.brief, 2);
    this._phase = m.phase;
    if (m.phase === 'end' && me) this.finish(us > them, us > them ? 'VICTORY' : us === them ? 'DRAW' : 'DEFEAT', m.left <= 0 ? 'TIME LIMIT REACHED' : 'SCORE LIMIT REACHED', [], [us, them]);
  }

  _died(m) {
    if (this.def.id !== 'gungame' || m.by !== this.net.clientId || m.rung <= this.rung || m.rung >= LADDER.length) return;
    this.rung = m.rung;
    this.weapons.setLoadout([LADDER[this.rung]]);
    this.weapons.stock(LADDER[this.rung], { reserve: 999 });
    this.ui.banner.show(`WEAPON ${this.rung + 1} OF ${LADDER.length}`, this.weapons.states.get(LADDER[this.rung]).def.label ?? '', 1.4);
  }

  update(dt) {
    if (this.ended || !(this._retry > 0)) return;
    this._retry -= dt;
    if (this._retry <= 0) this.net.startFighting([...(this.modes.perks ?? [])]);
  }

  finish(...a) {
    this.net.stopFighting();
    super.finish(...a);
  }

  dispose() {
    for (const off of this._offs) off();
    this.net.stopFighting();
    this.board.remove();
    super.dispose();
  }
}
