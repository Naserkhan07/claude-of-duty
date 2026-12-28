import * as THREE from 'three';
import { MatchHud } from '../ui/matchHud.js';
import { gear } from './drop.js';
import { choices } from './loadouts.js';

export const GAME_MODES = {
  br: { id: 'br', name: 'BATTLE ROYALE', short: 'BR', total: 40, gulag: true },
  resurgence: { id: 'resurgence', name: 'RESURGENCE', short: 'RES', total: 24, redeploys: true },
  tdm: { id: 'tdm', name: 'TEAM DEATHMATCH', short: 'TDM', teams: true, limit: 50, time: 600 },
  domination: { id: 'domination', name: 'DOMINATION', short: 'DOM', teams: true, limit: 100, time: 600 },
  hardpoint: { id: 'hardpoint', name: 'HARDPOINT', short: 'HP', teams: true, limit: 120, time: 480 },
  killconfirmed: { id: 'killconfirmed', name: 'KILL CONFIRMED', short: 'KC', teams: true, limit: 30, time: 600 },
  ffa: { id: 'ffa', name: 'FREE-FOR-ALL', short: 'FFA', limit: 20, time: 600 },
  gungame: { id: 'gungame', name: 'GUN GAME', short: 'GUN', limit: 8, time: 600 },
  outbreak: { id: 'outbreak', name: 'OUTBREAK', short: 'WAVE', waves: 10 },
};

export const CALLSIGNS = [
  'Marlow', 'Kestrel', 'Dragan', 'Ibex', 'Sable', 'Tundra', 'Vasquez', 'Okoro', 'Rime', 'Halberd', 'Jinx', 'Corsair', 'Nadir', 'Pike', 'Volkov',
  'Ash', 'Bramble', 'Cinder', 'Delgado', 'Ember', 'Fathom', 'Gauge', 'Hollow', 'Ivory', 'Juno', 'Krait', 'Lynx', 'Mako', 'Nomad', 'Onager',
  'Pyre', 'Quill', 'Rook', 'Sorrel', 'Talon', 'Umber', 'Viper', 'Wraith', 'Xenon', 'Yarrow', 'Zephyr', 'Bishop',
];
export const LADDER = ['pistol', 'smg', 'shotgun', 'suppressed', 'ak', 'rifle', 'lmg', 'sniper'];

/** What every match shares: the kill count, the finish and the results screen. */
export class Match {
  constructor(modes, def) {
    this.modes = modes;
    this.def = def;
    const ctx = (this.ctx = modes.ctx);
    this.ai = ctx.get('ai');
    this.player = ctx.get('player');
    this.weapons = ctx.get('weapons');
    this.avatar = ctx.get('avatar');
    this.ui = ctx.get('ui');
    this.rng = ctx.rng.fork();
    this.hud = new MatchHud(ctx);
    this.kills = 0;
    this.deaths = 0;
    this.time = 0;
    this.ended = false;
    modes.profile.begin();
    this.ai.autoRespawn = false;
    this.ai.playerHidden = false;
    this.ai.clearAgents();
    this.player.revive();
    this.player.invulnerable = false;
    this.player.armour = 0;
    this.weapons.setLoadout(null);
    this.weapons.setWeaponImmediate(this.weapons.preferred ?? 'rifle');
    this.weapons.disarmed = false;
    this.avatar.stopEmote();
    this.ui.setObjectives([]);
    this.ui.clearPrompt();
    this.ui.setMatch({ mode: def.short, scoreUs: 0, scoreThem: 0, timeLeft: def.time ?? 0 });
    this.ui.banner.show(def.name, this.brief ?? '', 3);
  }

  onKill() {}
  onPlayerDeath() {}

