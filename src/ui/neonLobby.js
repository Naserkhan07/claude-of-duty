import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { MAPS, MAP_ORDER } from '../world/maps.js';

const WEAPON_MAP = {
  vx9: 'rifle',
  hal: 'sniper',
  wasp: 'smg',
  ogre: 'lmg',
  kr9: 'ak',
  moss: 'shotgun',
  fenn: 'suppressed',
  bulwark: 'pistol',
};

const SKIN_MAP = {
  std: 'default',
  ace: 'gold_ops',
  ember: 'crimson_carbon',
  frost: 'arctic_digital',
  regatta: 'emerald_viper',
  void: 'obsidian_chrome',
  dune: 'sandstorm',
  violet: 'midnight_violet',
  ivory: 'ivory',
  plasma: 'plasma',
};

/** Lobby selection -> what the game needs to start. Battle royale has its own map. */
export function deployConfig(s) {
  const royale = s.mode === 'br' || s.mode === 'resurgence';
  return {
    mapId: royale ? 'warzone' : s.map || 'market',
    modeId: s.mode,
    weaponId: WEAPON_MAP[s.equip] || 'rifle',
    skinId: SKIN_MAP[s.skin] || 'default',
    botCount: s.bots || 9,
    operator: s.chara,
    outfit: s.outfit,
  };
}

