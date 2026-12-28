/**
 * Keeps the game smooth on whatever it runs on: when frames take too long it
 * draws the world at a lower resolution, and goes back up when there is room.
 * If a step down does not make frames quicker the graphics chip was not what
 * was slow, so it undoes the step and leaves it for a while.
 */
const STEPS = [1, 0.86, 0.74, 0.64, 0.55];

export class Governor {
  constructor(target = 1000 / 50) {
    this.target = target;
    this.i = 0;
    this.times = [];
    this.before = 0;
    this.hold = 240;
    this.last = 0;
  }

  get scale() { return STEPS[this.i]; }

  /** One call per frame. True when the resolution should change. */
  tick(now) {
    const ms = now - this.last;
    this.last = now;
    if (ms > 400 || ms <= 0) return false; // a pause or a hidden tab
    if (this.hold > 0) { this.hold--; return false; }
    this.times.push(ms);
    if (this.times.length < 90) return false;
    const t = this.times.sort((a, b) => a - b);
    let mean = 0;
    for (let k = 9; k < 81; k++) mean += t[k] / 72;
    this.times = [];
    if (this.before) {
      const helped = mean < this.before * 0.94;
      this.before = 0;
      if (!helped) { this.i--; this.hold = 3000; return true; }
    }
    if (mean > this.target * 1.12 && this.i < STEPS.length - 1) { this.before = mean; this.i++; this.hold = 20; return true; }
    if (mean < this.target * 0.86 && this.i > 0) { this.i--; this.hold = 600; return true; }
    return false;
  }
}
