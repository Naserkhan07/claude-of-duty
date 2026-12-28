import { RARITY } from '../game/loot.js';
import { PERKS } from '../game/loadouts.js';
import { icon } from './icons.js';

const px = (n) => `calc(${n}px * var(--k))`;
const CSS = `
.ow-mh{position:absolute;inset:0;--plate:rgba(10,14,17,.6);--gold:#ffc23a}
.ow-mh [hidden]{display:none!important}
.ow-royale .ow-match{display:none}
.ow-mh .left{position:absolute;left:var(--pad);top:calc(var(--pad) + ${px(202)});width:${px(178)}}
.ow-mh.ow-mh .job{background:var(--plate);padding:${px(7)} ${px(9)};margin-bottom:${px(4)};font-size:${px(10.5)};letter-spacing:.08em;position:relative}
.ow-mh.ow-mh .gas{background:rgba(0,0,0,.62);margin-bottom:${px(6)};font-size:${px(12)};color:#fff;line-height:1.2}
.ow-mh.ow-mh .gas h4{font:700 ${px(13.5)}/1 var(--fd);letter-spacing:.03em;text-align:center;padding:${px(5)};background:rgba(255,255,255,.1)}
.ow-mh.ow-mh .gas .mhr{padding:${px(6)} ${px(8)} 0;align-items:center}
.ow-mh.ow-mh .gas .mhr span{display:flex;align-items:center;gap:${px(5)}}
.ow-mh .gas svg{width:${px(12)};height:${px(12)};flex:none}.ow-mh .gas .mhr svg{color:#ff4a38}
.ow-mh.ow-mh .gas i{height:${px(4)};margin:${px(6)} ${px(8)} ${px(7)};background:#fff}
.ow-mh.ow-mh .gas p{display:flex;justify-content:space-between;align-items:center;padding:${px(5)} ${px(8)};background:rgba(32,52,96,.8)}
.ow-mh .gas p span{display:flex;align-items:center;gap:${px(5)}}
.ow-mh .mhr{display:flex;justify-content:space-between;align-items:baseline;gap:${px(8)}}
.ow-mh .mhr b{font:700 ${px(15)}/1 var(--fd);letter-spacing:.03em}
.ow-mh .gas i,.ow-mh .job i{display:block;height:${px(3)};margin-top:${px(6)};background:#e9f0f3;transform-origin:left}
.ow-mh .gas.hot .mhr b{color:#ff5a48}.ow-mh.ow-mh .gas.hot i{background:#ff4a38}
.ow-mh .job{border-left:${px(3)} solid var(--gold)}
.ow-mh .job em{display:block;font-style:normal;font:700 ${px(14)}/1.2 var(--fd);color:var(--gold);letter-spacing:.08em}
.ow-mh .job small{display:block;font-size:${px(9.5)};color:var(--ink-2);margin-top:${px(3)}}
.ow-mh .job i{background:var(--gold)}
.ow-mh .squad{position:absolute;left:var(--pad);bottom:calc(var(--pad) + ${px(26)});width:${px(196)};display:flex;flex-direction:column;gap:${px(7)}}
.ow-mh .man{display:grid;grid-template-columns:${px(18)} 1fr auto;column-gap:${px(7)};align-items:center;font-size:${px(11.5)};letter-spacing:.06em;text-shadow:var(--sh)}
.ow-mh .man u{text-decoration:none;font:700 ${px(11)}/${px(17)} var(--fd);text-align:center;color:#0b0f12;height:${px(17)};text-shadow:none}
.ow-mh .man s{text-decoration:none;font-size:${px(9)};color:var(--ink-2)}
.ow-mh .man div{grid-column:2/4;height:${px(4)};margin-top:${px(3)};background:rgba(5,9,12,.65);position:relative}
.ow-mh .man div+div{height:${px(3)};margin-top:${px(2)}}
.ow-mh .man i{position:absolute;inset:0;transform-origin:left;background:#eef4f6}
.ow-mh .man div+div i{background:#4fb4ee}
.ow-mh .man.out{opacity:.45}.ow-mh .man.out s{color:var(--red)}
.ow-mh .cash{position:absolute;left:var(--pad);bottom:calc(var(--pad) - ${px(2)});font:700 ${px(17)}/1 var(--fd);color:#8fe08a;text-shadow:var(--sh-o1);letter-spacing:.03em}
.ow-mh .inv{position:absolute;right:var(--pad);bottom:calc(var(--pad) + ${px(96)});display:flex;flex-direction:column;gap:${px(5)};align-items:flex-end}
.ow-mh .inv>div{display:flex;gap:${px(13)};align-items:flex-end}
.ow-mh.ow-mh .mhs{background:rgba(0,0,0,.6);border-right:${px(3)} solid #b9c0c6;padding:${px(5)} ${px(9)};font-size:${px(12)};color:#fff;opacity:.7}
.ow-mh.ow-mh .mhs.on{opacity:1}
.ow-mh.ow-mh .mhs em{font-style:normal;color:#ffc23a;margin-right:${px(6)}}
.ow-mh.ow-mh .slot{position:relative;width:${px(38)};height:${px(38)};background:rgba(0,0,0,.6);display:grid;place-items:center;color:#d5dbde}
.ow-mh .slot svg{width:${px(23)};height:${px(23)}}
.ow-mh.ow-mh .slot em{position:absolute;left:${px(-4)};bottom:${px(-4)};font:700 ${px(11)}/${px(13)} var(--fd);width:${px(14)};text-align:center;color:#ffd36a;border:1px solid #e9b23c;background:#0a0a0a}
.ow-mh.ow-mh .slot b{position:absolute;right:${px(-4)};bottom:${px(-4)};font:700 ${px(15)}/1 var(--fd);color:#fff;text-shadow:var(--sh-o1)}
.ow-mh .slot.no{color:#7d868b}.ow-mh.ow-mh .slot.no b{color:#ff5a48}
.ow-mh.ow-mh .outside{position:absolute;left:50%;top:calc(var(--pad) + ${px(46)});transform:translateX(-50%);width:${px(330)};display:flex;align-items:center;gap:${px(9)};padding:${px(6)} ${px(12)};background:rgba(20,8,8,.78);border-bottom:${px(3)} solid #ff3d2e;color:#ff5a48;font:700 ${px(17)}/1.2 var(--fd)}
.ow-mh .outside svg{width:${px(19)};height:${px(19)};flex:none}.ow-mh .outside span{margin-left:auto;font:400 ${px(12.5)}/1 var(--ff);color:#fff}
.ow-mh .menu{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:rgba(10,14,17,.92);padding:${px(18)} ${px(22)};min-width:${px(360)}}
.ow-mh .menu b{display:flex;justify-content:space-between;font:700 ${px(20)}/1 var(--fd);letter-spacing:.08em;margin-bottom:${px(12)}}
.ow-mh .menu b span{color:#8fe08a}
.ow-mh .menu div{display:flex;justify-content:space-between;gap:${px(24)};padding:${px(8)} 0;font-size:${px(13)};border-top:1px solid var(--hair-2)}
.ow-mh .menu div i{font-style:normal;color:var(--gold);display:inline-block;width:${px(20)}}
.ow-mh .menu .no{opacity:.4}
.ow-mh .alt{position:absolute;right:${px(64)};top:26%;height:48%;width:${px(70)};border-right:${px(2)} solid rgba(255,255,255,.65);background:repeating-linear-gradient(to bottom,rgba(255,255,255,.75) 0 1px,transparent 1px 10%) right/${px(12)} 100% no-repeat,repeating-linear-gradient(to bottom,rgba(255,255,255,.4) 0 1px,transparent 1px 2%) right/${px(6)} 100% no-repeat}
.ow-mh .alt span{position:absolute;right:${px(18)};transform:translateY(-50%);background:var(--plate);padding:${px(5)} ${px(9)};white-space:nowrap;font:700 ${px(20)}/1 var(--fd)}
.ow-mh .alt span::after{content:'';position:absolute;right:${px(-9)};top:50%;margin-top:${px(-6)};border:${px(6)} solid transparent;border-left:${px(8)} solid #fff;border-right:0}
.ow-mh .alt small{position:absolute;right:0;font-size:${px(10)};color:var(--ink-2);text-shadow:var(--sh-o1);white-space:nowrap}
.ow-mh .tint{position:absolute;inset:0;background:radial-gradient(ellipse 75% 70%,rgba(120,20,24,.2),rgba(130,12,14,.42) 70%,rgba(110,4,6,.7));opacity:0;transition:opacity .35s}
.ow-mh .end{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:linear-gradient(rgba(6,10,13,.55),rgba(6,10,13,.2) 35%,rgba(6,10,13,.88));pointer-events:auto;text-align:center;animation:ow-end .5s ease-out}
@keyframes ow-end{from{opacity:0}}
.ow-mh .end h1{font:700 ${px(92)}/1 var(--fd);letter-spacing:.05em;color:#f4f8fa;text-shadow:0 ${px(4)} ${px(30)} rgba(0,0,0,.6)}
.ow-mh .end.lost h1{color:#ff5a48}
.ow-mh .end p{margin:${px(8)} 0 ${px(26)};letter-spacing:.2em;font-size:${px(15)};color:var(--ink)}
.ow-mh .sides{display:flex;align-items:center;gap:${px(34)};margin-bottom:${px(24)}}
.ow-mh .sides div{display:flex;align-items:center;gap:${px(16)}}
.ow-mh .sides div:last-child{flex-direction:row-reverse}
.ow-mh .sides svg{width:${px(96)};height:${px(96)};filter:drop-shadow(0 ${px(3)} ${px(8)} rgba(0,0,0,.6))}
.ow-mh .sides b{font:700 ${px(62)}/1 var(--fd)}
.ow-mh .sides div:first-child b{color:var(--friend)}.ow-mh .sides div:last-child b{color:var(--enemy)}
.ow-mh .sides small{display:block;font-size:${px(10)};letter-spacing:.2em;color:var(--ink-2)}
.ow-mh .sides hr{border:0;width:1px;height:${px(80)};background:rgba(255,255,255,.3)}
.ow-mh .stats{display:flex;gap:${px(3)};margin-bottom:${px(26)}}
.ow-mh .stats span{background:var(--plate);padding:${px(11)} ${px(22)};font-size:${px(10)};letter-spacing:.16em;color:var(--ink-2)}
.ow-mh .stats b{display:block;font:700 ${px(26)}/1.1 var(--fd);color:var(--ink);letter-spacing:.02em}
.ow-mh .end .earn{width:${px(520)};margin:0 0 ${px(22)}}.ow-mh .end .earn p{margin:0 0 ${px(8)};letter-spacing:.02em;font-size:${px(16)}}.ow-mh .end .earn b{font:700 ${px(26)}/1 var(--fd);color:var(--gold);margin-left:${px(10)}}
.ow-mh .end .rk{display:flex;align-items:center;gap:${px(10)};font-size:${px(13)};margin-bottom:${px(8)}}.ow-mh .end .rk i{flex:1;height:${px(6)};background:rgba(255,255,255,.2)}.ow-mh .end .rk u{display:block;height:100%;background:var(--gold)}
.ow-mh .end .earn small{display:block;font-size:${px(15)};line-height:1.5}
.ow-mh .end button{font:700 ${px(17)}/1 var(--fd);letter-spacing:.1em;padding:${px(14)} ${px(34)};margin:0 ${px(4)};border:0;cursor:pointer;background:#f1f5f6;color:#0c1013}
.ow-mh .end button:hover,.ow-mh .end button:focus-visible{background:var(--gold)}
.ow-mh .end button.alt2{background:rgba(255,255,255,.14);color:#fff}
.ow-mh .end button.alt2:hover{background:rgba(255,255,255,.28)}
.ow-mh .pk{display:flex;gap:${px(5)};padding-bottom:${px(4)}}.ow-mh .pk svg{width:${px(17)};height:${px(17)};fill:none;stroke:#d3b0ff;stroke-width:2;filter:drop-shadow(0 1px 1px #000)}
.ow-emotes{position:absolute;left:50%;bottom:22%;transform:translateX(-50%);display:grid;grid-template-columns:repeat(4,1fr);gap:6px;font-family:var(--fm,monospace);font-size:12px;color:#eef3f6;z-index:21}
.ow-emotes[hidden]{display:none}
.ow-emotes b{grid-column:1/-1;text-align:center;letter-spacing:.3em;color:#ffb02e}
.ow-emotes span{background:rgba(8,12,16,.78);padding:9px 12px;border-bottom:2px solid #ffb02e}
.ow-emotes i{font-style:normal;color:#ffb02e;margin-right:7px}`;

