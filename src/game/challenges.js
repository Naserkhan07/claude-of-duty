/** Goals, and the running counts they are measured against (profile.data.count). */
const c = (id, stat, goal, text, cp, xp) => ({ id, stat, goal, text, cp, xp });

const DAILY = [
  c('d1', 'kills', 10, 'Take down 10 enemies', 150, 300), c('d2', 'heads', 4, 'Get 4 headshot kills', 200, 350), c('d3', 'matches', 2, 'Finish 2 matches', 150, 300),
  c('d4', 'k_smg', 5, 'Take down 5 enemies with a submachine gun', 150, 300), c('d5', 'k_ar', 8, 'Take down 8 enemies with an assault rifle', 150, 300), c('d6', 'k_pistol', 3, 'Take down 3 enemies with a pistol', 200, 350),
  c('d7', 'lethal', 2, 'Take down 2 enemies with explosives', 200, 350), c('d8', 'crates', 6, 'Open 6 crates in battle royale or resurgence', 150, 300), c('d9', 'k_shotgun', 4, 'Take down 4 enemies with a shotgun', 180, 320),
  c('d10', 'zones', 3, 'Take 3 zones in domination', 180, 320), c('d11', 'far', 2, 'Take down 2 enemies from over 40 metres', 200, 350), c('d12', 'k_lmg', 5, 'Take down 5 enemies with a machine gun', 150, 300),
];
const WEEKLY = [
  c('w1', 'kills', 75, 'Take down 75 enemies', 600, 1500), c('w2', 'wins', 5, 'Win 5 matches', 700, 1800), c('w3', 'heads', 25, 'Get 25 headshot kills', 600, 1500), c('w4', 'contracts', 5, 'Complete 5 contracts', 600, 1500),
  c('w5', 'k_sniper', 15, 'Take down 15 enemies with a sniper rifle', 650, 1600), c('w6', 'lethal', 12, 'Take down 12 enemies with explosives', 650, 1600), c('w7', 'matches', 15, 'Finish 15 matches', 600, 1500), c('w8', 'far', 15, 'Take down 15 enemies from over 40 metres', 650, 1600),
];
/** Each career line has several steps; the next opens when the last is claimed. */
export const CAREER = [
  { id: 'kills', stat: 'kills', name: 'Eliminations', text: (n) => `Take down ${n} enemies`, goals: [25, 100, 300, 750, 1500] },
  { id: 'heads', stat: 'heads', name: 'Headshots', text: (n) => `Get ${n} headshot kills`, goals: [10, 50, 150, 400] },
  { id: 'wins', stat: 'wins', name: 'Victories', text: (n) => `Win ${n} ${n === 1 ? 'match' : 'matches'}`, goals: [1, 10, 30, 75] },
  { id: 'matches', stat: 'matches', name: 'Service', text: (n) => `Finish ${n} matches`, goals: [5, 25, 75, 200] },
  { id: 'far', stat: 'far', name: 'Long range', text: (n) => `Take down ${n} enemies from over 40 metres`, goals: [5, 30, 100] },
  { id: 'lethal', stat: 'lethal', name: 'Explosives', text: (n) => `Take down ${n} enemies with explosives`, goals: [5, 30, 100] },
  { id: 'contracts', stat: 'contracts', name: 'Contracts', text: (n) => `Complete ${n} contracts`, goals: [3, 15, 50] },
  { id: 'zones', stat: 'zones', name: 'Objectives', text: (n) => `Take ${n} zones`, goals: [5, 30, 100] },
  { id: 'crates', stat: 'crates', name: 'Scavenging', text: (n) => `Open ${n} crates`, goals: [10, 60, 200] },
];
export const careerPay = (step) => ({ cp: 100 * (step + 1), xp: 400 * (step + 1) });

const DAY = 86400000;
/** Whole local days, and weeks that turn over on Monday. */
export const dayOf = (t = Date.now()) => Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / DAY);
export const weekOf = (d = dayOf()) => Math.floor((d + 3) / 7);
export const nextDay = () => { const d = new Date(); d.setHours(24, 0, 0, 0); return d - Date.now(); };
export const nextWeek = () => nextDay() + (6 - ((dayOf() + 3) % 7)) * DAY;

/** The same few for everybody on a given day, picked by the date alone. */
function draw(list, n, seed) {
  const left = [...list], out = [];
  let s = (seed * 2654435761) >>> 0;
  while (out.length < n) {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 3266489917) >>> 0;
    out.push(left.splice(s % left.length, 1)[0]);
  }
  return out;
}
export const SETS = {
  daily: { n: 3, now: () => dayOf(), pick: (k) => draw(DAILY, 3, k) },
  weekly: { n: 4, now: () => weekOf(), pick: (k) => draw(WEEKLY, 4, k + 7000) },
};