  finish(win, title, sub, extra = [], score = null) {
    if (this.ended) return;
    this.ended = true;
    this.player.invulnerable = true;
    this.ai.playerHidden = true;
    this.weapons.disarmed = true;
    this.weapons.menuOpen = false;
    this.hud.shop(null);
    this.ui.clearPrompt();
    this.ui.banner.clear?.();
    if (win) {
      this.player.frozen = true;
      this.modes.profile.addProgress({ wins: 1, xp: 1000, cp: 500 });
      this.avatar.emote('groove');
    }
    this.ctx.peek('audio')?.playUi?.(win ? 'kill' : 'damage', 1);
    document.exitPointerLock?.();
    const map = this.ctx.get('world').mapId;
    const earned = this.modes.profile.finish({ mode: this.def.id, map, win, title });
    this.hud.results({
      win, title, sub, score, earned, gunName: (id) => this.weapons.states.get(id).def.label,
      stats: [['KILLS', this.kills], ['DEATHS', this.deaths], ...extra],
      again: () => {
        this.modes.setMode(this.def.id);
        this.ctx.input.requestPointerLock?.();
      },
      lobby: () => {
        this.modes.setMode(this.def.id);
        this.ui.lobby.show();
      },
    });
  }

  dispose() {
    this.hud.dispose();
    this.weapons.setLoadout(null);
    this.weapons.disarmed = false;
    this.weapons.menuOpen = false;
    this.player.invulnerable = false;
    this.player.frozen = false;
    this.player.armour = 0;
    this.ai.playerHidden = false;
    this.ui.setObjectives([]);
    this.ui.clearPrompt();
  }
}

const COLORS = { neutral: 0xd9dee2, us: 0x3fb4ff, them: 0xff4b3a };

/** Every mode on the small maps: two sides (or everyone alone), a score and a clock. */
export class ArenaMatch extends Match {
  constructor(modes, def) {
    super(modes, def);
    const world = this.ctx.get('world');
    this.spawns = world.spawnPoints ?? [];
    this.props = new THREE.Group();
    this.ctx.scene.add(this.props);
    this.us = 0;
    this.them = 0;
    this.left = def.time ?? 0;
    this.flags = [];
    this.tags = [];
    this.rung = 0;
    this._second = 0;
    this._orders = 0;
    this.men = [];

    const bots = Math.max(4, Math.min(12, this.ai.targetBots ?? 9));
    const names = [...CALLSIGNS].sort(() => this.rng.float() - 0.5);
    if (def.waves) {
      this.wave = 0;
      this.rest = 4;
      this.queue = 0;
      this.names = names;
    } else {
      const foes = def.teams ? Math.ceil((bots + 1) / 2) : bots;
      for (let i = 0; i < bots; i++) {
        const friend = i >= foes;
        this.men.push({
          name: names[i], team: friend ? 0 : def.teams ? 1 : 10 + i, score: 0, at: i * 0.12, agent: null,
          variant: friend ? choices.squad[i - foes] ?? this.ai.pickOperator(0) : this.ai.pickOperator(1),
        });
      }
    }
    if (def.id === 'domination') this._flags(3);
    if (def.id === 'hardpoint') this._flags(4);
    this.modes.equip(def.id !== 'gungame');
    if (def.id === 'gungame') this.weapons.setLoadout([LADDER[0]]);
  }

  get brief() {
    return {
      tdm: 'FIRST TO 50', domination: 'HOLD A, B AND C', hardpoint: 'HOLD THE HILL', killconfirmed: 'COLLECT THE TAGS',
      ffa: 'EVERYONE FOR THEMSELVES', gungame: 'EIGHT WEAPONS, EIGHT KILLS', outbreak: 'SURVIVE TEN WAVES',
    }[this.def?.id];
  }