/** The two sides' own badges: a watchtower on a shield, and a breaking wave. */
export const EMBLEMS = {
  us: { name: 'NORTHGATE', svg: '<svg viewBox="0 0 64 64"><path d="M32 3 57 12v20c0 15-11 24-25 29C18 56 7 47 7 32V12z" fill="#16395c" stroke="#8fc8ff" stroke-width="2.5"/><path d="M22 46h20l-3-19h-14zM20 27h24v-7h-4v3h-4v-3h-8v3h-4v-3h-4z" fill="#dff0ff"/><path d="M29 46v-8h6v8z" fill="#16395c"/><path d="M32 8v7M13 34h6M45 34h6" stroke="#8fc8ff" stroke-width="2"/></svg>' },
  them: { name: 'RED TIDE', svg: '<svg viewBox="0 0 64 64"><path d="M32 3 61 32 32 61 3 32z" fill="#4c120c" stroke="#ff7a63" stroke-width="2.5"/><path d="M13 38c9 1 9-15 21-15 9 0 13 7 11 13-2 5-9 5-9 0 0-3 3-4 5-3-1-4-9-3-10 3-1 7 8 9 15 5-7 9-25 10-33-3z" fill="#ffd9d0"/><path d="M22 47h20" stroke="#ff7a63" stroke-width="2.5"/></svg>' },
};
const NUMBERS = ['#ffd84a', '#ff9a3d', '#58c7ff', '#7ee36b'];

