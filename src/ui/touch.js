/**
 * On-screen controls for phones and tablets. Left half: a stick that appears
 * under the thumb (push it to the rim to sprint). Right half: drag to look.
 * Buttons send the same key codes a keyboard does, so every system works as is.
 */
const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
// id, code, right, bottom, size, icon, how it behaves
const BUTTONS = [
  ['fire', 'Mouse0', 92, 74, 78, 'M12 3v5M12 16v5M3 12h5M16 12h5M12 11v2', 'look'],
  ['aim', 'Mouse2', 30, 160, 56, 'M12 5a7 7 0 100 14 7 7 0 000-14zM12 2v6M12 16v6M2 12h6M16 12h6', 'toggle'],
  ['jump', 'Space', 22, 88, 52, 'M6 14l6-6 6 6M6 19l6-6 6 6'],
  ['crouch', 'KeyC', 30, 24, 50, 'M6 6l6 6 6-6M6 12l6 6 6-6'],
  ['reload', 'KeyR', 104, 12, 46, 'M19 12a7 7 0 11-2-5M17 3v4h-4'],
  ['swap', 'Tab', 182, 24, 48, 'M4 8h14l-4-4M20 16H6l4 4'],
  ['nade', 'KeyG', 188, 88, 44, 'M9 7h6v3H9zM12 7V4h5M12 10a5 5 0 100 10 5 5 0 000-10z'],
  ['knife', 'KeyV', 104, 166, 44, 'M4 20l5-5M8 14l9-10c2 3 1 7-2 9l-4 3zM7 13l4 4'],
  ['tac', 'KeyH', 162, 146, 42, 'M12 4v16M4 12h16'],
];
const TOP = [['plate', 'Digit4', 'PLATE'], ['uav', 'Digit5', 'UAV'], ['kit', 'Digit6', 'MEDKIT'], ['drink', 'Digit7', 'DRINK'], ['map', 'KeyM', 'MAP'], ['bag', 'KeyN', 'PACK'], ['view', 'KeyP', 'VIEW'], ['emote', 'KeyJ', 'EMOTE'], ['ping', 'KeyX', 'PING'], ['menu', 'Escape', 'MENU']];
const CSS = `
.tc{position:absolute;inset:0;z-index:15;pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;color:#fff}
.tc[hidden]{display:none}
.tc button{position:absolute;border:1.5px solid rgba(255,255,255,.55);border-radius:50%;background:rgba(10,14,17,.34);color:#fff;padding:0;touch-action:none;display:grid;place-items:center}
.tc button svg{width:56%;height:56%;pointer-events:none}
.tc button.on{background:rgba(255,194,58,.75);color:#14100a}
.tc .stick{position:absolute;width:112px;height:112px;margin:-56px 0 0 -56px;border:1.5px solid rgba(255,255,255,.4);border-radius:50%;background:rgba(10,14,17,.22);left:120px;top:calc(100% - 108px)}
.tc .stick i{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px;border-radius:50%;background:rgba(255,255,255,.55)}
.tc .stick.run{border-color:#ffc23a}
.tc .top{position:absolute;left:50%;top:66px;transform:translateX(-50%);display:flex;gap:5px}
.tc .top button{position:static;border-radius:3px;border:0;padding:8px 9px;font:600 10px/1 var(--ff);letter-spacing:.06em;background:rgba(10,14,17,.5)}
.touch [data-key]{pointer-events:auto;touch-action:none}
.ow-hud.ow-hud .ow-prompt.ow-prompt{z-index:16}
.touch .ow-mh .menu{z-index:17}.touch .ow-mh .menu div{padding:calc(13px*var(--k)) 0;font-size:calc(17px*var(--k))}
.touch .ow-ammo{right:auto;left:50%;bottom:calc(var(--pad) + 52px*var(--k));transform:translateX(-50%)}
.touch .ow-mh .inv{right:calc(50% + 146px*var(--k));bottom:var(--pad)}.touch .ow-comms{display:none}
.touch .ow-mh .squad{bottom:auto;left:calc(var(--pad) + 192px*var(--k));top:calc(var(--pad) + 158px*var(--k));width:calc(150px*var(--k));opacity:.8}
.touch .ow-mh .alt{right:calc(250px*var(--k))}
.tc:not(.br) .b-plate,.tc:not(.br) .b-uav,.tc:not(.br) .b-kit,.tc:not(.br) .b-map,.tc:not(.br) .b-drink,.tc:not(.br) .b-bag{display:none}
.touch .ow-emotes{z-index:17;bottom:30%}
`;

export class TouchControls {
  static wanted() {
    const q = new URLSearchParams(location.search).get('touch');
    if (q != null) return q === '1';
    return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  }