  _flags(n) {
    const w = this.ctx.get('world');
    const spots = [[0, -18], [0, 0], [0, 18], [14, 4]];
    for (let i = 0; i < n; i++) {
      const at = w.levelToWorld(spots[i][0], 0, spots[i][1], new THREE.Vector3());
      const p = this.ai.openCell(at.x, at.z, 0, 14) ?? at;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(4.1, 4.4, 48).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: COLORS.neutral, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide })
      );
      ring.position.set(p.x, p.y + 0.06, p.z);
      this.props.add(ring);
      const label = this.def.id === 'hardpoint' ? 'HP' : 'ABC'[i];
      const f = { pos: p, ring, owner: 'neutral', side: null, progress: 0, mark: { position: new THREE.Vector3(p.x, p.y + 1.8, p.z), label, name: '' } };
      this.flags.push(f);
    }
    if (this.def.id === 'hardpoint') {
      this.hill = 0;
      this.hillLeft = 60;
      this._showHill();
    } else this.ui.setObjectives(this.flags.map((f) => f.mark));
  }

  _showHill() {
    this.flags.forEach((f, i) => { f.ring.visible = i === this.hill; });
    this.ui.setObjectives([this.flags[this.hill].mark]);
  }

  /** Somewhere to run to. Objectives when there are any, otherwise the fight. */
  _order(agent) {
    let goal = null;
    if (this.def.id === 'domination') {
      const side = agent.team === 0 ? 'us' : 'them';
      const open = this.flags.filter((f) => f.owner !== side);
      const list = open.length ? open : this.flags;
      goal = list[(agent.id + Math.floor(this.time / 20)) % list.length].pos;
    } else if (this.def.id === 'hardpoint' && agent.id % 4) goal = this.flags[this.hill].pos;
    else if (this.def.id === 'killconfirmed' && this.tags.length && agent.id % 2) goal = this.tags[agent.id % this.tags.length].mesh.position;
    else if (this.def.waves) goal = this.player.feetPosition;
    const pts = [];
    for (let i = 0; i < 3; i++) {
      const base = goal ?? this.spawns[this.rng.int(0, this.spawns.length - 1)]?.position;
      if (!base) break;
      const r = goal ? 2.6 : 4;
      pts.push(this.ai.openCell(base.x + this.rng.range(-r, r), base.z + this.rng.range(-r, r), base.y, 4) ?? base.clone());
    }
    agent.patrolPoints = pts;
    agent.patrolIndex = 0;
    if (goal && agent.state === 'patrol') agent.hasMoveTarget = false;
  }

  _enter(o) {
    // the best of a few spawn points: far from whoever wants to shoot us
    let best = null;
    let far = -1;
    for (let i = 0; i < 6; i++) {
      const s = this.spawns[this.rng.int(0, this.spawns.length - 1)];
      if (!s) break;
      let d = o.team === 0 ? 60 : s.position.distanceTo(this.player.feetPosition);
      for (const a of this.ai.agents) if (a.alive && a.team !== o.team) d = Math.min(d, a.position.distanceTo(s.position));
      if (d > far) {
        far = d;
        best = s;
      }
    }
    if (!best) return null;
    const a = this.ai.spawnSoldier({
      ...o, x: best.position.x + this.rng.range(-2, 2), z: best.position.z + this.rng.range(-2, 2), y: best.position.y, yaw: best.yaw, hurry: true,
    });
    if (a) this._order(a);
    return a;
  }

  onKill(agent, killer) {
    const man = this.men.find((m) => m.agent === agent);
    if (man) man.at = this.time + 3.5;
    const mine = killer === 'player';
    if (mine) this.kills++;
    const by = killer?.team === undefined ? null : this.men.find((m) => m.agent === killer);
    if (this.def.id === 'tdm') {
      if (agent.team === 0) this.them++;
      else this.us++;
    } else if (this.def.id === 'killconfirmed') this._dropTag(agent);
    else if (!this.def.teams && !this.def.waves) {
      if (by) by.score++;
      if (mine) this._scoreMine();
    }
  }

  _scoreMine() {
    this.us++;
    if (this.def.id !== 'gungame' || this.us >= this.def.limit) return;
    this.rung = this.us;
    this.weapons.setLoadout([LADDER[this.rung]]);
    this.weapons.stock(LADDER[this.rung], { reserve: 999 });
    this.ui.banner.show(`WEAPON ${this.rung + 1} OF ${LADDER.length}`, this.weapons.states.get(LADDER[this.rung]).def.label ?? '', 1.4);
  }

  onPlayerDeath(by) {
    this.deaths++;
    if (this.def.waves) {
      this.finish(false, 'OVERRUN', `YOU HELD ${this.wave - 1} OF ${this.def.waves} WAVES`);
      return;
    }
    if (this.def.id === 'tdm') this.them++;
    const man = this.men.find((m) => m.agent === by);
    if (man && !this.def.teams) man.score++;
    if (this.def.id === 'killconfirmed') this._dropTag({ team: 0, position: this.player.feetPosition });
  }

  _dropTag(agent) {
    const mesh = new THREE.Mesh(
      this._tagGeo ?? (this._tagGeo = gear(this.ctx, 'tag').scale(1.5, 1.5, 1.5)),
      new THREE.MeshBasicMaterial({ color: agent.team === 0 ? COLORS.us : COLORS.them })
    );
    mesh.position.copy(agent.position).setY(agent.position.y + 0.8);
    this.props.add(mesh);
    this.tags.push({ mesh, side: agent.team, t: 25 });
  }

  _updateTags(dt) {
    for (let i = this.tags.length - 1; i >= 0; i--) {
      const t = this.tags[i];
      t.t -= dt;
      t.mesh.rotation.y += dt * 3;
      let taker = this.player.dead ? null : t.mesh.position.distanceTo(this.player.feetPosition) < 1.7 ? 0 : null;
      if (taker === null) {
        for (const a of this.ai.agents) {
          if (a.alive && a.position.distanceTo(t.mesh.position) < 1.6) {
            taker = a.team;
            break;
          }
        }
      } else {
        this.ui.banner.show(t.side === 0 ? 'KILL DENIED' : 'KILL CONFIRMED', '', 1);
        this.ctx.peek('audio')?.playUi?.('hitmarker', 1);
      }
      if (taker !== null && taker !== t.side) {
        if (taker === 0) this.us++;
        else this.them++;
      }
      if (taker !== null || t.t <= 0) {
        t.mesh.removeFromParent();
        t.mesh.material.dispose();
        this.tags.splice(i, 1);
      }
    }
  }

  _updateFlag(f, dt) {
    let us = 0;
    let them = 0;
    const near = (p) => Math.hypot(p.x - f.pos.x, p.z - f.pos.z) < 4.4 && Math.abs(p.y - f.pos.y) < 3;
    const me = !this.player.dead && near(this.player.feetPosition);
    if (me) us++;
    for (const a of this.ai.agents) {
      if (!a.alive || !near(a.position)) continue;
      if (a.team === 0) us++;
      else them++;
    }
    const side = us && !them ? 'us' : them && !us ? 'them' : null;
    if (side && side !== f.owner) {
      if (f.side !== side) f.progress = 0;
      f.side = side;
      f.progress += dt * 0.22 * Math.min(3, side === 'us' ? us : them) * (this.def.id === 'hardpoint' ? 6 : 1);
      if (f.progress >= 1) {
        f.owner = side;
        f.progress = 0;
        f.ring.material.color.setHex(COLORS[side]);
        f.mark.color = side === 'us' ? '#3fb4ff' : '#ff4b3a';
        f.mark.name = side === 'us' ? 'HELD' : 'ENEMY';
        if (me) this.modes.profile.addProgress({ captures: 1, xp: 200, cp: 100 });
        if (this.def.id === 'domination') this.ui.banner.show(side === 'us' ? `WE TOOK ${f.mark.label}` : `WE LOST ${f.mark.label}`, '', 1.4);
      }
    } else if (!side && !(us && them)) f.progress = Math.max(0, f.progress - dt * 0.2);
    if (me && f.owner !== 'us') {
      this.ui.setPrompt({ key: f.mark.label, text: them ? 'CONTESTED' : 'CAPTURING', sub: 'STAY IN THE CIRCLE', progress: f.progress });
      this._prompting = true;
    }
    return me;
  }

  _updateWaves(dt) {
    const alive = this.ai.agents.reduce((n, a) => n + (a.alive ? 1 : 0), 0);
    if (this.queue <= 0 && alive === 0) {
      if (this.wave >= this.def.waves) {
        this.finish(true, 'SURVIVED', 'ALL TEN WAVES CLEARED');
        return;
      }
      this.rest -= dt;
      if (this.rest <= 0) {
        this.wave++;
        this.queue = 3 + this.wave * 2;
        this.boss = this.wave % 3 === 0;
        this.rest = 7;
        this._second = 0;
        this.weapons.refillGrenades?.();
        for (const s of this.weapons.states.values()) s.reserve = Math.max(s.reserve, s.def.reserve ?? 0);
        this.player.armour = Math.min(150, this.player.armour + 50);
        this.ui.banner.show(`WAVE ${this.wave}`, this.boss ? 'HEAVY INCOMING' : `${this.queue} HOSTILES`, 2.2);
      }
    }
    if (this.queue > 0 && alive < Math.min(10, 4 + this.wave) && this._second <= 0) {
      this._second = 0.7;
      const boss = this.boss;
      const a = this._enter({
        team: 1, name: boss ? 'HEAVY' : this.names[this.queue % this.names.length], variant: boss ? 'heavy' : this.ai.pickOperator(1),
        health: boss ? 500 : 80 + this.wave * 8, damage: boss ? 24 : 11 + this.wave, scale: boss ? 1.14 : 1,
      });
      if (a) {
        this.boss = false;
        this.queue--;
      }
    }
    this._second -= dt;
    this.us = this.wave;
    this.them = alive + this.queue;
  }

  update(dt) {
    if (this.ended) return;
    this.time += dt;
    for (const m of this.men) {
      if (m.agent && !m.agent.alive && m.at < this.time - 30) m.at = this.time; // killed by nobody
      if ((!m.agent || !m.agent.alive) && this.time >= m.at) {
        m.agent = this._enter({ team: m.team, name: m.name, variant: m.variant }) ?? m.agent;
        m.at = this.time + 1;
      }
    }
    this._orders -= dt;
    if (this._orders <= 0) {
      this._orders = 1.2;
      const live = this.ai.agents.filter((a) => a.alive && a.state !== 'combat');
      const a = live[Math.floor(this.time / 1.2) % Math.max(1, live.length)];
      if (a) this._order(a);
    }

    this._prompting = false;
    if (this.def.id === 'domination') {
      for (const f of this.flags) this._updateFlag(f, dt);
      this._second += dt;
      if (this._second >= 2) {
        this._second = 0;
        for (const f of this.flags) {
          if (f.owner === 'us') this.us++;
          else if (f.owner === 'them') this.them++;
        }
      }
    } else if (this.def.id === 'hardpoint') {
      const f = this.flags[this.hill];
      this._updateFlag(f, dt);
      this._second += dt;
      if (this._second >= 1) {
        this._second = 0;
        if (f.owner === 'us') this.us++;
        else if (f.owner === 'them') this.them++;
      }
      this.hillLeft -= dt;
      if (this.hillLeft <= 0) {
        this.hillLeft = 60;
        this.hill = (this.hill + 1) % this.flags.length;
        const n = this.flags[this.hill];
        n.owner = 'neutral';
        n.progress = 0;
        n.ring.material.color.setHex(COLORS.neutral);
        this._showHill();
        this.ui.banner.show('HARDPOINT MOVED', '', 1.8);
        for (const a of this.ai.agents) if (a.alive) this._order(a);
      }
    } else if (this.def.id === 'killconfirmed') this._updateTags(dt);
    else if (this.def.waves) this._updateWaves(dt);
    if (this.flags.length && !this._prompting && this._prompted) this.ui.clearPrompt();
    this._prompted = this._prompting;
    if (this.ended) return;

    if (!this.def.teams && !this.def.waves) this.them = this.men.reduce((b, m) => Math.max(b, m.score), 0);
    const { limit } = this.def;
    this.left -= dt;
    this.ui.setMatch({ scoreUs: this.us, scoreThem: this.them, timeLeft: this.def.time ? Math.max(0, this.left) : this.time });
    if (this.def.waves) return;
    if (this.us >= limit || this.them >= limit || this.left <= 0) {
      const win = this.us > this.them;
      const why = this.left <= 0 ? 'TIME LIMIT REACHED' : win ? 'SCORE LIMIT REACHED' : 'THE ENEMY REACHED THE SCORE LIMIT';
      this.finish(win, win ? 'VICTORY' : this.us === this.them ? 'DRAW' : 'DEFEAT', `${why} · ${this.def.name}`, [], [this.us, this.them]);
    }
  }

  dispose() {
    super.dispose();
    this.props.traverse((o) => {
      o.material?.dispose();
      o.geometry?.dispose();
    });
    this.props.removeFromParent();
  }
}
