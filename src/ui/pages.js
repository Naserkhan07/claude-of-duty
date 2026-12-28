/** One function per page of the menus; each gets the Frontend and returns its markup. */
import { MAPS, MAP_ORDER } from '../world/maps.js';
import { ROSTER } from '../ai/roster.js';
import { EMOTES } from '../avatar/poses.js';
import { GAME_MODES } from '../game/match.js';
import { choices, GUNS, LETHALS, PERKS, SKILL, TACTICALS } from '../game/loadouts.js';
import { BUNDLES, CARDS, EMBLEMS, FINISHES, FITS_WORN, KINDS, KIND_NAME, PASS, TIERS, TIER_XP } from '../game/catalog.js';
import { nextDay, nextWeek } from '../game/challenges.js';
import { RANKS } from '../game/profile.js';
import { ATTACH, FITS, SLOTS, cleanBuild, gauges, issued, levelFor, statsWith } from '../weapons/attachments.js';
import { WEAPON_DEFS } from '../weapons/defs.js';
import { WEAPON_SKINS } from '../weapons/materials.js';
import { settings } from '../core/settings.js';
import { ONLINE_MODES } from '../net/client.js';
import { BIOS, KEYS, MAP_TEXT, MODE_TEXT } from './words.js';

export const TABS = ['PLAY', 'LOADOUTS', 'OPERATORS', 'STORE', 'BATTLE PASS', 'CHALLENGES', 'BARRACKS', 'ONLINE'];
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** Pictures taken in the game by tools/bake-ui.mjs. */
export const img = (set, id) => `ui/${set}/${id}.webp`;
const bg = (set, id) => `style="background-image:url(${img(set, id)})"`;
const num = (v) => Number(v).toLocaleString('en-US');
const cap = (s) => s[0].toUpperCase() + s.slice(1).toLowerCase();
const royale = (id) => !!GAME_MODES[id]?.total;