export function mountNeonLobby({ parent, ctx, onDeploy }) {
  const host = document.createElement('div');
  host.className = 'nr-host';
  host.style.cssText = 'position:absolute;inset:0;z-index:40;background:#05070d;overflow:hidden;pointer-events:auto;';
  parent.appendChild(host);

  let isActive = true;
  const timers = [];
  const origSetInterval = window.setInterval;
  const trackedInterval = (fn, ms) => { const id = origSetInterval(fn, ms); timers.push(id); return id; };

  function selectMapImmediate(id) {
    const world = ctx?.peek?.('world');
    if (world && world.mapId !== id) world.loadMap?.(id);
  }

  function triggerDeploy() {
    onDeploy?.(deployConfig(S));
  }


/* palette: accent orange / highlight amber / alert red (internal names kept: TEAL, AMB, MAG) */
const W = 1280, H = 592, PAD = 60, TEAL = '#ff8a1f', AMB = '#ffc247', MAG = '#e0352b';
let swpT = 0, swp = 0; /* weapon-swap animation: hover ARMORY */

/* ---------------- state ---------------- */
const KEY = 'neonrecon.v1';
const DEF = {name:'Rook_07', level:42, xp:.62, credits:18450, shards:120, mode:'br', owned:['vx9'], equip:'vx9', tune:{}, scarf:MAG, dyes:[MAG], tier:17, claimed:[], mail:[], squad:[], crew:340, crateAt:0, sound:true, fx:true, parallax:true, chara:'rook', chars:['rook'], outfit:'base', outfits:['base'], skin:'std', skins:['std'], loginDay:3, loginClaimed:false, map:'market', bots:9, chal:{d1:2,d2:11,d3:0,w1:3,w2:0,w3:1}, chalClaimed:[]};
let S = JSON.parse(JSON.stringify(DEF));
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

const MODES = {
  br:{n:'BATTLE ROYALE', s:'40 operators · 1 winner', ic:'drop', c:TEAL},
  resurgence:{n:'RESURGENCE', s:'24 operators · redeploys on', ic:'drop', c:AMB},
  tdm:{n:'TEAM DEATHMATCH', s:'Quick match · 5v5', ic:'target', c:TEAL},
  domination:{n:'DOMINATION', s:'Hold A, B and C', ic:'flag', c:AMB},
  hardpoint:{n:'HARDPOINT', s:'Fight for the moving hill', ic:'shield', c:AMB},
  killconfirmed:{n:'KILL CONFIRMED', s:'Collect the tags', ic:'medal', c:TEAL},
  ffa:{n:'FREE-FOR-ALL', s:'Everyone for themselves', ic:'target', c:MAG},
  gungame:{n:'GUN GAME', s:'A new weapon every kill', ic:'gun', c:TEAL},
  outbreak:{n:'OUTBREAK', s:'Survive 10 waves', ic:'skull', c:MAG, tag:'LIMITED'}
};
// Saves from before the mode list grew.
S.mode = { ranked: 'domination', skirmish: 'tdm', dropzone: 'br' }[S.mode] ?? (MODES[S.mode] ? S.mode : 'br');
const CHAL = [
  {id:'d1', k:'daily', t:'Win 2 Multiplayer matches', g:3, rw:['credits',400]},
  {id:'d2', k:'daily', t:'Get 15 headshots', g:15, rw:['shards',10]},
  {id:'d3', k:'daily', t:'Unlock a Supply Drop', g:1, rw:['credits',250]},
  {id:'w1', k:'weekly', t:'Win 5 Ranked Play matches', g:5, rw:['credits',1500]},
  {id:'w2', k:'weekly', t:'Tune a weapon to MK 3', g:1, rw:['shards',30]},
  {id:'w3', k:'weekly', t:'Donate to the Crew 3 times', g:3, rw:['credits',800]}
];
/* every page gets its own accent pair + layout (see .pg-* CSS) */
const THEME = {loadout:['#c9d94a','#8fae3a'], locker:['#d98b3a','#f0c27a'], challenges:['#ffb020','#ff7a1a'], shop:['#f2b632','#ff7a1a'], crew:['#5aa7ff','#9cc8ff'], ranks:['#ff8a1f','#ffc247'], workshop:['#35d6c8','#8ff0e6'], pass:['#ffd23f','#ff9d2e'], events:['#e0352b','#ff7a59'], crate:['#b08cff','#d6c2ff'], mail:['#6ec6ff','#b5e2ff'], team:['#9be04a','#d2f59a'], settings:['#c9d2de','#8b96a8'], chat:['#58d68d','#a6f0c4'], servers:['#35d6c8','#8ff0e6'], theater:['#ff8a1f','#ffc247']};
const GUNS = [
  {id:'vx9', n:'VX-9 Lancer', t:'Assault', d:62, r:70, a:58, p:0, bl:150},
  {id:'hal', n:'Halcyon SR', t:'Marksman', d:92, r:22, a:88, p:6500, bl:196},
  {id:'wasp', n:'Wasp-22', t:'SMG', d:44, r:92, a:46, p:4200, bl:108},
  {id:'ogre', n:'Ogre LMG', t:'Heavy', d:74, r:60, a:52, p:8000, bl:170},
  {id:'kr9', n:'Kestrel DMR', t:'Marksman', d:78, r:38, a:76, p:5200, bl:182},
  {id:'moss', n:'Mossback SG', t:'Shotgun', d:96, r:18, a:30, p:4800, bl:96},
  {id:'fenn', n:'Fenn-5', t:'SMG', d:52, r:84, a:52, p:5600, bl:120},
  {id:'bulwark', n:'Bulwark LMG', t:'Heavy', d:70, r:55, a:48, p:7200, bl:164}
];
const CHARS = [
  {id:'rook', n:'ROOK', role:'ASSAULT LEAD', desc:'Balanced leader. Mid-lane control.', p:0, cur:'credits', c:'#c9d94a'},
  {id:'vex', n:'VEX', role:'MARKSMAN', desc:'Long-range picks, ice-cold ADS.', p:6500, cur:'credits', c:'#6aa8ff'},
  {id:'onyx', n:'ONYX', role:'BREACHER', desc:'First through the door. Shredding entry.', p:40, cur:'shards', c:MAG},
  {id:'p9', n:'PILOT-9', role:'SUPPORT', desc:'Drone whisperer and revive machine.', p:9000, cur:'credits', c:'#9b6bff'}
];
const OUTFITS = [
  {id:'base', n:'Field Fatigues', desc:'Standard issue field kit.', p:0, cur:'credits', c:'#7d8a4a', c2:'#2b3020'},
  {id:'ember', n:'Ember Strike', desc:'Burnt-orange strike gear.', p:2800, cur:'credits', c:AMB, c2:'#2a1608'},
  {id:'void', n:'Void Ops', desc:'Black-violet covert dressing.', p:55, cur:'shards', c:'#9b6bff', c2:'#120a24'},
  {id:'frost', n:'Frostline', desc:'Pale arctic weatherproof kit.', p:4200, cur:'credits', c:'#9fd8ff', c2:'#0d1c2a'}
];
const GUNSKINS = [
  {id:'std', n:'Standard Issue', p:0, cur:'credits', c:'#8fa3bf'},
  {id:'ember', n:'Emberline', p:1900, cur:'credits', c:AMB},
  {id:'regatta', n:'Blaze Orange', p:2400, cur:'credits', c:TEAL},
  {id:'void', n:'Voidline', p:45, cur:'shards', c:'#9b6bff'},
  {id:'frost', n:'Frostbite', p:3200, cur:'credits', c:'#9fd8ff'},
  {id:'ace', n:'Gilded Ace', p:80, cur:'shards', c:'#ffd27a'},
  {id:'dune', n:'Sandstorm', p:1200, cur:'credits', c:'#c99a5e'},
  {id:'violet', n:'Midnight Violet', p:2800, cur:'credits', c:'#7a3fe0'},
  {id:'ivory', n:'Ivory Guard', p:3600, cur:'credits', c:'#efe6cf'},
  {id:'plasma', n:'Plasma Pulse', p:110, cur:'shards', c:'#2fd0ff'}
];
const DYES = [['Magenta',MAG,0],['Aqua',TEAL,40],['Solar',AMB,40],['Violet','#9b6bff',60]];
const FR = [{n:'Nyx_Vale',on:1},{n:'Brakk',on:1},{n:'Juno-9',on:1},{n:'Okapi',on:0}];
const MAIL = [
  {s:'Welcome aboard', b:'A starter bonus for your first deployment.', r:['credits',500]},
  {s:'Patch 1.3 notes', b:'Skyport lighting reworked, new dyes in the shop.'},
  {s:'Crew gift', b:'Night Heron sent you a thank-you bundle.', r:['shards',25]}
];
const TITLES = {loadout:'ARMORY', locker:'LOCKER', challenges:'CHALLENGES', shop:'STORE', crew:'CREW', ranks:'RANKINGS', workshop:'GUNSMITH', pass:'BATTLE PASS', events:'OPERATIONS', crate:'SUPPLY DROP', mail:'INBOX', team:'SQUAD', settings:'SETTINGS', chat:'COMMS', servers:'MULTIPLAYER SERVERS', theater:'SELECT THEATER'};
const chatLog = [['SYSTEM','Welcome to the forward base, operator.']];
const BOT = ['anyone for ranked?','gg last round','need 1 more for dropzone','who has the new dye?','crew goal almost done!','brb 2 min','nice shot back there'];

/* ---------------- helpers ---------------- */
const $ = s => host.querySelector(s);
const fmt = n => Math.floor(n).toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const IC = {
  cart:'M3 4h2.5l2 10h10l2-7H7.2M9.5 19v.5M16.5 19v.5',
  gun:'M2 9h15l1-2h3v4h-6l-1 2h-4l-1 5H5l1-5H2z',
  users:'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 19c.5-3 2.7-5 5.5-5s5 2 5.5 5M16 11a2.5 2.5 0 1 0 0-5M17 14c2.3.4 4 2.2 4.5 5',
  trophy:'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5c0 3 1 4 3 4M16 6h3c0 3-1 4-3 4M12 13v4M8.5 20h7M10 17h4',
  wrench:'M14.5 6.5a4 4 0 0 0-5.3 5.3L3.5 17.5l3 3 5.7-5.7a4 4 0 0 0 5.3-5.3l-2.7 2.7-2.5-.5-.5-2.5z',
  mail:'M3 6h18v12H3zM3 7l9 6 9-6',
  gear:'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1',
  plus:'M12 5v14M5 12h14', chat:'M4 5h16v11H10l-4 4v-4H4z', flag:'M5 21V4M5 4h12l-2.5 4L17 12H5', play:'M7 4l13 8-13 8z',
  crate:'M3 8l9-4 9 4v9l-9 4-9-4zM3 8l9 4 9-4M12 12v9',
  skull:'M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14zM9 12v.5M15 12v.5M10 20v-2M14 20v-2',
  target:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 1v4M12 19v4M1 12h4M19 12h4',
  shield:'M12 3l8 3v6c0 4.5-3.3 7.8-8 9-4.7-1.2-8-4.5-8-9V6z', x:'M6 6l12 12M18 6L6 18',
  drop:'M4 11a8 8 0 0 1 16 0zM4 11l8 9 8-9M12 11v9', calendar:'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  ticket:'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 7v10', check:'M5 12l5 5 9-10', lock:'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  vest:'M8 3L3 6l2 5 2-1v11h10V10l2 1 2-5-5-3-2 2h-4z', medal:'M12 15a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM8.5 13.5L7 22l5-2.5L17 22l-1.5-8.5'
};
const ico = (n, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${IC[n]}"/></svg>`;
/* Hand-compiled WebAssembly binary — a second runtime language inside the page.
   C source:  unsigned h(unsigned x){ return (x*2654435761u) ^ (x>>16); }
              float xp(float r){ return (r + 0.27f) * 1.05f; }
   Drives match rewards + name hashing below. */
const WASM_BIN = new Uint8Array([0,97,115,109,1,0,0,0, 1,11,2,96,1,127,1,127, 60,1,126,1,126, 3,3,2,0,1, 7,10,2,1,104,0,0,2,120,112,0,1, 10,36,2,17,0,32,0,65,177,243,221,241,9,108,32,0,65,16,118,115,11, 16,0,32,0,35,113,61,138,62,146,35,102,102,134,63,148,11]);
let WM = null;
WebAssembly.instantiate(WASM_BIN, {}).then(o => { WM = o.instance.exports; }).catch(() => {});
let AC;
const beep = (f = 520, d = .06, v = .05) => {
  if (!S.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), a = AC.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    a.gain.setValueAtTime(v, AC.currentTime); a.gain.exponentialRampToValueAtTime(.0001, AC.currentTime + d);
    o.connect(a); a.connect(AC.destination); o.start(); o.stop(AC.currentTime + d);
  } catch (e) {}
};
/* heavy mechanical thud for the PLAY button */
const thud = () => { if (!S.sound) return; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const t = AC.currentTime, o = AC.createOscillator(), a = AC.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(36, t + .22); a.gain.setValueAtTime(.5, t); a.gain.exponentialRampToValueAtTime(.001, t + .3);
  o.connect(a); a.connect(AC.destination); o.start(t); o.stop(t + .32);
  const n = AC.createBufferSource(), b = AC.createBuffer(1, AC.sampleRate * .12, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const f = AC.createBiquadFilter(), g2 = AC.createGain(); f.type = 'lowpass'; f.frequency.value = 500; g2.gain.value = .25; n.buffer = b; n.connect(f); f.connect(g2); g2.connect(AC.destination); n.start(t); } catch (e) {} };

/* ---------------- styles (injected by JS) ---------------- */
const font = document.createElement('link');
font.rel = 'stylesheet'; font.href = 'https://fonts.googleapis.com/css2?family=Orbitron:wght@700;800&family=Rajdhani:wght@500;600;700&family=Russo+One&family=Saira+Stencil+One&display=swap';
const css = document.createElement('style');
css.textContent = `
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
.nr-host{font-family:Rajdhani,'Segoe UI',system-ui,sans-serif;color:#eaf6ff;user-select:none;-webkit-user-select:none}
#stage{position:absolute;left:50%;top:50%;width:${W}px;height:${H}px;overflow:hidden;background:#0a0f1e}
#stage canvas{position:absolute;inset:0;width:100%;height:100%}
.vg{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(4,5,14,.55),transparent 22%,transparent 72%,rgba(4,5,14,.72)),radial-gradient(ellipse at center,transparent 55%,rgba(4,5,14,.55))}
#nr-ui{position:absolute;inset:0;z-index:2}
.pn{position:absolute;background:linear-gradient(180deg,rgba(22,32,62,.92),rgba(7,11,24,.92));border:1px solid rgba(46,242,208,.45);clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px);cursor:pointer;transition:transform .12s,filter .12s,box-shadow .12s;box-shadow:inset 0 1px 0 rgba(255,255,255,.2),inset 0 -12px 22px rgba(0,0,0,.45),0 0 12px rgba(46,242,208,.1)}
.pn:hover{filter:brightness(1.3);box-shadow:inset 0 1px 0 rgba(255,255,255,.3),inset 0 -12px 22px rgba(0,0,0,.45),0 0 24px rgba(46,242,208,.4)}
.pn:active{transform:scale(.96)}
.fx{position:absolute;display:flex;gap:8px}.fx>.pn{position:relative;flex:none}
#pc{left:16px;top:12px;width:232px;height:58px;display:flex;align-items:center;gap:10px;padding:6px 12px}
.av{width:44px;height:44px;flex:none;display:grid;place-items:center;background:linear-gradient(135deg,#2ef2d0,#1668a8);color:#04121a;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)}
#nm{font-weight:700;font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lv{display:flex;align-items:center;gap:8px;font-size:13px;color:${AMB};font-weight:700}
.xp{flex:1;height:5px;background:rgba(255,255,255,.14)}.xp i{display:block;height:100%;background:${AMB};transition:width .5s}
#top{right:16px;top:14px;align-items:center}
.pill{height:34px;min-width:116px;padding:0 12px 0 10px;display:flex;align-items:center;gap:8px;font-weight:700;font-size:17px}
.cu{width:18px;height:18px;flex:none;display:grid;place-items:center;font-size:15px}
.ib{width:38px;height:34px;display:grid;place-items:center}
.ib.add{background:linear-gradient(180deg,#ffd27a,#ff9a2e);color:#1a0d00;border:0;width:34px}
.ib .bd{position:absolute;top:2px;right:3px;min-width:15px;height:15px;border-radius:8px;background:${MAG};font-size:10px;font-weight:700;display:none;place-items:center;padding:0 4px}
#L{left:16px;top:90px;flex-direction:column;gap:10px}#R{right:16px;top:90px;flex-direction:column;gap:10px}
.cd{width:200px;height:60px;overflow:hidden}#R .cd{width:214px}
.cd .art{position:absolute;inset:0}.cd .ic{position:absolute;right:12px;top:15px;opacity:.9}
.cd .tx{position:absolute;left:12px;bottom:6px;font-weight:700;letter-spacing:1.5px;font-size:15px;line-height:1.05}
.cd small{display:block;font-size:11px;font-weight:600;opacity:.78;letter-spacing:.4px;margin-bottom:2px}
.tag{position:absolute;top:0;left:0;background:${MAG};font-size:9.5px;font-weight:700;padding:1px 8px 1px 12px;letter-spacing:.6px}
.cd.sel{border-color:${AMB};background:linear-gradient(180deg,rgba(66,44,10,.92),rgba(22,13,4,.92))}
.cd.sel::after{content:'';position:absolute;right:0;top:0;bottom:0;width:4px;background:${AMB}}
#shop{left:16px;bottom:14px;width:190px;height:48px;display:flex;align-items:center;justify-content:center;gap:10px;font-weight:700;letter-spacing:2px;font-size:17px}
#nav{left:50%;bottom:14px;transform:translateX(-50%)}
.nb{width:142px;height:50px;display:flex;align-items:center;justify-content:center;gap:8px;font-weight:700;letter-spacing:1.5px;font-size:14px;position:relative}
.nb::after{content:'';position:absolute;left:14px;right:14px;bottom:4px;height:2px;background:${AMB};opacity:.85;box-shadow:0 0 8px ${AMB}}
#go{box-shadow:0 0 26px rgba(255,154,46,.55),inset 0 1px 0 rgba(255,255,255,.5)}
#chat{left:50%;bottom:68px;transform:translateX(-50%);width:552px}
#chat .ib{height:36px;width:42px}#chat .tm{width:126px;height:36px;display:flex;align-items:center;justify-content:center;gap:8px;font-weight:700;letter-spacing:1.5px;font-size:14px}
#chatIn{flex:1;min-width:0;height:36px;background:rgba(6,10,22,.62);border:1px solid rgba(46,242,208,.25);color:#eaf6ff;padding:0 12px;font:600 13px Rajdhani,sans-serif;outline:none}
#chatIn::placeholder{color:#9fb2cc}#chatIn:focus{border-color:${TEAL}}
#modeTag{position:absolute;right:16px;bottom:78px;width:214px;text-align:center;font-size:12px;font-weight:700;letter-spacing:2px;color:${AMB};padding:3px;border:1px solid rgba(255,179,65,.5);background:rgba(10,8,20,.72)}
#go{position:absolute;right:16px;bottom:14px;width:214px;height:58px;background:linear-gradient(180deg,#ffd98c,#ff9a2e);color:#1a0d00;font-family:Orbitron,Rajdhani,sans-serif;font-weight:800;font-size:22px;letter-spacing:3px;display:flex;align-items:center;justify-content:center;gap:10px;clip-path:polygon(16px 0,100% 0,100% calc(100% - 16px),calc(100% - 16px) 100%,0 100%,0 16px);cursor:pointer;animation:pl 2s infinite;transition:transform .12s}
#go:active{transform:scale(.96)}
@keyframes pl{50%{filter:brightness(1.22)}}
#mm{position:absolute;left:50%;top:18px;transform:translateX(-50%);display:none;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center;width:340px;padding:8px 14px;background:rgba(8,12,24,.9);border:1px solid ${TEAL};font-weight:700;letter-spacing:1.5px;font-size:14px;color:${TEAL}}
.spin{width:14px;height:14px;border:2px solid ${TEAL};border-top-color:transparent;border-radius:50%;animation:sp .8s linear infinite}
@keyframes sp{to{transform:rotate(360deg)}}
.ld{width:100%;height:4px;background:rgba(255,255,255,.15)}.ld i{display:block;height:100%;background:${AMB};animation:ldk 3s linear forwards}
@keyframes ldk{from{width:0}to{width:100%}}
#toasts{position:absolute;left:50%;top:66px;transform:translateX(-50%);display:flex;flex-direction:column;gap:6px;align-items:center;pointer-events:none;z-index:9}
.to{background:rgba(8,12,24,.94);border:1px solid ${AMB};color:#ffe2b0;padding:6px 18px;font-weight:700;font-size:14px;letter-spacing:.5px;animation:tin .25s}
@keyframes tin{from{opacity:0;transform:translateY(-8px)}}
#modal{position:absolute;inset:0;background:rgba(4,6,12,.96);display:none;place-items:center;z-index:60}
.mb{width:100%;height:100%;display:flex;flex-direction:column;background:linear-gradient(180deg,#0e152a,#060913);border-top:3px solid ${AMB};animation:tin .18s}
.mh{display:flex;align-items:center;gap:16px;padding:12px 22px;border-bottom:1px solid rgba(255,179,65,.4);background:linear-gradient(90deg,#0d1428,#0a0f22 60%,#141021);font-family:Orbitron,Rajdhani,sans-serif;font-weight:800;letter-spacing:4px;font-size:20px;color:#fff}
.mh .ttl{flex:1;line-height:1}
.hudw{font-family:Rajdhani,sans-serif;font-size:13px;font-weight:700;letter-spacing:1.5px;color:${AMB};background:rgba(0,0,0,.4);border:1px solid rgba(255,179,65,.4);padding:6px 12px;white-space:nowrap}
.cx{cursor:pointer;color:#eaf6ff;display:flex;align-items:center;gap:8px;font-family:Rajdhani,sans-serif;font-weight:700;letter-spacing:2px;font-size:15px;padding:8px 16px;border:1px solid rgba(46,242,208,.4);background:rgba(46,242,208,.08)}
.cx:hover{background:rgba(46,242,208,.2)}
.mc{padding:0;overflow:auto;flex:1;background:#070a14;background-image:linear-gradient(rgba(255,255,255,.025) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.025) 1px,transparent 1px);background-size:44px 44px}
.mc h4{margin:18px 0 10px;font-size:13px;letter-spacing:3px;color:#9fb2cc;font-family:Orbitron,Rajdhani,sans-serif}.mu{margin:6px 2px;font-size:14px;color:#9fb2cc}
.row{display:flex;align-items:center;gap:16px;padding:14px 18px;margin-bottom:10px;background:rgba(255,255,255,.05);border-left:4px solid ${TEAL};font-size:17px}
.row .rm b{font-size:19px}
.row.me{background:rgba(255,179,65,.14);border-color:${AMB}}.rk{width:22px;text-align:center;color:${AMB};font-size:17px}
.rm{flex:1;min-width:0;font-size:15px}.rm small{color:#9fb2cc;font-size:12px;margin-left:4px}
.st{display:grid;grid-template-columns:auto 1fr auto 1fr auto 1fr;gap:4px 8px;align-items:center;font-size:10.5px;opacity:.9;margin-top:5px;letter-spacing:.5px}
.bar{height:6px;background:rgba(255,255,255,.12);min-width:40px}.bar i{display:block;height:100%}
.nr-host button{font:700 13px Rajdhani,sans-serif;letter-spacing:1.5px;color:#04121a;background:${TEAL};border:0;padding:9px 18px;cursor:pointer;white-space:nowrap;clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px);text-transform:uppercase;box-shadow:inset 0 1px 0 rgba(255,255,255,.45)}
.nr-host button:hover{filter:brightness(1.15)}.nr-host button.alt{background:linear-gradient(180deg,#ffd27a,#ff9a2e);color:#1a0d00}.nr-host button.offb{background:#3a4358;color:#c6d2e6}.nr-host button.big{font-size:17px;padding:12px 34px}.nr-host button:active{filter:brightness(.85);transform:translateY(1px)}
.nr-host button.ghost{background:rgba(255,255,255,.06);color:#eaf6ff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.22)}
.tg{font-size:11.5px;font-weight:700;letter-spacing:1px;color:${TEAL};display:flex;gap:4px;align-items:center;white-space:nowrap}.tg.off{color:#8794ad}
.sw{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.dy{padding:10px;background:rgba(255,255,255,.045);border:1px solid transparent;cursor:pointer;text-align:center;font-size:14px}.dy.on{border-color:${AMB}}
.dy i{display:block;height:26px;margin-bottom:6px}.dy small{display:block;color:#9fb2cc;font-size:12px}
.tr{display:grid;grid-template-columns:repeat(6,1fr);gap:8px}
.ti{display:flex;flex-direction:column;align-items:center;gap:5px;padding:10px 4px;background:rgba(255,255,255,.045);border-top:3px solid #55607a}.ti.ok{border-color:${AMB}}
.ti small{font-size:10px;letter-spacing:2px;color:#9fb2cc}.ti b{font-size:24px;line-height:1}.ti span{font-size:13px}
.ct{display:flex;flex-direction:column;align-items:center;gap:10px;padding:14px}.cb{color:#55607a}.cb.rdy{color:${AMB};animation:bob 1.4s ease-in-out infinite}
@keyframes bob{50%{transform:translateY(-8px)}}
.cl{margin:0 0 6px;font-size:14px}.cl b{color:${TEAL}}
#nmIn{width:190px;height:32px;background:#070b18;border:1px solid rgba(46,242,208,.4);color:#eaf6ff;padding:0 10px;font:700 15px Rajdhani,sans-serif;outline:none}
/* ===== COD FULL-PAGE SYSTEM (crisp, no blur) ===== */
.cod{padding:0 28px 30px}
.cod-hero{position:relative;margin:0 -28px 0;min-height:172px;display:flex;align-items:flex-end;overflow:hidden;border-bottom:2px solid rgba(255,179,65,.55);background:#0c1226}
.cod-hero .bg{position:absolute;inset:0;background-size:cover;background-position:center}
.cod-hero .shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(5,8,18,.96) 8%,rgba(5,8,18,.72) 42%,rgba(5,8,18,.15) 75%),linear-gradient(0deg,rgba(5,8,18,.9),transparent 55%)}
.cod-hero .stripes{position:absolute;inset:0;opacity:.16;background:repeating-linear-gradient(115deg,transparent 0 14px,rgba(255,255,255,.5) 14px 15px)}
.cod-hero .inner{position:relative;padding:20px 28px 16px;width:100%;display:flex;gap:20px;align-items:flex-end}
.cod-kick{display:inline-block;font:700 11px Rajdhani,sans-serif;letter-spacing:4px;color:#0a0c10;background:${AMB};padding:3px 10px;margin-bottom:8px}
.cod-kick.t{background:${TEAL}}.cod-kick.m{background:${MAG};color:#fff}
.cod-title{font-family:Orbitron,Rajdhani,sans-serif;font-weight:800;font-size:44px;line-height:.95;letter-spacing:2px;color:#fff;text-shadow:0 2px 0 #000,0 0 26px rgba(255,179,65,.25);margin:0}
.cod-sub{color:#c6d2e6;font-size:14px;font-weight:600;letter-spacing:1px;margin-top:6px;max-width:640px}
.cod-meta{margin-left:auto;display:flex;gap:10px;align-items:flex-end}
.cod-stat{background:rgba(5,8,18,.78);border:1px solid rgba(255,255,255,.16);border-top:3px solid ${AMB};padding:8px 16px;min-width:110px;text-align:center}
.cod-stat small{display:block;font-size:10px;letter-spacing:2px;color:#9fb2cc}.cod-stat b{font-family:Orbitron,sans-serif;font-size:22px;color:#fff}
.cod-tabs{display:flex;gap:8px;margin:16px 0;flex-wrap:wrap}
.cod-tab{font:700 12px Rajdhani,sans-serif;letter-spacing:2px;color:#9fb2cc;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);padding:8px 16px;cursor:pointer;clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)}
.cod-tab.on{background:${AMB};color:#1a0d00;border-color:${AMB};box-shadow:0 0 18px rgba(255,179,65,.4)}
.cod-grid2{display:grid;grid-template-columns:300px 1fr;gap:16px}.cod-grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.cod-grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.cod-card{background:linear-gradient(180deg,#141c34,#0a0f22);border:1px solid rgba(255,255,255,.14);position:relative;clip-path:polygon(12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%,0 12px)}
.cod-card.sel{border-color:${AMB};box-shadow:0 0 0 1px ${AMB},0 0 26px rgba(255,179,65,.25)}
.cod-card .pic{height:92px;position:relative;overflow:hidden;border-bottom:1px solid rgba(255,255,255,.12);background-size:cover;background-position:center}
.cod-card .pic::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,transparent 30%,rgba(5,8,18,.85))}
.cod-card .bd{display:block;position:static;height:auto;background:none;padding:12px 14px}
.cod-card .nm{font-weight:700;font-size:17px;letter-spacing:1px}.cod-card .tp{font-size:11px;letter-spacing:2px;color:${AMB};font-weight:700}
.cbar{display:flex;gap:2px;margin-top:4px}.cbar i{height:7px;flex:1;background:rgba(255,255,255,.12)}.cbar i.f{background:${TEAL}}.cbar i.fa{background:${AMB}}.cbar i.fb{background:#6aa8ff}
.cstat{display:grid;grid-template-columns:52px 1fr 34px;gap:8px;align-items:center;font-size:11px;font-weight:700;letter-spacing:1.5px;color:#c6d2e6;margin-top:7px}
.cod-detail{background:linear-gradient(180deg,#151e38,#090d1d);border:1px solid rgba(46,242,208,.35);clip-path:polygon(16px 0,100% 0,100% calc(100% - 16px),calc(100% - 16px) 100%,0 100%,0 16px);padding:20px 22px;position:relative}
.cod-detail::before{content:'';position:absolute;left:0;top:0;bottom:0;width:4px;background:${AMB}}
.gunview{height:150px;background:radial-gradient(ellipse at 50% 65%,rgba(46,242,208,.18),transparent 60%),linear-gradient(180deg,#0b1126,#05070f);border:1px solid rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden;margin:12px 0}
.gunview::before{content:'';position:absolute;inset:0;background:repeating-linear-gradient(0deg,transparent 0 22px,rgba(255,255,255,.04) 22px 23px)}
.att-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:10px}
.att{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.14);border-top:3px solid ${TEAL};padding:8px 6px;text-align:center;font-size:11px;font-weight:700;letter-spacing:1px}
.att small{display:block;color:#9fb2cc;font-size:10px;margin-top:2px}.att.lock{opacity:.45;border-top-color:#55607a}
.podium{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;align-items:end;margin:6px 0 16px}
.pod{background:linear-gradient(180deg,#182142,#0a0f22);border:1px solid rgba(255,255,255,.15);border-top:4px solid #c6d2e6;text-align:center;padding:14px 10px 10px}
.pod.p1{border-top-color:${AMB};transform:scale(1.05);box-shadow:0 0 30px rgba(255,179,65,.25)}.pod .medal{width:54px;height:54px;margin:0 auto 8px;display:grid;place-items:center;font-family:Orbitron;font-weight:800;font-size:22px;color:#0a0c10;clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)}
.ltable{border:1px solid rgba(255,255,255,.14)}.lrow{display:grid;grid-template-columns:52px 1fr 110px 90px;gap:10px;align-items:center;padding:10px 14px;background:rgba(255,255,255,.03);border-bottom:1px solid rgba(255,255,255,.07);font-size:15px}
.lrow.hd{background:#0d1428;font-size:11px;letter-spacing:2px;color:#9fb2cc;font-weight:700}.lrow.me{background:rgba(255,179,65,.14);box-shadow:inset 3px 0 0 ${AMB}}
.passtrack{display:flex;gap:10px;overflow-x:auto;padding:14px 4px 18px}
.pTier{flex:0 0 132px;background:linear-gradient(180deg,#151d38,#090d1d);border:1px solid rgba(255,255,255,.14);border-top:4px solid #55607a;text-align:center;padding:12px 8px;position:relative}
.pTier.done{border-top-color:${TEAL}}.pTier.cur{border-color:${AMB};box-shadow:0 0 22px rgba(255,179,65,.3)}.pTier b{font-family:Orbitron;font-size:30px;display:block}
.evfeat{display:grid;grid-template-columns:1.2fr 1fr;gap:14px}
.evbig{min-height:220px;position:relative;overflow:hidden;border:1px solid rgba(255,61,129,.5);background-size:cover;background-position:center}
.evbig .tx{position:absolute;left:0;right:0;bottom:0;padding:16px;background:linear-gradient(0deg,rgba(4,6,14,.95),transparent)}
.crateStage{display:grid;grid-template-columns:1fr 320px;gap:18px;align-items:stretch}
.crateBox{background:radial-gradient(ellipse at 50% 70%,rgba(255,179,65,.22),transparent 62%),linear-gradient(180deg,#131a33,#070a16);border:1px solid rgba(255,179,65,.4);min-height:300px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;position:relative;overflow:hidden}
.crateBox .glowring{position:absolute;width:280px;height:280px;border:2px dashed rgba(255,179,65,.4);border-radius:50%;animation:spin 14s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.dropgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.drop{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.14);padding:10px;text-align:center;font-size:12px;font-weight:700}
.squad{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.slot{background:linear-gradient(180deg,#141c36,#080c1a);border:1px solid rgba(46,242,208,.3);min-height:190px;text-align:center;padding:16px 10px;position:relative;clip-path:polygon(12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%,0 12px)}
.slot.fill{border-color:${AMB}}.slot .face{width:64px;height:64px;margin:0 auto 8px;display:grid;place-items:center;font-family:Orbitron;font-weight:800;font-size:24px;background:linear-gradient(135deg,#2ef2d0,#1668a8);color:#04121a;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)}
.mailrow{display:grid;grid-template-columns:56px 1fr auto;gap:14px;align-items:center;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);border-left:4px solid ${TEAL};padding:14px 16px;margin-bottom:10px}
.chatbox{display:grid;grid-template-columns:220px 1fr;gap:14px}.chan{background:#0b1124;border:1px solid rgba(255,255,255,.12);padding:10px}.bubble{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);padding:8px 12px;margin-bottom:8px;font-size:14px}.bubble b{color:${TEAL}}
.setgrid{display:grid;grid-template-columns:320px 1fr;gap:16px}
.profcard{background:linear-gradient(180deg,#1a2342,#0a0f22);border:1px solid rgba(255,179,65,.45);padding:20px;text-align:center}
.switchrow{display:flex;align-items:center;justify-content:space-between;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.1);padding:12px 16px;margin-bottom:8px}
@media(max-width:900px){.cod-grid2,.evfeat,.crateStage,.setgrid,.chatbox{grid-template-columns:1fr}.cod-grid4{grid-template-columns:repeat(2,1fr)}.cod-title{font-size:32px}}
#rot{position:absolute;left:0;right:0;bottom:14px;text-align:center;font:600 13px Rajdhani,sans-serif;color:#9fb2cc;display:none}
@media (orientation:portrait){#rot{display:block}}
/* ===== TACTICAL / MILITARY OVERRIDE ===== */
#stage canvas.gl{filter:contrast(1.12) saturate(.86) brightness(.97)}
#scan{position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(0,0,0,.2) 0 1px,transparent 1px 3px)}
#rain{position:absolute;inset:-170px;pointer-events:none;opacity:.6}
#rain i{position:absolute;inset:0;background:repeating-linear-gradient(104deg,transparent 0 46px,rgba(190,210,235,.17) 46px 47px,transparent 47px 92px);animation:rn .5s linear infinite}
#rain i+i{background:repeating-linear-gradient(101deg,transparent 0 83px,rgba(190,210,235,.1) 83px 84px,transparent 84px 140px);animation:rn2 .85s linear infinite}
@keyframes rn{to{transform:translate(-36.3px,145.5px)}}
@keyframes rn2{to{transform:translate(-28.6px,147.2px)}}
#radar{position:absolute;left:262px;top:336px;width:128px;height:128px;border-radius:50%;pointer-events:none;border:1px solid rgba(255,138,31,.55);background:radial-gradient(circle,transparent 0 32%,rgba(255,138,31,.2) 33% 34%,transparent 35% 65%,rgba(255,138,31,.2) 66% 67%,transparent 68%),linear-gradient(rgba(255,138,31,.16),rgba(255,138,31,.16)) 50% 50%/100% 1px no-repeat,linear-gradient(90deg,rgba(255,138,31,.16),rgba(255,138,31,.16)) 50% 50%/1px 100% no-repeat}
#radar::before{content:'';position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 0deg,rgba(255,138,31,.5),transparent 70deg,transparent);animation:spin 3s linear infinite}
#radar b{position:absolute;width:5px;height:5px;border-radius:50%;background:#e0352b;box-shadow:0 0 6px #e0352b}
#radar span{position:absolute;left:-30px;right:-30px;bottom:-17px;text-align:center;font:700 9px Rajdhani,sans-serif;letter-spacing:2px;color:rgba(255,138,31,.85)}
.pn{--ac:#ff8a1f;background:linear-gradient(var(--ac),var(--ac)) left top/16px 2px no-repeat,linear-gradient(var(--ac),var(--ac)) left top/2px 16px no-repeat,linear-gradient(var(--ac),var(--ac)) right top/16px 2px no-repeat,linear-gradient(var(--ac),var(--ac)) right top/2px 16px no-repeat,linear-gradient(var(--ac),var(--ac)) left bottom/16px 2px no-repeat,linear-gradient(var(--ac),var(--ac)) left bottom/2px 16px no-repeat,linear-gradient(var(--ac),var(--ac)) right bottom/16px 2px no-repeat,linear-gradient(var(--ac),var(--ac)) right bottom/2px 16px no-repeat,linear-gradient(180deg,rgba(40,43,50,.95),rgba(9,10,13,.96));border:1px solid rgba(255,255,255,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 6px 18px rgba(0,0,0,.55)}
.pn:hover{filter:brightness(1.15);border-color:var(--ac);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 0 18px rgba(255,138,31,.45)}
.pn:active{transform:scale(.97)}
#pc{height:64px;width:250px;clip-path:polygon(0 0,100% 0,calc(100% - 22px) 100%,0 100%);padding:6px 30px 6px 10px}
.av{background:linear-gradient(180deg,#3a3d44,#121316);color:#ff8a1f;border:1px solid rgba(255,138,31,.5);clip-path:polygon(22% 0,100% 0,100% 78%,78% 100%,0 100%,0 22%)}
.lv{color:#ffc247}.pr{font-size:10px;letter-spacing:1.5px;color:#ff8a1f;background:rgba(255,138,31,.14);padding:0 5px}
.xp{height:4px}.xp i{background:linear-gradient(90deg,#ff8a1f,#ffc247)}
.pill{height:36px;min-width:128px;background:linear-gradient(180deg,rgba(22,24,28,.96),rgba(6,7,9,.96))}
.pill b{font:400 17px 'Russo One',sans-serif;letter-spacing:.5px;background:linear-gradient(180deg,#fff,#8f98a6);-webkit-background-clip:text;background-clip:text;color:transparent}
.cu{width:26px;height:22px;font:400 9px 'Russo One',sans-serif;letter-spacing:.5px;color:#0b0b0b;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)}
.cu.sp{background:linear-gradient(180deg,#ffd27a,#c98a1e)}.cu.cr{background:linear-gradient(180deg,#e3e9f0,#7d8794)}
.ib:hover{color:#ff8a1f;filter:drop-shadow(0 0 6px #ff8a1f)}.ib.fr:hover{color:#9be04a;filter:drop-shadow(0 0 6px #9be04a)}
.cd{height:66px}.cd.sel{border-color:#ff8a1f;box-shadow:0 0 0 1px #ff8a1f,0 0 22px rgba(255,138,31,.5)}
.cd .tx{letter-spacing:2px;font-size:15px}.cd .tx small{letter-spacing:1px}
.cd.om{--ac:#e0352b;border-color:rgba(224,53,43,.65);background:linear-gradient(180deg,rgba(66,10,10,.96),rgba(14,3,3,.97))}
#m_outbreak.sel{background:linear-gradient(180deg,rgba(120,18,18,.97),rgba(34,5,5,.98))}
.pb{position:absolute;left:12px;right:44px;bottom:7px;height:4px;background:rgba(255,255,255,.18)}.pb i{display:block;height:100%;background:linear-gradient(90deg,#ff8a1f,#ffc247)}
.dp{position:absolute;right:10px;bottom:9px;display:flex;gap:3px}.dp i{width:9px;height:9px;background:rgba(255,255,255,.2);clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}.dp i.on{background:#ff8a1f}.dp i.cur{background:#ffc247;animation:lv 1s infinite}
.lk{position:absolute;right:10px;bottom:8px;color:#ff8a1f}
.rb{position:absolute;right:8px;bottom:7px;padding:1px 8px;font:400 10px 'Russo One',sans-serif;letter-spacing:1px;color:#1a1204;background:linear-gradient(180deg,#fff0b8,#d99a22 55%,#8a5a0c);clip-path:polygon(6px 0,100% 0,calc(100% - 6px) 100%,0 100%)}
.lvdot{position:absolute;right:10px;bottom:8px;display:flex;gap:5px;align-items:center;font:800 10px Rajdhani,sans-serif;letter-spacing:1.5px}
.live{display:inline-block;width:7px;height:7px;border-radius:50%;background:#e0352b;box-shadow:0 0 8px #e0352b;animation:lv 1s infinite}
@keyframes lv{50%{opacity:.25}}
.mini{width:200px;height:30px;display:flex;align-items:center;gap:8px;padding:0 12px;font:700 12px Rajdhani,sans-serif;letter-spacing:2px}
.nb{width:150px;height:52px;font-family:'Saira Stencil One',Rajdhani,sans-serif;font-weight:400;font-size:16px;letter-spacing:2px}
.nb::after{background:#ff8a1f;box-shadow:0 0 8px #ff8a1f}
#shop,#chat .tm{font-family:'Saira Stencil One',Rajdhani,sans-serif;font-weight:400}
#modeTag{border-color:rgba(255,138,31,.6);color:#ff8a1f;background:rgba(8,8,9,.85);letter-spacing:3px}
#go{width:236px;height:66px;background:linear-gradient(180deg,#ffa23f,#ff6a00 60%,#c44a00);color:#120800;font-family:'Saira Stencil One',Rajdhani,sans-serif;font-weight:400;font-size:30px;letter-spacing:6px;flex-direction:column;gap:0;clip-path:polygon(0 0,100% 0,100% calc(100% - 16px),calc(100% - 16px) 100%,0 100%);overflow:hidden;box-shadow:0 0 30px rgba(255,106,0,.5)}
#go::before{content:'';position:absolute;inset:-6px 0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.2) 0 2px,transparent 2px 5px);animation:scn 1s linear infinite;pointer-events:none}
#go>*{position:relative}#goT{line-height:1}#goS{font:700 9px Rajdhani,sans-serif;letter-spacing:3px;opacity:.85;margin-top:3px}
@keyframes scn{to{transform:translateY(5px)}}
.to{border-color:#ff8a1f;color:#ffe2c4}
/* page shell + one accent per page */
.mb{background:linear-gradient(180deg,#14161a,#08090b);border-top-color:var(--pc,#ff8a1f)}
.mh{background:linear-gradient(90deg,#15171b,#0b0c0e 60%,#15110c);border-bottom-color:var(--pc,#ff8a1f)}
.mh .ttl{font-family:'Saira Stencil One',Rajdhani,sans-serif;font-weight:400;letter-spacing:5px}
.hudw{border-color:var(--pc,#ff8a1f);color:var(--pc,#ff8a1f)}.hudw b{font-family:'Russo One',sans-serif;font-weight:400}
.cx:hover{background:var(--pc,#ff8a1f);color:#0a0a0a}
.mc{--pc:#ff8a1f}
.mc.pg-loadout{--pc:#c9d94a;background-color:#0b0d0a}.mc.pg-locker{--pc:#d98b3a;background-color:#0e0b08}.mc.pg-challenges{--pc:#ffb020;background-color:#0d0a06}.mc.pg-shop{--pc:#f2b632;background-color:#0e0c08}.mc.pg-crew{--pc:#5aa7ff;background-color:#080b10}.mc.pg-ranks{--pc:#ff8a1f;background-color:#0f0b07}.mc.pg-workshop{--pc:#35d6c8;background-color:#070d0d}.mc.pg-pass{--pc:#ffd23f;background-color:#0e0c06}.mc.pg-events{--pc:#e0352b;background-color:#100808}.mc.pg-crate{--pc:#b08cff;background-color:#0b0910}.mc.pg-mail{--pc:#6ec6ff;background-color:#070c10}.mc.pg-team{--pc:#9be04a;background-color:#090d08}.mc.pg-settings{--pc:#c9d2de;background-color:#0c0d0f}.mc.pg-chat{--pc:#58d68d;background-color:#070d0a}
.mc .cod-kick,.mc .cod-kick.t,.mc .cod-kick.m{background:var(--pc);color:#0a0a0a}
.mc .cod-hero{border-bottom-color:var(--pc)}
.mc .cod-tab.on{background:var(--pc);border-color:var(--pc);color:#0a0a0a}
.mc .cod-stat{border-top-color:var(--pc)}.mc .cod-stat b{font-family:'Russo One',sans-serif;font-weight:400}
.mc .cod-detail{border-color:var(--pc)}.mc .cod-detail::before{background:var(--pc)}
.mc .mailrow{border-left-color:var(--pc)}
.mc .cbar i.f{background:var(--pc)}.mc .bar i{background:var(--pc)}
.mc .att{border-top-color:var(--pc)}.mc .secT{border-bottom-color:var(--pc);font-family:'Saira Stencil One',Rajdhani,sans-serif;font-weight:400}
.mc .tg{color:var(--pc)}
.mc button:not(.alt):not(.ghost):not(.offb){background:var(--pc)}
.mc .cod-card.sel{border-color:var(--pc);box-shadow:0 0 0 1px var(--pc)}
.mc .opcard.sel,.mc .swb.on{border-color:var(--pc);box-shadow:0 0 0 1px var(--pc)}
.mc .pTier.cur{border-color:var(--pc)}
.mc .cod-title{font-family:'Saira Stencil One',Rajdhani,sans-serif;font-weight:400;letter-spacing:3px}
/* per-page layout differences */
.pg-loadout .cod-hero{min-height:150px}.pg-shop .cod-hero{min-height:196px}.pg-locker .cod-hero{min-height:168px}.pg-challenges .cod-hero{min-height:150px}
.pg-ranks .cod-hero .inner{flex-direction:column;align-items:center;text-align:center;gap:10px}.pg-ranks .cod-meta{margin:0 auto}
.pg-crate .cod-hero{text-align:center}.pg-crate .cod-hero .inner{flex-direction:column;align-items:center;gap:10px}.pg-crate .cod-meta{margin:0 auto}
.pg-workshop .cod-hero .stripes{background:repeating-linear-gradient(-45deg,rgba(255,210,60,.55) 0 14px,transparent 14px 28px);opacity:.2}
.pg-pass .cod-hero .stripes{background:repeating-linear-gradient(90deg,rgba(255,255,255,.45) 0 2px,transparent 2px 42px);opacity:.18}
.pg-events .cod-hero .stripes{background:repeating-linear-gradient(0deg,rgba(224,53,43,.7) 0 2px,transparent 2px 10px);opacity:.3}
.pg-team .cod-hero .stripes{background:repeating-linear-gradient(135deg,rgba(155,224,74,.5) 0 10px,transparent 10px 30px);opacity:.22}
.pg-crew .cod-hero .shade{background:linear-gradient(270deg,rgba(4,6,10,.96) 8%,rgba(4,6,10,.72) 45%,rgba(4,6,10,.15) 80%)}
.pg-chat .cod-hero{min-height:112px}.pg-mail .cod-hero{min-height:126px}.pg-settings .cod-hero{min-height:126px}
.pg-chat .cod-hero .inner,.pg-mail .cod-hero .inner,.pg-settings .cod-hero .inner{padding:12px 28px}
.pg-ranks .cod-card,.pg-chat .cod-card{clip-path:none;border-top:3px solid var(--pc)}
.pg-events .cod-card{border-left:4px solid var(--pc)}
.pg-loadout .cod-card .pic{height:72px}
.pg-theater .cod-hero{min-height:96px;padding:12px 20px}
.pg-theater .cod-hero .inner{padding:10px 24px 12px}
.pg-theater .cod h4{margin:10px 0 6px}
.pg-theater .cod-tabs{margin:6px 0}
.pg-theater .cod-card .pic{height:44px}
.pg-theater .cod-card .bd{padding:10px 12px}
/* daily login + unlock / reveal effects */
.dl{display:grid;grid-template-columns:repeat(7,1fr);gap:8px}
.dl .d{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.14);border-top:3px solid #55607a;padding:10px 6px;text-align:center}
.dl .d.past{border-top-color:var(--pc);opacity:.6}.dl .d.cur{border-color:var(--pc);box-shadow:0 0 18px rgba(255,255,255,.12)}
.dl .d small{font-size:10px;letter-spacing:2px;color:#9fb2cc}.dl .d b{display:block;font-size:26px;color:var(--pc)}.dl .d span{font-size:12px;font-weight:700}.dl .d i{font-style:normal;color:var(--pc);display:block;margin-top:6px}
.unl{position:absolute;inset:0;z-index:8;display:grid;place-items:center;background:rgba(0,0,0,.62);animation:tin .15s}
.unl .ico{color:#ff8a1f;animation:unl .7s ease-in-out}.unl .tx{position:absolute;top:62%;font:400 14px 'Saira Stencil One',sans-serif;letter-spacing:5px;color:#fff}
.unl .ring{position:absolute;width:150px;height:150px;border:2px solid #ff8a1f;border-radius:50%;animation:spin 1s linear infinite}
@keyframes unl{0%{transform:rotate(0)}25%{transform:rotate(-18deg) scale(1.1)}50%{transform:rotate(14deg)}75%{transform:rotate(-6deg)}100%{transform:rotate(0)}}
.rvl{position:absolute;inset:0;z-index:8;display:grid;place-items:center;background:radial-gradient(circle,rgba(255,138,31,.35),rgba(0,0,0,.88) 60%);animation:tin .2s}
.rvl .burst{color:#ffc247;animation:bst .6s ease-out}.rvl .amt{position:absolute;top:60%;font:400 40px 'Russo One',sans-serif;color:#fff;text-shadow:0 0 24px #ff8a1f}
.rvl .lbl{position:absolute;top:72%;font:400 13px 'Saira Stencil One',sans-serif;letter-spacing:5px;color:#ff8a1f}
@keyframes bst{0%{transform:scale(.3) rotate(-20deg)}60%{transform:scale(1.25) rotate(6deg)}100%{transform:scale(1)}}
`;
if (!document.getElementById('nr-fonts')) { font.id = 'nr-fonts'; document.head.appendChild(font); }
css.id = 'nr-lobby-css';
const oldCss = document.getElementById('nr-lobby-css');
if (oldCss) oldCss.remove();
document.head.appendChild(css);

/* ---------------- DOM (built by JS) ---------------- */
const stage = document.createElement('div'); stage.id = 'stage';
const cv = document.createElement('canvas'), g = cv.getContext('2d');
const vg = document.createElement('div'); vg.className = 'vg';
const ui = document.createElement('div'); ui.id = 'nr-ui';
const modalEl = document.createElement('div'); modalEl.id = 'modal';
const rot = document.createElement('div'); rot.id = 'rot'; rot.textContent = 'Rotate your device to landscape for the full lobby view';
stage.append(cv, vg, ui, modalEl); host.append(stage, rot);

const card = (a, n, sub, ic, c, tag, id, extra, cls) => `<div class="pn cd ${cls || ''}" data-a="${a}"${id ? ` id="${id}"` : ''}><div class="art" style="background:linear-gradient(110deg,${c}66,transparent 72%)"></div><div class="ic" style="color:${c}">${ico(ic, 30)}</div>${tag ? `<div class="tag">${tag}</div>` : ''}<div class="tx"><small>${sub}</small>${n}</div>${extra || ''}</div>`;
ui.innerHTML = `
<div id="pc" class="pn" data-a="open:settings"><div class="av"><svg width="26" height="26" viewBox="0 0 24 24"><path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z" fill="#ff8a1f"/></svg></div><div style="flex:1;min-width:0"><div id="nm"></div><div class="lv"><span class="pr">★ PRESTIGE 1</span><span id="lv"></span></div><div class="xp"><i id="xp"></i></div></div></div>
<div id="top" class="fx">
  <div class="pn pill" data-a="open:shop"><span class="cu sp">SP</span><b id="cr"></b></div>
  <div class="pn pill" data-a="open:shop"><span class="cu cr">CR</span><b id="sh"></b></div>
  <div class="pn ib add" data-a="plus">${ico('plus', 20)}</div>
  <div class="pn ib" data-a="open:mail">${ico('mail')}<span class="bd" id="bm"></span></div>
  <div class="pn ib fr" data-a="open:team">${ico('users')}<span class="bd" id="bf"></span></div>
  <div class="pn ib" data-a="open:settings">${ico('gear')}</div>
</div>
<div id="L" class="fx">
  ${card('open:pass', 'BATTLE PASS', '<span id="ls0"></span>', 'ticket', AMB, '', '', '<div class="pb"><i id="bpx"></i></div>')}
  ${card('open:events', 'OPERATIONS', '<span id="ls1"></span>', 'calendar', MAG, 'LIVE', '', '<div class="dp">' + [1, 2, 3, 4, 5, 6, 7].map(d => `<i class="${d < 3 ? 'on' : d === 3 ? 'cur' : ''}"></i>`).join('') + '</div>')}
  ${card('open:crate', 'SUPPLY DROP', '<span id="ls2"></span>', 'crate', TEAL, '', '', `<div class="lk">${ico('lock', 15)}</div>`)}
  <div class="pn mini" data-a="open:crew">${ico('shield', 16)}CREW HQ</div>
  <div class="pn mini" data-a="open:ranks">${ico('trophy', 16)}RANKINGS</div>
  <div class="pn mini" data-a="open:servers">${ico('target', 16)}MP SERVERS</div>
  <div class="pn mini" data-a="open:theater">${ico('flag', 16)}THEATER MAP</div>
</div>
<div id="R" class="fx">
  ${card('mode:br', MODES.br.n, MODES.br.s, 'drop', TEAL, '', 'm_br', '<div class="lvdot"><i class="live"></i>DUSTHAVEN</div>')}
  ${card('mode:tdm', MODES.tdm.n, MODES.tdm.s, 'target', AMB, '', 'm_tdm')}
  ${card('open:theater', 'ALL MODES', Object.keys(MODES).length + ' modes · ' + MAP_ORDER.length + ' maps', 'flag', '#8a94a6', '', 'm_all')}
  ${card('mode:outbreak', MODES.outbreak.n, MODES.outbreak.s, 'skull', MAG, 'LIMITED', 'm_outbreak', '', 'om')}
</div>
<div id="shop" class="pn" data-a="open:shop">${ico('cart', 24)}STORE</div>
<div id="chat" class="fx"><div class="pn ib" data-a="open:chat">${ico('chat')}</div><input id="chatIn" maxlength="80" placeholder="COMMS: Welcome to the forward base, operator."><div class="pn tm" data-a="open:team">${ico('flag')}SQUAD</div></div>
<div id="nav" class="fx">
  <div class="pn nb" data-a="open:loadout">${ico('gun')}ARMORY</div>
  <div class="pn nb" data-a="open:locker">${ico('vest')}LOCKER</div>
  <div class="pn nb" data-a="open:challenges">${ico('medal')}CHALLENGES</div>
  <div class="pn nb" data-a="open:shop">${ico('cart')}STORE</div>
</div>
<div id="modeTag" class="pn" data-a="open:theater" style="cursor:pointer" title="Select Map Theater"></div>
<div id="go" data-a="deploy"><span id="goT">PLAY</span><small id="goS">FIND MATCH</small></div>
<div id="radar"><b style="left:38%;top:30%"></b><b style="left:64%;top:58%"></b><b style="left:30%;top:66%"></b><span>SECTOR 7G · GRID 44.2N</span></div>
<div id="mm"></div><div id="toasts"></div>`;
const scan = document.createElement('div'); scan.id = 'scan';
const rainEl = document.createElement('div'); rainEl.id = 'rain'; rainEl.innerHTML = '<i></i><i></i>';
stage.insertBefore(rainEl, vg); stage.insertBefore(scan, vg);

/* ---------------- UI logic ---------------- */
function toast(m) { const d = document.createElement('div'); d.className = 'to'; d.textContent = m; $('#toasts').append(d); setTimeout(() => d.remove(), 2400); }
function badge(id, n) { const b = $(id); b.textContent = n; b.style.display = n ? 'grid' : 'none'; }
function refresh() {
  $('#nm').textContent = S.name; $('#lv').textContent = 'LV ' + S.level; $('#xp').style.width = S.xp * 100 + '%';
  $('#cr').textContent = fmt(S.credits); $('#sh').textContent = fmt(S.shards);
  $('#ls0').textContent = 'Tier ' + S.tier + ' · ' + Math.round(S.xp * 100) + '% XP'; const bp = $('#bpx'); if (bp) bp.style.width = S.xp * 100 + '%';
  $('#ls1').textContent = 'Day ' + S.loginDay + '/7 login'; $('#ls2').textContent = Date.now() >= S.crateAt ? 'Ready to unlock' : 'Recharging…';
  for (const k in MODES) $('#m_' + k)?.classList.toggle('sel', S.mode === k);
  const mMeta = MAPS[deployConfig(S).mapId] || MAPS.market;
  $('#modeTag').textContent = mMeta.name + ' · ' + MODES[S.mode].n;
  $('#goS').textContent = 'DEPLOY · ' + mMeta.name;
  badge('#bm', MAIL.filter((m, i) => m.r && !S.mail.includes(i)).length); badge('#bf', S.squad.length);
}
const bar = (v, c = TEAL) => `<div class="bar"><i style="width:${Math.min(100, v)}%;background:${c}"></i></div>`;
const row = (ic, main, right, c = TEAL) => `<div class="row" style="border-color:${c}"><div style="color:${c};display:grid">${ico(ic, 26)}</div><div class="rm">${main}</div>${right || ''}</div>`;
const stats = (w, lv) => `<div class="st">DMG${bar(w.d + lv * 2)}RATE${bar(w.r, AMB)}ACC${bar(w.a + lv * 2, '#6aa8ff')}</div>`;
const seg = (v, cls = '') => { let s = ''; const n = Math.round(Math.min(100, v) / 5); for (let i = 0; i < 20; i++) s += `<i class="${i < n ? 'f ' + cls : ''}"></i>`; return `<div class="cbar">${s}</div>`; };
const GDESC = {vx9:'Balanced assault platform. Reliable at mid range, fast handling.', hal:'Long-range marksman. One-shot headshots, slow cycle.', wasp:'Bullet hose for close quarters. Shreds inside 15m.', ogre:'Suppressive heavy. Huge mag, holds lanes all day.', kr9:'Accurate DMR. Two-tap at range, steady recoil.', moss:'Pump shotgun. Doorways become your territory.', fenn:'Rapid SMG. Run-and-gun duels, hungry mag.', bulwark:'Belt-fed LMG. Slow boots, endless fire.'};
const EVD = [
  {id:'rally', t:'DUSTLINE RALLY', d:'Win 5 Skirmish matches. Bonus XP all weekend.', p:60, rw:'Epic dye + ◈1,500', time:'2D 14H LEFT', c:MAG, bg:'linear-gradient(110deg,#3a1030,#131a3a)'},
  {id:'signal', t:'SIGNAL HUNT', d:'Collect 30 beacons in Dropzone.', p:35, rw:'◆60 + Weapon charm', time:'5D 08H LEFT', c:TEAL, bg:'linear-gradient(110deg,#0a2e33,#131a3a)'},
  {id:'night', t:'LONG NIGHT', d:'Survive 10 Outbreak waves with your crew.', p:80, rw:'Legendary emblem', time:'ENDS SOON', c:AMB, bg:'linear-gradient(110deg,#3a2708,#1a1030)'}
];
let shopTab = 'all', chatChan = 'World', crateFx = false;
const artFor = (c) => `linear-gradient(115deg,rgba(5,8,18,.1),rgba(5,8,18,.65)),radial-gradient(circle at 78% 30%,${c}55,transparent 62%),repeating-linear-gradient(135deg,rgba(255,255,255,.07) 0 8px,transparent 8px 16px),linear-gradient(180deg,#1a2344,#070b18)`;
const heroSec = (kick, kcls, title, sub, meta, bg) => `<div class="cod-hero"><div class="bg" style="background:${bg}"></div><div class="stripes"></div><div class="shade"></div><div class="inner"><div><span class="cod-kick ${kcls}">${kick}</span><h2 class="cod-title">${title}</h2><div class="cod-sub">${sub}</div></div><div class="cod-meta">${meta || ''}</div></div></div>`;
const loginHTML = () => `<h4 style="margin-top:16px">DAILY LOGIN — DAY ${S.loginDay}/7</h4><div class="dl">` + [1, 2, 3, 4, 5, 6, 7].map(d => { const past = d < S.loginDay || (d === S.loginDay && S.loginClaimed), cur = d === S.loginDay && !S.loginClaimed;
  return `<div class="d${past ? ' past' : ''}${cur ? ' cur' : ''}"><small>DAY ${d}</small><b>${d % 2 ? '◈' : '◆'}</b><span>${d === 7 ? '◆60' : d % 2 ? '◈300' : '◆10'}</span>${past ? '<i>✓</i>' : cur ? '<button class="alt" data-a="login">CLAIM</button>' : `<i>${ico('lock', 12)}</i>`}</div>`; }).join('') + '</div>';
const V = {
  loadout: () => {
    const w0 = GUNS.find(x => x.id === S.equip), lv0 = S.tune[S.equip] || 0;
    const atts = [['OPTIC', lv0 >= 1], ['MUZZLE', lv0 >= 2], ['BARREL', lv0 >= 3], ['GRIP', lv0 >= 4], ['MAG', lv0 >= 5]];
    return heroSec('ARMORY // PRIMARY', '', 'LOADOUT', GDESC[w0.id] + ' — tuned to MK ' + lv0 + ' / 5. Pick a platform, inspect it, take it to the deck.', `<div class="cod-stat"><small>EQUIPPED</small><b>${w0.n.split(' ')[0]}</b></div><div class="cod-stat"><small>RANKED READY</small><b style="color:${AMB}">MK ${lv0}</b></div>`, artFor(AMB)) +
    `<div class="cod"><div class="cod-tabs"><span class="cod-tab on">PRIMARY</span><span class="cod-tab" data-a="open:workshop">GUNSMITH</span><span class="cod-tab" data-a="open:shop">BLUEPRINTS</span></div>
    <div class="cod-grid2"><div style="display:flex;flex-direction:column;gap:10px">` +
    GUNS.map(w => { const own = S.owned.includes(w.id), lv = S.tune[w.id] || 0;
      return `<div class="cod-card${S.equip === w.id ? ' sel' : ''}" data-a="${own ? 'equip:' + w.id : 'open:shop'}"><div class="pic" style="background:${artFor(w.id === 'hal' ? '#6aa8ff' : w.id === 'wasp' ? TEAL : w.id === 'ogre' ? MAG : AMB)}"><div style="position:absolute;left:14px;bottom:8px;z-index:2;color:#fff;opacity:.95">${ico('gun', 54)}</div><div style="position:absolute;right:10px;top:8px;z-index:2" class="tp">${w.t.toUpperCase()}</div></div><div class="bd"><div class="nm">${w.n} ${lv ? '<span class="tp">· MK ' + lv + '</span>' : ''}</div><div class="cstat"><span>DMG</span>${seg(w.d + lv * 2)}<b>${w.d + lv * 2}</b></div><div class="cstat"><span>RATE</span>${seg(w.r, 'fa')}<b>${w.r}</b></div><div class="cstat"><span>ACC</span>${seg(w.a + lv * 2, 'fb')}<b>${w.a + lv * 2}</b></div><div style="margin-top:10px;display:flex;gap:8px;align-items:center">${S.equip === w.id ? `<span class="tg">${ico('check', 14)} EQUIPPED</span>` : own ? `<button data-a="equip:${w.id}">EQUIP</button>` : `<span class="tg off">${ico('lock', 13)} LOCKED · ◈${fmt(w.p)}</span>`}${!own ? `<button class="alt" data-a="buy:${w.id}">UNLOCK</button>` : ''}</div></div></div>`; }).join('') +
    `</div><div><div class="cod-detail"><span class="cod-kick">INSPECT // ${w0.t.toUpperCase()}</span><div style="font-family:Orbitron;font-size:30px;font-weight:800">${w0.n}</div><div class="tp" style="color:${AMB};font-weight:700;letter-spacing:2px;font-size:12px">MK ${lv0} · ${S.owned.includes(w0.id) ? 'OWNED' : 'LOCKED'} · RANGE ${w0.bl}m</div>
    <div class="gunview"><div style="color:#fff;opacity:.95;transform:scaleX(1.15)">${ico('gun', 110)}</div><div style="position:absolute;left:12px;top:10px;font:700 10px Rajdhani;letter-spacing:2px;color:${TEAL}">● LIVE PREVIEW</div><div style="position:absolute;right:12px;bottom:10px;font:700 11px Rajdhani;letter-spacing:2px;color:${AMB}">CAL .45 // AUTO</div></div>
    <div class="cstat"><span>DAMAGE</span>${seg(w0.d + lv0 * 2)}<b>${w0.d + lv0 * 2}</b></div><div class="cstat"><span>FIRE RATE</span>${seg(w0.r, 'fa')}<b>${w0.r}</b></div><div class="cstat"><span>ACCURACY</span>${seg(w0.a + lv0 * 2, 'fb')}<b>${w0.a + lv0 * 2}</b></div><div class="cstat"><span>RANGE</span>${seg(w0.bl / 2)}<b>${w0.bl}</b></div>
    <h4>ATTACHMENTS — ${lv0}/5 UNLOCKED</h4><div class="att-grid">` + atts.map(a => `<div class="att${a[1] ? '' : ' lock'}">${a[0]}<small>${a[1] ? 'MK FITTED' : 'LOCKED'}</small></div>`).join('') + `</div>
    <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap"><button class="alt big" data-a="open:workshop">OPEN GUNSMITH</button><button class="ghost" data-a="open:shop">GET BLUEPRINTS</button></div></div>
    <div class="cod-card" style="margin-top:12px"><div class="bd"><div class="tp">SCOUT REPORT</div><div style="font-size:14px;color:#c6d2e6;margin-top:4px">VX line dominates mid-lane on Skyport. Pair ${w0.n} with a fast secondary and push B lane after the first drone sweep.</div></div></div></div></div></div>`;
  },
  shop: () => {
    const un = GUNS.filter(w => !S.owned.includes(w.id));
    const list = shopTab === 'weapons' ? un : shopTab === 'dyes' ? [] : shopTab === 'credits' ? [] : un;
    return heroSec('BLACK MARKET // SEASON 3', 'm', 'SHOP', 'Blueprints, dyes and shard packs. Wallet: ◈' + fmt(S.credits) + ' · ◆' + fmt(S.shards) + '. New stock every deploy.', `<div class="cod-stat"><small>CREDITS</small><b>◈${fmt(S.credits)}</b></div><div class="cod-stat"><small>SHARDS</small><b>◆${fmt(S.shards)}</b></div>`, artFor(MAG)) +
    `<div class="cod"><div class="cod-card sel" style="margin-top:16px"><div class="pic" style="height:120px;background:${artFor(AMB)}"><div style="position:absolute;left:18px;bottom:10px;z-index:2"><span class="cod-kick">LIMITED // 24H</span><div style="font-family:Orbitron;font-weight:800;font-size:26px;color:#fff">OGRE LMG — EMBER BLUEPRINT</div><div style="color:#ffe2b0;font-weight:700">Hold lanes. Own the night. ◈8,000</div></div><div style="position:absolute;right:18px;bottom:14px;z-index:2"><button class="alt big" data-a="buy:ogre">BUY NOW</button></div></div></div>
    <div class="cod-tabs">${[['all', 'ALL'], ['weapons', 'BLUEPRINTS'], ['dyes', 'DYES'], ['credits', 'CREDITS']].map(t => `<span class="cod-tab${shopTab === t[0] ? ' on' : ''}" data-a="stab:${t[0]}">${t[1]}</span>`).join('')}</div>
    <div class="cod-grid4">` +
    (shopTab === 'dyes' || shopTab === 'all' ? DYES.map((d, i) => `<div class="cod-card${S.scarf === d[1] ? ' sel' : ''}" data-a="dye:${i}"><div class="pic" style="background:${artFor(d[1])};height:76px"><div style="position:absolute;left:12px;bottom:6px;z-index:2;font-weight:800;letter-spacing:2px">${d[0].toUpperCase()} DYE</div></div><div class="bd"><div style="font-size:13px;color:#9fb2cc">${S.scarf === d[1] ? 'EQUIPPED ON SCARF' : S.dyes.includes(d[1]) ? 'OWNED — TAP TO WEAR' : '◆' + d[2] + ' — TAP TO BUY + WEAR'}</div></div></div>`).join('') : '') +
    (shopTab === 'credits' || shopTab === 'all' ? `<div class="cod-card"><div class="pic" style="background:${artFor(TEAL)};height:76px"><div style="position:absolute;left:12px;bottom:6px;z-index:2;font-weight:800;letter-spacing:2px">SHARD STACK</div></div><div class="bd"><div class="nm">◆50 Shards</div><button data-a="plus" style="margin-top:8px">CLAIM FREE</button></div></div><div class="cod-card"><div class="pic" style="background:${artFor(AMB)};height:76px"><div style="position:absolute;left:12px;bottom:6px;z-index:2;font-weight:800;letter-spacing:2px">CREDIT CACHE</div></div><div class="bd"><div class="nm">◈2,000 Credits</div><div style="font-size:13px;color:#9fb2cc">Earn in matches + crates</div><button class="alt" style="margin-top:8px" data-a="deploy">EARN IN MATCH</button></div></div>` : '') +
    (shopTab !== 'dyes' && shopTab !== 'credits' ? (list.map(w => `<div class="cod-card"><div class="pic" style="background:${artFor(AMB)}"><div style="position:absolute;left:12px;bottom:6px;z-index:2;color:#fff">${ico('gun', 46)}</div><div class="tp" style="position:absolute;right:10px;top:8px;z-index:2">${w.t.toUpperCase()}</div></div><div class="bd"><div class="nm">${w.n}</div><div style="font-size:12px;color:#9fb2cc">${GDESC[w.id]}</div><div style="display:flex;gap:8px;margin-top:10px;align-items:center"><button class="alt" data-a="buy:${w.id}">◈ ${fmt(w.p)}</button><span class="tg">${w.d} DMG · ${w.r} ROF</span></div></div></div>`).join('') || `<div class="cod-card"><div class="bd"><div class="nm">ARSENAL COMPLETE</div><div style="color:#9fb2cc">All blueprints owned. Tune them in the Workshop.</div><button style="margin-top:8px" data-a="open:workshop">TO WORKSHOP</button></div></div>`) : '') +
    `</div></div>`;
  },
  crew: () => heroSec('CLAN // NIGHT HERON', '', 'CREW', 'Rank #214 · 27/40 operatives · motto: “Hold the sky.” Weekly goal resets in 3 days.', `<div class="cod-stat"><small>CREW LV</small><b>12</b></div><div class="cod-stat"><small>WEEKLY</small><b>${S.crew}/1K</b></div>`, artFor(TEAL)) +
    `<div class="cod"><div class="cod-grid2" style="margin-top:16px"><div class="profcard"><div style="width:84px;height:84px;margin:0 auto;display:grid;place-items:center;background:linear-gradient(135deg,#ffb341,#ff3d81);clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);font-size:36px">◈</div><div style="font-family:Orbitron;font-weight:800;font-size:22px;margin-top:8px">NIGHT HERON</div><div style="color:${MAG};font-weight:700;letter-spacing:3px;font-size:12px">FEAR THE QUIET WINGS</div><div style="text-align:left;margin-top:12px"><div class="cstat"><span>WEEKLY</span>${seg(S.crew / 10, 'fa')}<b>${Math.round(S.crew / 10)}%</b></div></div><button class="alt big" style="width:100%;margin-top:12px" data-a="donate">DONATE ◈500 (+60)</button><div style="font-size:12px;color:#9fb2cc;margin-top:6px">Top donor this week: Nyx_Vale</div></div>
    <div><h4 style="margin-top:0">ROSTER — ONLINE FIRST</h4>` + FR.map((f, i) => `<div class="mailrow"><div class="face" style="width:44px;height:44px;display:grid;place-items:center;background:${f.on ? TEAL : '#3a4358'};color:#04121a;font-weight:800;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)">${f.n[0]}</div><div><b>${f.n}</b> <small style="color:${f.on ? TEAL : '#8794ad'}">● ${f.on ? 'ONLINE' : 'OFFLINE'}</small><div style="font-size:12px;color:#9fb2cc">${i === 0 ? 'LEADER' : i === 1 ? 'CO-LEADER' : 'OPERATIVE'} · ${(4 - i) * 310} pts</div></div>${f.on ? `<button data-a="inv:${f.n}">${S.squad.includes(f.n) ? 'IN SQUAD' : 'INVITE'}</button>` : '<span class="tg off">AWAY</span>'}</div>`).join('') + `</div></div></div>`,
  ranks: () => {
    const l = [['Vesper', 9820, '▲'], ['Kiln_Fox', 9415, '▲'], ['Marrow', 8990, '▼'], ['Nyx_Vale', 8120, '▲'], ['Oda-3', 7644, '—'], ['Brakk', 6980, '▼'], ['Sable', 6312, '▲']]; l.push([S.name, 2400 + S.level * 120, '▲', 1]); l.sort((a, b) => b[1] - a[1]);
    const top = l.slice(0, 3);
    return heroSec('SEASON 3 // GOLD II', '', 'RANKINGS', 'Top 250 make Diamond. You are #' + (l.findIndex(p => p[3]) + 1) + ' on this board — ' + fmt(2400 + S.level * 120) + ' pts. Win ranked to climb.', `<div class="cod-stat"><small>YOUR PTS</small><b>${fmt(2400 + S.level * 120)}</b></div><div class="cod-stat"><small>TOP CUT</small><b>9,820</b></div>`, artFor(AMB)) +
    `<div class="cod"><div class="podium" style="margin-top:16px">` + top.map((p, i) => `<div class="pod${i === 0 ? ' p1' : ''}"><div class="medal" style="background:${i === 0 ? AMB : i === 1 ? '#c6d2e6' : '#c98a4a'}">${i + 1}</div><b>${esc(p[0])}</b><div style="color:${AMB};font-family:Orbitron;font-weight:800;font-size:20px">${fmt(p[1])}</div><div style="font-size:11px;color:#9fb2cc;letter-spacing:2px">${p[2]} ${i === 0 ? 'CHAMPION' : i === 1 ? 'CONTENDER' : 'CHASER'}</div></div>`).join('') + `</div>
    <div class="ltable"><div class="lrow hd"><span>RANK</span><span>OPERATIVE</span><span>SCORE</span><span>TREND</span></div>` + l.map((p, i) => `<div class="lrow${p[3] ? ' me' : ''}"><b style="color:${i < 3 ? AMB : '#fff'};font-family:Orbitron">#${i + 1}</b><b>${esc(p[0])} ${p[3] ? '<span class="cod-kick" style="font-size:9px;margin:0">YOU</span>' : ''}</b><span style="color:${AMB};font-weight:800">${fmt(p[1])}</span><span style="color:${p[2] === '▲' ? TEAL : '#8794ad'}">${p[2]}</span></div>`).join('') + `</div><p class="mu">Board refreshes after every ranked match. Rewards drop at season end.</p></div>`;
  },
  workshop: () => {
    const w = GUNS.find(x => x.id === S.equip), lv = S.tune[w.id] || 0, nx = Math.min(5, lv + 1);
    return heroSec('GUNSMITH // BENCH 02', 't', 'WORKSHOP', 'Tune ' + w.n + ' from MK ' + lv + ' to MK ' + nx + '. Each level: +2 DMG, +2 ACC. Parts cost credits.', `<div class="cod-stat"><small>CURRENT</small><b>MK ${lv}</b></div><div class="cod-stat"><small>NEXT</small><b style="color:${TEAL}">MK ${nx}</b></div>`, artFor(TEAL)) +
    `<div class="cod"><div class="cod-grid2" style="margin-top:16px"><div class="cod-detail"><span class="cod-kick t">ON BENCH</span><div style="font-family:Orbitron;font-size:26px;font-weight:800">${w.n}</div><div class="gunview"><div style="color:#fff">${ico('wrench', 28)}</div><div style="color:#fff;opacity:.9">${ico('gun', 96)}</div><div style="position:absolute;bottom:8px;left:12px;right:12px;display:flex;gap:4px">${[0, 1, 2, 3, 4].map(i => `<div style="flex:1;height:6px;background:${i < lv ? AMB : 'rgba(255,255,255,.15)'}"></div>`).join('')}</div></div>
    <div class="cstat"><span>DMG ${w.d + lv * 2} → <b style="color:${TEAL}">${w.d + nx * 2}</b></span>${seg(w.d + nx * 2)}<b>+2</b></div><div class="cstat"><span>ACC ${w.a + lv * 2} → <b style="color:${TEAL}">${w.a + nx * 2}</b></span>${seg(w.a + nx * 2, 'fb')}<b>+2</b></div>
    ${lv >= 5 ? '<span class="tg">MAXED — MASTERWORK COMPLETE</span>' : `<button class="alt big" style="width:100%;margin-top:12px" data-a="tune">TUNE TO MK ${nx} — ◈${fmt(1500 * (lv + 1))}</button>`}</div>
    <div><h4 style="margin-top:0">PARTS BREAKDOWN</h4>` + [['OPTIC — Vulture lens', 1], ['MUZZLE — Harbor brake', 2], ['BARREL — Longshore', 3], ['GRIP — Deckhand tape', 4], ['MAG — Extended drum', 5]].map(p => `<div class="mailrow"><div style="color:${lv >= p[1] ? TEAL : '#55607a'}">${ico(lv >= p[1] ? 'check' : 'lock', 24)}</div><div><b>${p[0]}</b><div style="font-size:12px;color:#9fb2cc">${lv >= p[1] ? 'FITTED · +2 DMG / +2 ACC live' : 'Unlocks at MK ' + p[1]}</div></div><span class="tg${lv >= p[1] ? '' : ' off'}">${lv >= p[1] ? 'ACTIVE' : 'MK ' + p[1]}</span></div>`).join('') + `<button class="ghost" data-a="open:loadout">← BACK TO LOADOUT</button></div></div></div>`;
  },
  pass: () => {
    const tiers = []; for (let d = -3; d <= 6; d++) tiers.push(S.tier + d);
    return heroSec('SEASON 1 // DUSTLINE', '', 'BATTLE PASS', 'Tier ' + S.tier + ' · ' + Math.round(S.xp * 100) + '% to next tier. Play matches — every level-up pushes the pass forward.', `<div class="cod-stat"><small>TIER</small><b>${S.tier}</b></div><div class="cod-stat"><small>NEXT</small><b style="color:${AMB}">${S.tier % 2 ? '◆10' : '◈300'}</b></div>`, artFor(AMB)) +
    `<div class="cod"><div class="cod-card" style="margin-top:16px"><div class="bd"><div class="tp">SEASON PROGRESS</div><div style="display:flex;gap:10px;align-items:center;margin-top:6px"><div style="flex:1;height:12px;background:rgba(255,255,255,.1)">${`<div style="width:${S.xp * 100}%;height:100%;background:linear-gradient(90deg,${TEAL},${AMB})"></div>`}</div><b>${Math.round(S.xp * 100)}%</b><button class="alt" data-a="deploy">GRIND XP</button></div></div></div>
    <div class="passtrack">` + tiers.map(n => { const got = S.claimed.includes(n), cur = n === S.tier, un = n < 1;
      return `<div class="pTier${n <= S.tier && !un ? ' done' : ''}${cur ? ' cur' : ''}"><small style="font-size:10px;letter-spacing:2px;color:#9fb2cc">TIER</small><b>${un ? '—' : n}</b><div style="font-size:28px">${n % 2 ? '◆' : '◈'}</div><span style="font-size:13px;font-weight:700">${n % 2 ? '+10' : '+300'}</span><div style="margin-top:8px">${un ? '' : got ? '<span class="tg">CLAIMED</span>' : n <= S.tier ? `<button data-a="claim:${n}">CLAIM</button>` : `<span class="tg off">${ico('lock', 13)} LVL</span>`}</div>${cur ? '<div class="cod-kick" style="position:absolute;top:-10px;left:50%;transform:translateX(-50%);font-size:9px">YOU</div>' : ''}</div>`; }).join('') + `</div><p class="mu">Odd tiers pay shards ◆, even tiers pay credits ◈. Unclaimed tiers stay claimable all season.</p></div>`;
  },
  events: () => heroSec('LIVE OPS // LIMITED TIME', 'm', 'OPERATIONS', 'Three live operations plus the daily login streak. Finish them before the timer hits zero — rewards are exclusive.', `<div class="cod-stat"><small>ACTIVE</small><b>3</b></div><div class="cod-stat"><small>LOGIN</small><b>DAY ${S.loginDay}/7</b></div>`, artFor(MAG)) +
    `<div class="cod">${loginHTML()}<div class="evfeat" style="margin-top:16px"><div class="evbig" style="background:${EVD[0].bg}"><div style="position:absolute;right:14px;top:12px" class="cod-kick m">FEATURED</div><div style="position:absolute;left:16px;top:16px;color:${MAG}">${ico('calendar', 44)}</div><div class="tx"><div class="tp" style="color:${MAG};font-weight:800;letter-spacing:2px">${EVD[0].time}</div><div style="font-family:Orbitron;font-size:28px;font-weight:800">DUSTLINE RALLY</div><div style="color:#c6d2e6">${EVD[0].d}</div><div style="margin-top:8px">${seg(60, 'fa')}</div><div style="display:flex;gap:10px;margin-top:10px;align-items:center"><button class="alt" data-a="joinEv:rally">JOIN OP</button><span class="tg">REWARD: Epic dye + ◈1,500</span></div></div></div>
    <div style="display:flex;flex-direction:column;gap:12px">` + EVD.slice(1).map(e => `<div class="cod-card"><div class="bd"><div class="tp" style="color:${e.c}">${e.time}</div><div class="nm">${e.t}</div><div style="font-size:13px;color:#9fb2cc">${e.d}</div><div style="margin-top:8px">${seg(e.p, e.c === TEAL ? '' : 'fa')}</div><div style="display:flex;gap:8px;margin-top:8px;align-items:center"><button data-a="joinEv:${e.id}">TRACK</button><span class="tg">${e.p}% · ${e.rw}</span></div></div></div>`).join('') + `</div></div></div>`,
  crate: () => {
    const left = Math.ceil((S.crateAt - Date.now()) / 1000);
    return heroSec('SUPPLY // DAILY DROP', 't', 'SUPPLY DROP', left > 0 ? 'Next drop lands in ' + left + 's. Come back hot — drops pay up to ◈900.' : 'Drop is LIVE. Unlock it — up to ◈900 inside.', `<div class="cod-stat"><small>STREAK</small><b>6 DAYS</b></div><div class="cod-stat"><small>JACKPOT</small><b style="color:${AMB}">◈900</b></div>`, artFor(TEAL)) +
    `<div class="cod"><div class="crateStage" style="margin-top:16px"><div class="crateBox"><div class="glowring"></div><div style="color:${left > 0 ? '#55607a' : AMB};${left > 0 ? '' : 'animation:bob 1.4s ease-in-out infinite'}">${ico('crate', 110)}</div>${left > 0 ? `<div style="font-family:Orbitron;font-size:22px">RECHARGING</div><div class="mu">Ready in ${left}s</div><button class="offb" data-a="close">BACK TO LOBBY</button>` : `<div style="font-family:Orbitron;font-size:24px;color:${AMB}">READY TO OPEN</div><button class="alt big" data-a="crate">OPEN CRATE</button>`}</div>
    <div><h4 style="margin-top:0">POSSIBLE DROPS</h4><div class="dropgrid">` + [['◈900', 'JACKPOT', AMB], ['◈500', 'COMMON', '#c6d2e6'], ['◈350', 'COMMON', '#c6d2e6'], ['◆25', 'RARE', TEAL], ['◆10', 'COMMON', '#c6d2e6'], ['MK PART', 'RARE', MAG]].map(d => `<div class="drop"><div style="font-size:22px;color:${d[2]}">${d[0].split(' ')[0]}</div><div>${d[0].split(' ')[1] || ''}</div><small style="color:#9fb2cc">${d[1]}</small></div>`).join('') + `</div><div class="cod-card" style="margin-top:12px"><div class="bd"><div class="tp">LAST DROP</div><div style="font-size:14px">Yesterday — ◈420 · claimed 08:14</div></div></div></div></div></div>`;
  },
  mail: () => heroSec('COMMS // HQ', 't', 'INBOX', MAIL.filter((m, i) => m.r && !S.mail.includes(i)).length + ' unclaimed rewards. HQ does not send junk — open everything.', `<div class="cod-stat"><small>UNREAD</small><b>${MAIL.filter((m, i) => m.r && !S.mail.includes(i)).length}</b></div><div class="cod-stat"><small>TOTAL</small><b>${MAIL.length}</b></div>`, artFor(TEAL)) +
    `<div class="cod" style="margin-top:16px">` + MAIL.map((m, i) => `<div class="mailrow"><div style="width:44px;height:44px;display:grid;place-items:center;background:${m.r ? AMB : '#2a3552'};color:#0a0c10">${ico('mail', 22)}</div><div><b>${m.s}</b> <small style="color:#9fb2cc">· HQ · 2d ago</small><div style="font-size:14px;color:#c6d2e6">${m.b}</div></div>${m.r ? (S.mail.includes(i) ? '<span class="tg">CLAIMED ✓</span>' : `<button class="alt" data-a="mailc:${i}">${m.r[0] === 'credits' ? '◈' : '◆'} ${m.r[1]} CLAIM</button>`) : '<span class="tg off">INFO</span>'}</div>`).join('') + `<button class="ghost" data-a="claimAll">CLAIM ALL</button></div>`,
  team: () => {
    const slots = [S.name, ...S.squad]; while (slots.length < 4) slots.push(null);
    return heroSec('SQUAD // ' + (S.squad.length + 1) + '/4 READY', '', 'TEAM UP', 'Invite pilots — they spawn beside you on the deck. Full squad = +15% match XP.', `<div class="cod-stat"><small>SQUAD XP</small><b>+${S.squad.length * 5}%</b></div><div class="cod-stat"><small>MODE</small><b style="font-size:14px">${MODES[S.mode].n}</b></div>`, artFor(AMB)) +
    `<div class="cod"><div class="squad" style="margin-top:16px">` + slots.map((n, i) => `<div class="slot${n ? ' fill' : ''}">${n ? `<div class="face">${n[0].toUpperCase()}</div><b>${esc(n)}</b><div style="font-size:11px;letter-spacing:2px;color:${i === 0 ? AMB : TEAL}">${i === 0 ? '★ LEADER (YOU)' : '● READY'}</div>${i > 0 ? `<button class="ghost" style="margin-top:8px" data-a="inv:${n}">KICK</button>` : ''}` : `<div class="face" style="background:transparent;border:2px dashed #55607a;color:#55607a">?</div><div style="color:#8794ad">OPEN SLOT</div><div style="font-size:11px;color:#55607a">INVITE BELOW</div>`}</div>`).join('') + `</div>
    <h4>AVAILABLE PILOTS</h4>` + FR.map(f => { const inq = S.squad.includes(f.n); return `<div class="mailrow"><div class="face" style="width:44px;height:44px;display:grid;place-items:center;background:${f.on ? TEAL : '#3a4358'};color:#04121a;font-weight:800">${f.n[0]}</div><div><b>${f.n}</b> <small style="color:${f.on ? TEAL : '#8794ad'}">● ${f.on ? 'IN LOBBY' : 'OFFLINE'}</small><div style="font-size:12px;color:#9fb2cc">KD 2.${4 - FR.indexOf(f)} · Fav: ${MODES[S.mode].n}</div></div>${f.on ? `<button class="${inq ? 'alt' : ''}" data-a="inv:${f.n}">${inq ? '✓ IN SQUAD' : '+ INVITE'}</button>` : '<span class="tg off">AWAY</span>'}</div>`; }).join('') + `<div style="display:flex;gap:10px;margin-top:6px"><button class="alt big" data-a="deploy">FIND MATCH AS SQUAD</button><button class="ghost" data-a="close">BACK</button></div></div>`;
  },
  settings: () => heroSec('PILOT // DOSSIER', '', 'SETTINGS', 'Callsign, graphics and rig. Changes save instantly to this device.', `<div class="cod-stat"><small>LEVEL</small><b>${S.level}</b></div><div class="cod-stat"><small>WASM</small><b style="font-size:13px;color:${TEAL}">${WM ? 'ONLINE' : 'BOOT'}</b></div>`, artFor('#9b6bff')) +
    `<div class="cod"><div class="setgrid" style="margin-top:16px"><div class="profcard"><div class="av" style="width:72px;height:72px;margin:0 auto;font-size:28px">${ico('shield', 34)}</div><div style="font-family:Orbitron;font-size:24px;font-weight:800;margin-top:8px">${esc(S.name)}</div><div style="color:${AMB};font-weight:700;letter-spacing:2px">LV ${S.level} · TIER ${S.tier}</div><div style="margin:10px 0">${seg(S.xp * 100, 'fa')}</div><input id="nmIn" maxlength="14" value="${esc(S.name)}" style="width:100%;text-align:center;font-size:17px;height:40px"><div style="font-size:11px;color:#9fb2cc;margin-top:6px">CALLSIGN — press Enter to save</div></div>
    <div>${[['sound', 'INTERFACE SOUNDS', 'Clicks, claims, match found stingers'], ['fx', 'PARTICLES + SNOW', 'Embers, snow, bokeh dust (crisp mode keeps them sharp)'], ['parallax', 'PARALLAX CAMERA', 'Deck camera drifts with your mouse']].map(o => `<div class="switchrow"><div><b>${o[1]}</b><div style="font-size:12px;color:#9fb2cc">${o[2]}</div></div><button class="${S[o[0]] ? '' : 'offb'}" data-a="tog:${o[0]}">${S[o[0]] ? 'ON' : 'OFF'}</button></div>`).join('')}
    <div class="switchrow"><div><b>WASM REWARD CORE</b><div style="font-size:12px;color:#9fb2cc">Hand-compiled WebAssembly computes match payouts</div></div><span class="tg">${WM ? '● ONLINE' : '○ LOADING'}</span></div>
    <div class="switchrow" style="border-color:${MAG}"><div><b style="color:${MAG}">RESET PROGRESS</b><div style="font-size:12px;color:#9fb2cc">Wipes credits, unlocks, squad on this device</div></div><button class="alt" data-a="reset">RESET</button></div></div></div></div>`,
  chat: () => heroSec('RADIO // LIVE', 't', 'COMMS', 'World chatter is live. Be cool — HQ moderates.', `<div class="cod-stat"><small>ONLINE</small><b>1,204</b></div><div class="cod-stat"><small>CHANNEL</small><b style="font-size:14px">${chatChan.toUpperCase()}</b></div>`, artFor(TEAL)) +
    `<div class="cod"><div class="chatbox" style="margin-top:16px"><div class="chan">${['World', 'Crew', 'Squad'].map(c => `<div class="cod-tab${chatChan === c ? ' on' : ''}" style="margin-bottom:8px" data-a="chan:${c}"># ${c.toUpperCase()}</div>`).join('')}<div style="font-size:12px;color:#9fb2cc;margin-top:10px">RULES: no spam, no slurs. 3 strikes = brig.</div></div>
    <div><div style="max-height:240px;overflow:auto;background:rgba(0,0,0,.3);border:1px solid rgba(255,255,255,.12);padding:12px">` + chatLog.slice(-14).map(c => `<div class="bubble"><b>${esc(c[0])}:</b> ${esc(c[1])}</div>`).join('') + `</div><div style="display:flex;gap:8px;margin-top:10px"><input id="chatM" maxlength="80" placeholder="Type as ${esc(S.name)}… (#${chatChan})" style="flex:1;height:40px;background:#070b18;border:1px solid rgba(46,242,208,.4);color:#eaf6ff;padding:0 12px;font:600 14px Rajdhani"><button class="alt" data-a="sendM">SEND</button></div><div style="font-size:12px;color:#9fb2cc;margin-top:6px">Or press Enter in the lobby chat bar — same radio.</div></div></div></div>`
};
V.theater = () => {
    const mapCards = MAP_ORDER.map((id, idx) => {
      const m = MAPS[id];
      const sel = S.map === id;
      return `<div class="cod-card${sel ? ' sel' : ''}" data-a="setmap:${id}" style="cursor:pointer"><div class="pic" style="background:${artFor(idx % 2 ? TEAL : AMB)}"><div style="position:absolute;left:12px;bottom:8px;z-index:2;font-weight:800;letter-spacing:2px;color:#fff">ZONE 0${idx + 1} · ${m.tag}</div></div><div class="bd"><div class="nm">${m.name}</div><div style="font-size:12px;color:#9fb2cc;margin-top:4px">${m.zone}</div><div style="margin-top:10px">${sel ? '<span class="tg">' + ico('check', 13) + ' SELECTED</span>' : '<button data-a="setmap:' + id + '">SELECT MAP</button>'}</div></div></div>`;
    }).join('');
    const botBtns = [6, 9, 12].map(n => `<span class="cod-tab${S.bots === n ? ' on' : ''}" data-a="setbots:${n}">${n} BOTS</span>`).join('');
    const modeBtns = Object.keys(MODES).map(k => `<span class="cod-tab${S.mode === k ? ' on' : ''}" data-a="mode:${k}">${MODES[k].n}</span>`).join('');
    const royale = deployConfig(S).mapId === 'warzone' && S.map !== 'warzone';
    return heroSec('THEATER // ARENA SELECTION', '', 'SELECT MAP & MODE', 'Choose any full 3D tactical map, game mode and AI squad size, then click PLAY to drop straight in.', `<div class="cod-stat"><small>MAP</small><b style="font-size:14px">${(MAPS[S.map] || MAPS.market).name}</b></div><div class="cod-stat"><small>BOTS</small><b>${S.bots}</b></div>`, artFor(AMB)) +
    `<div class="cod"><h4>GAME MODE</h4><div class="cod-tabs">${modeBtns}</div><h4>BOTS ON THE MAP AT ONCE</h4><div class="cod-tabs">${botBtns}</div><h4>COMBAT THEATERS${royale ? ' · THIS MODE ALWAYS PLAYS ON DUSTHAVEN' : ''}</h4><div class="cod-grid4">${mapCards}</div><div style="margin-top:18px"><button class="alt big" data-a="deploy">DEPLOY NOW</button></div></div>`;
  };
  V.servers = () => {
    const net = ctx?.peek?.('net');
    const prof = ctx?.peek?.('modes')?.profile;
    const rooms = net?.rooms ?? [];
    const ping = net?.pingMs ?? 12;
    const tr = net?.transport === 'websocket' ? 'WS ONLINE' : net?.transport === 'broadcast' ? 'LOCAL SYNC' : 'OFFLINE';
    const roomRows = rooms.map(r => {
      const joined = net?.room?.id === r.id;
      return `<div class="mailrow" style="${joined ? 'border-left-color:#ffc247;background:rgba(255,179,65,.12)' : ''}"><div>${ico('target', 24)}</div><div><b>${esc(r.name)}</b> <small>${r.region} · ${r.map.toUpperCase()} · ${r.mode.toUpperCase()}</small><div style="font-size:12px;color:#9fb2cc">${r.players}/${r.maxPlayers} PLAYERS · ${ping}ms</div></div>${joined ? '<button class="ghost" data-a="leaveroom">LEAVE</button>' : '<button class="alt" data-a="joinroom:' + r.id + '">JOIN</button>'}</div>`;
    }).join('');
    const peers = net ? [...net.peers.values()].map(p => {
      const muted = prof?.data?.muted?.includes(p.id);
      return `<div class="mailrow"><div>${ico('users', 22)}</div><div><b>${esc(p.name)}</b><div style="font-size:12px;color:#9fb2cc">HP ${p.hp} · ${p.weaponId.toUpperCase()}</div></div><div style="display:flex;gap:8px"><button class="ghost" data-a="mutepeer:${p.id}">${muted ? 'UNMUTE' : 'MUTE'}</button><button class="alt" data-a="reportpeer:${esc(p.name)}">REPORT</button></div></div>`;
    }).join('') : '';
    return heroSec('MULTIPLAYER // RELAY', 't', 'MP SERVERS', 'Transport: ' + tr + ' · Latency: ' + ping + 'ms · Create public/private rooms or join live matches.', `<div class="cod-stat"><small>PING</small><b>${ping}ms</b></div><div class="cod-stat"><small>PEERS</small><b>${net?.peers?.size ?? 0}</b></div>`, artFor(TEAL)) +
    `<div class="cod"><div class="cod-grid2" style="margin-top:16px"><div><h4 style="margin-top:0">AVAILABLE ROOMS <button style="margin-left:10px" data-a="refrooms">REFRESH</button></h4>${roomRows}</div><div><h4 style="margin-top:0">CREATE LOBBY</h4><div class="cod-card"><div class="bd"><input id="nrRoomName" placeholder="Lobby Name" style="width:100%;height:36px;background:#070b18;border:1px solid rgba(46,242,208,.4);color:#fff;padding:0 10px;margin-bottom:8px"><div style="display:flex;gap:8px"><select id="nrRoomMap" style="flex:1;height:34px;background:#070b18;color:#fff;border:1px solid rgba(255,255,255,.2)">${MAP_ORDER.map(id => '<option value="' + id + '">' + MAPS[id].name + '</option>').join('')}</select><button class="alt" data-a="mkroom">CREATE ROOM</button></div></div></div><h4>CONNECTED PEERS</h4>${peers || '<p class="mu">Join or create a room to see live peers.</p>'}</div></div></div>`;
  };
/* ======= page redesign: LOADOUT dressing room + SHOP marketplace (override v1 pages) ======= */
let shopCat = 'all';
const figHTML = (ch, of, cls) => `<div class="fig ${cls || ''}" style="--ac:${ch.c};--oc:${of.c};--od:${of.c2}"><div class="fh"></div><div class="fv"></div><div class="ft"></div><div class="fl l"></div><div class="fl r"></div><div class="fb"></div></div>`;
const gunShopCard = w => { const own = S.owned.includes(w.id), eq = S.equip === w.id, sk = GUNSKINS.find(x => x.id === S.skin) || GUNSKINS[0];
  return `<div class="cod-card${eq ? ' sel' : ''}"><div class="pic" style="background:${artFor(sk.c)}"><div style="position:absolute;left:12px;bottom:6px;z-index:2;color:${sk.c}">${ico('gun', 46)}</div><div class="tp" style="position:absolute;right:10px;top:8px;z-index:2">${w.t.toUpperCase()}</div></div><div class="bd"><div class="nm">${w.n}</div><div style="font-size:12px;color:#9fb2cc">${GDESC[w.id] || ''}</div><div class="cstat"><span>DMG</span>${seg(w.d)}<b>${w.d}</b></div><div class="cstat"><span>ROF</span>${seg(w.r, 'fa')}<b>${w.r}</b></div><div style="display:flex;gap:8px;margin-top:10px;align-items:center">${eq ? `<span class="tg">${ico('check', 13)} EQUIPPED</span>` : own ? `<button data-a="equip:${w.id}">EQUIP</button>` : `<button class="alt" data-a="buy:${w.id}">◈ ${fmt(w.p)}</button>`}<span class="tg off">${sk.n.toUpperCase()} FINISH</span></div></div></div>`; };
const skinShopCard = s => { const own = S.skins.includes(s.id), eq = S.skin === s.id;
  return `<div class="cod-card${eq ? ' sel' : ''}"><div class="finbar" style="background:repeating-linear-gradient(115deg,${s.c} 0 16px,#0a0f22 16px 24px)"></div><div class="bd"><div class="nm">${s.n}</div><div style="font-size:12px;color:#9fb2cc">Weapon finish — applies in Loadout inspect + locker.</div><div style="margin-top:10px">${eq ? `<span class="tg">${ico('check', 13)} APPLIED</span>` : own ? `<button data-a="gskin:${s.id}">APPLY FINISH</button>` : `<button class="alt" data-a="gskin:${s.id}">${s.cur === 'shards' ? '◆' : '◈'} ${fmt(s.p)}</button>`}</div></div></div>`; };
const charShopCard = c => { const own = S.chars.includes(c.id), sel = S.chara === c.id;
  return `<div class="cod-card${sel ? ' sel' : ''}"><div class="figwrap" style="background:radial-gradient(circle at 50% 20%,${c.c}40,transparent 65%),linear-gradient(180deg,#101a30,#070b18)">${figHTML(c, OUTFITS[0], 'sm')}</div><div class="bd"><div class="tp">${c.role}</div><div class="nm">${c.n}</div><div style="font-size:12px;color:#9fb2cc">${c.desc}</div><div style="margin-top:10px">${sel ? `<span class="tg">${ico('check', 13)} ACTIVE OPERATOR</span>` : own ? `<button data-a="char:${c.id}">SELECT</button>` : `<button class="alt" data-a="char:${c.id}">RECRUIT — ${c.cur === 'shards' ? '◆' : '◈'} ${fmt(c.p)}</button>`}</div></div></div>`; };
const outfitShopCard = o => { const own = S.outfits.includes(o.id), sel = S.outfit === o.id;
  return `<div class="cod-card${sel ? ' sel' : ''}"><div class="kitbar" style="background:linear-gradient(120deg,${o.c},${o.c2}),repeating-linear-gradient(135deg,rgba(255,255,255,.12) 0 8px,transparent 8px 16px)"></div><div class="bd"><div class="nm">${o.n}</div><div style="font-size:12px;color:#9fb2cc">${o.desc}</div><div style="margin-top:10px">${sel ? `<span class="tg">${ico('check', 13)} WEARING</span>` : own ? `<button data-a="outfit:${o.id}">WEAR OUTFIT</button>` : `<button class="alt" data-a="outfit:${o.id}">BUY — ${o.cur === 'shards' ? '◆' : '◈'} ${fmt(o.p)}</button>`}</div></div></div>`; };
const dyeShopCard = (d, i) => `<div class="cod-card${S.scarf === d[1] ? ' sel' : ''}"><div class="pic" style="background:${artFor(d[1])};height:76px"><div style="position:absolute;left:12px;bottom:6px;z-index:2;font-weight:800;letter-spacing:2px">${d[0].toUpperCase()} DYE</div></div><div class="bd"><div style="font-size:13px;color:#9fb2cc">${S.scarf === d[1] ? 'EQUIPPED ON SCARF' : S.dyes.includes(d[1]) ? 'OWNED — TAP TO WEAR' : '◆' + d[2] + ' — TAP TO BUY + WEAR'}</div><button class="${S.scarf === d[1] ? 'ghost' : ''}" style="margin-top:8px" data-a="dye:${i}">${S.scarf === d[1] ? 'WEARING' : S.dyes.includes(d[1]) ? 'WEAR' : 'BUY ◆' + d[2]}</button></div></div>`;
const secT = (t, inner) => `<div class="secT">${t}</div><div class="cod-grid4">${inner}</div>`;

V.loadout = () => { /* ARMORY: weapons only — dressing moved to LOCKER */
  const sk = GUNSKINS.find(x => x.id === S.skin) || GUNSKINS[0];
  const w0 = GUNS.find(x => x.id === S.equip) || GUNS[0], lv0 = S.tune[S.equip] || 0;
  const atts = [['OPTIC', lv0 >= 1], ['MUZZLE', lv0 >= 2], ['BARREL', lv0 >= 3], ['GRIP', lv0 >= 4], ['MAG', lv0 >= 5]].map(a => `<div class="att${a[1] ? '' : ' lock'}">${a[0]}<small>${a[1] ? 'FITTED' : 'LOCKED'}</small></div>`).join('');
  const owned = GUNS.filter(w => S.owned.includes(w.id)).map(w => { const lv = S.tune[w.id] || 0, eq = S.equip === w.id;
    return `<div class="mailrow"><div style="color:${eq ? AMB : '#c6d2e6'}">${ico('gun', 30)}</div><div><b>${w.n}</b> <small style="color:#9fb2cc">${w.t}${lv ? ' · MK ' + lv : ''}</small><div style="margin-top:6px">${seg(w.d + lv * 2)}</div></div>${eq ? `<span class="tg">${ico('check', 13)} EQUIPPED</span>` : `<button data-a="equip:${w.id}">EQUIP</button>`}</div>`; }).join('');
  const locker = GUNS.map(w => { const own = S.owned.includes(w.id), lv = S.tune[w.id] || 0;
    return `<div class="cod-card${S.equip === w.id ? ' sel' : ''}"><div class="pic" style="background:${artFor(sk.c)};height:72px"><div style="position:absolute;left:12px;bottom:6px;z-index:2;color:${sk.c}">${ico('gun', 44)}</div><div class="tp" style="position:absolute;right:10px;top:8px;z-index:2">${w.t.toUpperCase()}</div></div><div class="bd"><div class="nm">${w.n}</div><div style="font-size:12px;color:#9fb2cc">${w.d} DMG · ${w.r} ROF · ${lv ? 'MK ' + lv : 'STOCK'}</div><div style="margin-top:8px">${S.equip === w.id ? `<span class="tg">${ico('check', 13)} EQUIPPED</span>` : own ? `<button data-a="equip:${w.id}">EQUIP</button>` : `<button class="alt" data-a="buy:${w.id}">◈ ${fmt(w.p)}</button>`}</div></div></div>`; }).join('');
  return heroSec('ARMORY // PRIMARY WEAPON', '', 'ARMORY', w0.n + ' · MK ' + lv0 + ' · ' + sk.n + ' finish. ' + GDESC[w0.id], `<div class="cod-stat"><small>EQUIPPED</small><b>${w0.n.split(' ')[0]}</b></div><div class="cod-stat"><small>TUNING</small><b>MK ${lv0}</b></div><div class="cod-stat"><small>FINISH</small><b style="font-size:14px">${sk.n.toUpperCase()}</b></div>`, artFor(AMB)) +
  `<div class="cod"><div class="cod-grid2" style="margin-top:16px"><div><h4 style="margin-top:0">ISSUED — ${S.owned.length}/${GUNS.length}</h4>${owned}<div class="cod-card"><div class="bd"><div class="tp">FIELD NOTE</div><div style="font-size:13px;color:#c6d2e6">Hover ARMORY on the deck to watch your operator swap to the secondary. Outfits, dyes and finishes live in the Locker.</div><button class="ghost" style="margin-top:8px" data-a="open:locker">OPEN LOCKER</button></div></div></div>
  <div class="cod-detail"><span class="cod-kick">INSPECT // ${w0.t.toUpperCase()}</span><div style="font-family:Orbitron,sans-serif;font-size:28px;font-weight:800">${w0.n}</div><div style="color:${AMB};font-weight:700;letter-spacing:2px;font-size:12px">MK ${lv0} · ${sk.n.toUpperCase()} · RANGE ${w0.bl}m</div>
  <div class="gunview"><div style="color:${sk.c};opacity:.95">${ico('gun', 104)}</div><div style="position:absolute;left:12px;top:10px;font:700 10px Rajdhani,sans-serif;letter-spacing:2px;color:${TEAL}">● LIVE PREVIEW</div><div style="position:absolute;right:12px;bottom:10px;font:700 11px Rajdhani,sans-serif;letter-spacing:2px;color:${AMB}">${sk.n.toUpperCase()}</div></div>
  <div class="cstat"><span>DAMAGE</span>${seg(w0.d + lv0 * 2)}<b>${w0.d + lv0 * 2}</b></div><div class="cstat"><span>FIRE RATE</span>${seg(w0.r, 'fa')}<b>${w0.r}</b></div><div class="cstat"><span>ACCURACY</span>${seg(w0.a + lv0 * 2, 'fb')}<b>${w0.a + lv0 * 2}</b></div><div class="cstat"><span>RANGE</span>${seg(w0.bl / 2)}<b>${w0.bl}</b></div>
  <h4>ATTACHMENTS — ${lv0}/5</h4><div class="att-grid">${atts}</div>
  <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap"><button class="alt big" data-a="open:workshop">GUNSMITH</button><button class="ghost" data-a="goshop:skins">FINISHES</button></div></div></div>
  <h4>WEAPON LOCKER — ALL PLATFORMS</h4><div class="locker">${locker}</div></div>`;
};

V.locker = () => { /* LOCKER: operator + outfits + dyes + finishes */
  const ch = CHARS.find(x => x.id === S.chara) || CHARS[0], of = OUTFITS.find(x => x.id === S.outfit) || OUTFITS[0], sk = GUNSKINS.find(x => x.id === S.skin) || GUNSKINS[0];
  const ops = CHARS.map(c => { const own = S.chars.includes(c.id), sel = S.chara === c.id;
    return `<div class="opcard${sel ? ' sel' : ''}" data-a="char:${c.id}"><div class="opface" style="background:${c.c}">${c.n[0]}</div><div style="flex:1;min-width:0"><b>${c.n}</b><div style="font-size:11px;letter-spacing:1.5px;color:#9fb2cc">${c.role}</div><div style="font-size:12px;color:#c6d2e6">${own ? (sel ? 'Active operator' : 'Tap to select') : c.desc}</div></div>${sel ? '<span class="tg">READY</span>' : `<button class="${own ? '' : 'alt'}">${own ? 'SELECT' : (c.cur === 'shards' ? '◆' : '◈') + fmt(c.p)}</button>`}</div>`; }).join('');
  const fits = OUTFITS.map(o => { const own = S.outfits.includes(o.id), sel = S.outfit === o.id;
    return `<div class="swb${sel ? ' on' : ''}" data-a="outfit:${o.id}"><i style="background:${o.c}"></i><small>${o.n.toUpperCase()}</small><small style="display:block;color:${own ? TEAL : AMB}">${sel ? 'WEARING' : own ? 'OWNED' : (o.cur === 'shards' ? '◆' : '◈') + fmt(o.p)}</small></div>`; }).join('');
  const dyes = DYES.map((d, i) => `<div class="swb${S.scarf === d[1] ? ' on' : ''}" data-a="dye:${i}" style="min-width:58px"><i style="background:${d[1]};border-radius:6px"></i><small>${d[0].toUpperCase()}</small></div>`).join('');
  const fins = GUNSKINS.map(s => { const own = S.skins.includes(s.id), sel = S.skin === s.id;
    return `<div class="swb${sel ? ' on' : ''}" data-a="gskin:${s.id}"><i style="background:${s.c};border-radius:2px"></i><small>${s.n.toUpperCase()}</small><small style="display:block;color:${own ? TEAL : AMB}">${sel ? 'APPLIED' : own ? 'OWNED' : (s.cur === 'shards' ? '◆' : '◈') + fmt(s.p)}</small></div>`; }).join('');
  return heroSec('LOCKER // OPERATOR + DRESSING', '', 'LOCKER', ch.n + ' wearing ' + of.n + ' · ' + sk.n + ' finish on every weapon. Dress the operator — changes show on the deck.', `<div class="cod-stat"><small>OPERATOR</small><b>${ch.n}</b></div><div class="cod-stat"><small>OUTFIT</small><b style="font-size:14px">${of.n.toUpperCase()}</b></div><div class="cod-stat"><small>FINISH</small><b style="font-size:14px">${sk.n.toUpperCase()}</b></div>`, artFor(ch.c)) +
  `<div class="cod"><div class="load3" style="margin-top:16px"><div><h4 style="margin-top:0">OPERATORS — ${S.chars.length}/${CHARS.length}</h4>${ops}<div class="cod-card"><div class="bd"><div class="tp">RECRUIT</div><div style="font-size:13px;color:#c6d2e6">More operators, outfits and finishes drop in the Store.</div><button class="ghost" style="margin-top:8px" data-a="goshop:operators">OPEN STORE</button></div></div></div>
  <div class="stagecard" style="background:radial-gradient(circle at 50% 26%,${ch.c}40,transparent 56%),linear-gradient(180deg,#101a30,#070b18)"><span class="cod-kick">${ch.role}</span><div style="font-family:Orbitron,sans-serif;font-size:26px;font-weight:800">${ch.n}</div><div class="hv">${figHTML(ch, of, '')}</div><div style="font-size:12px;color:#9fb2cc">${of.n.toUpperCase()} · ${sk.n.toUpperCase()} FINISH</div></div>
  <div class="cod-detail"><h4 style="margin-top:0">OUTFITS</h4><div class="swrow">${fits}</div><h4>GAITER + ARMBAND DYE</h4><div class="swrow">${dyes}</div><h4>WEAPON FINISHES</h4><div class="swrow">${fins}</div></div></div></div>`;
};

V.challenges = () => { /* CHALLENGES: daily + weekly objectives */
  const line = c => { const p = Math.min(c.g, S.chal[c.id] || 0), done = p >= c.g, got = S.chalClaimed.includes(c.id);
    return `<div class="mailrow"><div style="color:${done ? TEAL : '#8794ad'}">${ico(done ? 'check' : 'target', 24)}</div><div><b>${c.t}</b><div style="font-size:12px;color:#9fb2cc">${p}/${c.g} · reward ${c.rw[0] === 'credits' ? '◈' : '◆'}${c.rw[1]}</div><div style="margin-top:6px">${bar(p / c.g * 100)}</div></div>${got ? '<span class="tg">CLAIMED</span>' : done ? `<button class="alt" data-a="chal:${c.id}">CLAIM</button>` : '<span class="tg off">IN PROGRESS</span>'}</div>`; };
  const done = CHAL.filter(c => (S.chal[c.id] || 0) >= c.g && !S.chalClaimed.includes(c.id)).length;
  return heroSec('CHALLENGES // DAILY + WEEKLY', '', 'CHALLENGES', 'Finish objectives, claim rewards. Progress updates as you play matches, tune weapons, donate and unlock supply drops.', `<div class="cod-stat"><small>READY</small><b>${done}</b></div><div class="cod-stat"><small>TOTAL</small><b>${CHAL.length}</b></div>`, artFor(AMB)) +
  `<div class="cod"><h4 style="margin-top:16px">DAILY</h4>${CHAL.filter(c => c.k === 'daily').map(line).join('')}<h4>WEEKLY</h4>${CHAL.filter(c => c.k === 'weekly').map(line).join('')}<p class="mu">Daily resets 00:00 UTC · weekly resets Monday.</p></div>`;
};

V.shop = () => {
  const cats = [['all', 'ALL ITEMS'], ['Assault', 'ASSAULT'], ['SMG', 'SMG'], ['Heavy', 'LMG / HEAVY'], ['Marksman', 'MARKSMAN'], ['Shotgun', 'SHOTGUN'], ['skins', 'GUN FINISHES'], ['operators', 'OPERATORS'], ['outfits', 'OUTFITS'], ['dyes', 'DYES']];
  const rail = cats.map(ct => `<div class="shop-cat${shopCat === ct[0] ? ' on' : ''}" data-a="shopcat:${ct[0]}">${ct[1]}</div>`).join('');
  const ogreOwn = S.owned.includes('ogre');
  const featured = `<div class="cod-card sel"><div class="pic" style="height:118px;background:${artFor(AMB)}"><div style="position:absolute;left:18px;bottom:10px;z-index:2"><span class="cod-kick">FEATURED BLUEPRINT</span><div style="font-family:Orbitron,sans-serif;font-weight:800;font-size:24px;color:#fff">OGRE LMG — EMBERLINE READY</div><div style="color:#ffe2b0;font-weight:700">Hold lanes. Own the night. ◈8,000</div></div><div style="position:absolute;right:16px;bottom:14px;z-index:2">${ogreOwn ? '<button data-a="equip:ogre">EQUIP OGRE</button>' : '<button class="alt big" data-a="buy:ogre">BUY NOW</button>'}</div></div></div>`;
  let body = '';
  const gunCls = ['Assault', 'SMG', 'Heavy', 'Marksman', 'Shotgun'];
  if (shopCat === 'all') body = featured + secT('BLUEPRINTS — ALL CLASSES', GUNS.map(gunShopCard).join('')) + secT('WEAPON FINISHES', GUNSKINS.map(skinShopCard).join('')) + secT('OPERATORS', CHARS.map(charShopCard).join('')) + secT('OUTFITS & DRESSING', OUTFITS.map(outfitShopCard).join(''));
  else if (gunCls.includes(shopCat)) { const list = GUNS.filter(w => w.t === shopCat); body = featured + secT(shopCat.toUpperCase() + ' BLUEPRINTS', list.map(gunShopCard).join('') || '<p class="mu">No items in this class yet.</p>'); }
  else if (shopCat === 'skins') body = secT('WEAPON FINISHES', GUNSKINS.map(skinShopCard).join(''));
  else if (shopCat === 'operators') body = secT('OPERATORS — RECRUIT TO ROSTER', CHARS.map(charShopCard).join(''));
  else if (shopCat === 'outfits') body = secT('OUTFITS & DRESSING', OUTFITS.map(outfitShopCard).join(''));
  else if (shopCat === 'dyes') body = secT('SCARF DYES', DYES.map(dyeShopCard).join(''));
  return heroSec('BLACK MARKET // SEASON 3', 'm', 'SHOP', 'Gun classes, finishes, operators and outfits. Wallet: ◈' + fmt(S.credits) + ' · ◆' + fmt(S.shards) + '.', `<div class="cod-stat"><small>CREDITS</small><b>◈${fmt(S.credits)}</b></div><div class="cod-stat"><small>SHARDS</small><b>◆${fmt(S.shards)}</b></div><div class="cod-stat"><small>CATALOG</small><b>${GUNS.length + GUNSKINS.length + CHARS.length + OUTFITS.length + DYES.length}</b></div>`, artFor(MAG)) +
  `<div class="cod"><div class="shop-layout"><aside class="shop-rail"><div style="font-weight:800;letter-spacing:2px;color:${MAG};margin-bottom:10px">MARKET AISLES</div>${rail}<div style="border-top:1px solid rgba(255,255,255,.14);margin-top:12px;padding-top:12px"><div style="font-size:12px;color:#9fb2cc">DAILY TOP-UP</div><b>◆50 shards</b><div><button style="margin-top:8px" data-a="plus">CLAIM FREE</button></div><div style="font-size:12px;color:#9fb2cc;margin-top:10px">Earn credits in matches &amp; crates.</div><button class="alt" style="margin-top:6px" data-a="deploy">PLAY MATCH</button></div></aside><main>${body}</main></div></div>`;
};

/* falling snow layer (pure CSS animation, generated by JS) */
css.textContent += '#snow{position:absolute;inset:0;pointer-events:none;overflow:hidden}.sf{position:absolute;top:-12px;border-radius:50%;background:#fff;animation:sf linear infinite}@keyframes sf{to{transform:translate(var(--dx),620px)}}';
css.textContent += `
/* ===== every page gets its own theme ===== */
.mc.pg-loadout{background-color:#08131a}.mc.pg-shop{background-color:#130a14}.mc.pg-crew{background-color:#0b0a1c}.mc.pg-ranks{background-color:#141008}.mc.pg-workshop{background-color:#08131a}.mc.pg-pass{background-color:#120d06}.mc.pg-events{background-color:#130711}.mc.pg-crate{background-color:#0d0d18}.mc.pg-mail{background-color:#07131a}.mc.pg-team{background-color:#08101f}.mc.pg-settings{background-color:#0e0a18}.mc.pg-chat{background-color:#07140f}
.mc.pg-loadout .cod-hero{border-bottom-color:#2ef2d0;min-height:150px}.mc.pg-shop .cod-hero{border-bottom-color:#ff3d81;min-height:188px}.mc.pg-ranks .cod-hero{border-bottom-color:#ffb341;min-height:160px}.mc.pg-chat .cod-hero{min-height:118px}.mc.pg-mail .cod-hero{min-height:132px}.mc.pg-events .cod-hero{border-bottom-color:#ff3d81}.mc.pg-crate .cod-hero{border-bottom-color:#ffb341}.mc.pg-settings .cod-hero{border-bottom-color:#9b6bff}.mc.pg-team .cod-hero{border-bottom-color:#6aa8ff}.mc.pg-crew .cod-hero{border-bottom-color:#9b6bff}
.mc.pg-events .stripes{opacity:.28}.mc.pg-ranks .stripes{opacity:.1}.mc.pg-shop .cod-title{letter-spacing:4px}
/* loadout dressing room */
.load3{display:grid;grid-template-columns:295px minmax(300px,1fr) 345px;gap:14px;margin-top:16px;align-items:start}
.opcard{display:flex;gap:12px;align-items:center;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.13);border-left:4px solid #55607a;padding:10px 12px;margin-bottom:9px;cursor:pointer}
.opcard.sel{border-color:#ffb341;background:rgba(255,179,65,.1)}
.opface{width:52px;height:52px;flex:none;display:grid;place-items:center;font-family:Orbitron,sans-serif;font-weight:800;font-size:22px;color:#0a0c10;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)}
.stagecard{border:1px solid rgba(46,242,208,.4);padding:18px;text-align:center;position:relative;overflow:hidden;background:linear-gradient(180deg,#101a30,#070b18)}
.stagecard::before{content:'';position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,transparent 0 26px,rgba(255,255,255,.04) 26px 27px)}
.fig{position:relative;width:150px;height:222px;margin:8px auto 2px}
.fig .fh{position:absolute;top:0;left:43px;width:64px;height:64px;border-radius:50%;background:var(--od);border:3px solid var(--ac)}
.fig .fv{position:absolute;top:28px;left:52px;width:46px;height:12px;background:#ffb341;clip-path:polygon(8% 0,92% 0,100% 100%,0 100%)}
.fig .ft{position:absolute;top:70px;left:20px;width:110px;height:90px;background:linear-gradient(180deg,var(--oc),var(--od));clip-path:polygon(16% 0,84% 0,100% 100%,0 100%)}
.fig .fl{position:absolute;top:156px;width:34px;height:64px;background:var(--od)}
.fig .fl.l{left:38px;clip-path:polygon(0 0,100% 0,88% 100%,12% 100%)}.fig .fl.r{right:38px;clip-path:polygon(0 0,100% 0,88% 100%,12% 100%)}
.fig .fb{position:absolute;top:80px;right:2px;width:24px;height:50px;background:var(--ac);opacity:.9}
.figwrap{height:150px;overflow:hidden;display:flex;align-items:flex-start;justify-content:center}
.fig.sm{transform:scale(.62);transform-origin:top center;margin-top:2px}
.swrow{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:8px}
.swb{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.16);padding:7px 8px;text-align:center;cursor:pointer;min-width:76px}
.swb.on{border-color:#ffb341;box-shadow:0 0 0 1px #ffb341}
.swb i{display:block;width:32px;height:32px;margin:0 auto 4px;border-radius:50%;border:2px solid rgba(255,255,255,.35)}
.swb small{font-size:10px;font-weight:700;letter-spacing:1px;color:#c6d2e6}
.locker{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:12px}
/* shop marketplace */
.shop-layout{display:grid;grid-template-columns:232px 1fr;gap:16px;margin-top:16px;align-items:start}
.shop-rail{position:sticky;top:0;background:linear-gradient(180deg,#131a33,#080c1a);border:1px solid rgba(255,61,129,.35);padding:12px}
.shop-cat{padding:10px 12px;margin-bottom:7px;background:rgba(255,255,255,.04);border-left:3px solid transparent;font-weight:700;letter-spacing:1.5px;font-size:12px;cursor:pointer;color:#c6d2e6}
.shop-cat:hover{background:rgba(255,255,255,.09)}.shop-cat.on{background:#ffb341;color:#1a0d00;border-left-color:#fff}
.secT{font-family:Orbitron,Rajdhani,sans-serif;font-size:15px;font-weight:800;letter-spacing:3px;color:#fff;margin:18px 0 10px;border-bottom:1px solid rgba(255,255,255,.14);padding-bottom:6px}
.finbar{height:78px;border-bottom:1px solid rgba(255,255,255,.12)}
.kitbar{height:78px;border-bottom:1px solid rgba(255,255,255,.12);background-size:cover}
@media(max-width:900px){.load3,.shop-layout{grid-template-columns:1fr}.shop-rail{position:static;display:flex;flex-wrap:wrap;gap:6px}.shop-cat{margin:0}.locker{grid-template-columns:repeat(2,1fr)}}
`;
const snowEl = document.createElement('div'); snowEl.id = 'snow';
for (let i = 0; i < 46; i++) { const f = document.createElement('i'); f.className = 'sf'; const s = 1 + Math.random() * 2.8;
  f.style.cssText = `left:${Math.random() * 100}%;width:${s}px;height:${s}px;opacity:${.2 + Math.random() * .6};filter:blur(${s > 2.2 ? .8 : 0}px);animation-duration:${7 + Math.random() * 9}s;animation-delay:${-Math.random() * 14}s;--dx:${(Math.random() * 140 - 70) | 0}px`;
  snowEl.append(f); }
ui.appendChild(snowEl);

let cur = null;
let mountPV = () => {}; /* assigned by the 3D engine: mounts live 3D previews (weapon / operator) inside pages */
const PSUB = {loadout:'PRIMARY WEAPON // INSPECT + LOCKER', locker:'OPERATOR // OUTFITS · DYES · FINISHES', challenges:'DAILY + WEEKLY OBJECTIVES', shop:'BLACK MARKET // NEW STOCK', crew:'CLAN HQ // NIGHT HERON', ranks:'SEASON 3 // GOLD II LADDER', workshop:'GUNSMITH // TUNE +2 DMG', pass:'SEASON 1 // DUSTLINE TRACK', events:'LIVE OPS // DAILY LOGIN', crate:'SUPPLY DROP // DAILY', mail:'HQ MESSAGES // REWARDS', team:'SQUAD FORMATION // +XP', settings:'SERVICE RECORD // RIG', chat:'RADIO // WORLD · CREW · SQUAD', servers:'LIVE WEBSOCKET // PUBLIC & PRIVATE ROOMS', theater:'OPERATION OVERWATCH // ARENA MAPS'};
const hex2 = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
/* recolour a page's inline accent colours to that page's own theme */
const tint = (h, th) => h.split(TEAL).join(th[0]).split(AMB).join(th[1]).split('46,242,208').join(hex2(th[0]).join(',')).split('255,179,65').join(hex2(th[1]).join(','));
function unlockFx(cb) { const d = document.createElement('div'); d.className = 'unl'; d.innerHTML = `<div class="ring"></div><div class="ico">${ico('lock', 64)}</div><div class="tx">UNLOCKING SUPPLY DROP</div>`; ui.append(d); beep(220, .25, .06); setTimeout(() => { d.remove(); cb(); }, 700); }
function crateReveal(c) { const d = document.createElement('div'); d.className = 'rvl'; d.innerHTML = `<div class="burst">${ico('crate', 120)}</div><div class="amt">+◈ ${c}</div><div class="lbl">SUPPLY DROP UNLOCKED</div>`; $('#modal').append(d); setTimeout(() => { d.remove(); if (cur) open(cur, true); }, 1700); }
function open(v, keep) {
  const m = $('#modal'), old = $('.mc'), st = keep && old ? old.scrollTop : 0; cur = v;
  const th = THEME[v] || ['#ff8a1f', '#ffc247'];
  m.innerHTML = `<div class="mb" style="--pc:${th[0]}"><div class="mh"><span class="cx" data-a="close" style="transform:scaleX(-1)">${ico('play', 15)}</span><span class="ttl">${TITLES[v]}<small style="display:block;font-family:Rajdhani;font-size:10px;letter-spacing:3px;color:#9fb2cc">${PSUB[v] || ''}</small></span><span class="hudw"><b>SP</b> ${fmt(S.credits)} · <b>CR</b> ${fmt(S.shards)} · LV ${S.level}</span><span class="cx" data-a="close">${ico('x', 18)} CLOSE</span></div><div class="mc pg-${v}">${tint(V[v](), th)}</div></div>`;
  m.style.display = 'grid'; const mc = $('.mc'); mc.scrollTop = st || 0;
  const cm = $('#chatM'); if (cm) cm.addEventListener('keydown', e => { if (e.key === 'Enter') { e.stopPropagation(); act('sendM'); } });
  const ni = $('#nmIn'); if (ni) ni.addEventListener('keydown', e => { if (e.key === 'Enter') { S.name = ni.value.trim() || 'Pilot'; save(); refresh(); open(cur, true); toast('Callsign updated'); } });
  mountPV();
}
function close() { cur = null; $('#modal').style.display = 'none'; mountPV(); }
function say(n, m) { chatLog.push([n, m]); if (chatLog.length > 40) chatLog.shift(); $('#chatIn').placeholder = n + ': ' + m; if (cur === 'chat') { open('chat', true); $('.mc').scrollTop = 1e6; } }

let mmT = 0, mmLock = false;
function deploy() {
  if (mmLock) return;
  const mm = $('#mm'), go = $('#goT');
  if (mmT) { clearTimeout(mmT); mmT = 0; mm.style.display = 'none'; go.textContent = 'PLAY'; return toast('Deploy cancelled'); }
  thud(); mmLock = true; go.textContent = 'DEPLOYING'; mm.style.display = 'flex';
  mm.innerHTML = `<span class="spin"></span>DEPLOYING · ${(MAPS[deployConfig(S).mapId] || MAPS.market).name} · ${MODES[S.mode].n}<div class="ld"><i></i></div>`;
  mmT = setTimeout(() => {
    mmT = 0; mmLock = false; mm.style.display = 'none'; go.textContent = 'PLAY';
    close();
    triggerDeploy();
  }, 450);
}
function act(s) {
  const i = s.indexOf(':'), a = i < 0 ? s : s.slice(0, i), v = i < 0 ? '' : s.slice(i + 1); beep();
  switch (a) {
    case 'open': return v === 'crate' ? unlockFx(() => open(v)) : open(v);
    case 'login': if (S.loginClaimed) return; S.loginClaimed = true; S.credits += 300; toast('Day ' + S.loginDay + ' login reward: ◈300'); break;
    case 'chal': { const c = CHAL.find(x => x.id === v); if (!c || S.chalClaimed.includes(v) || (S.chal[v] || 0) < c.g) return; S.chalClaimed.push(v); S[c.rw[0]] += c.rw[1]; toast('Challenge reward claimed'); break; }
    case 'close': return close();
    case 'deploy': return deploy();
    case 'mode': S.mode = v; toast(MODES[v].n + ' selected'); break;
    case 'plus': S.shards += 50; toast('+50 shards (demo top-up)'); break;
    case 'equip': S.equip = v; break;
    case 'buy': { const w = GUNS.find(x => x.id === v); if (S.credits < w.p) return toast('Not enough credits'); S.credits -= w.p; S.owned.push(v); toast(w.n + ' unlocked'); break; }
    case 'dye': { const d = DYES[v]; if (!S.dyes.includes(d[1])) { if (S.shards < d[2]) return toast('Not enough shards'); S.shards -= d[2]; S.dyes.push(d[1]); } S.scarf = d[1]; break; }
    case 'donate': if (S.credits < 500) return toast('Not enough credits'); S.credits -= 500; S.crew = Math.min(1000, S.crew + 60); S.chal.w3 = Math.min(3, (S.chal.w3 || 0) + 1); toast('Crew goal +60'); break;
    case 'tune': { const lv = S.tune[S.equip] || 0, c = 1500 * (lv + 1); if (S.credits < c) return toast('Not enough credits'); S.credits -= c; S.tune[S.equip] = lv + 1; if (lv + 1 >= 3) S.chal.w2 = 1; toast('Weapon tuned to MK ' + (lv + 1)); break; }
    case 'claim': if (S.claimed.includes(+v)) return; S.claimed.push(+v); if (v % 2) S.shards += 10; else S.credits += 300; toast('Tier reward claimed'); break;
    case 'crate': { if (Date.now() < S.crateAt) return; const c = 200 + (Math.random() * 700 | 0); S.credits += c; S.crateAt = Date.now() + 45000; S.chal.d3 = 1; save(); refresh(); thud(); crateReveal(c); return; }
    case 'mailc': { if (S.mail.includes(+v)) return; const m = MAIL[v]; S.mail.push(+v); S[m.r[0]] += m.r[1]; toast('Reward collected'); break; }
    case 'inv': { const k = S.squad.indexOf(v); if (k >= 0) S.squad.splice(k, 1); else if (S.squad.length >= 3) return toast('Squad is full'); else { S.squad.push(v); toast(v + ' joined your squad'); } break; }
    case 'shopcat': shopCat = v; break;
    case 'goshop': shopCat = v; return open('shop');
    case 'char': { const c = CHARS.find(x => x.id === v); if (!c) return; if (!S.chars.includes(c.id)) { if (c.cur === 'shards') { if (S.shards < c.p) return toast('Not enough shards'); S.shards -= c.p; } else { if (S.credits < c.p) return toast('Not enough credits'); S.credits -= c.p; } S.chars.push(c.id); toast(c.n + ' recruited'); } S.chara = c.id; break; }
    case 'outfit': { const o = OUTFITS.find(x => x.id === v); if (!o) return; if (!S.outfits.includes(o.id)) { if (o.cur === 'shards') { if (S.shards < o.p) return toast('Not enough shards'); S.shards -= o.p; } else { if (S.credits < o.p) return toast('Not enough credits'); S.credits -= o.p; } S.outfits.push(o.id); toast(o.n + ' unlocked'); } S.outfit = o.id; break; }
    case 'gskin': { const s = GUNSKINS.find(x => x.id === v); if (!s) return; if (!S.skins.includes(s.id)) { if (s.cur === 'shards') { if (S.shards < s.p) return toast('Not enough shards'); S.shards -= s.p; } else { if (S.credits < s.p) return toast('Not enough credits'); S.credits -= s.p; } S.skins.push(s.id); toast(s.n + ' finish unlocked'); } S.skin = s.id; break; }
    case 'stab': shopTab = v; break;
    case 'chan': chatChan = v; say('SYSTEM', 'Switched to #' + v + ' channel'); break;
    case 'joinEv': toast('Operation tracked — good hunting, pilot'); say('SYSTEM', S.name + ' tracked operation ' + v.toUpperCase()); break;
    case 'claimAll': { let n = 0; MAIL.forEach((m, i) => { if (m.r && !S.mail.includes(i)) { S.mail.push(i); S[m.r[0]] += m.r[1]; n++; } }); toast(n ? n + ' rewards claimed' : 'Nothing to claim'); break; }
    case 'sendM': { const inp = $('#chatM'); const m = inp ? inp.value.trim() : ''; if (m) { say(S.name + ' #' + chatChan, m); ctx?.peek?.('net')?.sendChat?.(m, chatChan.toLowerCase()); inp.value = ''; } else toast('Type a message first'); return; }
    case 'setmap': S.map = v; selectMapImmediate(v); break;
    case 'setbots': S.bots = +v; ctx?.peek?.('ai')?.setBotCount?.(+v); break;
    case 'refrooms': ctx?.peek?.('net')?.refreshRooms?.(); break;
    case 'joinroom': ctx?.peek?.('net')?.joinRoom?.(v, ''); break;
    case 'leaveroom': ctx?.peek?.('net')?.leaveRoom?.(); break;
    case 'mkroom': {
      const rn = $('#nrRoomName')?.value?.trim() || (S.name + ' LOBBY');
      const rm = $('#nrRoomMap')?.value || S.map;
      ctx?.peek?.('net')?.createRoom?.({ name: rn, region: 'NA-EAST', map: rm, mode: S.mode, maxPlayers: 12 });
      break;
    }
    case 'mutepeer': ctx?.peek?.('modes')?.profile?.toggleMute?.(v); break;
    case 'reportpeer': ctx?.peek?.('net')?.reportPlayer?.(v); toast('Report logged for ' + v); break;
    case 'tog': S[v] = !S[v]; break;
    case 'reset': S = JSON.parse(JSON.stringify(DEF)); toast('Progress reset'); break;
  }
  save(); refresh(); snowEl.style.display = rainEl.style.display = S.fx ? '' : 'none'; if (cur) open(cur, true);
}
stage.addEventListener('click', e => { if (e.target.id === 'modal') return close(); const a = e.target.closest('[data-a]'); if (a) act(a.dataset.a); });
stage.addEventListener('change', e => { if (e.target.id === 'nmIn') { S.name = e.target.value.trim() || 'Pilot'; save(); refresh(); toast('Callsign updated'); } });
$('#chatIn').addEventListener('keydown', e => { const m = e.target.value.trim(); if (e.key === 'Enter' && m) { say(S.name, m); ctx?.peek?.('net')?.sendChat?.(m, 'all'); e.target.value = ''; beep(640); } });
addEventListener('keydown', e => { if (isActive && e.key === 'Escape' && cur) close(); });
trackedInterval(() => { $('#ls2').textContent = Date.now() >= S.crateAt ? 'Ready to unlock' : 'Recharging…'; if (cur === 'crate' && !$('.rvl')) open('crate', true); }, 1000);
/* weapon swap: hovering ARMORY on the deck makes the operator drop the rifle and shoulder the secondary */
stage.addEventListener('pointerover', e => { if (e.target.closest && e.target.closest('#nav [data-a="open:loadout"]') && !cur && !swpT) { swpT = 1; beep(300, .12, .04); } });
stage.addEventListener('pointerout', e => { if (e.target.closest && e.target.closest('#nav [data-a="open:loadout"]')) swpT = 0; });
trackedInterval(() => { const f = FR[Math.random() * 3 | 0]; say(f.n, BOT[Math.random() * BOT.length | 0]); }, 9000);

/* ---------------- 2D canvas scene (fallback when WebGL is unavailable) ---------------- */
function start2D() {
const P = (c, a) => { g.fillStyle = c; g.beginPath(); g.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.closePath(); g.fill(); };
const Ln = (c, w, a) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.stroke(); };
const Ci = (c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
let q = 0, Lsky, Lfar, Lnear, tops = [];
function mk(fn) { const c = document.createElement('canvas'); c.width = Math.round((W + PAD * 2) * q); c.height = Math.round(H * q); const x = c.getContext('2d'); x.scale(q, q); x.translate(PAD, 0); fn(x); return c; }
function build() {
  let sd = 11; const r = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  Lsky = mk(x => {
    const a = x.createLinearGradient(0, 0, 0, H * .78); a.addColorStop(0, '#090c26'); a.addColorStop(.45, '#2c1656'); a.addColorStop(.8, '#b23a6e'); a.addColorStop(1, '#ff9a4a');
    x.fillStyle = a; x.fillRect(-PAD, 0, W + PAD * 2, H);
    x.fillStyle = '#fff'; for (let i = 0; i < 130; i++) { x.globalAlpha = .3 + r() * .7; const s = r() * 1.4 + .4; x.fillRect(r() * (W + PAD * 2) - PAD, r() * H * .5, s, s); } x.globalAlpha = 1;
    const h = x.createRadialGradient(520, 450, 10, 520, 450, 420); h.addColorStop(0, 'rgba(255,190,110,.75)'); h.addColorStop(1, 'rgba(255,150,80,0)'); x.fillStyle = h; x.fillRect(-PAD, 0, W + PAD * 2, H);
    const cx = 885, cy = 128, pr = 62;
    const ring = (s, e, al) => { x.save(); x.translate(cx, cy); x.rotate(-.38); x.strokeStyle = `rgba(255,220,180,${al})`; x.lineWidth = 7; x.beginPath(); x.ellipse(0, 0, pr * 1.75, pr * .42, 0, s, e); x.stroke(); x.restore(); };
    ring(Math.PI, Math.PI * 2, .5);
    const pg = x.createRadialGradient(cx - 22, cy - 24, 6, cx, cy, pr); pg.addColorStop(0, '#ffe0b0'); pg.addColorStop(.55, '#e0705e'); pg.addColorStop(1, '#5a2468');
    x.fillStyle = pg; x.beginPath(); x.arc(cx, cy, pr, 0, 7); x.fill();
    x.save(); x.beginPath(); x.arc(cx, cy, pr, 0, 7); x.clip(); x.translate(cx, cy); x.rotate(-.38); x.fillStyle = 'rgba(90,30,90,.25)'; for (let i = -3; i < 4; i++) x.fillRect(-pr, i * 18 - 3, pr * 2, 7); x.restore();
    ring(0, Math.PI, .85);
    x.fillStyle = 'rgba(214,222,255,.9)'; x.beginPath(); x.arc(410, 84, 12, 0, 7); x.fill();
    x.fillStyle = '#3a1a52'; x.beginPath(); x.moveTo(-PAD, H); let mx = -PAD, my = 372; x.lineTo(mx, my);
    while (mx < W + PAD) { mx += 50 + r() * 120; x.lineTo(mx, my); my = 330 + r() * 70; x.lineTo(mx + 14, my); }
    x.lineTo(W + PAD, H); x.fill();
  });
  Lfar = mk(x => { for (let i = 0; i < 22; i++) { const tx = -PAD + i * 66 + r() * 26, tw = 24 + r() * 34, th = 60 + r() * 130, ty = 442 - th;
    x.fillStyle = '#27174a'; x.fillRect(tx, ty, tw, th); x.fillRect(tx + tw / 2 - 1, ty - 14 - r() * 20, 2, 36);
    x.fillStyle = 'rgba(255,200,120,.55)'; for (let j = 0; j < th / 9 - 1; j++) for (let k = 0; k < tw / 7 - 1; k++) if (r() < .3) x.fillRect(tx + 3 + k * 7, ty + 5 + j * 9, 3, 4); } });
  tops = [];
  Lnear = mk(x => { for (let i = 0; i < 10; i++) { const tw = 64 + r() * 60, tx = -PAD + i * 142 + r() * 40, th = 120 + r() * 150, ty = 448 - th;
    const gr = x.createLinearGradient(0, ty, 0, 448); gr.addColorStop(0, '#1a1038'); gr.addColorStop(1, '#0b0719'); x.fillStyle = gr;
    x.beginPath(); x.moveTo(tx, 448); x.lineTo(tx, ty + 12); x.lineTo(tx + 12, ty); x.lineTo(tx + tw, ty); x.lineTo(tx + tw, 448); x.fill();
    x.fillRect(tx + tw * .6, ty - 34, 3, 34); tops.push({x: tx + tw * .6 + 1.5, y: ty - 34});
    for (let j = 0; j < (th - 30) / 11; j++) for (let k = 0; k < (tw - 22) / 9; k++) { const v = r(); if (v < .34) { x.fillStyle = v < .06 ? 'rgba(46,242,208,.8)' : v < .12 ? 'rgba(255,61,129,.75)' : 'rgba(255,196,120,.6)'; x.fillRect(tx + 8 + k * 9, ty + 18 + j * 11, 5, 6); } }
    if (i % 3 !== 1) { const c = i % 2 ? TEAL : MAG; x.shadowColor = c; x.shadowBlur = 12; x.fillStyle = c; x.fillRect(tx + tw - 7, ty + 20, 3, th * .45); x.shadowBlur = 0; } } });
}
function fit() {
  const s = Math.min(innerWidth / W, innerHeight / H);
  stage.style.transform = `translate(-50%,-50%) scale(${s})`;
  const nq = Math.max(1, Math.min(2, s * (devicePixelRatio || 1)));
  if (Math.abs(nq - q) > .05) { q = nq; cv.width = Math.round(W * q); cv.height = Math.round(H * q); build(); }
}
function deck(t) {
  const fy = 446, fg = g.createLinearGradient(0, fy, 0, H); fg.addColorStop(0, '#1d1740'); fg.addColorStop(1, '#06050d'); g.fillStyle = fg; g.fillRect(0, fy, W, H - fy);
  g.strokeStyle = 'rgba(46,242,208,.13)'; g.lineWidth = 1; g.beginPath();
  for (let i = -14; i <= 14; i++) { g.moveTo(640 + i * 46, fy); g.lineTo(640 + i * 170, H); }
  for (let j = 1; j <= 6; j++) { const y = fy + (H - fy) * Math.pow(j / 6, 1.7); g.moveTo(0, y); g.lineTo(W, y); }
  g.stroke();
  g.strokeStyle = '#0a0818'; g.lineWidth = 4; g.lineCap = 'butt'; g.beginPath(); g.moveTo(0, fy - 24); g.lineTo(W, fy - 24);
  for (let x = 20; x < W; x += 70) { g.moveTo(x, fy - 24); g.lineTo(x, fy); } g.stroke();
  g.shadowColor = TEAL; g.shadowBlur = 12; g.fillStyle = TEAL; g.fillRect(0, fy - 1, W, 2); g.shadowBlur = 0;
  for (const x of [300, 985]) {
    P('#0a0818', [x - 5, fy + 6, x + 5, fy + 6, x + 3, fy - 190, x - 3, fy - 190]); P('#0a0818', [x - 26, fy - 186, x + 26, fy - 186, x + 22, fy - 178, x - 22, fy - 178]);
    for (const d of [-22, 22]) { const gl = g.createRadialGradient(x + d, fy - 172, 1, x + d, fy - 172, 46); gl.addColorStop(0, 'rgba(255,205,130,.95)'); gl.addColorStop(.25, 'rgba(255,170,80,.35)'); gl.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = gl; g.fillRect(x + d - 46, fy - 218, 92, 92); }
  }
  for (let n = 0; n < 6; n++) { const f = Math.pow((n + 1) / 6, 1.7), y = fy + (H - fy) * f, on = Math.floor(t * 5) % 6 === n;
    for (const s of [-1, 1]) Ci(on ? AMB : 'rgba(255,179,65,.3)', 640 + s * 6 * (46 + 124 * f), y, 2 + f * 3); }
}
function hero(x, y, k, t, o) {
  const b = Math.sin(t * 1.7) * 1.6, ac = TEAL, m = o.mate;
  const su = m ? '#141b2c' : '#1b2438', pl = m ? '#222d47' : '#2f3d5e', hi = m ? '#30406a' : '#4d639a', dk = '#0b101c';
  g.save(); g.translate(x, y); g.scale(k, k);
  const sw = Math.sin(t * 2.2) * 8, s2 = Math.cos(t * 1.6) * 6;
  g.fillStyle = o.scarf; g.beginPath(); g.moveTo(-20, -168 + b); g.bezierCurveTo(-70, -178 + s2, -112, -152 + sw, -154, -130 + sw); g.lineTo(-144, -104 + s2); g.bezierCurveTo(-104, -128 + sw, -66, -140 + s2, -24, -146 + b); g.fill();
  P(su, [-46, -4, -3, -4, -8, 150, -54, 150]); P(su, [3, -4, 46, -4, 56, 150, 10, 150]);
  P(pl, [-48, 36, -8, 36, -10, 96, -52, 96]); P(pl, [9, 36, 50, 36, 54, 96, 12, 96]);
  P(hi, [-48, 36, -8, 36, -8.4, 43, -48.6, 43]); P(hi, [9, 36, 50, 36, 50.6, 43, 9.4, 43]);
  P(dk, [38, 16, 60, 20, 58, 68, 40, 64]);
  P(su, [-48, -22, 48, -22, 50, 8, -50, 8]); P(dk, [-49, -25, 49, -25, 49, -11, -49, -11]); P(ac, [-8, -23, 8, -23, 8, -13, -8, -13]);
  P(pl, [-42, -11, -22, -11, -22, 10, -42, 10]); P(pl, [22, -11, 42, -11, 42, 10, 22, 10]);
  P(su, [-56, -150 + b, 56, -150 + b, 47, -22, -47, -22]);
  Ln('rgba(0,0,0,.35)', 2, [-41, -50, 41, -50]); Ln('rgba(0,0,0,.35)', 2, [-43, -36, 43, -36]);
  P(pl, [-50, -148 + b, 50, -148 + b, 42, -74 + b, 0, -58 + b, -42, -74 + b]); P(hi, [-50, -148 + b, 50, -148 + b, 48, -139 + b, -48, -139 + b]);
  g.shadowColor = ac; g.shadowBlur = 14; P(ac, [0, -118 + b, 9, -104 + b, 0, -90 + b, -9, -104 + b]); g.shadowBlur = 0;
  Ln(ac, 2, [-34, -128 + b, -17, -110 + b]); Ln(ac, 2, [34, -128 + b, 17, -110 + b]);
  /* rifle held at port arms */
  g.save(); g.translate(10, -100 + b); g.rotate(-.9);
  P('#141a2a', [-140, -6, -92, -10, -92, 12, -140, 16]); P('#232d45', [-92, -11, 62, -11, 62, 11, -92, 11]); P('#3d4d75', [-92, -11, 62, -11, 62, -6, -92, -6]);
  P('#141a2a', [62, -4, o.len, -4, o.len, 4, 62, 4]); P('#232d45', [o.len, -7, o.len + 18, -7, o.len + 18, 7, o.len, 7]);
  P('#141a2a', [-12, 11, 12, 11, 6, 46, -20, 46]); P('#141a2a', [-60, 11, -44, 11, -52, 36, -66, 34]); P('#1b2438', [-34, -24, 34, -24, 38, -11, -38, -11]);
  g.shadowColor = ac; g.shadowBlur = 10; P(ac, [34, -23, 40, -23, 42, -12, 36, -12]); P(ac, [-70, -2, 40, -2, 40, 2, -70, 2]); g.shadowBlur = 0;
  g.restore();
  Ln(su, 26, [-70, -134 + b, -86, -74 + b]); Ln(su, 22, [-86, -74 + b, -4, -40 + b]); Ln(pl, 12, [-72, -67 + b, -32, -51 + b]); Ci(dk, -2, -40 + b, 13);
  Ln(su, 26, [70, -134 + b, 102, -92 + b]); Ln(su, 22, [102, -92 + b, 66, -154 + b]); Ln(pl, 12, [96, -104 + b, 77, -137 + b]); Ci(dk, 66, -156 + b, 13);
  for (const s of [-1, 1]) { P(pl, [s * 98, -146 + b, s * 64, -168 + b, s * 44, -152 + b, s * 52, -120 + b, s * 92, -116 + b]); P(hi, [s * 98, -146 + b, s * 64, -168 + b, s * 44, -152 + b, s * 50, -146 + b, s * 64, -158 + b, s * 92, -139 + b]); }
  P(o.scarf, [-36, -172 + b, 36, -172 + b, 28, -148 + b, 0, -140 + b, -28, -148 + b]);
  g.fillStyle = pl; g.beginPath(); g.moveTo(-31, -184 + b); g.bezierCurveTo(-36, -232 + b, -18, -246 + b, 0, -246 + b); g.bezierCurveTo(18, -246 + b, 36, -232 + b, 31, -184 + b); g.lineTo(18, -164 + b); g.lineTo(-18, -164 + b); g.closePath(); g.fill();
  P(hi, [-6, -246 + b, 6, -246 + b, 4, -218 + b, -4, -218 + b]); P(su, [-22, -188 + b, 22, -188 + b, 16, -166 + b, -16, -166 + b]);
  for (const vx of [-8, 0, 8]) Ln('rgba(255,255,255,.14)', 1.5, [vx, -180 + b, vx, -170 + b]);
  g.shadowColor = AMB; g.shadowBlur = 16; P(AMB, [-28, -214 + b, 28, -214 + b, 23, -193 + b, -23, -193 + b]); g.shadowBlur = 0;
  P('rgba(255,255,255,.55)', [-24, -212 + b, -6, -212 + b, -10, -206 + b, -23, -206 + b]);
  P(su, [-38, -214 + b, -30, -216 + b, -30, -190 + b, -38, -192 + b]); P(su, [38, -214 + b, 30, -216 + b, 30, -190 + b, 38, -192 + b]);
  Ln(hi, 2, [36, -214 + b, 46, -256 + b]); g.globalAlpha = .3 + .7 * (Math.sin(t * 4) > 0); Ci('#ff4d5e', 46, -257 + b, 3); g.globalAlpha = 1;
  g.restore();
  if (o.name) { g.font = '700 13px Rajdhani, sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(234,246,255,.9)'; g.fillText(o.name, x, y - 268 * k); }
}
function drone(x, y, t) {
  g.save(); g.translate(x, y);
  P('#232d45', [-16, -6, 16, -6, 22, 2, 12, 10, -12, 10, -22, 2]); P('#4d639a', [-16, -6, 16, -6, 17, -3, -17, -3]);
  g.shadowColor = TEAL; g.shadowBlur = 12; Ci(TEAL, 0, 2, 4); g.shadowBlur = 0;
  const w = 14 * Math.abs(Math.sin(t * 30));
  for (const s of [-22, 22]) { Ln('#141a2a', 2, [s, 2, s, -10]); Ln('rgba(200,230,255,.55)', 2, [s - w - 2, -10, s + w + 2, -10]); }
  g.restore();
}
const ships = Array.from({length: 4}, (_, i) => ({x: Math.random() * W, y: 62 + i * 52 + Math.random() * 20, v: (i % 2 ? -1 : 1) * (30 + Math.random() * 50)}));
const emb = Array.from({length: 54}, () => ({x: Math.random() * W, y: Math.random() * H, v: 10 + Math.random() * 26, r: .6 + Math.random() * 1.8, p: Math.random() * 6.28, c: Math.random() < .5}));
let last = 0, px = 0, tx = 0;
addEventListener('pointermove', e => { tx = (e.clientX / innerWidth - .5) * 2; });
addEventListener('resize', fit);
function frame(ms) {
  if (!isActive) { requestAnimationFrame(frame); return; }
  const t = ms / 1000, dt = Math.min(.05, t - last); last = t;
  px += ((S.parallax ? tx : 0) - px) * .06;
  g.setTransform(q, 0, 0, q, 0, 0);
  g.drawImage(Lsky, -PAD + px * 5, 0, W + PAD * 2, H);
  for (const s of ships) {
    s.x += s.v * dt; if (s.x < -90) s.x = W + 90; if (s.x > W + 90) s.x = -90;
    const d = Math.sign(s.v), tr = g.createLinearGradient(s.x, 0, s.x - d * 70, 0); tr.addColorStop(0, 'rgba(46,242,208,.8)'); tr.addColorStop(1, 'rgba(46,242,208,0)');
    Ln(tr, 2, [s.x, s.y, s.x - d * 70, s.y]); P('#0d0a1e', [s.x + d * 12, s.y, s.x - d * 4, s.y - 4, s.x - d * 8, s.y, s.x - d * 4, s.y + 3]);
  }
  g.drawImage(Lfar, -PAD + px * 12, 0, W + PAD * 2, H);
  const ox = px * 24;
  [1, 6, 8].forEach((i, n) => { const p = tops[i]; if (!p) return;
    const a = -Math.PI / 2 + Math.sin(t * .35 + n * 2) * .55, x0 = p.x + ox, bx = x0 + Math.cos(a) * 420, by = p.y + Math.sin(a) * 420;
    const bg = g.createLinearGradient(x0, p.y, bx, by); bg.addColorStop(0, 'rgba(190,240,255,.22)'); bg.addColorStop(1, 'rgba(190,240,255,0)');
    P(bg, [x0, p.y, bx - Math.sin(a) * 36, by + Math.cos(a) * 36, bx + Math.sin(a) * 36, by - Math.cos(a) * 36]); });
  g.drawImage(Lnear, -PAD + ox, 0, W + PAD * 2, H);
  tops.forEach((p, i) => { g.globalAlpha = .3 + .7 * (Math.sin(t * 3 + i * 1.7) > 0); Ci('#ff4d5e', p.x + ox, p.y, 2.2); }); g.globalAlpha = 1;
  const hz = g.createLinearGradient(0, 360, 0, 452); hz.addColorStop(0, 'rgba(255,120,140,0)'); hz.addColorStop(1, 'rgba(255,140,120,.32)'); g.fillStyle = hz; g.fillRect(0, 360, W, 92);
  deck(t);
  const hx = 640 - px * 8, hg = g.createRadialGradient(hx, 300, 20, hx, 300, 300); hg.addColorStop(0, S.scarf + '55'); hg.addColorStop(1, S.scarf + '00'); g.fillStyle = hg; g.fillRect(hx - 300, 0, 600, H);
  S.squad.slice(0, 3).forEach((n, i) => hero(hx + [-215, 215, -355][i], 488, [.8, .8, .68][i], t + i * 1.3 + 1, {scarf: ['#6aa8ff', '#9b6bff', '#7be36a'][i], mate: 1, len: 130, name: n}));
  const gun = GUNS.find(w => w.id === S.equip) || GUNS[0];
  hero(hx, 474, 1.15, t, {scarf: S.scarf, len: gun.bl});
  drone(hx + 168, 236 + Math.sin(t * 1.3) * 8, t);
  if (S.fx) {
    g.globalCompositeOperation = 'lighter';
    for (const e of emb) { e.y -= e.v * dt; e.x += Math.sin(t + e.p) * .3; if (e.y < -10) { e.y = H + 10; e.x = Math.random() * W; }
      g.globalAlpha = .35 + .35 * Math.sin(t * 2 + e.p); Ci(e.c ? '#ffb86b' : '#ff6fa0', e.x, e.y, e.r); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  requestAnimationFrame(frame);
}

fit(); requestAnimationFrame(frame);
}

/* ---------------- 3D scene: WebGL + GLSL raymarching over signed distance fields ---------------- */
const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 R, M; uniform float T, LEN, FX, SQ, SWP; uniform vec3 SC, OC, GC, HC;
const vec3 TEAL = vec3(1.,.42,.06), AMB = vec3(1.,.5,.12);
vec3 gLp; float gTid;
float h11(float n){ return fract(sin(n*127.1)*43758.5453); }
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); float n = i.x + i.y*57. + i.z*113.;
  return mix(mix(mix(h11(n), h11(n+1.), f.x), mix(h11(n+57.), h11(n+58.), f.x), f.y), mix(mix(h11(n+113.), h11(n+114.), f.x), mix(h11(n+170.), h11(n+171.), f.x), f.y), f.z); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float sdBox(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.); }
float sdRB(vec3 p, vec3 b, float r){ return sdBox(p, b - r) - r; }
float sdCap(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; return length(pa - ba*clamp(dot(pa, ba)/dot(ba, ba), 0., 1.)) - r; }
float smin(float a, float b, float k){ float h = clamp(.5 + .5*(b - a)/k, 0., 1.); return mix(b, a, h) - k*h*(1. - h); }
vec2 U(vec2 a, float d, float id){ return d < a.x ? vec2(d, id) : a; }

/* ---- sky: overcast warzone dusk, fire glow, smoke, ruined skyline ---- */
vec3 skyGrad(float y){
  vec3 c = mix(vec3(.8,.34,.1), vec3(.22,.16,.15), smoothstep(-.02, .09, y));
  c = mix(c, vec3(.085,.09,.1), smoothstep(.05, .3, y));
  return mix(c, vec3(.022,.025,.03), smoothstep(.25, .8, y));
}
vec3 sky(vec3 rd){
  vec3 c = skyGrad(rd.y);
  float sd = max(dot(rd, normalize(vec3(-.6,.03,-.8))), 0.);
  c += vec3(1.,.42,.1)*(pow(sd, 5.)*.55 + pow(sd, 40.)*.5);
  vec2 cp = rd.xz/(abs(rd.y) + .22)*1.3; float cl = vn(vec3(cp + T*.015, 1.7))*.6 + vn(vec3(cp*2.3 - T*.02, 5.1))*.4;
  c = mix(c, c*.35 + vec3(.16,.15,.15)*(.3 + .7*smoothstep(.4,.8,cl)), smoothstep(.02,.3,rd.y)*.8);
  float az = atan(rd.x, -rd.z);
  for (int l = 0; l < 2; l++){
    float fl = float(l), s = 46. - fl*19., hh = h11(floor(az*s) + fl*31.);
    if (rd.y < hh*hh*(.07 + fl*.05) + .012 - fl*.02){
      vec2 wc = vec2(az*s*5., rd.y*260.);
      float fr = pow(h11(floor(az*s)*1.7 + fl*13.), 9.);
      c = mix(vec3(.055,.055,.06), vec3(.02,.02,.024), fl) + vec3(1.,.5,.16)*step(.86, h21(floor(wc) + fl*9.))*step(.3, fract(wc.x))*step(.35, fract(wc.y))*.3 + vec3(1.,.36,.06)*fr*smoothstep(.05, 0., rd.y)*1.6;
    }
  }
  return mix(c, vec3(.3,.17,.1), smoothstep(0., -.1, rd.y));
}

/* ---- signed distance fields ---- */
float towerRow(vec3 p, float z, float c, float sd, float lo, float hi){
  float i0 = floor(p.x/c), d = 1e5;
  for (int k = 0; k < 3; k++){
    float i = i0 - 1. + float(k), h = h11(i*1.37 + sd), w = 1.3 + h11(i*2.71 + sd)*1.1;
    vec3 q = p - vec3(i*c + (h - .5)*2., mix(lo, hi, h) - 40., z);
    float dd = sdBox(q, vec3(w, 40., w));
    if (dd < d){ d = dd; gLp = q; gTid = i*3.1 + sd; }
  }
  return d;
}
float towers(vec3 p){
  if (p.z > -7.) return p.z + 10.6;
  float a = towerRow(p, -13., 7., 3., -1., 5.5); vec3 lp = gLp; float ti = gTid;
  float b = towerRow(p, -27., 9., 11., 1., 11.);
  if (a < b){ gLp = lp; gTid = ti; return a; }
  return b;
}
/* human soldier: skin head + bare forearms, helmet, plate carrier, uniform, boots, rifle / secondary */
vec2 hero(vec3 p, float ph, float len, float sw){
  float br = sin(T*1.7 + ph)*.006;
  vec3 q = vec3(abs(p.x), p.yz);
  vec3 eL = vec3(-.37,1.17+br,.07), hL = vec3(.02,1.09+br,.255), eR = vec3(.41,1.24+br,.11), hR = vec3(.27,1.5+br,.255);
  /* uniform: legs, hips, waist, chest, sleeves */
  float su = sdCap(q, vec3(.1,.93,0.), vec3(.12,.08,0.), .08);
  su = smin(su, sdRB(p - vec3(0.,.97,0.), vec3(.16,.09,.1), .05), .04);
  su = smin(su, sdRB(p - vec3(0.,1.16+br,0.), vec3(.135,.12,.092), .05), .05);
  su = smin(su, sdRB(p - vec3(0.,1.36+br,0.), vec3(.18,.13,.1), .06), .05);
  su = min(su, min(sdCap(p, vec3(-.29,1.46+br,0.), eL, .06), sdCap(p, vec3(.29,1.46+br,0.), eR, .06)));
  su = min(su, min(sdCap(p, eL, mix(eL, hL, .55), .05), sdCap(p, eR, mix(eR, hR, .55), .05)));
  vec2 r = vec2(su + sin(p.y*46. + sin(p.x*17.)*2.5)*.002, 3.);
  /* skin: neck, head, jaw, ears, nose, bare forearms */
  vec3 hp = p - vec3(0.,1.71+br,0.);
  float hs = length(hp*vec3(1.,.88,.95));
  float sk = sdCap(p, vec3(0.,1.5,0.), vec3(0.,1.62,.005), .047);
  sk = smin(sk, hs - .112, .02);
  sk = smin(sk, sdCap(hp, vec3(0.,-.03,.03), vec3(0.,-.08,.04), .052), .03);
  sk = min(sk, length(vec3(abs(hp.x) - .108, hp.y + .012, hp.z + .005)) - .024);
  sk = min(sk, sdCap(hp, vec3(0.,-.012,.104), vec3(0.,-.05,.12), .013));
  sk = min(sk, min(sdCap(p, mix(eL, hL, .55), hL, .043), sdCap(p, mix(eR, hR, .55), hR, .043)));
  r = U(r, sk, 16.);
  r = U(r, length(vec3(abs(hp.x) - .04, hp.y + .014, hp.z - .097)) - .0115, 9.);
  r = U(r, sdCap(vec3(abs(hp.x), hp.y, hp.z), vec3(.02,.006,.102), vec3(.066,.003,.09), .006), 9.);
  /* helmet shell + rim, headset, NVG mount, goggles, chin strap */
  float hm = max(length((hp - vec3(0.,.03,-.008))*vec3(1.,1.,1.04)) - .136, .02 - hp.y);
  hm = min(hm, sdRB(hp - vec3(0.,.022,-.008), vec3(.137,.011,.143), .006));
  r = U(r, hm, 4.);
  r = U(r, min(sdRB(vec3(abs(hp.x) - .128, hp.y + .035, hp.z + .005), vec3(.02,.045,.04), .012), sdRB(hp - vec3(0.,.125,.105), vec3(.022,.018,.02), .006)), 15.);
  r = U(r, max(abs(hp.y - .078) - .02, max(.085 - hp.z, length(hp*vec3(1.,1.,1.04)) - .15)), 7.);
  r = U(r, sdCap(vec3(abs(hp.x), hp.y, hp.z), vec3(.124,.01,.03), vec3(.045,-.1,.075), .006), 9.);
  /* plate carrier, mag pouches, straps, pack, thigh rig */
  float gr = sdRB(p - vec3(0.,1.33+br,0.), vec3(.186,.145,.118), .03);
  gr = min(gr, sdRB(p - vec3(0.,1.37+br,.105), vec3(.125,.1,.028), .018));
  vec3 mp = vec3(abs(p.x), p.y - 1.225 - br, p.z - .14);
  gr = min(gr, min(sdRB(mp, vec3(.034,.052,.026), .008), sdRB(mp - vec3(.086,0.,0.), vec3(.034,.052,.026), .008)));
  gr = min(gr, sdRB(q - vec3(.125,1.485+br,0.), vec3(.034,.016,.08), .008));
  gr = min(gr, sdRB(p - vec3(0.,1.31+br,-.15), vec3(.13,.19,.055), .03));
  gr = min(gr, sdRB(q - vec3(.215,.74,.02), vec3(.03,.075,.05), .012));
  r = U(r, gr, 15.);
  /* shoulder plates + knee pads */
  r = U(r, min(sdCap(q, vec3(.24,1.47+br,0.), vec3(.32,1.39+br,.02), .068), sdCap(q, vec3(.125,.6,.03), vec3(.18,.64,.06), .034), sdCap(q, vec3(.125,.78,.03), vec3(.18,.82,.06), .034)), 4.);
  /* belt, gloves */
  r = U(r, sdRB(p - vec3(0.,1.05,0.), vec3(.172,.024,.112), .01), 9.);
  r = U(r, min(length(p - hL), length(p - hR)) - .054, 9.);
  /* boots */
  vec3 bq = vec3(abs(p.x) - .118, p.y - .02, p.z - .01);
  r = U(r, min(sdRB(bq, vec3(.076,.055,.125), .018), sdRB(vec3(bq.x, bq.y - .055, bq.z), vec3(.086,.012,.135), .008)), 13.);
  /* neck gaiter + armband in operator colour */
  float sc = length(vec2(length(p.xz) - .07, (p.y - 1.535 - br)*.8)) - .034;
  sc = smin(sc, sdCap(p, vec3(-.05,1.53+br,-.06), vec3(-.13,1.4+br,-.13), .035)*.9, .02);
  r = U(r, sc, 5.);
  r = U(r, sdRB(vec3(abs(p.x) - .185, p.y - 1.2 - br, p.z), vec3(.018,.028,.018), .006), 5.);
  /* rifle / secondary (sw = swap animation: weapon drops, swaps shape, comes back up) */
  float s2 = step(.5, sw);
  vec3 g = p - vec3(.07,1.28+br - sin(sw*3.14159)*.32,.275); g.xy = rot(.9)*g.xy;
  float L = mix(len, .2, s2);
  float gn = sdRB(g, vec3(.26,.036,.022), .008);
  gn = min(gn, sdRB(g - vec3(-.36,-.012,0.), vec3(.11,.046,.019), .01));
  gn = min(gn, sdRB(g - vec3(-.2,0.,0.), vec3(.1,.03,.02), .008));
  gn = min(gn, sdRB(g - vec3(.2,0.,0.), vec3(.12,.03,.024), .008));
  gn = min(gn, sdCap(g, vec3(.26,0.,0.), vec3(L,0.,0.), .011));
  gn = min(gn, sdCap(g, vec3(L,0.,0.), vec3(L+.05,0.,0.), .019));
  gn = min(gn, sdRB(g - vec3(-.02,-.1,0.), vec3(.034,.075,.016), .008));
  gn = min(gn, sdCap(g, vec3(.14,-.04,0.), vec3(.14,-.12,0.), .015));
  vec3 mg = g - vec3(.05,-.1,0.); mg.xy = rot(-.25)*mg.xy;
  gn = min(gn, mix(sdRB(mg, vec3(.026,.08,.015), .006), sdCap(g, vec3(.05,-.09,0.), vec3(.05,-.12,0.), .05), s2));
  gn = min(gn, mix(sdCap(g, vec3(.1,.082,0.), vec3(-.08,.082,0.), .022), sdRB(g - vec3(.02,.07,0.), vec3(.03,.018,.014), .004), s2));
  r = U(r, gn, 8.);
  r = U(r, mix(length(g - vec3(.1,.082,0.)) - .012, 1e3, s2), 6.);
  return U(r, sdBox(g - vec3(-.04,0.,.024), vec3(.17,.007,.006)), 6.);
}
vec2 map(vec3 p){
  vec2 r = vec2(sdBox(p - vec3(0.,-.2,16.8), vec3(80.,.2,20.)), 1.);
  r = U(r, towers(p), 2.);
  float rl = min(length(vec2(p.y - .95, p.z + 3.1)) - .03, length(vec2(p.y - .5, p.z + 3.1)) - .018);
  rl = min(rl, sdCap(vec3(mod(p.x + .75, 1.5) - .75, p.y, p.z + 3.1), vec3(0.), vec3(0.,.95,0.), .032));
  vec3 pp = vec3(abs(p.x) - 2., p.y, p.z + 2.9);
  rl = min(rl, min(sdCap(pp, vec3(0.), vec3(0.,2.5,0.), .05), sdCap(pp, vec3(-.35,2.5,0.), vec3(.35,2.5,0.), .03)));
  r = U(r, rl, 11.);
  r = U(r, length(vec3(abs(pp.x) - .35, pp.y - 2.4, pp.z)) - .07, 12.);
  vec3 dp = p - vec3(.66, 1.8 + sin(T*1.3)*.04, -.05);
  float db = length(dp) - .3;
  if (db > .15) r = U(r, db, 0.);
  else {
    float bo = (length(dp*vec3(1.,1.9,1.35)) - .1)*.52;
    vec3 rq = vec3(abs(dp.x) - .15, dp.y - .05, dp.z);
    bo = min(bo, max(length(rq.xz) - .075, abs(rq.y) - .004));
    bo = min(bo, sdCap(rq, vec3(-.07,-.05,0.), vec3(0.,.04,0.), .008));
    r = U(r, bo, 10.);
    r = U(r, length(dp - vec3(0.,-.004,.06)) - .024, 6.);
  }
  for (int i = 0; i < 4; i++){
    float fi = float(i); if (fi > SQ) break;
    vec3 o = i == 0 ? vec3(0.) : i == 1 ? vec3(-1.2,0.,-.9) : i == 2 ? vec3(1.2,0.,-.9) : vec3(-2.05,0.,-1.7);
    vec3 hp = p - o; float bd = length(hp - vec3(0.,1.,0.)) - 1.12;
    if (bd > .25) r = U(r, bd, 0.);
    else {
      vec2 hh = hero(hp, fi*1.3, i == 0 ? LEN : .52, i == 0 ? SWP : 0.);
      if (i > 0 && hh.y > 4.5 && hh.y < 5.5) hh.y = 20. + fi;
      if (hh.x < r.x) r = hh;
    }
  }
  return r;
}
vec3 nrm(vec3 p, float e){
  vec3 n = vec3(0.);
  for (int i = 0; i < 4; i++){
    vec3 k = vec3(i == 0 || i == 3 ? 1. : -1., i >= 2 ? 1. : -1., i == 1 || i == 3 ? 1. : -1.);
    n += k*map(p + k*e).x;
  }
  return normalize(n);
}
float shadow(vec3 ro, vec3 rd){
  float r = 1., t = .03;
  for (int i = 0; i < 22; i++){ float h = map(ro + rd*t).x; r = min(r, 10.*h/t); t += clamp(h, .03, .35); if (r < .02 || t > 4.) break; }
  return clamp(r, 0., 1.);
}
float ao(vec3 p, vec3 n){
  float o = 0., s = 1.;
  for (int i = 0; i < 4; i++){ float h = .02 + .07*float(i); o += (h - map(p + n*h).x)*s; s *= .7; }
  return clamp(1. - 2.2*o, 0., 1.);
}

/* ---- materials + lighting ---- */
vec3 shade(vec3 p, vec3 n, vec3 rd, float id){
  vec3 kd = vec3(.04,.04,.07), em = vec3(0.); float sp = .4, gs = 24., rf = 0., rim = 0.;
  if (id < 1.5){
    vec2 gq = abs(fract(p.xz*.5) - .5);
    float seam = smoothstep(.47, .495, max(gq.x, gq.y)), dn = vn(vec3(p.xz*2.3, 1.))*.6 + vn(vec3(p.xz*11., 2.))*.4;
    kd = vec3(.055,.055,.058)*(.4 + dn)*(1. - .6*seam);
    em = TEAL*smoothstep(-2.95, -3.15, p.z)*1.3*step(.5, n.y);
    em += vec3(.55,.45,.25)*smoothstep(.03, 0., abs(length(p.xz) - 1.45))*.1;
    sp = .5 + dn*.6; gs = 110.; rf = 0.;
  } else if (id < 2.5){
    towers(p);
    float side = step(abs(n.y), .5), u = abs(n.x) > .5 ? gLp.z : gLp.x; vec2 wc = vec2(u*1.9, p.y*1.3);
    float lit = step(.6, h21(floor(wc) + gTid*7.3))*step(.3, fract(wc.x))*step(.35, fract(wc.y))*side;
    float hh = h11(gTid*5.7);
    kd = vec3(.036,.036,.04)*(.55 + .9*vn(p*vec3(.7,3.,.7))); em = AMB*lit*(hh < .3 ? 1.1 : .08) + vec3(1.,.36,.07)*smoothstep(33., 38., gLp.y)*side*step(.55, hh)*1.4; sp = .2;
  }
  else if (id < 3.5){ float cm = vn(p*7.) + .5*vn(p*17.); kd = mix(vec3(.065,.075,.05), vec3(.2,.19,.125), smoothstep(.5,.8,cm)); kd = mix(kd, OC, .3); sp = .12; gs = 10.; rim = 1.; }
  else if (id < 4.5){ kd = mix(vec3(.06,.065,.05), HC, .5)*(.85 + .15*step(.08, fract(p.y*9.))); sp = .45; gs = 34.; rf = .1; rim = 1.; }
  else if (id < 5.5){ kd = SC*.7; sp = .1; gs = 8.; rim = .6; }
  else if (id < 6.5){ em = TEAL*2.; }
  else if (id < 7.5){ kd = vec3(.02); em = AMB*.3; sp = 1.; gs = 160.; rf = .9; rim = .5; }
  else if (id < 8.5){ kd = mix(vec3(.035,.037,.042), GC, .45)*(.7 + .6*vn(p*30.)); sp = 1.; gs = 90.; rf = .3; rim = .6; }
  else if (id < 9.5){ kd = vec3(.022,.02,.02); sp = .3; gs = 16.; rim = .3; }
  else if (id < 10.5){ kd = vec3(.08,.085,.09); sp = .8; gs = 50.; rf = .2; rim = .6; }
  else if (id < 11.5){ kd = vec3(.02,.02,.022); sp = .5; gs = 30.; }
  else if (id < 12.5){ em = AMB*6.; }
  else if (id < 13.5){ kd = vec3(.036,.028,.022)*(.6 + .8*vn(p*46.)); sp = .4; gs = 26.; rim = .4; }
  else if (id < 15.5){ kd = mix(vec3(.08,.075,.05), HC, .3)*(.7 + .6*vn(p*22.)); sp = .3; gs = 18.; rim = .8; }
  else if (id < 16.5){ kd = vec3(.5,.31,.22); sp = .3; gs = 26.; rim = .5; }
  else { float k = id - 20.; kd = (k < 1.5 ? vec3(.15,.4,1.) : k < 2.5 ? vec3(.35,.17,1.) : vec3(.2,.75,.15))*.75; sp = .15; gs = 8.; rim = .6; }
  if (rim > 0.){ float gr = vn(p*28.); kd *= .68 + .64*gr; sp *= .45 + 1.1*gr; }
  float a = ao(p, n);
  vec3 L1 = normalize(vec3(.5,.7,.62)), L2 = normalize(vec3(-.6,.2,-.8));
  float sh = id > 1.5 && id < 2.5 ? 1. : shadow(p + n*.012, L1);
  vec3 lin = max(dot(n, L1), 0.)*sh*vec3(.78,.85,1.)*1.9 + max(dot(n, L2), 0.)*vec3(1.,.48,.18)*3.6 + mix(vec3(.14,.115,.11), vec3(.09,.1,.13), .5 + .5*n.y)*a*1.1;
  for (int i = 0; i < 2; i++){ vec3 ld = vec3(i == 0 ? -2. : 2., 2.4, -2.9) - p; float l2 = dot(ld, ld); lin += AMB*max(dot(n, ld*inversesqrt(l2)), 0.)*5./(1. + l2)*a; }
  lin += SC*max(dot(n, vec3(0.,.1,-1.)), 0.)*.5*rim;
  vec3 col = kd*lin;
  col += sp*pow(max(dot(n, normalize(L1 - rd)), 0.), gs)*sh*vec3(.9);
  col += sp*pow(max(dot(n, normalize(L2 - rd)), 0.), gs)*vec3(1.,.55,.3)*.8;
  float fr = pow(1. - max(dot(n, -rd), 0.), 4.);
  if (rf > 0.) col += sky(reflect(rd, n))*rf*(.2 + .8*fr)*a;
  col += fr*rim*mix(vec3(1.,.5,.45), SC, .5)*.4*a;
  return col + em;
}
vec3 embers(vec2 uv){
  vec3 c = vec3(0.);
  for (int l = 0; l < 2; l++){
    float fl = float(l); vec2 g = uv*(9. + fl*7.) + vec2(sin(T*.3 + fl)*.4, T*(.35 + fl*.25));
    float h = h21(floor(g) + fl*17.);
    c += mix(vec3(.55,.55,.58), vec3(1.,.5,.15), step(.8, fract(h*13.)))*smoothstep(.06, 0., length(fract(g) - .5 - (vec2(h, fract(h*57.3)) - .5)*.7))*(.5 + .5*sin(T*3. + h*40.))*step(.55, h);
  }
  return c;
}
void main(){
  vec2 uv = (gl_FragCoord.xy*2. - R)/R.y;
  vec3 ro = vec3(M.x*.55 + sin(T*.21)*.06, 1.32 - M.y*.12 + sin(T*.17)*.02, 2.55);
  vec3 f = normalize(vec3(0.,1.24,0.) - ro), r = normalize(cross(f, vec3(0.,1.,0.))), u = cross(r, f);
  vec3 rd = normalize(uv.x*r + uv.y*u + 2.6*f);
  /* primary ray + one real reflection bounce off the wet deck (same loop = single map/shade call site) */
  vec3 col = vec3(0.), o = ro, d = rd; float w = 1., t = 0., id = -1., t0 = 0.; bool hit = false;
  for (int b = 0; b < 2; b++){
    t = b == 0 ? 0. : .03; id = -1.;
    for (int i = 0; i < 120; i++){
      if (b == 1 && i > 52) break;
      vec2 h = map(o + d*t);
      if (h.x < .0012*t + .0004){ id = h.y; break; }
      t += h.x*.88; if (t > 75.) break;
    }
    if (b == 0){ t0 = t; hit = id > .5; }
    if (id < .5){ col += w*sky(d); break; }
    vec3 p = o + d*t, n = nrm(p, .0012*(1. + t*.6));
    if (id > 2.5 && id < 11.) n = normalize(n + (vec3(vn(p*85.), vn(p*85. + 9.), vn(p*85. + 18.)) - .5)*(id < 3.5 || (id > 4.5 && id < 5.5) ? .3 : .09));
    col += w*mix(shade(p, n, d, id), skyGrad(max(d.y, 0.) + .03), max(1. - exp(-t*t*.0009), smoothstep(-1., -10., p.y)));
    if (b == 1 || id > 1.5 || n.y < .5) break;
    float pud = smoothstep(.3, .62, vn(vec3(p.xz*.7, 3.)));
    vec3 rn = normalize(n + vec3(vn(vec3(p.xz*9., T*.5)) - .5, 0., vn(vec3(p.zx*9. + 7., T*.5)) - .5)*mix(.07, .012, pud));
    w = (.04 + .96*pow(1. - max(dot(-d, rn), 0.), 4.))*mix(.3, 1., pud);
    o = p + n*.01; d = reflect(d, rn);
  }
  t = t0;
  for (int i = 0; i < 4; i++){
    float fi = float(i);
    vec3 v = vec3((fi < 1.5 ? -2. : 2.) + (mod(fi, 2.) < .5 ? -.35 : .35), 2.4, -2.9) - ro;
    float tl = dot(v, rd), d2 = dot(v, v) - tl*tl;
    col += AMB*(.0035/(d2 + .004) + .02/(d2 + .25))*(hit && t < tl ? .12 : 1.);
  }
  vec3 av = vec3(0.,1.35,-.7) - ro; float al = dot(av, rd);
  if (!(hit && t < al)) col += vec3(1.,.4,.1)*.1*exp(-(dot(av, av) - al*al)*1.6);
  float st = min(hit ? t : 30., 14.)/6., dens = 0., dz = h21(gl_FragCoord.xy);
  for (int i = 0; i < 6; i++){
    vec3 mp = ro + rd*st*(float(i) + dz);
    dens += vn(mp*vec3(.9,2.,.9) + vec3(T*.12,0.,T*.05))*exp(-max(mp.y, 0.)*2.2)*step(-3.2, mp.z)*st;
  }
  col += mix(vec3(.2,.19,.19), vec3(1.,.42,.12), .16)*dens*.13;
  if (FX > .5) col += embers(uv)*.8;
  col = (col*(2.51*col + .03))/(col*(2.43*col + .59) + .14);
  col = pow(clamp(col, 0., 1.), vec3(.4545));
  vec2 vq = gl_FragCoord.xy/R;
  col *= .55 + .45*pow(16.*vq.x*vq.y*(1. - vq.x)*(1. - vq.y), .22);
  gl_FragColor = vec4(col + (h21(gl_FragCoord.xy + T) - .5)*.02, 1.);
}`;

function startGLSL() {
  const c = document.createElement('canvas');
  let gl = null;
  try { gl = c.getContext('webgl', {antialias: false, alpha: false, powerPreference: 'high-performance'}) || c.getContext('experimental-webgl'); } catch (e) {}
  if (!gl) return false;
  const mkS = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; } return s; };
  const vs = mkS(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'), fs = mkS(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return false;
  const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(pr)); return false; }
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const UL = {}; for (const n of ['R', 'T', 'M', 'SC', 'OC', 'GC', 'HC', 'LEN', 'FX', 'SQ', 'SWP']) UL[n] = gl.getUniformLocation(pr, n);
  cv.remove(); stage.prepend(c); c.className = 'gl';
  /* ---- CSS + JS post-processing layer: bloom, lens flares, bokeh dust, film grain, procedural card art ---- */
  css.textContent += `
#stage canvas.gl{filter:contrast(1.12) saturate(.86) brightness(.97)}
#bloom{mix-blend-mode:screen;opacity:.4;filter:contrast(2.3) brightness(.9) blur(7px);pointer-events:none}
.fl{position:absolute;left:0;top:0;width:520px;height:160px;margin:-80px 0 0 -260px;pointer-events:none;mix-blend-mode:screen;background:radial-gradient(ellipse 50% 3% at center,rgba(255,196,120,.85),transparent 70%),radial-gradient(circle at center,rgba(255,170,80,.35),transparent 28%)}
#dust{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.bk{position:absolute;border-radius:50%;mix-blend-mode:screen;animation:bk linear infinite}
@keyframes bk{0%{transform:translate(0,30px);opacity:0}15%{opacity:1}85%{opacity:1}100%{transform:translate(var(--dx),-140px);opacity:0}}
#grain{position:absolute;inset:-64px;pointer-events:none;opacity:.055;mix-blend-mode:overlay;animation:gn .4s steps(4) infinite}
@keyframes gn{25%{transform:translate(-22px,14px)}50%{transform:translate(18px,-26px)}75%{transform:translate(-9px,-12px)}}
.pn{box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 -10px 18px rgba(0,0,0,.35)}
.cd .art{background-size:cover!important;background-position:center!important}
#go{overflow:hidden}#go::after{content:'';position:absolute;top:0;bottom:0;width:60px;left:-80px;background:linear-gradient(100deg,transparent,rgba(255,255,255,.65),transparent);animation:shn 3.2s ease-in-out infinite}
@keyframes shn{0%,55%{left:-80px}100%{left:260px}}`;
  const bl = document.createElement('canvas'); bl.id = 'bloom'; bl.width = 320; bl.height = 148; const bx = bl.getContext('2d');
  const flares = [0, 1].map(() => { const f = document.createElement('div'); f.className = 'fl'; return f; });
  const dust = document.createElement('div'); dust.id = 'dust';
  for (let i = 0; i < 16; i++) {
    const b = document.createElement('i'), s = 6 + Math.random() * 34; b.className = 'bk';
    b.style.cssText = `left:${Math.random() * 100}%;top:${20 + Math.random() * 80}%;width:${s}px;height:${s}px;filter:blur(${2 + s / 7}px);background:${i % 3 ? 'rgba(200,205,215,.16)' : 'rgba(255,140,50,.2)'};animation-duration:${9 + Math.random() * 14}s;animation-delay:${-Math.random() * 20}s;--dx:${(Math.random() * 160 - 80) | 0}px`;
    dust.append(b);
  }
  const gc = document.createElement('canvas'); gc.width = gc.height = 128; const gx = gc.getContext('2d'), gd = gx.createImageData(128, 128);
  for (let i = 0; i < gd.data.length; i += 4) { gd.data[i] = gd.data[i + 1] = gd.data[i + 2] = Math.random() * 255; gd.data[i + 3] = 255; }
  gx.putImageData(gd, 0, 0);
  const grain = document.createElement('div'); grain.id = 'grain'; grain.style.backgroundImage = `url(${gc.toDataURL()})`;
  c.after(bl, ...flares, dust, grain);
  ui.querySelectorAll('.cd').forEach((el, i) => {
    const a = document.createElement('canvas'); a.width = 214; a.height = 60;
    const x = a.getContext('2d'), col = getComputedStyle(el.querySelector('.ic')).color;
    const g1 = x.createLinearGradient(0, 0, 214, 60); g1.addColorStop(0, '#070b18'); g1.addColorStop(1, '#1a1030'); x.fillStyle = g1; x.fillRect(0, 0, 214, 60);
    const g2 = x.createRadialGradient(150, 46, 2, 150, 46, 120); g2.addColorStop(0, col); g2.addColorStop(1, 'transparent'); x.globalAlpha = .55; x.fillStyle = g2; x.fillRect(0, 0, 214, 60); x.globalAlpha = 1;
    let s = i * 97 + 13; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let l = 0; l < 2; l++) {
      x.fillStyle = l ? 'rgba(5,6,14,.92)' : 'rgba(20,16,44,.8)'; x.beginPath(); x.moveTo(0, 60); let px = 0;
      while (px < 214) { const h = 60 - (10 + r() * (l ? 22 : 38)); x.lineTo(px, h); px += 6 + r() * 16; x.lineTo(px, h); }
      x.lineTo(214, 60); x.fill();
    }
    x.fillStyle = col; for (let k = 0; k < 26; k++) { x.globalAlpha = .25 + r() * .6; x.fillRect(r() * 214, 30 + r() * 28, 1.5, 1.5); }
    el.querySelector('.art').style.background = `linear-gradient(90deg,rgba(6,10,22,.75),transparent 70%),url(${a.toDataURL()})`;
  });
  let pf = 0;
  function post(t, mx, my) {
    if (pf++ % 2 === 0) { try { bx.drawImage(c, 0, 0, 320, 148); } catch (e) {} }
    dust.style.display = S.fx ? '' : 'none';
    const ro = [mx * .55 + Math.sin(t * .21) * .06, 1.32 - my * .12 + Math.sin(t * .17) * .02, 2.55];
    const fl = Math.hypot(ro[0], 1.24 - ro[1], ro[2]), F = [-ro[0] / fl, (1.24 - ro[1]) / fl, -ro[2] / fl];
    const rl = Math.hypot(F[2], F[0]), Rv = [-F[2] / rl, 0, F[0] / rl], Uv = [-Rv[2] * F[1], Rv[2] * F[0] - Rv[0] * F[2], Rv[0] * F[1]];
    flares.forEach((f, i) => {
      const v = [(i ? 2 : -2) - ro[0], 2.4 - ro[1], -2.9 - ro[2]], z = v[0] * F[0] + v[1] * F[1] + v[2] * F[2];
      const x = (v[0] * Rv[0] + v[2] * Rv[2]) / z * 2.6, y = (v[0] * Uv[0] + v[1] * Uv[1] + v[2] * Uv[2]) / z * 2.6;
      f.style.transform = `translate(${W / 2 + x * H / 2}px,${H / 2 - y * H / 2}px) scale(${1 + Math.sin(t * 7 + i * 2) * .03})`;
    });
  }
  css.textContent += '.mt{position:absolute;left:0;top:0;font:700 13px Rajdhani,sans-serif;letter-spacing:1px;color:#eaf6ff;text-shadow:0 1px 4px #000;pointer-events:none;white-space:nowrap;display:none}';
  const MP = [[-1.2, 2.08, -.9], [1.2, 2.08, -.9], [-2.05, 2.08, -1.7]];
  const lab = MP.map(() => { const d = document.createElement('div'); d.className = 'mt'; ui.prepend(d); return d; });
  /* dynamic resolution: render scale adapts to the measured frame time */
  let rs = /Mobi|Android/i.test(navigator.userAgent) ? .6 : 1, mx = 0, my = 0, tx = 0, ty = 0, acc = 0, cnt = 0, last = 0, lock = 0;
  const size = () => {
    const s = Math.min(innerWidth / W, innerHeight / H); stage.style.transform = `translate(-50%,-50%) scale(${s})`;
    const k = s * Math.min(2, devicePixelRatio || 1) * rs;
    c.width = Math.max(320, Math.round(W * k)); c.height = Math.max(148, Math.round(H * k)); gl.viewport(0, 0, c.width, c.height);
  };
  addEventListener('resize', size); size();
  addEventListener('pointermove', e => { tx = (e.clientX / innerWidth - .5) * 2; ty = (e.clientY / innerHeight - .5) * 2; });
  const lin = h => [1, 3, 5].map(i => Math.pow(parseInt(h.substr(i, 2), 16) / 255, 2.2));
  function frame(ms) {
    if (!isActive) { requestAnimationFrame(frame); return; }
    const t = ms / 1000, dt = t - last; last = t;
    if (dt > 0 && dt < .5) { acc += dt; if (++cnt >= 40) { const avg = acc / cnt; acc = cnt = 0;
      if (avg > .032 && rs > .38) { rs *= .88; lock = 15; size(); } else if (avg < .018 && rs < 1 && --lock < 0) { rs = Math.min(1, rs * 1.15); size(); } } }
    mx += ((S.parallax ? tx : 0) - mx) * .05; my += ((S.parallax ? ty : 0) - my) * .05;
    const sc = lin(S.scarf), gun = GUNS.find(w => w.id === S.equip) || GUNS[0];
    const oc = lin((OUTFITS.find(o => o.id === S.outfit) || OUTFITS[0]).c), gc = lin((GUNSKINS.find(s => s.id === S.skin) || GUNSKINS[0]).c);
    const hc0 = lin((CHARS.find(c => c.id === S.chara) || CHARS[0]).c), hc = hc0.map((v, i) => v * .45 + [.05, .055, .04][i] * .55);
    swp += (swpT - swp) * .12;
    gl.uniform2f(UL.R, c.width, c.height); gl.uniform1f(UL.T, t); gl.uniform2f(UL.M, mx, my); gl.uniform3f(UL.SC, sc[0], sc[1], sc[2]);
    gl.uniform3f(UL.OC, oc[0], oc[1], oc[2]); gl.uniform3f(UL.GC, gc[0], gc[1], gc[2]); gl.uniform3f(UL.HC, hc[0], hc[1], hc[2]); gl.uniform1f(UL.SWP, swp);
    gl.uniform1f(UL.LEN, .26 + gun.bl / 196 * .42); gl.uniform1f(UL.FX, S.fx ? 1 : 0); gl.uniform1f(UL.SQ, Math.min(3, S.squad.length));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    post(t, mx, my);
    /* project teammate name tags with the same camera as the shader */
    const ro = [mx * .55 + Math.sin(t * .21) * .06, 1.32 - my * .12 + Math.sin(t * .17) * .02, 2.55];
    const fl = Math.hypot(ro[0], 1.24 - ro[1], ro[2]), F = [-ro[0] / fl, (1.24 - ro[1]) / fl, -ro[2] / fl];
    const rl = Math.hypot(F[2], F[0]), Rv = [-F[2] / rl, 0, F[0] / rl], Uv = [-Rv[2] * F[1], Rv[2] * F[0] - Rv[0] * F[2], Rv[0] * F[1]];
    lab.forEach((d, i) => {
      const nm = S.squad[i]; if (!nm) { d.style.display = 'none'; return; }
      const v = [MP[i][0] - ro[0], MP[i][1] - ro[1], MP[i][2] - ro[2]], z = v[0] * F[0] + v[1] * F[1] + v[2] * F[2];
      const x = (v[0] * Rv[0] + v[2] * Rv[2]) / z * 2.6, y = (v[0] * Uv[0] + v[1] * Uv[1] + v[2] * Uv[2]) / z * 2.6;
      d.style.display = 'block'; d.textContent = nm; d.style.transform = `translate(${W / 2 + x * H / 2}px,${H / 2 - y * H / 2}px) translate(-50%,-100%)`;
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return true;
}

/* ================= REAL 3D ENGINE: Three.js meshes + PBR lights + shadows + bloom ================= */
async function startThree() {
  let THREE;
  try { THREE = await import('three'); } catch (e) { return false; }
  const opt = async p => { try { return await import(p); } catch (e) { return null; } };
  const mods = await Promise.all([opt('three/addons/postprocessing/EffectComposer.js'), opt('three/addons/postprocessing/RenderPass.js'), opt('three/addons/postprocessing/UnrealBloomPass.js'), opt('three/addons/postprocessing/OutputPass.js'), opt('three/addons/geometries/RoundedBoxGeometry.js')]);
  const RB = mods[4] && mods[4].RoundedBoxGeometry;
  const canvas3 = document.createElement('canvas');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({canvas: canvas3, antialias: true, powerPreference: 'high-performance'}); } catch (e) { return false; }
  const cleanups = [];
  try { build(); return true; } catch (e) {
    console.warn('3D engine failed, using fallback', e);
    cleanups.forEach(f => { try { f(); } catch (e2) {} });
    try { renderer.dispose(); } catch (e3) {}
    return false;
  }

  function build() {
    const V3 = THREE.Vector3, rng = s => () => ((s = s * 16807 % 2147483647) / 2147483647);
    const cvs = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const tex = (c, rep, srgb = true) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
    const std = (color, rough = .8, metal = 0, ex = {}) => new THREE.MeshStandardMaterial(Object.assign({color, roughness: rough, metalness: metal, envMapIntensity: .6}, ex));
    const rbx = (w, h, d, r = .01) => RB ? new RB(w, h, d, 2, Math.max(.0005, Math.min(r, w / 2 - .0005, h / 2 - .0005, d / 2 - .0005))) : new THREE.BoxGeometry(w, h, d);
    const noiseT = tex(cvs(64, 64, (x, w, h) => { const r = rng(5); for (let i = 0; i < w * h; i++) { const v = 90 + (r() * 120 | 0); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i % w, (i / w) | 0, 1, 1); } }), [6, 6], false);

    /* ---- mount: swap the old canvases for the 3D canvas ---- */
    css.textContent += `
.gl3{position:absolute;inset:0;width:100%;height:100%}
#ld3{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font:700 13px Rajdhani,sans-serif;letter-spacing:5px;color:#ff8a1f;pointer-events:none}
.mt{position:absolute;left:0;top:0;font:700 13px Rajdhani,sans-serif;letter-spacing:1px;color:#eaf6ff;text-shadow:0 1px 4px #000;pointer-events:none;white-space:nowrap;display:none}
.pvc{pointer-events:none;z-index:1}.gunview.has3d svg{visibility:hidden}.hv{position:relative;height:300px;margin:6px 0;overflow:hidden}.hv.has3d .fig{display:none}
/* ---- 3D HUD: panels sit on angled planes in real perspective ---- */
#nr-ui{perspective:1500px}
#pc{transform:rotateY(12deg) rotateX(calc(var(--my,0)*-2deg));transform-origin:left center}
#L{transform:rotateY(calc(15deg + var(--mx,0)*2.5deg));transform-origin:left center;transform-style:preserve-3d}
#R{transform:rotateY(calc(-15deg + var(--mx,0)*2.5deg));transform-origin:right center;transform-style:preserve-3d}
#top{transform:rotateY(-10deg);transform-origin:right top;transform-style:preserve-3d}
#shop{transform:rotateY(14deg);transform-origin:left bottom}
#nav{transform:translateX(-50%) rotateX(22deg);transform-origin:50% 100%;transform-style:preserve-3d}
#chat{transform:translateX(-50%) rotateX(14deg);transform-origin:50% 100%}
#go{transform:rotateY(-12deg);transform-origin:right bottom}#go:active{transform:rotateY(-12deg) scale(.96)}
.fx>.pn:hover{transform:translateZ(18px)}.fx>.pn:active{transform:translateZ(4px) scale(.97)}
#modal{perspective:1700px}
.mb{animation:pgIn .16s cubic-bezier(.2,.85,.25,1)!important;transform-origin:50% 0}
@keyframes pgIn{from{opacity:0;transform:rotateX(-12deg) translateY(36px) scale(.97)}}
.cod-card,.opcard,.pTier,.slot,.pod,.mailrow,.dy,.swb,.cod-stat,.drop{transition:transform .18s ease-out;will-change:transform}
.cod-title{text-shadow:1px 1px 0 #000,2px 2px 0 #000,3px 3px 0 #000,4px 4px 10px rgba(0,0,0,.65)}`;
    cv.remove(); stage.prepend(canvas3); canvas3.className = 'gl3';
    rainEl.remove(); snowEl.remove();
    const ld = document.createElement('div'); ld.id = 'ld3'; ld.textContent = 'INITIALIZING 3D ENGINE…'; stage.insertBefore(ld, ui);
    const labels = [0, 1, 2].map(() => { const d = document.createElement('div'); d.className = 'mt'; ui.prepend(d); return d; });
    cleanups.push(() => { canvas3.remove(); stage.prepend(cv); stage.insertBefore(rainEl, vg); ui.appendChild(snowEl); ld.remove(); labels.forEach(l => l.remove()); pvCanvas.remove(); mountPV = () => {}; });

    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
    const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x1d1613, .036);
    const camera = new THREE.PerspectiveCamera(34, W / H, .1, 220);

    /* ---- sky dome (GLSL) + image-based lighting ---- */
    const skyMat = () => new THREE.ShaderMaterial({side: THREE.BackSide, depthWrite: false, uniforms: {t: {value: 0}},
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 vP; uniform float t;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h(i), h(i + vec2(1.,0.)), f.x), mix(h(i + vec2(0.,1.)), h(i + vec2(1.,1.)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a*n(p); p *= 2.05; a *= .5; } return s; }
void main(){
  vec3 d = normalize(vP); float y = d.y;
  vec3 c = mix(vec3(.72,.28,.08), vec3(.2,.13,.11), smoothstep(-.02,.12,y));
  c = mix(c, vec3(.07,.075,.085), smoothstep(.08,.45,y));
  c = mix(c, vec3(.015,.017,.022), smoothstep(.4,1.,y));
  float sd = max(dot(d, normalize(vec3(-.55,.06,-.83))), 0.);
  c += vec3(1.,.42,.1)*(pow(sd,6.)*.5 + pow(sd,60.)*.7);
  vec2 cp = d.xz/(abs(y) + .25)*1.6; float cl = fbm(cp + vec2(t*.01,0.));
  c = mix(c, c*.3 + vec3(.12,.1,.1)*cl*1.4, smoothstep(0.,.25,y)*.85);
  c = mix(c, vec3(.1,.06,.04), smoothstep(0.,-.1,y));
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`});
    const makeEnv = r => {
      const pm = new THREE.PMREMGenerator(r), es = new THREE.Scene();
      es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat()));
      const blob = (x, y, z, rad, cr, cg, cb) => { const m = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 8), new THREE.MeshBasicMaterial()); m.material.color.setRGB(cr, cg, cb); m.position.set(x, y, z); es.add(m); };
      blob(-12, 2, -25, 3, 6, 2.2, .5); blob(14, 3, -18, 3, 5, 1.6, .3); blob(0, 40, 10, 6, 1.2, 1.5, 2.2);
      const rt = pm.fromScene(es, .02); pm.dispose(); return rt.texture;
    };
    const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat()); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
    scene.environment = makeEnv(renderer);

    /* ---- lights ---- */
    scene.add(new THREE.HemisphereLight(0x46506a, 0x1c130d, .75));
    const key = new THREE.DirectionalLight(0xbccaff, 1.7); key.position.set(-3.5, 5, 4.5); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); key.shadow.camera.left = -4.5; key.shadow.camera.right = 4.5; key.shadow.camera.top = 4.5; key.shadow.camera.bottom = -4.5; key.shadow.camera.near = .5; key.shadow.camera.far = 22; key.shadow.bias = -.0004; key.shadow.normalBias = .03;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xff7a2a, 3.2); rim.position.set(3.5, 2.6, -4.5); scene.add(rim);
    const spot = new THREE.SpotLight(0xfff0d8, 700, 0, .38, .7, 2); spot.position.set(-6.5, 6.5, -5.5); spot.target.position.set(0, 1.2, 0); scene.add(spot, spot.target);

    /* ---- ground + deck pad ---- */
    const pr = rng(7), puddles = []; for (let i = 0; i < 16; i++) puddles.push([pr() * 512, pr() * 512, 20 + pr() * 60, 10 + pr() * 34, pr() * 3]);
    const gc = rng(11);
    const gCol = cvs(512, 512, (x, w, h) => { x.fillStyle = '#18181b'; x.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const g = 20 + (gc() * 34 | 0); x.fillStyle = `rgb(${g},${g},${g + 2})`; x.fillRect(gc() * w, gc() * h, 1 + gc() * 2, 1 + gc() * 2); }
      x.strokeStyle = '#060607'; x.lineWidth = 1.2; for (let i = 0; i < 14; i++) { let cx = gc() * w, cy = gc() * h; x.beginPath(); x.moveTo(cx, cy); for (let k = 0; k < 8; k++) { cx += (gc() - .5) * 60; cy += (gc() - .5) * 60; x.lineTo(cx, cy); } x.stroke(); }
      puddles.forEach(p => { x.fillStyle = 'rgba(6,8,12,.92)'; x.beginPath(); x.ellipse(p[0], p[1], p[2], p[3], p[4], 0, 6.3); x.fill(); }); });
    const gRough = cvs(512, 512, (x, w, h) => { x.fillStyle = '#d4d4d4'; x.fillRect(0, 0, w, h); puddles.forEach(p => { x.fillStyle = '#1c1c1c'; x.beginPath(); x.ellipse(p[0], p[1], p[2], p[3], p[4], 0, 6.3); x.fill(); }); });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), std(0xffffff, 1, 0, {map: tex(gCol, [28, 28]), roughnessMap: tex(gRough, [28, 28], false), bumpMap: noiseT, bumpScale: .5, envMapIntensity: .9}));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, .05, 56), std(0x25272b, .5, .65, {bumpMap: noiseT, bumpScale: .4, envMapIntensity: .8})); pad.position.y = .025; pad.receiveShadow = true; pad.castShadow = true; scene.add(pad);
    const ringMat = new THREE.MeshBasicMaterial(); ringMat.color.setRGB(3, 1.1, .15);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.66, .014, 8, 96), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = .054; scene.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.35, .008, 8, 96, Math.PI * 1.2), ringMat); ring2.rotation.x = Math.PI / 2; ring2.position.y = .054; scene.add(ring2);

    /* ---- ruined city ---- */
    const bTex = (seed, bw, bh) => {
      const r = rng(seed), win = []; for (let i = 0; i < 90; i++) win.push(r());
      const col = cvs(256, 512, (x, w, h) => { x.fillStyle = '#4b4a47'; x.fillRect(0, 0, w, h); for (let i = 0; i < 2500; i++) { const g = 55 + (r() * 40 | 0); x.fillStyle = `rgb(${g},${g - 2},${g - 5})`; x.fillRect(r() * w, r() * h, 2, 2); }
        for (let c = 0; c < 5; c++) for (let rw = 0; rw < 14; rw++) { x.fillStyle = win[(rw * 5 + c) % 90] < .14 ? '#2c2520' : '#0b0c0e'; x.fillRect(12 + c * 48, 14 + rw * 35, 28, 22); } });
      const em = cvs(256, 512, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); for (let c = 0; c < 5; c++) for (let rw = 0; rw < 14; rw++) if (win[(rw * 5 + c) % 90] > .93) { x.fillStyle = '#ff9a3c'; x.fillRect(12 + c * 48, 14 + rw * 35, 28, 22); } });
      const rep = [Math.max(1, Math.round(bw / 6)), Math.max(1, Math.round(bh / 14))];
      return new THREE.MeshStandardMaterial({map: tex(col, rep), emissiveMap: tex(em, rep), emissive: 0xffa050, emissiveIntensity: 1.5, roughness: .95, metalness: 0});
    };
    const br = rng(23);
    [[-9, -12, 5, 14, 5], [-15, -14, 6, 20, 6], [-22, -16, 7, 11, 7], [-6.5, -20, 5, 26, 5], [9.5, -13, 5, 16, 5], [16, -15, 6, 12, 6], [23, -18, 8, 22, 7], [5.5, -22, 4, 28, 4], [-28, -26, 9, 24, 8], [28, -28, 10, 30, 9], [0, -42, 14, 30, 10], [-12, -34, 8, 34, 8], [14, -36, 8, 26, 8]].forEach((b, i) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b[2], b[3], b[4]), bTex(30 + i, b[2], b[3])); m.position.set(b[0], b[3] / 2, b[1]); scene.add(m);
      const top = new THREE.Mesh(new THREE.BoxGeometry(b[2] * .6, 1.6, b[4] * .5), std(0x232220, 1)); top.position.set(b[0] + (br() - .5) * 1.5, b[3] + .6, b[1]); top.rotation.set((br() - .5) * .4, br() * 3, (br() - .5) * .35); scene.add(top);
    });

    /* ---- props ---- */
    const box = (w, h, d, x, y, z, m, cast = true) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; scene.add(o); return o; };
    const contT = col => tex(cvs(256, 128, (x, w, h) => { x.fillStyle = col; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 8) { x.fillStyle = 'rgba(0,0,0,.24)'; x.fillRect(i, 0, 3, h); } const r = rng(41); for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(90,45,20,${.1 + r() * .22})`; x.fillRect(r() * w, r() * h, 6 + r() * 20, 4 + r() * 12); } x.fillStyle = 'rgba(235,235,235,.75)'; x.font = '700 15px Rajdhani,sans-serif'; x.fillText('NR-4412 · 20FT', 12, 24); }), null);
    [[-5.4, 1.3, -3.3, .35, '#7a3b22'], [-5.2, 3.9, -3.0, .5, '#3c4a3a'], [6.2, 1.3, -4.8, -.4, '#33475a']].forEach(c => { const o = box(6, 2.6, 2.4, c[0], c[1], c[2], std(0xffffff, .7, .4, {map: contT(c[4]), envMapIntensity: .6})); o.rotation.y = c[3]; });
    const sbr = rng(53), sb = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), std(0xffffff, 1, 0, {bumpMap: noiseT, bumpScale: 1}), 120), sbo = new THREE.Object3D(); let sbn = 0;
    const sandWall = (cx, cz, yaw, len, rows) => { for (let r = 0; r < rows; r++) for (let i = 0; i < len; i++) { const lx = i * .46 + (r % 2) * .2 - len * .23; sbo.position.set(cx + Math.cos(yaw) * lx, .11 + r * .2, cz - Math.sin(yaw) * lx); sbo.rotation.set(0, yaw + (sbr() - .5) * .15, 0); sbo.scale.set(.27, .1, .17); sbo.updateMatrix(); sb.setMatrixAt(sbn, sbo.matrix); sb.setColorAt(sbn, new THREE.Color().setHSL(.11, .3, .3 + sbr() * .12)); sbn++; } };
    sandWall(-3.6, -3.6, .3, 7, 3); sandWall(3.8, -3.2, -.3, 6, 3); sandWall(-2.4, 1.6, 1.0, 4, 2);
    sb.count = sbn; sb.castShadow = true; sb.receiveShadow = true; sb.frustumCulled = false; scene.add(sb);
    const jsh = new THREE.Shape(); jsh.moveTo(-.3, 0); jsh.lineTo(.3, 0); jsh.lineTo(.22, .4); jsh.lineTo(.1, .8); jsh.lineTo(-.1, .8); jsh.lineTo(-.22, .4); jsh.closePath();
    const jg = new THREE.ExtrudeGeometry(jsh, {depth: 2, bevelEnabled: false}); jg.translate(0, 0, -1);
    const jm = std(0x6e6c68, .95, 0, {bumpMap: noiseT, bumpScale: 1});
    [[-4.6, -2.4, 1.3], [4.9, -2.0, 1.7], [-7, -3.5, 1.0], [7.2, -3.8, 1.4]].forEach(j => { const o = new THREE.Mesh(jg, jm); o.position.set(j[0], 0, j[1]); o.rotation.y = j[2]; o.castShadow = true; o.receiveShadow = true; scene.add(o); });
    const drumM = std(0x5a3a22, .65, .5, {bumpMap: noiseT, bumpScale: .8}), drumG = std(0x3d4a35, .65, .5, {bumpMap: noiseT, bumpScale: .8});
    const drum = (x, z, m) => { const d = new THREE.Mesh(new THREE.CylinderGeometry(.28, .28, .85, 20), m); d.position.set(x, .425, z); d.castShadow = true; d.receiveShadow = true; scene.add(d); [.2, .65].forEach(y => { const t = new THREE.Mesh(new THREE.TorusGeometry(.285, .012, 6, 24), m); t.rotation.x = Math.PI / 2; t.position.set(x, y, z); scene.add(t); }); return d; };
    drum(-3.0, -1.2, drumM); drum(3.5, -1.7, drumG); drum(-2.5, -1.7, drumG); drum(-3.4, -1.6, drumM); drum(4.2, -1.3, drumM);
    const rr = rng(67), rubM = std(0x4a4742, 1); for (let i = 0; i < 36; i++) { const a = rr() * 6.28, d = 2.4 + rr() * 6, o = new THREE.Mesh(new THREE.IcosahedronGeometry(.08 + rr() * .22, 0), rubM); o.position.set(Math.cos(a) * d, .06, Math.sin(a) * d - 1); o.rotation.set(rr() * 3, rr() * 3, rr() * 3); o.scale.y = .6; o.castShadow = true; o.receiveShadow = true; scene.add(o); }
    const cas = new THREE.InstancedMesh(new THREE.CylinderGeometry(.0045, .0045, .02, 6), std(0xb08a3a, .35, .9), 26), cr = rng(71);
    for (let i = 0; i < 26; i++) { sbo.position.set((cr() - .3) * 1.1, .056, .35 + cr() * .9); sbo.rotation.set(cr() * 3, cr() * 6, 1.57); sbo.scale.set(1, 1, 1); sbo.updateMatrix(); cas.setMatrixAt(i, sbo.matrix); } scene.add(cas);
    const truck = new THREE.Group(), tm = std(0x4a5236, .85, .1, {bumpMap: noiseT, bumpScale: .8}), tb = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; truck.add(o); };
    tb(5.4, .5, 2.2, 0, .95, 0, std(0x23241f, .8)); tb(3.2, 1.5, 2.3, -1, 1.95, 0, tm); tb(1.5, 1.55, 2.2, 1.9, 1.9, 0, tm); tb(.1, .6, 1.8, 2.66, 2.2, 0, std(0x0c1014, .15, .8));
    [-1.8, -.6, 1.9].forEach(x => [-1.1, 1.1].forEach(z => { const w = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .4, 18), std(0x101010, .9)); w.rotation.x = Math.PI / 2; w.position.set(x, .55, z); w.castShadow = true; truck.add(w); }));
    truck.position.set(10, 0, -9); truck.rotation.y = -.55; scene.add(truck);

    /* ---- fire barrels, flood towers, search beams ---- */
    const fireT = tex(cvs(64, 64, x => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(255,240,180,1)'); g.addColorStop(.3, 'rgba(255,140,40,.8)'); g.addColorStop(1, 'rgba(255,60,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }), null);
    const fires = [];
    const fire = (x, y, z, light) => { const grp = new THREE.Group(); grp.position.set(x, y, z); const sp = [];
      for (let i = 0; i < 5; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: fireT, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false})); s.userData = {p: i * 1.37, v: .8 + Math.random() * .6}; grp.add(s); sp.push(s); }
      let L = null; if (light) { L = new THREE.PointLight(0xff7a2a, 30, 14, 2); L.position.y = .5; grp.add(L); }
      scene.add(grp); fires.push({sp, L}); };
    fire(-3.0, .85, -1.2, true); fire(3.5, .85, -1.7, true); fire(-6.5, 26.5, -20, false); fire(-15, 20.5, -14, false);
    const lampMat = new THREE.MeshBasicMaterial(); lampMat.color.setRGB(7, 6, 4);
    const beamA = tex(cvs(4, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#fff'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, w, h); }), null, false);
    const beamMat = new THREE.MeshBasicMaterial({color: 0xffe4b8, alphaMap: beamA, transparent: true, opacity: .1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false});
    const tower = (x, z, ry) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .09, 7, 8), std(0x1a1b1d, .6, .7)); pole.position.y = 3.5; pole.castShadow = true; g.add(pole);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.5, .7, .12), std(0x151618, .6, .6)); panel.position.set(0, 7.1, 0); g.add(panel);
      for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(.2, .2, .05), lampMat); l.position.set(-.5 + (i % 3) * .5, 7.1 + (i < 3 ? .17 : -.17), .08); g.add(l); }
      const bm = new THREE.Mesh(new THREE.ConeGeometry(2.4, 8, 20, 1, true), beamMat); bm.geometry.translate(0, -4, 0); bm.position.set(0, 7.1, .1); bm.rotation.x = -.5; g.add(bm); scene.add(g); };
    tower(-7, -6, .5); tower(7.5, -7, -.5);
    const beams = [[-12, -20, 1], [14, -24, -1]].map(b => { const g = new THREE.Group(); g.position.set(b[0], 0, b[1]); const m = new THREE.Mesh(new THREE.ConeGeometry(2.6, 46, 24, 1, true), beamMat.clone()); m.material.opacity = .07; m.geometry.translate(0, -23, 0); m.rotation.z = Math.PI; g.add(m); g.userData.d = b[2]; scene.add(g); return g; });

    /* ---- weather: GPU rain, drifting ash + embers, smoke ---- */
    const RN = 2600, rrg = rng(91), rpos = new Float32Array(RN * 6), re = new Float32Array(RN * 2), rsp = new Float32Array(RN * 2);
    for (let i = 0; i < RN; i++) { const x = -16 + rrg() * 32, y = rrg() * 14, z = -16 + rrg() * 26, s = 14 + rrg() * 6; for (let k = 0; k < 2; k++) { rpos.set([x, y, z], (i * 2 + k) * 3); re[i * 2 + k] = k; rsp[i * 2 + k] = s; } }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rpos, 3)); rg.setAttribute('e', new THREE.BufferAttribute(re, 1)); rg.setAttribute('sp', new THREE.BufferAttribute(rsp, 1));
    const rainMat = new THREE.ShaderMaterial({transparent: true, depthWrite: false, uniforms: {t: {value: 0}},
      vertexShader: 'attribute float e; attribute float sp; uniform float t; varying float vA; void main(){ vec3 p = position; p.y = mod(p.y - t*sp, 14.); p.x += (14. - p.y)*.06; vec3 q = p; q.y += e*.55; q.x += e*.04; vec4 mv = viewMatrix*vec4(q,1.); vA = .4*exp(-length(mv.xyz)*.05); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(.75,.82,.95,vA); }'});
    const rain = new THREE.LineSegments(rg, rainMat); rain.frustumCulled = false; scene.add(rain);
    const EN = 170, er = rng(97), ep = new Float32Array(EN * 3), eph = new Float32Array(EN), esp = new Float32Array(EN), eco = new Float32Array(EN * 3);
    for (let i = 0; i < EN; i++) { ep.set([-9 + er() * 18, er() * 9, -10 + er() * 14], i * 3); eph[i] = er() * 6.3; esp[i] = .25 + er() * .5; const em = er() < .35; eco.set(em ? [1.7, .6, .14] : [.32, .32, .34], i * 3); }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3)); eg.setAttribute('ph', new THREE.BufferAttribute(eph, 1)); eg.setAttribute('sp', new THREE.BufferAttribute(esp, 1)); eg.setAttribute('col', new THREE.BufferAttribute(eco, 3));
    const emMat = new THREE.ShaderMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: {t: {value: 0}},
      vertexShader: 'attribute float ph; attribute float sp; attribute vec3 col; uniform float t; varying vec3 vC; void main(){ vec3 p = position; p.y = mod(p.y + t*sp, 9.); p.x += sin(t*.6 + ph)*.4; p.z += cos(t*.5 + ph)*.3; vC = col; vec4 mv = viewMatrix*vec4(p,1.); gl_PointSize = 70./-mv.z; gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(vC, smoothstep(.5,0.,d)*.8); }'});
    const embers = new THREE.Points(eg, emMat); embers.frustumCulled = false; scene.add(embers);
    const smokeT = tex(cvs(128, 128, x => { for (let i = 0; i < 14; i++) { const cx = 30 + Math.random() * 68, cy = 30 + Math.random() * 68, r = 20 + Math.random() * 30, g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } }), null);
    const smokes = []; for (let i = 0; i < 11; i++) { const low = i > 6; const s = new THREE.Sprite(new THREE.SpriteMaterial({map: smokeT, color: low ? 0x4a4038 : 0x2f2a27, opacity: low ? .16 : .3, transparent: true, depthWrite: false})); const sc = low ? 11 : 6 + Math.random() * 5; s.scale.set(sc, sc * (low ? .45 : 1), 1); s.position.set(-8 + Math.random() * 16, low ? .5 : 1.2 + Math.random() * 4, -3 - Math.random() * 11); s.userData = {b: s.position.x, p: Math.random() * 6, v: .06 + Math.random() * .07}; scene.add(s); smokes.push(s); }

    /* ---- GUN BUILDER (procedural PBR weapon meshes, tied to Armory / Gunsmith levels) ---- */
    function buildGun(w, lv, fin) {
      const g = new THREE.Group();
      const mm = std(0x17191c, .38, .85, {envMapIntensity: .9}), mf = std(fin, .5, .3, {envMapIntensity: .8}), mr = std(0x0d0d0e, .85, .05);
      const mg = std(0xd99a3a, .1, .9, {envMapIntensity: 1.5, emissive: 0x331a00}), red = std(0xaa2218, .6, 0);
      const bx = (a, b, c, x, y, z, m, rx = 0, r = .006) => { const o = new THREE.Mesh(rbx(a, b, c, r), m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; g.add(o); return o; };
      const cz = (r, l, x, y, z, m, n = 14) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, n), m); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
      const cy = (r, l, x, y, z, m, n = 12) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, n), m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
      const C = {Assault: {rl: .30, hg: .26, bl: .10, st: .20, mag: 'curve', sc: 'dot'}, Marksman: {rl: .34, hg: .28, bl: .34, st: .24, mag: 'box', sc: 'long', bip: 1}, SMG: {rl: .24, hg: .15, bl: .03, st: .12, mag: 'long', sc: 'dot'}, Heavy: {rl: .34, hg: .30, bl: .22, st: .22, mag: 'drum', sc: 'dot', bip: 1, hdl: 1}, Shotgun: {rl: .28, hg: 0, bl: .46, st: .22, mag: 'none', sc: 'none', pump: 1}}[w.t] || {rl: .3, hg: .26, bl: .1, st: .2, mag: 'curve', sc: 'dot'};
      const rl = C.rl, hg = C.hg, bl = C.bl + (lv >= 3 ? .08 : 0), zE = rl / 2 + hg + bl;
      bx(.042, .075, rl, 0, -.012, 0, mm); bx(.048, .056, rl * 1.02, 0, .036, 0, mm); bx(.03, .012, .03, 0, .07, -rl / 2 + .03, mm);
      bx(.02, .01, hg + rl - .04, 0, .068, -rl / 2 + .04 + (hg + rl - .04) / 2, mm, 0, .003);
      if (hg > 0) { bx(.058, .062, hg, 0, .012, rl / 2 + hg / 2, mf); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) bx(.003, .02, .018, s * .0295, .012, rl / 2 + .04 + i * (hg - .08) / 3, mr, 0, .001); }
      cz(.0105, hg + bl, 0, .012, rl / 2 + (hg + bl) / 2, mm, 10);
      if (lv >= 2) { cz(.017, .07, 0, .012, zE + .01, mm, 12); for (const s of [-1, 1]) bx(.004, .016, .03, s * .017, .012, zE + .01, mr, 0, .001); } else cz(.0135, .04, 0, .012, zE + .005, mm, 10);
      cz(.016, C.st, 0, .03, -rl / 2 - C.st / 2, mm); bx(.04, .11, .065, 0, 0, -rl / 2 - C.st - .02, mf, 0, .015); bx(.034, .025, C.st * .6, 0, .058, -rl / 2 - C.st * .35, mf, 0, .008);
      bx(.03, .095, .04, 0, -.09, -rl / 2 + .05, mr, -.25, .012); bx(.006, .03, .05, 0, -.045, -rl / 2 + .11, mm, 0, .002);
      const mx = lv >= 5 ? 1.3 : 1;
      if (C.mag === 'curve') bx(.03, .17 * mx, .042, 0, -.05 - .085 * mx, .04, mm, .18, .008);
      else if (C.mag === 'box') bx(.032, .09 * mx, .05, 0, -.075, .02, mm, 0, .008);
      else if (C.mag === 'long') bx(.028, .2 * mx, .036, 0, -.05 - .1 * mx, 0, mm, .05, .006);
      else if (C.mag === 'drum') { const d = cy(.07 * Math.sqrt(mx), .07, 0, -.11, .04, mm, 20); d.rotation.z = Math.PI / 2; const ri = cy(.072 * Math.sqrt(mx), .018, 0, -.11, .04, mf, 20); ri.rotation.z = Math.PI / 2; }
      if (C.sc === 'long') { cz(.026, .24, 0, .105, 0, mm, 16); cz(.034, .05, 0, .105, .13, mm, 16); cz(.03, .004, 0, .105, .157, mg, 16); cz(.03, .05, 0, .105, -.13, mm, 16); bx(.02, .03, .03, 0, .08, .07, mm); bx(.02, .03, .03, 0, .08, -.06, mm); cy(.009, .02, 0, .137, 0, mm, 8); }
      else if (C.sc === 'dot' && lv >= 1) { bx(.04, .04, .07, 0, .092, .02, mm, 0, .008); bx(.032, .03, .004, 0, .094, .056, mg, 0, .001); bx(.03, .02, .05, 0, .075, .02, mm); }
      else if (C.sc === 'dot') { bx(.006, .04, .008, 0, .082, rl / 2 + hg - .02, mm); bx(.02, .02, .02, 0, .072, rl / 2 + hg - .02, mm); bx(.03, .028, .01, 0, .084, -rl / 2 + .04, mm); }
      else { bx(.006, .014, .006, 0, .048, zE - .03, mm); }
      if (lv >= 4 && !C.pump) { cy(.014, .085, 0, -.07, rl / 2 + hg * .55, mr); bx(.022, .022, .06, .036, .0, rl / 2 + hg - .04, mm); }
      if (C.bip) for (const s of [-1, 1]) cz(.004, .14, s * .02, -.04, rl / 2 + hg + .06, mm, 6);
      if (C.hdl) { bx(.012, .04, .14, 0, .095, .04, mm); }
      if (C.pump) { bx(.05, .04, .15, 0, -.02, rl / 2 + .17, mf); cz(.012, .34, 0, -.03, rl / 2 + .2, mm); bx(.012, .03, .12, .03, 0, -.02, mm); for (let i = 0; i < 4; i++) bx(.008, .02, .02, .038, 0, -.07 + i * .028, red, 0, .002); }
      g.userData.grip = new V3(0, -.12, -rl / 2 + .05);
      g.userData.fore = new V3(0, -.04, Math.min(rl / 2 + Math.max(hg, .14) * .45, .27));
      return g;
    }
    const finOf = () => { const sk = GUNSKINS.find(s => s.id === S.skin) || GUNSKINS[0]; return sk.id === 'std' ? 0x2e3136 : new THREE.Color(sk.c).getHex(); };
    const heroGun = () => GUNS.find(x => x.id === S.equip) || GUNS[0];

    /* ---- HUMAN SOLDIER: skin face, helmet, plate carrier, camo, boots; IK arms hold the weapon ---- */
    function makeSoldier(ph = 0) {
      const root = new THREE.Group(), up = new THREE.Group(), M = {}; root.add(up);
      M.camo = std(0x808060, .93, 0, {bumpMap: noiseT, bumpScale: .6}); M.vest = std(0x2b2d28, .86, .05, {bumpMap: noiseT, bumpScale: .8});
      M.skin = std(0xc58c6b, .6, 0); M.helm = std(0x33362e, .72, .08, {bumpMap: noiseT, bumpScale: .6}); M.glove = std(0x121212, .7, 0);
      M.boot = std(0x1f1a15, .5, .05, {bumpMap: noiseT, bumpScale: .5}); M.gaiter = std(0xe0352b, .9, 0); M.metal = std(0x16181b, .4, .85, {envMapIntensity: .9}); M.strap = std(0x0f1011, .9, 0);
      M.sclera = std(0xe8e4dc, .3, 0); M.iris = std(0x2d1e12, .3, 0); M.brow = std(0x241810, .9); M.lip = std(0x7a3a34, .6); M.paint = std(0xff8a1f, .8); M.glass = std(0xd99a3a, .1, .9, {envMapIntensity: 1.5, emissive: 0x331a00}); M.tape = std(0xffffff, .8);
      const add = (geo, mat, x, y, z, par) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; (par || root).add(m); return m; };
      const cylG = (rt, rb, n = 12) => new THREE.CylinderGeometry(rt, rb, 1, n), sph = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b), UPV = new V3(0, 1, 0), _d = new V3();
      const seg = (m, a, b) => { _d.subVectors(b, a); const L = Math.max(_d.length(), 1e-4); m.position.copy(a).addScaledVector(_d, .5); m.scale.set(1, L, 1); m.quaternion.setFromUnitVectors(UPV, _d.multiplyScalar(1 / L)); };
      /* legs + boots */
      for (const s of [-1, 1]) {
        const hip = new V3(s * .1, .96, 0), knee = new V3(s * .118, .52, .035), ank = new V3(s * .125, .105, -.01);
        seg(add(cylG(.07, .085), M.camo, 0, 0, 0), hip, knee); seg(add(cylG(.056, .068), M.camo, 0, 0, 0), knee, ank);
        add(sph(.07, 14, 10), M.camo, knee.x, knee.y, knee.z); add(rbx(.1, .12, .06, .02), M.strap, knee.x, knee.y, knee.z + .068);
        add(rbx(.05, .12, .09, .02), M.vest, s * .185, .8, .02);
        const bt = new THREE.Group(); bt.position.set(s * .125, 0, .03); bt.rotation.y = s * .13; root.add(bt);
        add(rbx(.115, .1, .3, .03), M.boot, 0, .06, .04, bt); add(rbx(.12, .03, .32, .01), M.metal, 0, .018, .04, bt); add(new THREE.CylinderGeometry(.062, .07, .2, 14), M.boot, 0, .19, -.03, bt);
      }
      /* torso, pelvis, belt, carrier, pack */
      const pel = add(new THREE.CapsuleGeometry(.15, .07, 6, 16), M.camo, 0, 1.0, 0, up); pel.scale.set(1, 1, .72);
      const bel = add(new THREE.CylinderGeometry(.166, .166, .055, 24), M.strap, 0, 1.07, 0, up); bel.scale.z = .72; add(rbx(.04, .03, .02, .006), M.metal, 0, 1.07, .125, up);
      add(rbx(.07, .15, .09, .02), M.strap, -.2, .93, .02, up);
      const tor = add(new THREE.CapsuleGeometry(.165, .2, 8, 20), M.camo, 0, 1.29, 0, up); tor.scale.set(1, 1, .68);
      const cum = add(new THREE.CylinderGeometry(.18, .18, .17, 24), M.vest, 0, 1.17, 0, up); cum.scale.z = .78;
      add(rbx(.3, .33, .075, .025), M.vest, 0, 1.32, .13, up); add(rbx(.3, .33, .075, .025), M.vest, 0, 1.32, -.125, up);
      for (const s of [-1, 1]) { const st = add(rbx(.07, .03, .26, .01), M.vest, s * .1, 1.5, 0, up); st.rotation.x = .05; }
      for (const x of [-.09, 0, .09]) { add(rbx(.075, .11, .055, .015), M.vest, x, 1.19, .168, up); add(rbx(.05, .025, .03, .006), M.metal, x, 1.255, .17, up); }
      add(rbx(.06, .09, .04, .012), M.vest, .12, 1.38, .16, up);
      const tapeMesh = add(new THREE.PlaneGeometry(.1, .03), M.tape, -.085, 1.43, .1715, up);
      add(rbx(.32, .4, .17, .04), M.vest, 0, 1.3, -.235, up); const roll = add(new THREE.CylinderGeometry(.07, .07, .3, 14), M.camo, 0, 1.53, -.24, up); roll.rotation.z = Math.PI / 2;
      add(new THREE.CylinderGeometry(.004, .004, .5, 6), M.metal, .12, 1.7, -.28, up);
      add(new THREE.CylinderGeometry(.048, .054, .1, 14), M.skin, 0, 1.575, .005, up);
      const gai = add(new THREE.TorusGeometry(.064, .036, 10, 26), M.gaiter, 0, 1.56, .005, up); gai.rotation.x = Math.PI / 2; gai.scale.set(1, 1, .8);
      /* head */
      const headG = new THREE.Group(); headG.position.set(0, 1.7, .01); root.add(headG);
      add(sph(.105, 32, 24), M.skin, 0, .012, 0, headG).scale.set(.93, 1.1, 1.02);
      add(sph(.08, 24, 16), M.skin, 0, -.048, .012, headG).scale.set(.98, .88, 1);
      add(sph(.028, 14, 10), M.skin, 0, -.088, .05, headG);
      add(sph(.017, 14, 10), M.skin, 0, -.012, .104, headG).scale.set(.9, 1.2, 1.1); add(sph(.012, 10, 8), M.skin, 0, .014, .1, headG);
      for (const s of [-1, 1]) add(sph(.02, 12, 10), M.skin, s * .099, -.01, -.002, headG).scale.set(.45, 1, .8);
      const eyes = []; for (const s of [-1, 1]) { const e = new THREE.Group(); e.position.set(s * .036, .012, .092); headG.add(e); add(sph(.0135, 14, 10), M.sclera, 0, 0, 0, e); add(sph(.0085, 12, 8), M.iris, 0, 0, .008, e); add(sph(.0042, 8, 6), M.strap, 0, 0, .0135, e); eyes.push(e);
        const bw = add(new THREE.BoxGeometry(.04, .008, .01), M.brow, s * .037, .041, .097, headG); bw.rotation.z = s * -.15; add(new THREE.BoxGeometry(.034, .007, .006), M.paint, s * .04, -.014, .097, headG); }
      add(new THREE.BoxGeometry(.04, .006, .01), M.lip, 0, -.062, .09, headG);
      const hm = add(new THREE.SphereGeometry(.125, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.helm, 0, .06, -.012, headG); hm.scale.set(1, .95, 1.12); hm.material.side = THREE.DoubleSide;
      add(new THREE.SphereGeometry(.126, 24, 8, Math.PI * 1.05, Math.PI * .9, Math.PI / 2, .5), M.helm, 0, .06, -.012, headG).scale.set(1, .95, 1.12);
      const strap = add(new THREE.TorusGeometry(.127, .007, 8, 32), M.strap, 0, .078, -.012, headG); strap.rotation.x = Math.PI / 2; strap.scale.set(1, 1.1, 1);
      add(rbx(.05, .03, .04, .008), M.metal, 0, .13, .105, headG);
      add(rbx(.15, .06, .035, .014), M.strap, 0, .092, .122, headG); add(new THREE.BoxGeometry(.125, .04, .008), M.glass, 0, .092, .142, headG);
      for (const s of [-1, 1]) { const cup = add(new THREE.CylinderGeometry(.035, .035, .035, 16), M.strap, s * .11, 0, -.004, headG); cup.rotation.z = Math.PI / 2;
        seg(add(cylG(.003, .003, 6), M.strap, 0, 0, 0, headG), new V3(s * .105, -.02, .03), new V3(s * .045, -.088, .072)); }
      seg(add(cylG(.003, .003, 6), M.metal, 0, 0, 0, headG), new V3(.11, -.01, .02), new V3(.06, -.05, .098)); add(sph(.007, 8, 6), M.metal, .058, -.052, .1, headG);
      /* arms (IK) */
      const A = [-1, 1].map(s => ({s, up: add(cylG(.046, .056), M.camo, 0, 0, 0), f1: add(cylG(.042, .048), M.camo, 0, 0, 0), f2: add(cylG(.036, .041), M.skin, 0, 0, 0), sh: add(sph(.062, 14, 10), M.camo, 0, 0, 0), el: add(sph(.05, 12, 8), M.camo, 0, 0, 0), gl: add(rbx(.07, .05, .1, .02), M.glove, 0, 0, 0)}));
      const gunMount = new THREE.Group(); root.add(gunMount); let gun = null;
      const L1 = .3, L2 = .29, sA = new V3(), hA = new V3(), eA = new V3(), mA = new V3(), pole = new V3(), dirV = new V3(), sideV = new V3(), gripW = new V3(), foreW = new V3();
      const ik = (s, h, pl, out) => { dirV.subVectors(h, s); let dist = Math.min(dirV.length(), L1 + L2 - .002); dirV.normalize(); const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist), hh = Math.sqrt(Math.max(L1 * L1 - a * a, 0)); sideV.copy(pl).addScaledVector(dirV, -pl.dot(dirV)).normalize(); out.copy(s).addScaledVector(dirV, a).addScaledVector(sideV, hh); };
      let lookKey = '', tapeMap = null;
      const api = {root, headG, up,
        setGun(w, lv, fin) { if (gun) gunMount.remove(gun); gun = buildGun(w, lv, fin); gunMount.add(gun); },
        setLook(o) {
          const k = [o.c, o.c2, o.helm, o.scarf, o.skin, o.name, o.seed].join('|'); if (k === lookKey) return; lookKey = k;
          const cA = new THREE.Color(o.c), cB = new THREE.Color(o.c2), mid = cA.clone().lerp(cB, .5), dk = cB.clone().multiplyScalar(.7), tan = cA.clone().lerp(new THREE.Color(0x8a7a5a), .5);
          const camoC = cvs(256, 256, (x, w, h) => { const r = rng(o.seed || 3); x.fillStyle = mid.getStyle(); x.fillRect(0, 0, w, h); const cols = [cA.getStyle(), dk.getStyle(), cB.getStyle(), tan.getStyle()];
            for (let i = 0; i < 80; i++) { x.fillStyle = cols[i % 4]; const cx = r() * w, cy = r() * h, rx = 8 + r() * 30, ry = 5 + r() * 16, a = r() * 3.14; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { x.beginPath(); x.ellipse(cx + ox, cy + oy, rx, ry, a, 0, 6.3); x.fill(); } } });
          if (M.camo.map) M.camo.map.dispose(); M.camo.map = tex(camoC, [2, 2]); M.camo.color.set(0xffffff); M.camo.needsUpdate = true;
          M.vest.color.copy(cB).multiplyScalar(.9).lerp(new THREE.Color(0x1a1b18), .5);
          M.helm.color.set(o.helm).lerp(new THREE.Color(0x2a2c26), .72); M.skin.color.set(o.skin); M.gaiter.color.set(o.scarf);
          if (tapeMap) tapeMap.dispose(); tapeMap = tex(cvs(128, 32, (x, w, h) => { x.fillStyle = '#16170f'; x.fillRect(0, 0, w, h); x.fillStyle = '#d8d2bf'; x.font = '700 22px Rajdhani,sans-serif'; x.textAlign = 'center'; x.fillText(String(o.name).toUpperCase(), 64, 24); }), null); M.tape.map = tapeMap; M.tape.needsUpdate = true;
        },
        update(t, o) {
          const b = Math.sin(t * 1.7 + ph) * .004; up.position.y = b; headG.position.y = 1.7 + b * 1.3;
          headG.rotation.y += (o.lx * .5 - headG.rotation.y) * .08; headG.rotation.x += (o.ly * .25 - headG.rotation.x) * .08;
          const bl = ((t + ph) % 4.3) < .12 ? .1 : 1; eyes.forEach(e => e.scale.y = bl);
          gunMount.position.set(-.02 + Math.sin(t * 1.1 + ph) * .004, 1.2 + b - (o.drop || 0), .17); gunMount.rotation.set(.4 + Math.sin(t * 1.3 + ph) * .012, .3, 0, 'YXZ');
          if (!gun) return;
          const gq = gunMount.quaternion; gripW.copy(gun.userData.grip).applyQuaternion(gq).add(gunMount.position); foreW.copy(gun.userData.fore).applyQuaternion(gq).add(gunMount.position);
          A.forEach(a => { sA.set(a.s * .215, 1.46 + b, 0); hA.copy(a.s < 0 ? gripW : foreW); pole.set(a.s * .7, -.7, -.2); ik(sA, hA, pole, eA);
            seg(a.up, sA, eA); mA.lerpVectors(eA, hA, .42); seg(a.f1, eA, mA); seg(a.f2, mA, hA); a.sh.position.copy(sA); a.el.position.copy(eA); a.gl.position.copy(hA); a.gl.quaternion.copy(gq); });
        }};
      return api;
    }
    const SKIN = {rook: 0xc58c6b, vex: 0xe2b595, onyx: 0x8c5b3d, p9: 0x6b472f};
    const lookOf = () => { const ch = CHARS.find(c => c.id === S.chara) || CHARS[0], of = OUTFITS.find(o => o.id === S.outfit) || OUTFITS[0]; return {c: of.c, c2: of.c2, helm: ch.c, scarf: S.scarf, skin: SKIN[ch.id] || SKIN.rook, name: ch.n, seed: 3}; };

    /* ---- hero + squad mates ---- */
    const hero = makeSoldier(0); scene.add(hero.root); let heroKey = '';
    const MATE = [[-1.4, -.9, .5, ['#6b7f8f', '#1d2630'], '#6aa8ff', 0xd9a07c], [1.4, -.9, -.5, ['#8a6f4a', '#2a2116'], '#9b6bff', 0xa87050], [2.6, -1.9, -.7, ['#7a7a7a', '#25272a'], '#7be36a', 0x7a5238]];
    const mates = MATE.map((m, i) => { const s = makeSoldier(i + 1); s.root.position.set(m[0], 0, m[1]); s.root.rotation.y = m[2]; s.root.visible = false; s.setLook({c: m[3][0], c2: m[3][1], helm: '#555a50', scarf: m[4], skin: m[5], name: 'OP-' + (i + 2), seed: 9 + i}); s.setGun(GUNS[i % 3 === 0 ? 0 : i % 3 === 1 ? 2 : 6], 0, 0x2e3136); scene.add(s.root); return s; });
    const syncHero = () => { const w = heroGun(), lv = S.tune[S.equip] || 0, k = [S.chara, S.outfit, S.skin, S.equip, lv, S.scarf].join('|'); hero.setLook(lookOf()); if (k !== heroKey) { heroKey = k; hero.setGun(w, lv, finOf()); } };
    syncHero();

    /* ---- live 3D previews inside pages (weapon turntable / operator turntable) ---- */
    const pvCanvas = document.createElement('canvas'); pvCanvas.className = 'pvc';
    let pvR = null, pvScene, pvCam, pvPivot, pvHero, pvEl = null, pvMode = null, pvW = 0, pvH = 0, pvPR = 0, pvGunKey = '', pvHeroKey = '';
    const initPV = () => {
      if (pvR) return;
      pvR = new THREE.WebGLRenderer({canvas: pvCanvas, antialias: true, alpha: true}); pvR.setClearColor(0x000000, 0); pvR.toneMapping = THREE.ACESFilmicToneMapping;
      pvScene = new THREE.Scene(); pvScene.environment = makeEnv(pvR);
      pvScene.add(new THREE.HemisphereLight(0x8a96b0, 0x201812, .9));
      const k = new THREE.DirectionalLight(0xdfe8ff, 2.2); k.position.set(-2, 3, 3); pvScene.add(k); const rm = new THREE.DirectionalLight(0xff7a2a, 3); rm.position.set(2.5, 1.5, -3); pvScene.add(rm);
      pvCam = new THREE.PerspectiveCamera(28, 2, .05, 40); pvPivot = new THREE.Group(); pvScene.add(pvPivot);
      pvHero = makeSoldier(2); pvHero.root.visible = false; pvScene.add(pvHero.root);
      cleanups.push(() => { try { pvR.dispose(); } catch (e) {} });
    };
    mountPV = () => {
      if (!cur) { pvEl = null; return; }
      const gv = $('.mc .gunview'), hv = $('.mc .hv'); pvEl = gv || hv; pvMode = gv ? 'gun' : hv ? 'hero' : null;
      if (!pvEl || !pvMode) { pvEl = null; return; }
      initPV(); pvEl.classList.add('has3d'); pvEl.appendChild(pvCanvas); pvW = 0;
    };
    const renderPV = t => {
      if (!pvEl || !pvEl.isConnected) return;
      const w = pvEl.clientWidth, h = pvEl.clientHeight; if (!w || !h) return;
      const pr = Math.max(.5, Math.min(2, devicePixelRatio || 1) * stageScale);
      if (w !== pvW || h !== pvH || Math.abs(pr - pvPR) > .01) { pvW = w; pvH = h; pvPR = pr; pvR.setPixelRatio(pr); pvR.setSize(w, h, false); pvCam.aspect = w / h; pvCam.updateProjectionMatrix(); }
      if (pvMode === 'gun') {
        const wp = heroGun(), lv = S.tune[S.equip] || 0, k = wp.id + lv + S.skin;
        if (k !== pvGunKey) { pvGunKey = k; while (pvPivot.children.length) pvPivot.remove(pvPivot.children[0]); const gg = buildGun(wp, lv, finOf()), bb = new THREE.Box3().setFromObject(gg), c = bb.getCenter(new V3()), sz = bb.getSize(new V3()); gg.position.sub(c); const hd = new THREE.Group(); hd.add(gg); hd.scale.setScalar(.95 / Math.max(sz.x, sz.z, .3)); pvPivot.add(hd); }
        pvPivot.visible = true; pvHero.root.visible = false; pvPivot.rotation.y = t * .6; pvPivot.position.y = Math.sin(t * 1.3) * .01; pvCam.position.set(0, .16, 1.2); pvCam.lookAt(0, 0, 0);
      } else {
        const k = [S.chara, S.outfit, S.skin, S.equip, S.tune[S.equip] || 0, S.scarf].join('|'); pvHero.setLook(lookOf()); if (k !== pvHeroKey) { pvHeroKey = k; pvHero.setGun(heroGun(), S.tune[S.equip] || 0, finOf()); }
        pvPivot.visible = false; pvHero.root.visible = true; pvHero.root.rotation.y = Math.sin(t * .5) * .75 + .2; pvHero.update(t, {lx: 0, ly: 0, drop: 0}); pvCam.position.set(0, 1.05, 4.1); pvCam.lookAt(0, .95, 0);
      }
      pvR.render(pvScene, pvCam);
    };

    /* ---- post-processing (bloom) + sizing ---- */
    let comp = null;
    if (mods[0] && mods[1] && mods[2] && mods[3]) {
      try { comp = new mods[0].EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, {type: THREE.HalfFloatType, samples: 4}));
        comp.addPass(new mods[1].RenderPass(scene, camera)); comp.addPass(new mods[2].UnrealBloomPass(new THREE.Vector2(W, H), .45, .5, .95)); comp.addPass(new mods[3].OutputPass()); } catch (e) { comp = null; }
    }
    let rs = /Mobi|Android/i.test(navigator.userAgent) ? .65 : 1, stageScale = 1;
    const size = () => {
      stageScale = Math.min(innerWidth / W, innerHeight / H); stage.style.transform = `translate(-50%,-50%) scale(${stageScale})`;
      const k = Math.max(.5, Math.min(2, stageScale * (devicePixelRatio || 1) * rs)); renderer.setPixelRatio(k); renderer.setSize(W, H, false); if (comp) { comp.setPixelRatio(k); comp.setSize(W, H); }
    };
    addEventListener('resize', size); size();
    cleanups.push(() => removeEventListener('resize', size));

    /* ---- input: parallax camera, drag-to-rotate operator, 3D card tilt ---- */
    let tx = 0, ty = 0, mx = 0, my = 0, yaw = .15, baseYaw = .15, dragging = false, lastX = 0, idle = 0;
    addEventListener('pointermove', e => { tx = (e.clientX / innerWidth - .5) * 2; ty = (e.clientY / innerHeight - .5) * 2; ui.style.setProperty('--mx', tx.toFixed(2)); ui.style.setProperty('--my', ty.toFixed(2)); if (dragging) { yaw += (e.clientX - lastX) * .012; lastX = e.clientX; idle = 0; } });
    ui.addEventListener('pointerdown', e => { if (e.target === ui && !cur) { dragging = true; lastX = e.clientX; idle = 0; } });
    addEventListener('pointerup', () => { dragging = false; });
    let tiltEl = null; const TS = '.cod-card,.opcard,.pTier,.slot,.pod,.mailrow,.dy,.swb,.cod-stat,.drop';
    const modal = $('#modal');
    modal.addEventListener('pointermove', e => {
      const el = e.target.closest && e.target.closest(TS);
      if (tiltEl && tiltEl !== el) { tiltEl.style.transform = ''; tiltEl.style.zIndex = ''; }
      if (!el) { tiltEl = null; return; }
      const r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
      el.style.transform = `perspective(700px) rotateY(${(px * 12).toFixed(1)}deg) rotateX(${(-py * 12).toFixed(1)}deg) translateZ(14px)`; el.style.zIndex = 2; tiltEl = el;
    });
    modal.addEventListener('pointerleave', () => { if (tiltEl) { tiltEl.style.transform = ''; tiltEl = null; } });

    /* ---- main loop ---- */
    let raf = 0, last = 0, errs = 0, first = true, acc = 0, cnt = 0, lock = 0;
    const proj = new V3();
    const fail = () => { cancelAnimationFrame(raf); cleanups.forEach(f => { try { f(); } catch (e) {} }); try { renderer.dispose(); } catch (e) {} if (!startGLSL()) start2D(); };
    function frame(ms) {
      raf = requestAnimationFrame(frame);
      if (!isActive) return;
      const t = ms / 1000, dt = Math.min(.1, Math.max(0, t - last)); last = t;
      try {
        if (dt > 0 && dt < .5) { acc += dt; if (++cnt >= 60) { const avg = acc / cnt; acc = cnt = 0; if (avg > .034 && rs > .5) { rs *= .88; lock = 12; size(); } else if (avg < .019 && rs < 1 && --lock < 0) { rs = Math.min(1, rs * 1.12); size(); } } }
        if (!cur || first) {
          swp += (swpT - swp) * .1; const swapShow = swp > .5, drop = Math.sin(swp * Math.PI) * .38;
          mx += ((S.parallax ? tx : 0) - mx) * .05; my += ((S.parallax ? ty : 0) - my) * .05;
          if (!dragging) { idle += dt; if (idle > 2.5) yaw += (baseYaw - yaw) * .03; }
          syncHero(); const w = heroGun(), pw = GUNS[(GUNS.indexOf(w) + 1) % GUNS.length];
          if (swapShow !== hero.swapped) { hero.swapped = swapShow; hero.setGun(swapShow ? pw : w, swapShow ? 0 : (S.tune[S.equip] || 0), finOf()); }
          hero.root.rotation.y = yaw; hero.update(t, {lx: tx, ly: ty, drop});
          mates.forEach((m, i) => { m.root.visible = i < S.squad.length; if (m.root.visible) m.update(t, {lx: -tx * .5, ly: ty * .5, drop: 0}); });
          sky.material.uniforms.t.value = t; rainMat.uniforms.t.value = t; emMat.uniforms.t.value = t;
          rain.visible = embers.visible = S.fx;
          ringMat.color.setRGB(2.4 + Math.sin(t * 2.2) * .8, .9 + Math.sin(t * 2.2) * .3, .12); ring2.rotation.z = t * .3;
          fires.forEach((f, fi) => { f.sp.forEach(s => { const u = s.userData, p = (t * u.v + u.p) % 1; s.position.set(Math.sin(p * 6 + u.p) * .06, .05 + p * .75, Math.cos(p * 5 + u.p) * .05); const sc = .62 * (1 - p * .7); s.scale.set(sc, sc * 1.3, 1); s.material.opacity = Math.min(1, (1 - p) * 1.4); });
            if (f.L) f.L.intensity = 28 + Math.sin(t * 13 + fi * 2) * 5 + Math.sin(t * 31 + fi) * 3; });
          smokes.forEach(s => { const u = s.userData; s.position.x = u.b + Math.sin(t * u.v + u.p) * 1.8; s.material.rotation = t * .015 + u.p; });
          beams.forEach((b, i) => { b.rotation.x = Math.sin(t * .3 + i * 2) * .35; b.rotation.z = Math.cos(t * .23 + i) * .3 * b.userData.d; });
          camera.position.set(.2 + mx * .55, 1.4 - my * .16 + Math.sin(t * .2) * .015, 4.35); camera.lookAt(0, 1.12, 0);
          if (comp) comp.render(); else renderer.render(scene, camera);
          labels.forEach((el, i) => { if (!S.squad[i] || cur) { el.style.display = 'none'; return; } proj.set(MATE[i][0], 2.05, MATE[i][1]).project(camera); el.style.display = 'block'; el.textContent = S.squad[i]; el.style.transform = `translate(${(proj.x * .5 + .5) * W}px,${(-proj.y * .5 + .5) * H}px) translate(-50%,-100%)`; });
        }
        renderPV(t);
        if (first) { first = false; ld.remove(); }
      } catch (e) { console.warn('3D frame error', e); if (++errs > 2) fail(); }
    }
    raf = requestAnimationFrame(frame);
    cleanups.push(() => cancelAnimationFrame(raf));
  }
}

