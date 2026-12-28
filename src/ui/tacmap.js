const CSS = `
.ow-tacmap{position:absolute;inset:0;z-index:18;display:grid;place-items:center;background:rgba(6,10,13,.62);pointer-events:auto;touch-action:none;cursor:none}
.ow-tacmap[hidden]{display:none}
.ow-tacmap canvas{width:min(84vh,92vw);height:min(84vh,92vw);box-shadow:0 0 0 1px rgba(255,255,255,.22),0 20px 70px rgba(0,0,0,.6)}
.ow-tacmap p{position:absolute;left:0;right:0;bottom:2.2vh;margin:0;text-align:center;font:600 calc(13px*var(--k,1))/1 var(--ff);letter-spacing:.04em;color:#eef3f6}`;
const RES = 900;

/**
 * The whole map on one screen. A click puts the player's mark on it: the place
 * to land while in the air, a waypoint on the ground. With the mouse captured
 * by the game the cursor is drawn here and moved by hand.
 */
export class TacMap {
  constructor(ctx) {
    this.ctx = ctx;
    this.ui = ctx.get('ui');
    if (!document.getElementById('ow-tacmap-css')) {
      const st = document.createElement('style');
      st.id = 'ow-tacmap-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    const r = (this.root = document.createElement('div'));
    r.className = 'ow-tacmap';
    r.hidden = true;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = RES;
    this.note = document.createElement('p');
    r.append(this.canvas, this.note);
    this.ui.root.appendChild(r);
    this.cur = { x: RES / 2, y: RES / 2 };
    this.onPick = null;
    this._move = (e) => {
      const b = this.canvas.getBoundingClientRect();
      if (ctx.input.pointerLocked) {
        this.cur.x += ((e.movementX ?? 0) / b.width) * RES;
        this.cur.y += ((e.movementY ?? 0) / b.height) * RES;
      } else {
        this.cur.x = ((e.clientX - b.left) / b.width) * RES;
        this.cur.y = ((e.clientY - b.top) / b.height) * RES;
      }
      this.cur.x = Math.max(0, Math.min(RES, this.cur.x));
      this.cur.y = Math.max(0, Math.min(RES, this.cur.y));
    };
    this._down = (e) => {
      if (e.button) return;
      e.stopPropagation(); // not a shot, and not the on-screen stick
      if (e.type === 'mousedown') return;
      if (!ctx.input.pointerLocked) {
        const b = this.canvas.getBoundingClientRect();
        if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) return void this.close();
        this._move(e);
      }
      const p = this._world(this.cur.x, this.cur.y);
      this.onPick?.(p.x, p.z);
    };
  }

  get open() {
    return !this.root.hidden;
  }

  show(note) {
    if (this.open) return;
    this.note.textContent = note;
    this.root.hidden = false;
    this.ctx.input.frozen = true; // look and trigger belong to the map; walking still works
    this.locked = this.ctx.input.pointerLocked;
    addEventListener('mousemove', this._move, true);
    addEventListener('pointerdown', this._down, true);
    addEventListener('mousedown', this._down, true);
  }

  close() {
    if (!this.open) return;
    this.root.hidden = true;
    this.ctx.input.frozen = false;
    removeEventListener('mousemove', this._move, true);
    removeEventListener('pointerdown', this._down, true);
    removeEventListener('mousedown', this._down, true);
  }

  _world(px, py) {
    const m = this.ui.minimap;
    return { x: (px / RES - 0.5) * m.span + m.centre.x, z: (py / RES - 0.5) * m.span + m.centre.y };
  }

  /** `s`: { zone, places, marks, squad, me:{x,z,yaw}, path, pick } in world metres. */
  draw(s) {
    if (!this.open) return;
    if (this.locked && !this.ctx.input.pointerLocked) return void this.close(); // Esc
    const g = this.canvas.getContext('2d');
    const m = this.ui.minimap;
    const k = RES / m.span;
    const X = (x) => (x - m.centre.x) * k + RES / 2;
    const Y = (z) => (z - m.centre.y) * k + RES / 2;
    const ring = (c, style, w) => {
      g.strokeStyle = style;
      g.lineWidth = w;
      g.beginPath();
      g.arc(X(c.x), Y(c.z), Math.max(0, c.r * k), 0, 7);
      g.stroke();
    };
    g.fillStyle = '#2b333b';
    g.fillRect(0, 0, RES, RES);
    if (m.baked) g.drawImage(m.baked, 0, 0, RES, RES);
    const z = s.zone;
    g.fillStyle = 'rgba(190,26,22,.4)';
    g.beginPath();
    g.rect(0, 0, RES, RES);
    g.arc(X(z.cur.x), Y(z.cur.z), Math.max(0, z.cur.r * k), 0, Math.PI * 2, true);
    g.fill();
    ring(z.cur, '#ff4a38', 3);
    ring(z.next, 'rgba(255,255,255,.92)', 3);
    if (s.path) {
      g.setLineDash([12, 9]);
      g.strokeStyle = 'rgba(255,255,255,.8)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(X(s.path[0]), Y(s.path[1]));
      g.lineTo(X(s.path[2]), Y(s.path[3]));
      g.stroke();
      g.setLineDash([]);
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const word = (t, x, y, size, col) => {
      g.font = `700 ${size}px system-ui, sans-serif`;
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(6,10,13,.8)';
      g.strokeText(t, x, y);
      g.fillStyle = col;
      g.fillText(t, x, y);
    };
    for (const [name, x, zz] of s.places) word(name, X(x), Y(zz), 17, '#f2f6f8');
    for (const o of s.marks) word(o.label, X(o.position.x), Y(o.position.z), 20, '#ffc23a');
    g.fillStyle = '#58c7ff';
    for (const p of s.squad) {
      g.beginPath();
      g.arc(X(p.x), Y(p.z), 6, 0, 7);
      g.fill();
    }
    if (s.pick) {
      const x = X(s.pick.x);
      const y = Y(s.pick.z);
      g.fillStyle = '#ffc23a';
      g.strokeStyle = '#14100a';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - 11, y - 19);
      g.arc(x, y - 24, 12, Math.PI * 0.85, Math.PI * 2.15);
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.save();
    g.translate(X(s.me.x), Y(s.me.z));
    g.rotate(-s.me.yaw);
    g.beginPath();
    g.moveTo(0, -14);
    g.lineTo(9, 10);
    g.lineTo(0, 5);
    g.lineTo(-9, 10);
    g.closePath();
    g.fillStyle = '#fff';
    g.strokeStyle = '#0a0e11';
    g.lineWidth = 2;
    g.fill();
    g.stroke();
    g.restore();
    const { x, y } = this.cur;
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.beginPath();
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      g.moveTo(x + a * 6, y + b * 6);
      g.lineTo(x + a * 18, y + b * 18);
    }
    g.stroke();
  }

  dispose() {
    this.close();
    this.root.remove();
  }
}