const icon = (d, c = 'ic') => `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const I = {
  strike: 'M3 16l9-9 4 4-9 9H3zM14 5l5 5M17 2l5 5-3 3-5-5z', frag: 'M9 7h6v3H9zM12 7V4h5M12 10a5 5 0 100 10 5 5 0 000-10z', impact: 'M9 8h6l1 12H8zM10 8V4h4v4M3 12h2M19 12h2M4 6l2 1M20 6l-2 1', charge: 'M4 8h16v11H4zM8 8V5h8v3M4 13h16M10 13v3h4v-3',
  stim: 'M5 19l3-3M7 13l4 4 7-7-4-4zM15 5l4 4M10 11l2 2', sensor: 'M12 12h.01M8.500 15.500a5 5 0 010-7M15.500 8.500a5 5 0 010 7M5.600 18.400a9 9 0 010-12.800M18.400 5.600a9 9 0 010 12.800', plate: 'M7 4h10l2 5-2 11H7L5 9zM9 9h6',
};
const LOCK = icon('M6 11h12v9H6zM8 11V8a4 4 0 018 0v3', 'lk');
const bar = (k) => `<div class="bar"><i style="width:${(100 * Math.min(1, Math.max(0, k))).toFixed(1)}%"></i></div>`;
const btn = (a, text, cls = '') => `<button class="btn ${cls}" data-a="${a}">${text}</button>`;
const left = (ms) => { const h = Math.floor(ms / 36e5); return h >= 48 ? `${Math.floor(h / 24)} days left` : h >= 1 ? `${h} h left` : `${Math.max(1, Math.floor(ms / 6e4))} min left`; };
const swatch = (id) => { const c = WEAPON_SKINS[id].gun?.colours ?? ['#4d525a', '#2c3036']; return c.length > 1 ? `linear-gradient(115deg,${c.map((x, i) => `${x} ${(i * 100) / c.length}% ${((i + 1) * 100) / c.length}%`).join(',')})` : `linear-gradient(115deg,${c[0]},color-mix(in srgb,${c[0]} 55%,#000))`; };

/** The picture for any item a player can own. */
function art(kind, id) {
  if (kind === 'emblem') return `<div class="art">${EMBLEMS[id].svg}</div>`;
  if (kind === 'skin') return `<div class="art" ${bg('skin', id)}></div>`;
  return `<div class="art ${kind === 'fit' ? 'fitart' : ''}" ${bg(kind, id)}></div>`;
}

const goal = (g) => `<div class="goal ${g.done ? 'done' : ''}"><p><span>${g.text}</span><span>${g.done ? 'Done' : `${num(g.have)}/${num(g.goal)}`}</span></p>${bar(g.have / g.goal)}${!g.done && g.have >= g.goal ? `<button class="btn gold" data-a="claim|${g.key}">Claim ${g.cp} CP</button>` : `<small>${g.cp} CP, ${num(g.xp)} XP</small>`}</div>`;

/* ----------------------------------------------------------------- play -- */

function play(f) {
  const m = GAME_MODES[choices.mode] ?? GAME_MODES.br;
  const big = royale(m.id);
  const map = big ? MAPS.warzone : MAPS[choices.map] ?? MAPS.market;
  if (f.sub === 'modes') {
    return `<div class="head">${btn('back', 'Back')}<h2>Choose a mode</h2></div><div class="cards" data-roll="modes">${Object.values(GAME_MODES).map((g) => `<button class="pic ${g.id === m.id ? 'on' : ''}" ${bg('mode', g.id)} data-a="mode|${g.id}"><b>${g.name}</b><small>${MODE_TEXT[g.id]}</small></button>`).join('')}</div>`;
  }
  if (f.sub === 'maps') {
    return `<div class="head">${btn('back', 'Back')}<h2>Choose a map</h2></div><div class="cards tall" style="grid-template-columns:repeat(2,1fr)" data-roll="maps">${MAP_ORDER.filter((k) => k !== 'warzone').map((k) => `<button class="pic ${k === map.id ? 'on' : ''}" ${bg('map', k)} data-a="map|${k}"><b>${MAPS[k].name}</b><small>${MAP_TEXT[k]}</small></button>`).join('')}</div>`;
  }
  if (f.sub?.startsWith('squad-')) {
    const i = +f.sub.slice(6);
    return `<div class="head">${btn('back', 'Done')}<h2>Your squad</h2></div><div class="seg" style="position:absolute;top:calc(62*var(--n));left:0;width:calc(640*var(--n))">${choices.squad.map((id, k) => `<button class="${k === i ? 'on' : ''}" data-a="slot|${k}">${ROSTER[id].name}</button>`).join('')}</div>
      <div class="ops" style="top:calc(120*var(--n))" data-roll="mates">${Object.entries(ROSTER).map(([id, r]) => `<button class="op ${choices.squad[i] === id ? 'on' : ''}" ${bg('op', id)} data-a="mate|${i}|${id}"><span>${r.name}</span></button>`).join('')}</div>`;
  }
  const c = choices.current;
  const name = ROSTER[choices.chara]?.name ?? 'ROOK';
  return `<div class="col"><button class="pic mode" ${bg('mode', m.id)} data-a="sub|modes"><b>${m.name}</b><small>${MODE_TEXT[m.id]}</small></button>
    <div class="row">${btn('sub|modes', 'Change mode')}${big ? '' : btn('sub|maps', 'Change map')}</div>
    <div class="panel"><b style="font-size:calc(24*var(--n))">${map.name}</b><small>${big ? `${m.total} operators in squads of four` : MAP_TEXT[map.id]}</small></div>
    <div class="panel"><div class="seg">${Object.entries(SKILL).map(([id, s]) => `<button class="${choices.skill === id ? 'on' : ''}" data-a="skill|${id}">${cap(s.name)}</button>`).join('')}</div><small style="margin:calc(7*var(--n)) 0 calc(12*var(--n))">${SKILL[choices.skill].text}</small>
      <label>Soldiers near you at once <em style="font-style:normal;float:right;color:#fff">${choices.bots}</em><input type="range" name="bots" min="4" max="12" value="${choices.bots}"></label></div>
    <button class="play gold" data-a="play">PLAY</button></div>
    <div class="right col"><div class="panel"><div class="row sp"><h3>Today</h3><small>${left(nextDay())}</small></div>${f.profile.goalSet('daily').map(goal).join('')}</div>
    <div class="gunp"><button class="it" data-a="tab|LOADOUTS"><u>${esc(c.name)}</u><img class="g" alt="" src="${f.shots.get(c.primary)}"><b>${f.gunName(c.primary)}</b><small>with ${f.gunName(c.secondary)}</small></button></div>
    <button class="btn" data-a="sub|squad-0">Choose your squad</button></div>
    ${[name, ...choices.squad.map((id) => ROSTER[id].name)].map((n, i) => `<div class="tag" data-i="${i}">${i ? n : esc(f.profile.data.callsign)}</div>`).join('')}`;
}

/* -------------------------------------------------------------- loadouts -- */

const pips = (id, build) => { const was = issued(id); return `<span class="pips" aria-hidden="true">${Object.keys(was).map((s) => `<i class="${build[s] !== was[s] ? 'on' : ''}"></i>`).join('')}</span>`; };
const gaugeRows = (now, was) => `<div class="st">${Object.entries(now).map(([k, v]) => { const o = was?.[k] ?? v; return `<span>${k}</span><div class="bar"><i style="width:${Math.min(v, o)}%"></i>${v !== o ? `<u class="${v > o ? 'up' : 'dn'}" style="left:${Math.min(v, o)}%;width:${Math.abs(v - o)}%"></u>` : ''}</div>`; }).join('')}</div>`;

function loadouts(f) {
  if (f.smithGun) return smith(f);
  const c = choices.current;
  const list = `<div class="classes">${choices.classes.map((k, i) => `<button data-a="cls|${i}" class="${i === choices.cls ? 'on' : ''}"><u>${String(i + 1).padStart(2, '0')}</u>${esc(k.name)}</button>`).join('')}</div>`;
  if (f.sub) {
    const [slot, i] = f.sub.split('-');
    const tile = (table, act) => Object.entries(table).map(([id, p]) => `<button class="it ${slot === 'perk' ? (c.perks[+i] === id ? 'on' : '') : c[slot] === id ? 'on' : ''}" data-a="${act(id)}">${icon(p.icon ?? I[id])}<b>${p.name}</b><small>${p.text}${slot === 'perk' && c.perks.includes(id) && c.perks[+i] !== id ? '. Swaps places' : ''}</small></button>`).join('');
    const guns = Object.keys(GUNS).filter((id) => (slot === 'primary' ? GUNS[id].primary : id !== c.primary));
    const body = slot === 'perk' ? tile(PERKS, (id) => `set|perk|${id}|${i}`) : slot === 'tactical' ? tile(TACTICALS, (id) => `set|tactical|${id}`) : slot === 'lethal' ? tile(LETHALS, (id) => `set|lethal|${id}`)
      : guns.map((id) => `<button class="it gunc ${c[slot] === id ? 'on' : ''}" data-a="set|${slot}|${id}"><img class="g" alt="" src="${f.shots.get(id)}"><div class="row sp"><b>${f.gunName(id)}</b><small>Level ${f.profile.gunLevel(id).level}</small></div><small style="margin-bottom:calc(8*var(--n))">${GUNS[id].kind}</small>${gaugeRows(gauges(f.ctx.get('weapons').states.get(id).def, id))}</button>`).join('');
    return `${list}<div class="head" style="margin-left:calc(246*var(--n))">${btn('back', 'Back')}<h2>${{ primary: 'Primary', secondary: 'Secondary', tactical: 'Tactical', lethal: 'Lethal', perk: `Perk ${+i + 1}` }[slot]}</h2></div><div class="pick" data-roll="pick">${body}</div>`;
  }
  const gun = (slot) => { const id = c[slot]; return `<div class="gunp"><button class="it" data-a="sub|${slot}"><u>${cap(slot)}</u><img class="g" alt="" src="${f.shots.get(id)}"><b>${f.gunName(id)}</b><small>${GUNS[id].kind}</small></button><button class="edit" data-a="sub|smith-${slot}">Edit gun${pips(id, cleanBuild(id, c.builds[id]))}</button></div>`; };
  const gear = (slot, table) => `<button class="it" data-a="sub|${slot}"><u>${cap(slot)}</u>${icon(I[c[slot]])}<b>${table[c[slot]].name}</b></button>`;
  return `${list}<div class="kit">${gun('primary')}${gun('secondary')}
    <div class="it fixed"><u>Melee</u>${icon(I.strike)}<b>WEAPON STRIKE</b></div>${gear('tactical', TACTICALS)}${gear('lethal', LETHALS)}
    ${c.perks.map((p, i) => `<button class="it" data-a="sub|perk-${i}"><u>Perk ${i + 1}</u>${icon(PERKS[p].icon)}<b>${PERKS[p].name}</b></button>`).join('')}
    <div class="row" style="grid-column:1/-1;margin-top:calc(4*var(--n))">${f.renaming ? `<input name="clsname" maxlength="14" value="${esc(c.name)}" aria-label="Class name" style="margin:0;width:calc(260*var(--n))">${btn('rename', 'Save name', 'gold')}` : btn('rename', 'Rename class')}${btn('reset', 'Reset class')}</div></div>`;
}

function smith(f) {
  const id = f.smithGun;
  const p = f.profile, lv = p.gunLevel(id);
  const base = WEAPON_DEFS[id];
  const build = cleanBuild(id, choices.current.builds[id]);
  const slots = Object.keys(issued(id));
  const slot = slots.includes(f.benchSlot) ? f.benchSlot : slots[0];
  const now = gauges(statsWith(base, id, build), id), was = gauges(statsWith(base, id, issued(id)), id);
  const trying = f.look?.[0] === 'skin' ? FINISHES[f.look[1]] : null;
  const on = p.finishOf(id);
  return `<div class="col turnless" style="width:calc(340*var(--n));bottom:auto"><div class="head" style="margin:0">${btn('back', 'Back')}<h2>${f.gunName(id)}</h2></div>
    <div class="panel"><div class="row sp"><span>Level ${lv.level} of ${lv.max}</span><small>${lv.left ? `${num(lv.left)} XP to go` : 'Every part open'}</small></div>${bar(lv.pct)}<small style="margin-top:calc(7*var(--n))">${num(lv.kills)} kills, ${num(lv.heads)} headshots</small></div>
    <div class="panel">${gaugeRows(now, was)}<small style="margin-top:calc(9*var(--n))">${statsWith(base, id, build).magSize} rounds in the magazine</small></div></div>
    <div class="info" style="width:calc(330*var(--n));bottom:auto"><div class="panel"><div class="row sp" style="margin-bottom:calc(10*var(--n))"><h3>${(trying ?? FINISHES[on]).name}</h3></div><div class="fins">${Object.values(FINISHES).map((s) => `<button title="${s.name}" aria-label="${s.name}${p.owns('skin', s.id, id) ? '' : ', locked'}" data-a="finish|${s.id}" class="${(trying?.id ?? on) === s.id ? 'on' : ''}" style="background:${swatch(s.id)}">${p.owns('skin', s.id, id) ? '' : LOCK.replace('lk', '')}</button>`).join('')}</div>
      ${trying ? `<small style="margin:calc(10*var(--n)) 0">${f.how(trying, id)}</small>${trying.from === 'shop' ? btn(`buy|skin|${trying.id}`, `Buy for ${trying.price} CP`, 'gold') : ''}` : `<div class="row" style="margin-top:calc(12*var(--n))">${btn(`finish|${on}|all`, 'Use on every gun')}</div>`}</div></div>
    <div class="smith"><div class="parts">${FITS[id][slot].map((k) => { const a = ATTACH[slot][k], ok = p.hasPart(id, slot, k); return `<button class="it ${build[slot] === k ? 'on' : ''} ${ok ? '' : 'lock'}" data-a="part|${slot}|${k}">${ok ? '' : LOCK}<b>${a.name}</b><small>${ok ? a.text : `Level ${levelFor(id, slot, k)}`}</small></button>`; }).join('')}</div>
    <div class="slots">${slots.map((s) => `<button class="${s === slot ? 'on' : ''}" data-a="bench|${s}"><small>${SLOTS[s]}</small><b>${ATTACH[s][build[s]].name}</b></button>`).join('')}</div><div class="row" style="margin-top:calc(8*var(--n))">${btn('strip', 'Back to issued parts')}<small>Drag the gun to turn it</small></div></div>`;
}

/* ------------------------------------------------------------- operators -- */

function operators(f) {
  const o = ROSTER[choices.chara] ? choices.chara : 'rook';
  const r = ROSTER[o], p = f.profile;
  const trying = f.look?.[0] === 'fit' ? FITS_WORN[f.look[1]] : null;
  const worn = trying?.id ?? (p.owns('fit', choices.outfit) ? choices.outfit : 'base');
  return `<div class="ops" data-roll="ops">${Object.entries(ROSTER).map(([id, x]) => `<button class="op ${id === o ? 'on' : ''}" ${bg('op', id)} data-a="op|${id}"><span>${x.name}</span></button>`).join('')}</div>
    <div class="info" data-roll="fits"><div class="panel"><h2>${r.name}</h2><b style="font-size:calc(20*var(--n));color:var(--gold)">${r.role}</b><small style="margin-top:calc(8*var(--n))">${BIOS[o]}</small></div>
    ${trying ? `<div class="panel"><h3>${trying.name}</h3><small style="margin:calc(6*var(--n)) 0 calc(10*var(--n))">${trying.text}. ${f.how(trying)}.</small><div class="row">${btn('back', 'Take it off')}${trying.from === 'shop' ? btn(`buy|fit|${trying.id}`, 'Buy', 'gold') : ''}</div></div>` : ''}
    ${Object.values(FITS_WORN).map((x) => { const own = p.owns('fit', x.id); return `<button class="fit ${worn === x.id ? 'on' : ''}" data-a="fit|${x.id}"><i ${bg('fit', x.id)}></i><b>${x.name}</b>${own ? '' : `<small>${x.from === 'shop' ? `${x.price} CP` : `Tier ${x.tier}`}</small>`}</button>`; }).join('')}
    <div class="panel"><h3 style="margin-bottom:calc(10*var(--n))">Emotes</h3><div class="grid2">${EMOTES.map((e) => `<button class="btn" style="background:rgba(255,255,255,.1)" data-a="emote|${e.id}">${cap(e.name)}</button>`).join('')}</div></div></div>`;
}

/* ----------------------------------------------------------------- store -- */

const SHELVES = { featured: 'Featured', skin: 'Finishes', fit: 'Outfits', card: 'Calling cards', emblem: 'Emblems' };
const FRONT = [['skin', 'violet_haze'], ['fit', 'dunes'], ['card', 'drop']];

function store(f) {
  const p = f.profile;
  const shelf = SHELVES[f.sub] ? f.sub : 'featured';
  const sell = (kind, id) => { const it = KINDS[kind][id], own = p.owns(kind, id); return `<button class="sell ${f.look?.[0] === kind && f.look[1] === id ? 'on' : ''}" data-a="try|${kind}|${id}">${art(kind, id)}<span class="tx"><b>${it.name}</b><small>${shelf === 'featured' ? KIND_NAME[kind] : it.text ?? KIND_NAME[kind]}</small><span class="pr">${own ? 'Owned' : `${it.price} CP`}</span></span></button>`; };
  const bundle = (b) => { const price = p.bundlePrice(b); return `<button class="sell bundle" data-a="bundle|${b.id}"><span class="set">${b.items.map(([k, id]) => art(k, id)).join('')}</span><span class="tx"><b>${b.name}</b><small>${b.items.map(([k, id]) => cap(KINDS[k][id].name)).join(', ')}</small><span class="pr">${price ? `${price} CP for all three` : 'Owned'}</span></span></button>`; };
  const items = shelf === 'featured' ? BUNDLES.map(bundle).join('') + FRONT.map(([k, id]) => sell(k, id)).join('') : Object.values(KINDS[shelf]).filter((x) => x.from === 'shop').map((x) => sell(shelf, x.id)).join('');
  const it = f.look && KINDS[f.look[0]][f.look[1]];
  const own = it && p.owns(it.kind, it.id);
  const using = it && (it.kind === 'skin' ? p.finishOf(choices.current.primary) === it.id : it.kind === 'fit' ? choices.outfit === it.id : p.data[it.kind] === it.id);
  return `<div class="head"><h2>Store</h2><div class="seg" style="width:calc(620*var(--n))">${Object.entries(SHELVES).map(([k, n]) => `<button class="${k === shelf ? 'on' : ''}" data-a="sub|${k}">${n}</button>`).join('')}</div></div>
    <div class="shop" data-roll="shop">${items}<small style="grid-column:1/-1;padding:calc(8*var(--n)) 0">CP comes from matches, challenges and the battle pass. Nothing here costs real money.</small></div>
    ${it ? `<div class="info low"><div class="panel">${it.kind === 'card' || it.kind === 'emblem' ? art(it.kind, it.id) : ''}<h2 style="margin-top:calc(6*var(--n))">${it.name}</h2><small>${KIND_NAME[it.kind]}${it.text ? `. ${it.text}` : ''}</small><div class="row" style="margin-top:calc(16*var(--n))">${own ? (using ? '<button class="btn" disabled>In use</button>' : btn(`use|${it.kind}|${it.id}`, it.kind === 'skin' ? 'Use on every gun' : 'Use it', 'gold')) : btn(`buy|${it.kind}|${it.id}`, `Buy for ${it.price} CP`, 'gold')}</div></div></div>` : ''}`;
}

/* ----------------------------------------------------------- battle pass -- */

function pass(f) {
  const p = f.profile, { bpTier } = p.getRank();
  const into = bpTier >= TIERS ? 1 : (p.data.xp % TIER_XP) / TIER_XP;
  const waiting = PASS.filter((x) => x.t <= bpTier && !choices.claimed.includes(x.t)).length;
  const it = f.look && KINDS[f.look[0]][f.look[1]];
  return `<div class="col" style="width:calc(460*var(--n));bottom:auto"><h1>Battle pass</h1><small>Every reward is earned by playing. ${num(TIER_XP)} XP opens a tier.</small>
    <div class="panel"><div class="row sp"><b style="font-size:calc(26*var(--n))">Tier ${bpTier} of ${TIERS}</b><small>${bpTier >= TIERS ? 'Finished' : `${num(TIER_XP - (p.data.xp % TIER_XP))} XP to the next`}</small></div>${bar(into)}</div>
    ${waiting ? `<div>${btn('tiers', `Claim ${waiting} ${waiting === 1 ? 'reward' : 'rewards'}`, 'gold')}</div>` : ''}</div>
    ${it ? `<div class="info" style="bottom:auto"><div class="panel">${it.kind === 'card' || it.kind === 'emblem' ? art(it.kind, it.id) : ''}<h2>${it.name}</h2><small>${KIND_NAME[it.kind]}, tier ${it.tier}. ${it.text ?? ''}</small></div></div>` : ''}
    <div class="strip" data-roll="tiers">${PASS.map((x) => { const got = choices.claimed.includes(x.t), can = x.t <= bpTier && !got; const item = x.kind && KINDS[x.kind][x.id]; return `<button class="tier ${can ? 'can' : ''} ${x.t > bpTier ? 'off' : ''} ${x.t === bpTier ? 'now' : ''} ${it && it.id === x.id ? 'on' : ''}" data-a="tier|${x.t}"><u>${x.t}</u>${item ? art(x.kind, x.id) : `<div class="art"><span class="cpv">${x.cp}</span></div>`}<span class="tx">${item ? cap(item.name) : `${x.cp} CP`}<small>${got ? 'Claimed' : can ? 'Claim' : item ? KIND_NAME[x.kind] : ''}</small></span></button>`; }).join('')}</div>`;
}

/* ------------------------------------------------------------ challenges -- */

function challenges(f) {
  const p = f.profile;
  return `<div class="head"><h2>Challenges</h2>${p.ready().length ? btn('claimall', `Claim all (${p.ready().length})`, 'gold') : ''}</div><div class="three">
    <div class="panel" data-roll="d"><div class="row sp"><h3>Today</h3><small>${left(nextDay())}</small></div>${p.goalSet('daily').map(goal).join('')}</div>
    <div class="panel" data-roll="w"><div class="row sp"><h3>This week</h3><small>${left(nextWeek())}</small></div>${p.goalSet('weekly').map(goal).join('')}</div>
    <div class="panel" data-roll="c"><div class="row sp"><h3>Career</h3><small>No time limit</small></div>${p.career().map((g) => goal({ ...g, text: `${g.text}<small>${g.name}, ${g.done ? 'complete' : `step ${g.step + 1} of ${g.steps}`}</small>` })).join('')}</div></div>`;
}

/* -------------------------------------------------------------- barracks -- */

const VIEWS = { overview: 'Overview', guns: 'Weapons', history: 'Matches', style: 'Card and name', backup: 'Backup' };
const ago = (t) => { const m = Math.floor((Date.now() - t) / 6e4); return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`; };
const clock = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${Math.floor(s / 60)} min`);

function barracks(f) {
  const p = f.profile, d = p.data, n = d.count, r = p.getRank();
  const view = VIEWS[f.sub] ? f.sub : 'overview';
  const kd = (k, x) => (k / Math.max(1, x)).toFixed(2);
  const body = {
    overview: () => `<div class="nums">${[['Kills', num(n.kills)], ['Kills per death', kd(n.kills, n.deaths)], ['Wins', num(n.wins)], ['Matches', num(n.matches)], ['Headshots', num(n.heads)], ['Best match', `${d.bestKills} kills`], ['Longest shot', `${d.longest} m`], ['Time played', clock(d.playtime)]].map(([k, v]) => `<div><b>${v}</b><small>${k}</small></div>`).join('')}</div>
      <table><tr><th>Mode</th><th class="n">Played</th><th class="n">Won</th><th class="n">Kills</th><th class="n">Per death</th><th class="n">Best</th></tr>${Object.values(GAME_MODES).map((g) => { const m = d.modes[g.id] ?? { played: 0, wins: 0, kills: 0, deaths: 0, best: 0 }; return `<tr><td>${cap(g.name)}</td><td class="n">${m.played}</td><td class="n">${m.wins}</td><td class="n">${m.kills}</td><td class="n">${m.played ? kd(m.kills, m.deaths) : '0'}</td><td class="n">${m.best}</td></tr>`; }).join('')}</table>`,
    guns: () => `<table><tr><th>Gun</th><th>Level</th><th class="n">Kills</th><th class="n">Headshots</th><th>Finish</th><th>Next finish</th></tr>${Object.keys(GUNS).map((id) => { const g = p.gunLevel(id); const next = Object.values(FINISHES).find((x) => x.from === 'gun' && x.kills > g.kills); return `<tr><td>${f.gunName(id)}</td><td>${bar(g.pct)}${g.level}</td><td class="n">${g.kills}</td><td class="n">${g.heads}</td><td>${cap(FINISHES[p.finishOf(id)].name)}</td><td>${next ? `${cap(next.name)}, ${next.kills - g.kills} ${next.kills - g.kills === 1 ? 'kill' : 'kills'}` : 'All earned'}</td></tr>`; }).join('')}</table>`,
    history: () => (d.history.length ? `<table><tr><th>Result</th><th>Mode</th><th>Map</th><th class="n">Kills</th><th class="n">Deaths</th><th class="n">XP</th><th class="n">When</th></tr>${d.history.map((h) => `<tr><td style="color:${h.win ? 'var(--gold)' : '#fff'}">${esc(cap(h.title))}</td><td>${cap(GAME_MODES[h.mode]?.name ?? h.mode)}</td><td>${cap(MAPS[h.map]?.name ?? h.map)}</td><td class="n">${h.kills}</td><td class="n">${h.deaths}</td><td class="n">${num(h.xp)}</td><td class="n">${ago(h.at)}</td></tr>`).join('')}</table>` : `<div class="panel"><h3>No matches yet</h3><small style="margin:calc(6*var(--n)) 0 calc(14*var(--n))">Your last twenty matches are listed here.</small>${btn('tab|PLAY', 'Go to Play', 'gold')}</div>`),
    style: () => `<div class="grid2" style="margin-bottom:calc(14*var(--n))"><label class="panel">Callsign<input name="callsign" maxlength="16" value="${esc(d.callsign)}"></label><label class="panel">Clan tag, up to five letters<input name="clan" maxlength="5" value="${esc(d.clan.tag)}"></label></div>
      <h3 style="margin-bottom:calc(8*var(--n))">Calling card</h3><div class="choose">${Object.values(CARDS).map((c) => `<button class="${d.card === c.id ? 'on' : ''} ${p.owns('card', c.id) ? '' : 'lock'}" ${bg('card', c.id)} data-a="wear|card|${c.id}">${c.name}</button>`).join('')}</div>
      <h3 style="margin:calc(16*var(--n)) 0 calc(8*var(--n))">Emblem</h3><div class="choose em">${Object.values(EMBLEMS).map((e) => `<button title="${e.name}" aria-label="${e.name}" class="${d.emblem === e.id ? 'on' : ''} ${p.owns('emblem', e.id) ? '' : 'lock'}" data-a="wear|emblem|${e.id}">${e.svg}</button>`).join('')}</div>`,
    backup: () => `<div class="panel"><h3>Backup code</h3><small style="margin:calc(6*var(--n)) 0 calc(12*var(--n))">Progress is kept on this computer only. Copy the code to move it to another one, or to keep it safe.</small><textarea name="code" data-live rows="5" aria-label="Backup code" placeholder="Paste a code here to load it"></textarea><div class="row" style="margin-top:calc(12*var(--n))">${btn('copy', 'Copy my code', 'gold')}${btn('restore', 'Load this code')}</div></div>`,
  }[view]();
  const near = Math.max(0, Math.min(RANKS.length - 5, r.i - 2));
  return `<div class="col"><div class="plate" ${bg('card', CARDS[d.card] ? d.card : 'yard')}>${(EMBLEMS[d.emblem] ?? EMBLEMS.chevron).svg}<div><b>${d.clan.tag ? `[${esc(d.clan.tag)}] ` : ''}${esc(d.callsign)}</b><small>${cap(r.cur.name)}</small></div></div>
    <div class="panel"><div class="row sp"><h3>${r.cur.name}</h3><small>${r.next ? `${num(r.next.xp - d.xp)} XP to ${r.next.name.toLowerCase()}` : 'Top rank'}</small></div>${bar(r.pct)}<div class="ranks">${RANKS.slice(near, near + 5).map((x, i) => `<span class="${near + i <= r.i ? 'got' : ''}">${x.short}</span>`).join('')}</div></div>
    ${Object.entries(VIEWS).map(([k, t]) => btn(`sub|${k}`, t, k === view ? 'on' : '')).join('')}</div><div class="body"><div class="fill" data-roll="${view}">${body}</div></div>`;
}

/* ---------------------------------------------------------------- online -- */

function online(f) {
  const net = f.net;
  const where2 = `<form class="panel" data-form="server" style="display:grid;gap:calc(11*var(--n))"><label>A friend's server address<input name="addr" maxlength="60" autocomplete="off" placeholder="192.168.1.20:8080" value="${esc(net?.address ?? '')}"></label><button class="btn">Connect</button></form>`;
  if (!net?.connected) return `<div class="head"><h2>Online</h2></div><div class="panel" style="width:calc(560*var(--n))"><h3>No game server found</h3><small style="margin:calc(8*var(--n)) 0 0">One person runs the server with <b>npm start</b>. It prints an address: the others open that address, or type it below. Everything else in the game works without it.</small></div><div style="width:calc(560*var(--n));margin-top:calc(8*var(--n))">${where2}</div>`;
  const rooms = net.rooms ?? [];
  const room = net.room;
  const where = (r) => `${cap(MAPS[r.map]?.name ?? r.map)}, ${cap(GAME_MODES[r.mode]?.name ?? r.mode)}`;
  if (room) {
    const peers = [...net.peers.values()];
    return `<div class="head"><h2>${esc(room.name)}</h2>${btn('leave', 'Leave room')}</div><div class="rooms"><div class="panel"><h3>${where(room)}</h3><small style="margin:calc(6*var(--n)) 0 calc(14*var(--n))">${MODE_TEXT[room.mode]} The round starts when two players are in.</small>
      <h3>${peers.length + 1} of ${room.maxPlayers} players</h3><div class="grid2" style="margin-top:calc(8*var(--n))">${[{ name: f.profile.data.callsign, clan: f.profile.data.clan.tag, me: true }, ...peers].map((x) => `<div class="btn">${x.clan ? `[${esc(x.clan)}] ` : ''}${esc(x.name)}${x.me ? ' (you)' : ''}</div>`).join('')}</div>
      <div class="row" style="margin-top:calc(16*var(--n))">${btn('play', 'Start playing', 'gold')}</div></div></div>
      <div class="info" style="width:calc(480*var(--n));bottom:auto"><div class="panel"><h3 style="margin-bottom:calc(10*var(--n))">Room chat</h3><div class="chat" data-roll="chat">${net.chat.map((c) => `<div><i>${esc(c.name)}</i> ${esc(c.text)}</div>`).join('') || '<small>Nobody has said anything yet.</small>'}</div><form data-form="say" class="row"><input name="say" maxlength="140" aria-label="Message" placeholder="Say something" autocomplete="off"><button class="btn gold" style="margin-top:calc(5*var(--n))">Send</button></form></div></div>`;
  }
  const opts = (list, on) => list.map(([v, t]) => `<option value="${v}"${v === on ? ' selected' : ''}>${t}</option>`).join('');
  return `<div class="head"><h2>Online</h2><small>Connected${net.pingMs ? `, ${net.pingMs} ms` : ''}</small>${btn('rooms', 'Refresh')}</div><div class="rooms" data-roll="rooms">${rooms.map((r) => `<div class="room"><div><b>${esc(r.name)}</b><small>${where(r)}${r.private ? ', password needed' : ''}</small></div><div class="row"><span>${r.players}/${r.maxPlayers}</span>${btn(`join|${esc(r.id)}${r.private ? '|locked' : ''}`, 'Join')}</div></div>`).join('') || '<div class="room"><small>No rooms open. Make one.</small></div>'}</div>
    <div class="info" style="bottom:auto"><form class="panel" data-form="host" style="display:grid;gap:calc(11*var(--n))"><h3>Make a room</h3><label>Name<input name="room" maxlength="30" autocomplete="off" placeholder="${esc(f.profile.data.callsign)}'S ROOM"></label><label>Mode<select name="mode">${opts(ONLINE_MODES.map((id) => [id, cap(GAME_MODES[id].name)]), choices.mode)}</select></label><label>Map<select name="map">${opts(MAP_ORDER.filter((k) => k !== 'warzone').map((k) => [k, cap(MAPS[k].name)]), choices.map)}</select></label><label>Players<select name="size">${opts([['4', '4'], ['8', '8'], ['12', '12'], ['16', '16']], '8')}</select></label><label>Password, if you want one<input name="pw" type="password" maxlength="24" autocomplete="new-password"></label><button class="btn gold">Make room</button></form>${where2}</div>`;
}

/* -------------------------------------------------------------- settings -- */

function options(f) {
  const q = f.ctx.config.quality;
  const seg = (key, on, list) => `<div class="seg">${list.map(([v, t]) => `<button class="${String(on) === String(v) ? 'on' : ''}" data-a="opt|${key}|${v}">${t}</button>`).join('')}</div>`;
  const slide = (key, name, min, max, step, unit = '') => `<label class="o" style="color:#fff"><span>${name}</span><input type="range" name="${key}" data-unit="${unit}" min="${min}" max="${max}" step="${step}" value="${settings[key]}"><em>${settings[key]}${unit}</em></label>`;
  return `<div class="head"><h2>Settings</h2>${btn('defaults', 'Back to normal')}<small>Saved as you change them</small></div>
    <div class="opts" data-roll="opts"><div class="o"><span>Graphics</span>${seg('quality', q, ['low', 'medium', 'high', 'ultra'].map((x) => [x, cap(x)]))}</div><small style="padding:0 calc(18*var(--n)) calc(4*var(--n))">Low runs fastest. High and Ultra need a separate graphics card.</small>
    <div class="o"><span>Show frame rate</span>${seg('fps', settings.fps, [[false, 'Off'], [true, 'On']])}</div>
    ${slide('fov', 'Field of view', 65, 110, 1)}${slide('sens', 'Look speed', 0.2, 3, 0.05)}<div class="o"><span>Look up and down</span>${seg('invertY', settings.invertY, [[false, 'Normal'], [true, 'Inverted']])}</div>
    ${slide('master', 'All sound', 0, 100, 1, '%')}${slide('effects', 'Guns and steps', 0, 100, 1, '%')}${slide('voices', 'Voices', 0, 100, 1, '%')}${slide('ambience', 'Wind and city', 0, 100, 1, '%')}</div>
    <div class="keys" data-roll="keys">${KEYS.map(([k, v]) => `<p><span>${k}</span><kbd>${v}</kbd></p>`).join('')}</div>`;
}

export const PAGES = { PLAY: play, LOADOUTS: loadouts, OPERATORS: operators, STORE: store, 'BATTLE PASS': pass, CHALLENGES: challenges, BARRACKS: barracks, ONLINE: online, SETTINGS: options };