const set = (node, text) => {
  if (node._t !== text) {
    node._t = text;
    node.textContent = text;
  }
};
const scale = (node, k) => {
  const v = `scaleX(${Math.max(0, Math.min(1, k)).toFixed(2)})`;
  if (node._s !== v) node.style.transform = node._s = v;
};
const mmss = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

/** Match furniture the base HUD has no widget for. Plain DOM, written only on change. */
export class MatchHud {
  constructor(ctx) {
    this.ctx = ctx;
    if (!document.getElementById('ow-mh-css')) {
      const st = document.createElement('style');
      st.id = 'ow-mh-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    const ui = ctx.peek('ui');
    this.host = ui?.root ?? document.body;
    const r = (this.root = document.createElement('div'));
    r.className = 'ow-mh';
    r.innerHTML = `<div class="tint"></div><div class="outside" hidden>${icon('warn')}Outside the zone<span></span></div>
      <div class="left"><div class="gas" hidden><h4>Danger zone</h4><div class="mhr"><span>${icon('warn')}<em style="font-style:normal"></em></span><b></b></div><i></i><p><span>${icon('person')}<em style="font-style:normal"></em></span><span></span></p><p style="padding-top:0"><span></span></p></div><div class="job" hidden><div class="mhr"><em></em><b></b></div><small></small><i></i></div></div>
      <div class="squad" hidden></div><div class="cash" hidden></div><div class="inv" hidden></div><div class="alt" hidden><span></span><small style="top:-1.6em"></small><small style="bottom:-1.6em">GROUND</small></div>
      <div class="menu" hidden></div><div class="end" hidden></div>`;
    // under the pause menu and the lobby, over the ordinary HUD
    this.host.insertBefore(r, ui?.commsBox?.parentNode?.nextSibling ?? null);
    const q = (s) => r.querySelector(s);
    this.tint = q('.tint');
    this.outside = q('.outside');
    this.gas = q('.gas');
    this.gasUi = { text: q('.gas .mhr em'), time: q('.gas .mhr b'), bar: q('.gas i'), alive: q('.gas p em'), kills: q('.gas p').lastChild, squads: q('.gas p + p span') };
    this.job = q('.job');
    this.men = q('.squad');
    this.cash = q('.cash');
    this.inv = q('.inv');
    this.alt = q('.alt');
    this.menu = q('.menu');
    this.endBox = q('.end');
  }

  royale({ alive, total, kills, cash, squads }) {
    if (this.cash.hidden) {
      this.cash.hidden = false;
      this.host.classList.add('ow-royale');
    }
    set(this.gasUi.alive, `Alive ${alive} / ${total}`);
    set(this.gasUi.kills, `Kills ${kills}`);
    set(this.gasUi.squads, `Squads ${squads}`);
    set(this.cash, `$${cash.toLocaleString('en-US')}`);
  }

  /** `outside`: metres to safety, 0 inside. */
  zone(z, outside) {
    this.gas.hidden = false;
    this.gas.classList.toggle('hot', z.closing);
    const g = this.gasUi;
    set(g.text, z.done ? 'No safe zone left' : z.closing ? 'Zone is closing' : 'Zone closes in');
    set(g.time, z.done ? '' : mmss(z.t));
    const p = z.phases[Math.min(z.phase, z.phases.length - 1)];
    scale(g.bar, z.t / p[z.closing ? 1 : 0]);
    this.tint.style.opacity = outside ? 1 : 0;
    if (this.outside.hidden === outside > 0) this.outside.hidden = !(outside > 0);
    if (outside > 0) set(this.outside.lastChild, `Distance: ${Math.ceil(outside)} m`);
  }

  /** The contract in hand: name, clock, goal and progress. */
  contract(c) {
    this.job.hidden = !c;
    if (!c) return;
    const [row, goal, bar] = this.job.children;
    set(row.children[0], c.name);
    set(row.children[1], mmss(c.t));
    set(goal, `${c.goal}${c.count ? ` · ${c.count}` : ''}`);
    scale(bar, c.k);
  }

  squad(men) {
    if (!this.rows) {
      this.men.hidden = false;
      this.men.innerHTML = men.map((m, i) => `<div class="man"><u style="background:${NUMBERS[i + 1]}">${i + 2}</u><span>${m.name.toUpperCase()}</span><s></s><div><i></i></div><div><i></i></div></div>`).join('');
      this.rows = [...this.men.children].map((n) => ({ n, s: n.querySelector('s'), b: n.querySelectorAll('i') }));
    }
    men.forEach((m, i) => {
      const r = this.rows[i];
      r.n.classList.toggle('out', m.dead);
      set(r.s, m.dead ? 'DOWN' : m.agent && m.d > 12 ? `${Math.round(m.d)}M` : '');
      scale(r.b[0], m.hp / 100);
      scale(r.b[1], m.armour / 50);
    });
  }

  /** Ruler on the right while in the air. `drop` null hides it. */
  altitude(drop) {
    const on = !!drop;
    if (this.alt.hidden === on) this.alt.hidden = !on;
    if (!on) return;
    const h = Math.max(0, drop.height);
    this.top = Math.max(this.top ?? 0, h, 60);
    const [mark, cap] = this.alt.children;
    set(mark, `${Math.round(h)} M`);
    mark.style.top = `${(100 * (1 - h / this.top)).toFixed(1)}%`;
    set(cap, `${Math.round((drop.stage === 'plane' ? 36 : drop.vel.length()) * 3.6)} KM/H`);
  }

  inventory(inv, active, name, perks = []) {
    this.inv.hidden = false;
    const key = JSON.stringify([inv.slots, inv.plates, inv.uav, inv.kits, inv.boosts, perks, active]);
    if (key === this._inv) return;
    this._inv = key;
    const slot = (pic, digit, n) => `<div class="slot${n ? '' : ' no'}" data-key="Digit${digit}">${icon(pic)}<em>${digit}</em><b>x${n}</b></div>`;
    const guns = inv.slots.map((s, i) => `<div class="mhs${s && s.id === active ? ' on' : ''}" style="border-color:${s ? RARITY[s.rarity].css : '#4b545a'}"><em>${i + 1}</em>${s ? name(s.id) : 'Empty'}</div>`).join('');
    const pk = perks.length ? `<div class="pk">${perks.map((p) => `<svg viewBox="0 0 24 24"><path d="${PERKS[p].icon}"/></svg>`).join('')}</div>` : '';
    this.inv.innerHTML = `<div>${pk}${slot('armor', 4, inv.plates)}${inv.uav ? slot('uav', 5, inv.uav) : ''}${slot('medkit', 6, inv.kits)}${slot('drink', 7, inv.boosts)}</div><div>${guns}</div>`;
  }

  shop(rows, cash) {
    this.menu.hidden = !rows;
    if (!rows) return;
    const html = `<b>BUY STATION<span>$${cash.toLocaleString('en-US')}</span></b>${rows.map((r, i) => `<div data-key="Digit${i + 1}" class="${r.price > cash ? 'no' : ''}"><span><i>${i + 1}</i>${r.name}</span><span>$${r.price}</span></div>`).join('')}<div class="no" data-key="KeyF"><span><i>F</i>CLOSE</span></div>`;
    if (html !== this._shop) this.menu.innerHTML = this._shop = html;
  }

  /** `score` [us, them] puts the two sides' badges up with it. */
  results({ win, title, sub, stats, score, earned, gunName, again, lobby }) {
    const e = this.endBox;
    e.hidden = false;
    e.classList.toggle('lost', !win && title !== 'DRAW');
    for (const n of [this.outside, this.gas, this.job, this.men, this.cash, this.inv, this.alt]) n.style.display = 'none';
    const side = (k, n) => `<div>${EMBLEMS[k].svg}<span><b>${n}</b><small>${EMBLEMS[k].name}</small></span></div>`;
    const n = earned;
    const news = n ? [n.up && `Promoted to ${n.up.toLowerCase()}`, ...n.guns.map(([id, l]) => `${gunName(id)} reached level ${l}`), n.tiers > 0 && `${n.tiers} battle pass ${n.tiers > 1 ? 'tiers' : 'tier'} reached`, ...n.goals.map((g) => `Challenge done: ${g.toLowerCase()}`)].filter(Boolean).slice(0, 5) : [];
    const got = n ? `<div class="earn"><p><b>+${n.xp.toLocaleString('en-US')}</b> XP <b>+${n.cp.toLocaleString('en-US')}</b> CP</p><div class="rk"><span>${n.rank.cur.name}</span><i><u style="width:${(n.rank.pct * 100).toFixed(0)}%"></u></i><span>${n.rank.next?.name ?? ''}</span></div>${news.map((t) => `<small>${t}</small>`).join('')}</div>` : '';
    e.innerHTML = `<h1>${title}</h1><p>${sub}</p>${score ? `<div class="sides">${side('us', score[0])}<hr>${side('them', score[1])}</div>` : ''}<div class="stats">${stats.map(([k, v]) => `<span><b>${v}</b>${k}</span>`).join('')}</div>${got}<div><button>PLAY AGAIN</button><button class="alt2">LOBBY</button></div>`;
    const [a, b] = e.querySelectorAll('button');
    a.onclick = again;
    b.onclick = lobby;
  }

  dispose() {
    this.host.classList.remove('ow-royale');
    this.root.remove();
  }
}
