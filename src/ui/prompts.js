import { el, setText, setStyle, ease, clamp01, damp } from './util.js';

/** Interaction prompt: keycap + verb, with an optional hold-progress rule. */
export class Prompt {
  constructor(parent) {
    this.root = el('div', 'ow-prompt', parent);
    this.root.dataset.key = 'KeyF'; // tappable on phones
    const row = el('div', 'ow-prompt-row', this.root);
    this.lead = el('span', null, row, 'Press');
    this.key = el('div', 'ow-key', row, 'F');
    this.verb = el('span', null, row, '');
    this.txt = el('div', 'ow-prompt-txt', this.root, '');
    this.sub = el('div', 'ow-prompt-sub', this.root, '');
    this.bar = el('div', 'ow-prompt-bar', this.root);
    this.fill = el('i', null, this.bar);

    this.shown = 0;
    this.active = false;
    this.progress = 0;
    setStyle(this.root, 'display', 'none');
  }

  /** @param {object} p { key, text, sub, progress, verb, color }. With a `verb` it reads "Press F to ...". A `×` key means it can't be done: `sub` says why. */
  set(p) {
    this.active = true;
    const no = p.key === '×';
    const busy = p.progress !== undefined;
    setText(this.key, p.key ?? 'F');
    setStyle(this.key, 'display', no ? 'none' : '');
    const press = !no && !busy && p.verb !== undefined;
    setText(this.lead, press ? 'Press' : '');
    setText(this.verb, press ? p.verb : '');
    setStyle(this.key.parentNode, 'display', no ? 'none' : '');
    setText(this.txt, p.text ?? 'Interact');
    setText(this.sub, p.sub ?? '');
    setStyle(this.sub, 'display', p.sub ? '' : 'none');
    const c = no ? '#ff6a5a' : p.color ?? '#ffc23a';
    setStyle(this.root, 'border-left-color', c);
    setStyle(this.txt, 'color', c);
    this.progress = p.progress ?? 0;
    setStyle(this.bar, 'display', busy ? '' : 'none');
  }

  clear() {
    this.active = false;
  }

  update(dt) {
    this.shown = damp(this.shown, this.active ? 1 : 0, 18, dt);
    const vis = this.shown;
    setStyle(this.root, 'display', vis < 0.005 ? 'none' : '');
    if (vis < 0.005) return;
    setStyle(this.root, 'opacity', vis.toFixed(3));
    const y = (1 - ease.outCubic(vis)) * 7;
    setStyle(this.root, 'transform', `translate(-50%,calc(-50% + ${y.toFixed(2)}px))`);
    setStyle(this.fill, 'transform', `scaleX(${clamp01(this.progress).toFixed(3)})`);
  }

  dispose() {
    this.root.remove();
  }
}

/** Kill confirmation / objective banner. One at a time, newest wins. */
export class Banner {
  constructor(parent) {
    this.root = el('div', 'ow-banner', parent);
    this.title = el('div', 'ow-banner-t', this.root, '');
    this.sub = el('div', 'ow-banner-s', this.root, '');
    el('div', 'ow-banner-rule', this.root);
    this.t = 1;
    this.life = 2.1;
    setStyle(this.root, 'display', 'none');
  }

  show(title, sub, life = 2.1) {
    setText(this.title, (title ?? '').toUpperCase());
    setText(this.sub, (sub ?? '').toUpperCase());
    setStyle(this.sub, 'display', sub ? '' : 'none');
    this.life = life;
    this.t = 0;
  }

  clear() {
    this.t = 1;
  }

  update(dt) {
    if (this.t >= 1) {
      setStyle(this.root, 'display', 'none');
      return;
    }
    this.t = Math.min(1, this.t + dt / this.life);
    const u = this.t;
    const inT = clamp01(u / (0.16 / this.life));
    const a = u > 0.78 ? 1 - ease.inQuad((u - 0.78) / 0.22) : ease.outQuad(inT);
    const s = 0.965 + 0.035 * ease.outBack(inT);
    setStyle(this.root, 'display', '');
    setStyle(this.root, 'opacity', a.toFixed(3));
    setStyle(this.root, 'transform', `translate(-50%,-50%) scale(${s.toFixed(4)})`);
  }

  dispose() {
    this.root.remove();
  }
}
