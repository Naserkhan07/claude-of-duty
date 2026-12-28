const px = (n) => `calc(${n}px * var(--k,1))`;
const CSS = `
.ow-inv{position:absolute;inset:0;z-index:18;display:flex;justify-content:center;align-items:center;gap:${px(14)};background:rgba(6,10,13,.66);pointer-events:auto;touch-action:none;cursor:none;font-family:var(--ff);color:#eef3f6;user-select:none}
.touch .ow-inv{cursor:auto}
.ow-inv[hidden]{display:none}
.ow-inv.ow-inv.ow-inv section{width:${px(350)};height:${px(620)};background:rgba(10,14,17,.82);padding:${px(14)};overflow:hidden}
.ow-inv.ow-inv.ow-inv section.to{box-shadow:inset 0 0 0 2px #ffc23a}
.ow-inv.ow-inv.ow-inv h3{margin:0 0 ${px(10)};font:700 ${px(18)}/1 var(--fd)}
.ow-inv.ow-inv.ow-inv .it{display:flex;justify-content:space-between;gap:${px(8)};padding:${px(8)} ${px(11)};margin-bottom:${px(5)};background:rgba(255,255,255,.07);border-left:${px(4)} solid #b9c0c6;font-size:${px(14)};line-height:1.25}
.ow-inv.ow-inv.ow-inv .it small{color:#a9b6bd;font-size:${px(11)};text-align:right}
.ow-inv.ow-inv.ow-inv .it.over{background:rgba(255,255,255,.2)}
.ow-inv.ow-inv.ow-inv .none{color:#a9b6bd;font-size:${px(13)};line-height:1.4}
.ow-inv.ow-inv.ow-inv .cur{position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;white-space:nowrap}
.ow-inv.ow-inv.ow-inv .cur svg{position:absolute;width:22px;height:22px}
.ow-inv.ow-inv.ow-inv .cur b{position:absolute;left:20px;top:14px;background:#ffc23a;color:#14100a;padding:4px 8px;font-size:12px}
.touch .ow-inv .cur svg{display:none}
.ow-inv.ow-inv.ow-inv p{position:absolute;left:0;right:0;bottom:${px(24)};margin:0;text-align:center;font-size:${px(13)}}`;

/**
 * What is on the ground nearby, what is in the pack, what is worn. Click an
 * item to take or use it; drag it to another column to take or drop it. Like
 * the big map it draws its own cursor while the game holds the mouse.
 */
export class InventoryPanel {
  /** `read()` gives [near, pack, worn]: rows { id, text, sub, css }. `act(what, id)`: 'take' | 'use' | 'drop'. */
  constructor(ctx, read, act) {
    this.ctx = ctx;
    this.read = read;
    this.act = act;
    if (!document.getElementById('ow-inv-css')) {
      const st = document.createElement('style');
      st.id = 'ow-inv-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    const r = (this.root = document.createElement('div'));
    r.className = 'ow-inv';
    r.hidden = true;
    r.innerHTML = `${['On the ground', 'In your pack', 'Worn and carried'].map((t, i) => `<section data-col="${i}"><h3>${t}</h3><div></div></section>`).join('')}
      <p>Click to take or use. Drag to the ground to drop. N closes</p><div class="cur"><svg viewBox="0 0 22 22"><path d="M2 2l6 17 3-7 7-3z" fill="#fff" stroke="#0a0e11" stroke-width="1.5"/></svg><b hidden></b></div>`;
    ctx.get('ui').root.appendChild(r);
    this.cols = [...r.querySelectorAll('section')];
    this.pointer = r.querySelector('.cur');
    this.held = r.querySelector('.cur b');
    this.at = { x: 0, y: 0 };
    this.drag = null;
    const spot = (e) => {
      if (ctx.input.pointerLocked) {
        this.at.x = Math.max(0, Math.min(innerWidth - 1, this.at.x + (e.type === 'mousemove' ? e.movementX ?? 0 : 0)));
        this.at.y = Math.max(0, Math.min(innerHeight - 1, this.at.y + (e.type === 'mousemove' ? e.movementY ?? 0 : 0)));
      } else {
        this.at.x = e.clientX;
        this.at.y = e.clientY;
      }
      this.pointer.style.transform = `translate(${this.at.x}px,${this.at.y}px)`;
    };
    const under = () => {
      const n = document.elementFromPoint(this.at.x, this.at.y);
      const it = n?.closest?.('.ow-inv .it');
      return { col: +(n?.closest?.('.ow-inv section')?.dataset.col ?? -1), id: it?.dataset.id ?? null, node: it };
    };
    this._on = {
      mousemove: (e) => {
        spot(e);
        const u = under();
        this.over?.classList.remove('over');
        (this.over = u.node)?.classList.add('over');
        this.cols.forEach((c, i) => c.classList.toggle('to', !!this.drag && i === u.col && (u.col === 0) !== (this.drag.col === 0)));
      },
      pointerdown: (e) => {
        if (e.button) return;
        e.stopPropagation();
        spot(e);
        const u = under();
        if (u.id === null) return;
        this.drag = u;
        this.held.textContent = u.node.firstChild.textContent;
        this.held.hidden = false;
      },
      pointerup: (e) => {
        if (e.button || !this.drag) return;
        spot(e);
        const d = this.drag;
        const u = under();
        this.drag = null;
        this.held.hidden = true;
        this.cols.forEach((c) => c.classList.remove('to'));
        if (d.col === 0 && (u.col > 0 || u.id === d.id)) this.act('take', d.id);
        else if (d.col > 0 && u.col === 0) this.act('drop', d.id);
        else if (d.col > 0 && u.id === d.id) this.act('use', d.id);
        this.draw();
      },
      mousedown: (e) => e.button || e.stopPropagation(), // not a shot
    };
    this._html = [];
  }

  get open() {
    return !this.root.hidden;
  }

  show() {
    if (this.open) return;
    this.root.hidden = false;
    this.ctx.input.frozen = true;
    this.locked = this.ctx.input.pointerLocked;
    this.at = { x: innerWidth / 2, y: innerHeight / 2 };
    this.pointer.style.transform = `translate(${this.at.x}px,${this.at.y}px)`;
    for (const [k, f] of Object.entries(this._on)) addEventListener(k, f, true);
    this.draw();
  }

  close() {
    if (!this.open) return;
    this.root.hidden = true;
    this.drag = null;
    this.held.hidden = true;
    this.ctx.input.frozen = false;
    for (const [k, f] of Object.entries(this._on)) removeEventListener(k, f, true);
  }

  draw() {
    if (!this.open) return;
    if (this.locked && !this.ctx.input.pointerLocked) return void this.close(); // Esc
    const none = ['Nothing within reach.', 'Your pack is empty.', 'No gear yet.'];
    this.read().forEach((rows, i) => {
      const html = rows.map((r) => `<div class="it" data-id="${r.id}" style="border-color:${r.css}"><span>${r.text}</span><small>${r.sub ?? ''}</small></div>`).join('') || `<div class="none">${none[i]}</div>`;
      if (html === this._html[i]) return;
      this._html[i] = html;
      this.cols[i].lastChild.innerHTML = html;
    });
  }

  dispose() {
    this.close();
    this.root.remove();
  }
}