refresh();
startThree().then(ok => { if (!ok && !startGLSL()) start2D(); }).catch(() => { if (!startGLSL()) start2D(); });

  const netOff = ctx?.peek?.('net')?.onChange?.(() => { if (cur === 'servers') open('servers', true); });
  const dmgOff = ctx?.events?.on?.('damage:dealt', (e) => {
    if (!e || e.target === 'player' || e.target?.isPlayer) return;
    if (e.killed) {
      S.credits += e.headshot ? 120 : 80;
      S.xp += e.headshot ? 0.08 : 0.05;
      S.chal.d2 = Math.min(15, (S.chal.d2 || 0) + (e.headshot ? 1 : 0));
      if (S.xp >= 1) { S.xp -= 1; S.level++; S.tier++; }
      save();
      refresh();
    }
  });

  return {
    host,
    openPage: (id) => open(id),
    closePage: () => close(),
    getCurrentPage: () => cur,
    getState: () => S,
    deployNow: () => deploy(),
    setActive: (on) => {
      isActive = !!on;
      host.style.display = on ? '' : 'none';
      if (on) refresh();
    },
    dispose: () => {
      isActive = false;
      timers.forEach((id) => clearInterval(id));
      netOff?.();
      dmgOff?.();
      host.remove();
      document.getElementById('nr-lobby-css')?.remove();
    },
  };
}