  constructor(ctx, ui) {
    this.ctx = ctx;
    this.input = ctx.input;
    this.ui = ui;
    this.move = null;
    this.looks = new Map();
    this._keys = new Set();
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
    this.style = st;
    document.documentElement.classList.add('touch');
    const r = (this.root = document.createElement('div'));
    r.className = 'tc nr-host';
    r.hidden = true;
    r.innerHTML = `<div class="stick"><i></i></div>${BUTTONS.map(([id, , x, y, s, d]) => `<button data-b="${id}" aria-label="${id}" style="right:calc(${x}px + env(safe-area-inset-right));bottom:${y}px;width:${s}px;height:${s}px">${I(d)}</button>`).join('')}
      <div class="top">${TOP.map(([id, code, t]) => `<button data-code="${code}" class="b-${id}">${t}</button>`).join('')}</div>`;
    ui.root.appendChild(r);
    this.stick = r.querySelector('.stick');
    this.knob = this.stick.firstChild;
    this.aim = r.querySelector('[data-b=aim]');
    this._on = {
      start: (e) => this._start(e),
      move: (e) => this._move(e),
      end: (e) => this._end(e),
      tap: (e) => {
        const n = e.target.closest?.('[data-key]');
        if (n) { e.preventDefault(); this._tap(n.dataset.key); }
      },
    };
    r.addEventListener('touchstart', this._on.start, { passive: false });
    r.addEventListener('touchmove', this._on.move, { passive: false });
    r.addEventListener('touchend', this._on.end);
    r.addEventListener('touchcancel', this._on.end);
    document.addEventListener('touchstart', this._on.tap, { passive: false });
  }

  _tap(code) {
    this.input._pendingDown.add(code);
    this._keys.add(code); // let go one frame later, or the press is never seen
  }

  _hold(code, on) {
    this.input[on ? '_pendingDown' : '_pendingUp'].add(code);
  }

  _start(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const b = t.target.closest?.('button');
      if (b?.dataset.code) { this._tap(b.dataset.code); continue; }
      // prompts, the shop and the emote wheel lie under this layer
      const key = !b && document.elementsFromPoint(t.clientX, t.clientY).find((n) => n.dataset?.key);
      if (key) { this._tap(key.dataset.key); continue; }
      const def = b && BUTTONS.find((d) => d[0] === b.dataset.b);
      if (def) {
        const [, code, , , , , kind] = def;
        const T = { x: t.clientX, y: t.clientY, b, code };
        if (kind === 'toggle') {
          this._hold(code, !this.input.down.has(code));
          T.code = null;
        } else this._hold(code, true);
        b.classList.add('on');
        T.look = kind === 'look';
        this.looks.set(t.identifier, T);
      } else if (t.clientX < innerWidth * 0.42 && !this.move) {
        this.move = { id: t.identifier, x: t.clientX, y: t.clientY };
        this.stick.style.left = `${t.clientX}px`;
        this.stick.style.top = `${t.clientY}px`;
      } else this.looks.set(t.identifier, { x: t.clientX, y: t.clientY, look: true });
    }
  }

  _move(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === this.move?.id) {
        let x = (t.clientX - this.move.x) / 50, y = (t.clientY - this.move.y) / 50;
        const l = Math.hypot(x, y);
        if (l > 1) { x /= l; y /= l; }
        this._steer(x, y, l > 1.25 && y < -0.6);
        continue;
      }
      const T = this.looks.get(t.identifier);
      if (!T) continue;
      if (T.look && !this.input.frozen) {
        // quick swipes turn further, slow ones aim finely
        const dx = t.clientX - T.x, dy = t.clientY - T.y;
        const k = 2.1 + Math.min(2.4, Math.hypot(dx, dy) * 0.09);
        this.input._rawLook.x += dx * k;
        this.input._rawLook.y += dy * k * 0.8;
      }
      T.x = t.clientX;
      T.y = t.clientY;
    }
  }

  _end(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === this.move?.id) {
        this.move = null;
        this.stick.style.left = this.stick.style.top = '';
        this._steer(0, 0, false);
        continue;
      }
      const T = this.looks.get(t.identifier);
      this.looks.delete(t.identifier);
      if (T?.code) this._hold(T.code, false);
      if (T?.b) T.b.classList.remove('on');
    }
  }

  _steer(x, y, run) {
    this.knob.style.transform = `translate(${x * 42}px,${y * 42}px)`;
    this.stick.classList.toggle('run', run);
    const drive = !!this.ctx.peek('vehicles')?.current;
    this.input.touch.x = drive ? 0 : x;
    this.input.touch.y = drive ? 0 : -y;
    const want = { KeyW: drive && y < -0.35, KeyS: drive && y > 0.35, KeyA: drive && x < -0.35, KeyD: drive && x > 0.35, ShiftLeft: run };
    for (const k in want) if (want[k] !== this.input.down.has(k)) this._hold(k, want[k]);
  }

  release() {
    this.move = null;
    this.looks.clear();
    this._steer(0, 0, false);
    for (const [, code] of BUTTONS) this._hold(code, false);
    for (const b of this.root.querySelectorAll('.on')) b.classList.remove('on');
  }

  update(open) {
    for (const c of this._keys) if (this.input.down.has(c)) { this.input._pendingUp.add(c); this._keys.delete(c); }
    if (this.root.hidden !== open) {
      this.root.hidden = open;
      this.release();
    }
    this.root.classList.toggle('br', !!this.ctx.peek('modes')?.match?.inv);
    if (!open) this.aim.classList.toggle('on', this.input.ads);
  }

  dispose() {
    document.removeEventListener('touchstart', this._on.tap);
    this.root.remove();
    this.style.remove();
  }
}

/** Phones: fill the screen sideways. Only allowed from a tap, so PLAY calls it. */
export function goFullscreen() {
  const d = document.documentElement;
  if (document.fullscreenElement || !d.requestFullscreen) return;
  d.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
}
