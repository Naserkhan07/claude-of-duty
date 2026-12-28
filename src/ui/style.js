import { FONT_STACK, FONT_DISPLAY, FONT_MONO } from './util.js';

/**
 * All HUD styling lives here as one injected stylesheet.
 *
 * Design system
 * -------------
 *  scale     every dimension is `calc(N * var(--k))` where --k is set from the
 *            viewport height (1080p == 1.0). The HUD therefore holds its
 *            proportions from 720p to 4K without re-authoring.
 *  spacing   4px grid: --u. Screen margins are 6u (24px @1080p), the same
 *            margin CoD uses (~2.2% of height).
 *  type      one condensed system stack, uppercase, tabular figures, three
 *            ink levels (94% / 58% / 30%) and one accent per semantic:
 *            amber = caution, red = threat, cyan = friendly/objective.
 *  contrast  every text run carries a two-stop shadow (tight dark + wide
 *            dark bloom) so it survives a blown-out sky *and* a black
 *            interior without a scrim behind it.
 */

const CSS = `
.ow-hud, .ow-hud > :not(.nr-host), .ow-hud > :not(.nr-host) * { margin:0; padding:0; box-sizing:border-box; }

.ow-hud {
  --k: 1;
  --u: calc(4px * var(--k));
  --pad: calc(var(--u) * 6.5);

  --ink:   rgba(238,244,247,.95);
  --ink-2: rgba(214,227,234,.60);
  --ink-3: rgba(196,210,219,.30);
  --hair:  rgba(255,255,255,.15);
  --hair-2:rgba(255,255,255,.07);

  --amber: #ffb02a;
  --red:   #ff3f31;
  --blood: #8d0f0a;
  --cyan:  #79d2ff;
  --friend:#8fc8ff;
  --enemy: #ff7a63;
  --ok:    #a8e86a;

  --sh: 0 1px 2px rgba(0,0,0,.92), 0 0 calc(10px * var(--k)) rgba(0,0,0,.45);
  --sh-hard: 0 1px 1px rgba(0,0,0,.95);

  /* Symmetric synthesized outlines. An offset drop-shadow is a web-overlay
     tell and it fights whatever direction the scene key light comes from; a
     ring of eight equal-radius hard shadows reads as a drawn outline and is
     direction-free. Each is paired with one tight soft shadow for the seat. */
  --oc: #080c10;
  --o1:
    calc(1.5px * var(--k)) 0 0 var(--oc), calc(-1.5px * var(--k)) 0 0 var(--oc),
    0 calc(1.5px * var(--k)) 0 var(--oc), 0 calc(-1.5px * var(--k)) 0 var(--oc),
    calc(1.1px * var(--k)) calc(1.1px * var(--k)) 0 var(--oc),
    calc(-1.1px * var(--k)) calc(1.1px * var(--k)) 0 var(--oc),
    calc(1.1px * var(--k)) calc(-1.1px * var(--k)) 0 var(--oc),
    calc(-1.1px * var(--k)) calc(-1.1px * var(--k)) 0 var(--oc);
  --o2:
    calc(2px * var(--k)) 0 0 var(--oc), calc(-2px * var(--k)) 0 0 var(--oc),
    0 calc(2px * var(--k)) 0 var(--oc), 0 calc(-2px * var(--k)) 0 var(--oc),
    calc(1.45px * var(--k)) calc(1.45px * var(--k)) 0 var(--oc),
    calc(-1.45px * var(--k)) calc(1.45px * var(--k)) 0 var(--oc),
    calc(1.45px * var(--k)) calc(-1.45px * var(--k)) 0 var(--oc),
    calc(-1.45px * var(--k)) calc(-1.45px * var(--k)) 0 var(--oc);
  /* outline + tight soft seat, no directional offset */
  --sh-o1: var(--o1), 0 0 calc(4px * var(--k)) rgba(3,6,9,.8);
  --sh-o2: var(--o2), 0 0 calc(5px * var(--k)) rgba(3,6,9,.85);

  --ff: ${FONT_STACK};
  --fd: ${FONT_DISPLAY};
  --fm: ${FONT_MONO};

  position: fixed; inset: 0;
  pointer-events: none;
  z-index: 10;
  font-family: var(--ff);
  font-weight: 600;
  color: var(--ink);
  letter-spacing: .06em;
  font-variant-numeric: tabular-nums;
  font-feature-settings: "tnum" 1, "lnum" 1;
  -webkit-font-smoothing: antialiased;
  text-transform: uppercase;
  overflow: hidden;
  contain: layout style;
  user-select: none;
}

.ow-hud .lbl {
  font-size: calc(10.5px * var(--k));
  letter-spacing: .2em;
  color: var(--ink-2);
  text-shadow: var(--sh);
}
.ow-layer { position:absolute; inset:0; }
.ow-under{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 20%,rgba(52,128,132,.52),rgba(8,44,54,.88))}
.ow-under[hidden]{display:none}
.ow-board{position:absolute;left:var(--pad);top:calc(var(--pad) + 214px * var(--k));width:calc(178px * var(--k));font-size:calc(11px * var(--k))}
.ow-board p{display:flex;justify-content:space-between;margin:0 0 2px;padding:calc(4px * var(--k)) calc(8px * var(--k));background:rgba(10,14,17,.6);color:var(--enemy)}
.ow-board .us{color:var(--friend)}.ow-board .me{color:#fff;font-weight:700}
.ow-scope { position:absolute; inset:0; display:none; background:radial-gradient(circle at center, transparent 0 39vh, rgba(0,0,0,.55) 40vh, #050607 41.5vh); }
.ow-scope.on { display:block; }
.ow-scope::before, .ow-scope::after { content:''; position:absolute; background:linear-gradient(90deg,#0a0c0d 0 calc(50% - 7vh),rgba(10,12,13,.85) 0 calc(50% + 7vh),#0a0c0d 0); }
.ow-scope::before { left:calc(50% - 40vh); width:80vh; top:50%; height:2px; margin-top:-1px; clip-path:polygon(0 0,46% 0,46% 100%,54% 100%,54% 0,100% 0,100% 100%,0 100%); }
.ow-scope::after { top:calc(50% - 40vh); height:80vh; left:50%; width:2px; margin-left:-1px; background:#0a0c0d; clip-path:polygon(0 0,100% 0,100% 46%,0 46%,0 54%,100% 54%,100% 100%,0 100%); }
.ow-scope i { position:absolute; left:50%; top:50%; width:4px; height:4px; margin:-2px; border-radius:50%; background:#ff4530; box-shadow:0 0 6px #ff4530; }
.ow-fps { position:absolute; right:calc(14px*var(--k)); top:calc(6px*var(--k)); z-index:60; font:600 calc(13px*var(--k))/1 var(--ff); color:#fff; text-shadow:0 1px 3px #000; }

/* ============================================================== crosshair */
.ow-cross { position:absolute; left:50%; top:50%; width:0; height:0; }
.ow-blade {
  position:absolute; left:0; top:0;
  width: calc(1.6px * var(--k));
  height: calc(8px * var(--k));
  margin-left: calc(-0.8px * var(--k));
  margin-top: calc(-4px * var(--k));
  background: linear-gradient(to top, rgba(255,255,255,.62), #fff 62%);
  box-shadow: 0 0 0 1px rgba(0,0,0,.55), 0 0 calc(3px * var(--k)) rgba(0,0,0,.75);
  transform-origin: 50% 50%;
  will-change: transform, opacity;
}
.ow-dot {
  position:absolute; left:0; top:0;
  width: calc(2.2px * var(--k)); height: calc(2.2px * var(--k));
  margin-left: calc(-1.1px * var(--k)); margin-top: calc(-1.1px * var(--k));
  background:#fff; border-radius:50%;
  box-shadow: 0 0 0 1px rgba(0,0,0,.6), 0 0 calc(4px * var(--k)) rgba(0,0,0,.7);
  will-change: opacity, transform;
}
/* thin lower "shotgun" reference tick — reads as a real reticle, not a plus */
.ow-cross-ads { position:absolute; left:0; top:0; }

/* ============================================================ hitmarkers */
.ow-hit {
  position:absolute; left:50%; top:50%;
  width: calc(56px * var(--k)); height: calc(56px * var(--k));
  margin-left: calc(-28px * var(--k)); margin-top: calc(-28px * var(--k));
  will-change: transform, opacity;
}
.ow-hit svg { width:100%; height:100%; display:block; overflow:visible; }

/* =============================================== directional damage arcs */
.ow-dmg {
  position:absolute; left:50%; top:50%;
  width: calc(340px * var(--k)); height: calc(340px * var(--k));
  margin-left: calc(-170px * var(--k)); margin-top: calc(-170px * var(--k));
  will-change: transform, opacity;
}
.ow-dmg svg { width:100%; height:100%; display:block; overflow:visible; }

/* ============================================================ hurt state */
.ow-blood { position:absolute; inset:-7%; will-change: opacity, transform; }
.ow-blood-a {
  position:absolute; inset:0;
  background:
    radial-gradient(ellipse 78% 74% at 50% 50%, rgba(0,0,0,0) 62%, rgba(122,14,10,.30) 86%, rgba(74,8,5,.60) 100%);
  filter: url(#ow-warp);
}
.ow-blood-b {
  position:absolute; inset:0; opacity:.5; mix-blend-mode:multiply;
  background:
    radial-gradient(circle at 2% 22%,  rgba(96,10,8,.75) 0, rgba(96,10,8,0) 17%),
    radial-gradient(circle at 99% 58%, rgba(96,10,8,.7) 0, rgba(96,10,8,0) 15%),
    radial-gradient(circle at 26% 101%,rgba(88,10,8,.75) 0, rgba(88,10,8,0) 19%),
    radial-gradient(circle at 74% -2%, rgba(88,10,8,.7) 0, rgba(88,10,8,0) 18%);
  filter: url(#ow-warp);
}
.ow-desat { position:absolute; inset:0; backdrop-filter: saturate(.6) contrast(1.04) brightness(.97); }
.ow-hitflash { position:absolute; inset:0;
  background: radial-gradient(ellipse 90% 86% at 50% 50%, rgba(150,16,10,.22) 40%, rgba(160,18,12,.62) 100%);
  mix-blend-mode:screen; }
.ow-lowbeat {
  position:absolute; inset:0;
  background: radial-gradient(ellipse 76% 70% at 50% 50%, rgba(0,0,0,0) 64%, rgba(150,14,10,.34) 100%);
}

/* ==================================================== vitals (bottom centre)
   Name, armour and health on one dark plate, laid out like the player panel of
   T6-Battle-Royale by SoyRA (MIT). The plate keeps it readable over the gun. */
.ow-hud .ow-vitals.ow-vitals {
  position:absolute; left:50%; bottom: calc(14px * var(--k)); transform: translateX(-50%);
  width: calc(258px * var(--k)); padding: calc(5px * var(--k)) calc(7px * var(--k));
  background: rgba(0,0,0,.6);
}
.ow-hud .ow-vt-name.ow-vt-name { position:absolute; left:0; right:0; bottom:100%; padding-bottom: calc(3px * var(--k)); text-align:center;
  font-size: calc(12.5px * var(--k)); color:#fff; text-shadow: var(--sh-o1); }
.ow-vt-row { display:grid; grid-template-columns: calc(11px * var(--k)) 1fr calc(28px * var(--k)); align-items:center;
  column-gap: calc(6px * var(--k)); color:#fff; line-height:1; }
.ow-hud .ow-vt-row + .ow-vt-row { margin-top: calc(4px * var(--k)); }
.ow-vt-row svg { display:block; width:100%; }
.ow-vt-row b { font: 700 calc(12.5px * var(--k))/1 var(--fd); text-align:right; }
.ow-vt-row.arm { color:#59ccff; }
.ow-vt-segs { display:flex; gap: calc(2px * var(--k)); }
.ow-vt-segs span { flex:1; height: calc(6px * var(--k)); background: rgba(89,204,255,.22); }
.ow-vt-segs i { display:block; height:100%; background:#59ccff; transform-origin:left; }
.ow-vt-track { position:relative; height: calc(9px * var(--k)); background: rgba(255,255,255,.2); overflow:hidden; }
.ow-vt-track i { position:absolute; inset:0; background:#fff; transform-origin:left; will-change:transform; }
.ow-vt-track i.heal { background:#5fd46b; }
.ow-vitals.low .ow-vt-track i:not(.heal) { background:#ffc23a; } .ow-vitals.low .hp b { color:#ffc23a; }
.ow-vitals.crit .ow-vt-track i:not(.heal) { background:#ff4a38; } .ow-vitals.crit .hp b { color:#ff6a5a; }

/* ================================================================== ammo
   The whole block is ONE column of fixed width (--ammo-w) pinned to the right
   margin, so every row shares the same left edge and no row can ever grow
   sideways into another. Rows are explicit grids with an 8px gutter; the
   equipment counts get their own row above the weapon name rather than sharing
   the head row, which is what used to collide. */
.ow-ammo {
  position:absolute; right:var(--pad); bottom:var(--pad);
  --ammo-w: calc(168px * var(--k));
  --gut: calc(8px * var(--k));
  width: var(--ammo-w);
  text-align:right; line-height:1;
}
.ow-ammo-head {
  display:grid; grid-auto-flow:column; grid-auto-columns:max-content;
  justify-content:end; align-items:center;
  column-gap: var(--gut); margin-bottom:calc(var(--u) * 1.1);
}
.ow-ammo-name {
  font-size: calc(12.5px * var(--k)); letter-spacing:.22em;
  color: var(--ink); text-shadow: var(--sh-o1);
  white-space:nowrap; overflow:hidden; text-overflow:clip;
  max-width: calc(var(--ammo-w) - 52px * var(--k));
}
.ow-ammo-mode {
  font-size: calc(9.5px * var(--k)); letter-spacing:.2em; color: var(--ink-2);
  border:1px solid var(--hair); padding: calc(1.5px * var(--k)) calc(4px * var(--k));
  background: rgba(6,10,13,.34);
  text-shadow: var(--sh-hard); white-space:nowrap;
}
.ow-ammo-row {
  display:grid; grid-auto-flow:column; grid-auto-columns:max-content;
  justify-content:end; align-items:baseline;
  column-gap: calc(var(--gut) * .55);
}
.ow-ammo-cur {
  font-family: var(--fd);
  font-size: calc(56px * var(--k)); font-weight:700; letter-spacing:.02em;
  color: var(--ink); text-shadow: var(--o2), 0 0 calc(16px * var(--k)) rgba(0,0,0,.55);
  will-change: color, transform;
}
.ow-ammo-sep { font-size: calc(20px * var(--k)); color: var(--ink-3); font-weight:400;
  text-shadow: var(--sh-o1); }
.ow-ammo-res { font-family: var(--fd); font-size: calc(24px * var(--k)); color: var(--ink-2);
  text-shadow: var(--sh-o1); }
.ow-ammo-low .ow-ammo-cur { color: var(--amber); }
.ow-ammo-empty .ow-ammo-cur { color: var(--red); }

.ow-mag {
  display:flex; justify-content:flex-end; gap: calc(1.6px * var(--k));
  margin-top: calc(var(--u) * 1.1);
}
.ow-mag b {
  display:block; width: calc(2.6px * var(--k)); height: calc(10px * var(--k));
  background: var(--ink); box-shadow: 0 0 0 1px rgba(4,8,11,.75);
}
/* spent rounds read as an empty *socket*, not a pale ghost: a dark well is the
   only thing that survives gravel at this size */
.ow-mag b.off { background: rgba(6,10,13,.62); box-shadow: 0 0 0 1px rgba(0,0,0,.5), inset 0 0 0 1px rgba(255,255,255,.07); }
.ow-mag b.warn { background: var(--amber); }

.ow-reload {
  margin-top: calc(var(--u) * 1.6);
  font-size: calc(10.5px * var(--k)); letter-spacing:.28em; color: var(--amber);
  text-shadow: var(--sh-o1);
}
.ow-reload-bar {
  margin-top: calc(var(--u) * .8); margin-left:auto; margin-right:0;
  width: calc(86px * var(--k)); height: calc(2.5px * var(--k));
  background: rgba(6,10,13,.7); box-shadow: 0 0 0 1px rgba(0,0,0,.4);
}
.ow-reload-bar i { display:block; height:100%; width:0; background: var(--amber); transform-origin:left; }

/* equipment: its own row, in flow, above the weapon name */
.ow-equip {
  display:grid; grid-auto-flow:column; grid-auto-columns:max-content;
  justify-content:end; align-items:center;
  column-gap: calc(var(--gut) * 2); margin-bottom: calc(var(--u) * 1.4);
}
.ow-slot {
  display:grid; grid-auto-flow:column; grid-auto-columns:max-content;
  align-items:center; column-gap: var(--gut); opacity:.9;
}
.ow-slot svg { width: calc(13px * var(--k)); height: calc(16.5px * var(--k)); display:block;
  filter: drop-shadow(0 0 calc(2px * var(--k)) rgba(0,0,0,.95)); }
.ow-slot span { font-size: calc(11px * var(--k)); color: var(--ink-2); text-shadow: var(--sh-o1);
  min-width: calc(7px * var(--k)); text-align:left; }
.ow-slot.empty { opacity:.34; }

/* ============================================================== killfeed */
.ow-killfeed {
  position:absolute; right:var(--pad); top:calc(var(--pad) + var(--u) * 2);
  display:flex; flex-direction:column; align-items:flex-end;
  gap: calc(var(--u) * 1.1);
}
/* Rows sit in the top right, which in daylight is sky: the scrim has to be
   dark and dense enough to matter (58%), feathered only at the far end so it
   dissolves instead of terminating in a rectangle. */
.ow-kf-row {
  position:relative;
  display:flex; align-items:center; gap: calc(var(--u) * 1.6);
  font-size: calc(13.5px * var(--k)); letter-spacing:.09em;
  padding: calc(var(--u) * .8) calc(var(--u) * 1.5);
  border-right: calc(2px * var(--k)) solid rgba(255,255,255,.18);
  text-shadow: var(--sh-o1);
  will-change: transform, opacity;
}
.ow-kf-row::before {
  content:''; position:absolute; inset:0; z-index:-1;
  background: rgba(5,9,12,.58);
  -webkit-mask-image: linear-gradient(to right, rgba(0,0,0,0) 0%, #000 22%, #000 100%);
          mask-image: linear-gradient(to right, rgba(0,0,0,0) 0%, #000 22%, #000 100%);
}
.ow-kf-row.mine::before { background: rgba(26,17,3,.66); }
.ow-kf-row.mine { border-right-color: var(--amber); }
.ow-kf-a { color: var(--friend); }
.ow-kf-v { color: var(--enemy); }
.ow-kf-row.mine .ow-kf-a { color: #fff; }
.ow-kf-w { display:flex; align-items:center; gap:calc(var(--u) * .8); opacity:.9; }
.ow-kf-w svg { width: calc(31px * var(--k)); height: calc(12px * var(--k)); display:block;
  filter: drop-shadow(0 1px 1px rgba(0,0,0,.9)); }
.ow-kf-hs svg { width: calc(12px * var(--k)); height: calc(12px * var(--k)); display:block;
  filter: drop-shadow(0 1px 1px rgba(0,0,0,.9)); }

/* =============================================================== compass */
.ow-compass {
  position:absolute; left:50%; top:calc(var(--pad) * .7);
  width: calc(470px * var(--k)); height: calc(41px * var(--k));
  transform: translateX(-50%);
  -webkit-mask-image: linear-gradient(to right, transparent, #000 16%, #000 84%, transparent);
          mask-image: linear-gradient(to right, transparent, #000 16%, #000 84%, transparent);
  overflow:hidden;
}
/* Scrim: 45% dark behind the tape, feathered horizontally over the outer 20%
   at each end so it dissolves rather than terminating in a rectangle, and
   rolled off at the very top and bottom edge. The previous 23-29% version was
   too weak to do anything at all against blown cloud — grey cardinals on white
   sky, unreadable. The glyphs additionally carry a symmetric dark outline. */
.ow-compass::before {
  content:''; position:absolute; inset:0;
  background: linear-gradient(to bottom,
    rgba(3,6,9,0) 0%, rgba(3,6,9,.45) 20%, rgba(3,6,9,.45) 66%,
    rgba(3,6,9,.20) 88%, rgba(3,6,9,0) 100%);
  -webkit-mask-image: linear-gradient(to right, rgba(0,0,0,0) 0%, #000 20%, #000 80%, rgba(0,0,0,0) 100%);
          mask-image: linear-gradient(to right, rgba(0,0,0,0) 0%, #000 20%, #000 80%, rgba(0,0,0,0) 100%);
}
/* NO will-change:transform HERE — deliberate, do not "optimise" it back.
   It promoted the strip to its own composited layer, and a composited layer is
   rasterised ONCE at whatever sub-pixel raster translation its transform happened
   to have at the moment the compositor first rastered it; later transform changes
   only move the cached texture. That moment is wall-clock bound, so the anti-
   aliasing of all 144 ticks and the cardinal labels depended on how long boot took
   — the single remaining reason enabling shader pre-warm shifted pixels after the
   capture harness was made frame-deterministic (~0.06% of pixels, up to 70/255,
   confined to this strip). Unpromoted, the strip is repainted from its current
   transform every frame, which is a pure function of heading. The paint is a
   470x41 css-px band; the hint was not buying anything measurable. */
.ow-compass-strip { position:absolute; left:0; top:0; height:100%; }
.ow-tick {
  position:absolute; top: calc(19px * var(--k));
  width:1px; background: rgba(255,255,255,.7);
  height: calc(4px * var(--k));
  box-shadow: 0 0 0 1px rgba(4,8,11,.6), 0 0 calc(2px * var(--k)) rgba(0,0,0,.9);
}
.ow-tick.maj { height: calc(7.5px * var(--k)); width: calc(1.5px * var(--k)); background: rgba(255,255,255,.95); }
.ow-tick-l {
  position:absolute; top: calc(1px * var(--k)); transform: translateX(-50%);
  font-size: calc(13.5px * var(--k)); letter-spacing:.1em; font-weight:700;
  color: #fff; text-shadow: var(--sh-o1);
}
.ow-tick-l.sub { font-size: calc(10px * var(--k)); font-weight:700; color: rgba(233,243,249,.9);
  top: calc(3.5px * var(--k)); }
.ow-compass-base {
  position:absolute; left:0; right:0; top: calc(18px * var(--k)); height:1px;
  background: linear-gradient(to right, transparent, rgba(255,255,255,.4), transparent);
  box-shadow: 0 1px 0 rgba(4,8,11,.5);
}
.ow-compass-caret {
  position:absolute; left:50%; top:calc(12.5px * var(--k)); transform:translateX(-50%);
  width:0; height:0;
  border-left: calc(4.5px * var(--k)) solid transparent;
  border-right: calc(4.5px * var(--k)) solid transparent;
  border-top: calc(5.5px * var(--k)) solid var(--amber);
  filter: drop-shadow(0 1px 2px rgba(0,0,0,.95));
}
.ow-compass-obj {
  position:absolute; top: calc(28px * var(--k)); transform:translateX(-50%);
  font-size: calc(9.5px * var(--k)); letter-spacing:.06em;
  width: calc(13px * var(--k)); height: calc(13px * var(--k));
  display:flex; align-items:center; justify-content:center;
  color:#08161c; background: var(--cyan);
  box-shadow: 0 1px 2px rgba(0,0,0,.8);
  will-change: transform;
}

/* ============================================================= match bar */
.ow-match {
  position:absolute; left:50%; top:calc(var(--pad) * .7 + 45px * var(--k));
  transform: translateX(-50%);
  display:flex; align-items:center; gap: calc(var(--u) * 2.5);
  font-size: calc(11px * var(--k)); letter-spacing:.18em;
  color: var(--ink); text-shadow: var(--sh);
  background: rgba(10,14,17,.6);
}
.ow-match b { font-family: var(--fd); font-size: calc(19px * var(--k)); font-weight:700;
  letter-spacing:.04em; }
.ow-match .us, .ow-match .them { min-width: calc(46px * var(--k)); padding: calc(3px * var(--k)) calc(8px * var(--k)); text-align:center;
  color:#fff; background: linear-gradient(to right, rgba(38,104,160,.9), rgba(60,140,205,.9)); }
.ow-match .them { background: linear-gradient(to left, rgba(150,44,30,.9), rgba(205,72,52,.9)); }
.ow-match .clock { color: var(--ink); font-variant-numeric: tabular-nums; }
.ow-match .sep { display:none; width:1px; height: calc(11px * var(--k)); background: var(--hair); }

/* =============================================================== minimap */
.ow-minimap {
  position:absolute; left:var(--pad); top:var(--pad);
  width: calc(178px * var(--k)); height: calc(178px * var(--k));
}
/* scrim — a soft dark plate a few px larger than the widget so the map sits on
   the frame instead of floating on top of it. Behind the canvas, so it only
   reads in the margin, under the corner brackets and the N / zone labels. */
.ow-minimap::before {
  content:''; position:absolute;
  inset: calc(-7px * var(--k));
  border-radius: calc(10px * var(--k));
  background: rgba(4,8,11,.07);
  box-shadow: 0 0 calc(16px * var(--k)) calc(6px * var(--k)) rgba(4,8,11,.05);
  pointer-events:none;
}
/* The panel used to be the darkest thing in a frame whose sky tops out at 236,
   which pulled the eye straight into the corner. Its plate now sits in the
   mid-lows (see minimap.js) and the drop shadow is lighter to match. */
.ow-minimap canvas {
  position:absolute; inset:0; width:100%; height:100%; display:block;
  border-radius: calc(4px * var(--k));
  box-shadow: inset 0 0 0 1px rgba(196,220,238,.16), 0 calc(2px * var(--k)) calc(10px * var(--k)) rgba(0,0,0,.3);
}
.ow-mm-corner { position:absolute; width:calc(9px * var(--k)); height:calc(9px * var(--k)); }
.ow-mm-corner::before, .ow-mm-corner::after { content:''; position:absolute; background:rgba(255,255,255,.32); }
.ow-mm-corner::before { width:100%; height:1px; }
.ow-mm-corner::after { width:1px; height:100%; }
.ow-mm-corner.tl { left:calc(-1px * var(--k)); top:calc(-1px * var(--k)); }
.ow-mm-corner.tr { right:calc(-1px * var(--k)); top:calc(-1px * var(--k)); }
.ow-mm-corner.tr::before { right:0; } .ow-mm-corner.tr::after { right:0; }
.ow-mm-corner.bl { left:calc(-1px * var(--k)); bottom:calc(-1px * var(--k)); }
.ow-mm-corner.bl::before { bottom:0; }
.ow-mm-corner.br { right:calc(-1px * var(--k)); bottom:calc(-1px * var(--k)); }
.ow-mm-corner.br::before { bottom:0; right:0; } .ow-mm-corner.br::after { right:0; }
.ow-mm-n {
  position:absolute; left:50%; top:calc(-13px * var(--k)); transform:translateX(-50%);
  font-size: calc(9.5px * var(--k)); letter-spacing:.2em; color:var(--ink-2); text-shadow:var(--sh);
}
.ow-mm-tag {
  position:absolute; left:0; top:calc(100% + var(--u)); display:flex; gap:calc(var(--u)*1.5);
  font-size: calc(9.5px * var(--k)); letter-spacing:.2em; color:var(--ink-3); text-shadow:var(--sh);
}

/* ========================================================= world markers */
.ow-mk {
  position:absolute; left:0; top:0;
  display:flex; flex-direction:column; align-items:center;
  will-change: transform, opacity;
}
.ow-mk-glyph { position:relative; width:calc(16px * var(--k)); height:calc(16px * var(--k)); }
.ow-mk-glyph svg { position:absolute; inset:0; width:100%; height:100%; display:block; overflow:visible;
  filter: drop-shadow(0 1px 2px rgba(0,0,0,.85)); }
.ow-mk-letter {
  position:absolute; inset:0; display:flex; align-items:center; justify-content:center;
  font-size: calc(9.5px * var(--k)); color:#08161c; font-weight:700;
}
.ow-mk-dist {
  margin-top: calc(var(--u) * .6);
  font-size: calc(10px * var(--k)); letter-spacing:.12em; color: var(--ink);
  text-shadow: var(--sh);
}
.ow-mk-name { font-size: calc(9px * var(--k)); letter-spacing:.18em; color: var(--ink-2); text-shadow:var(--sh); }
.ow-mk.threat .ow-mk-dist { color: var(--red); }

/* grenade danger */
.ow-nade { position:absolute; left:0; top:0; will-change: transform, opacity; }
.ow-nade-ring {
  position:absolute; left:50%; top:50%; width:calc(30px * var(--k)); height:calc(30px * var(--k));
  margin:calc(-15px * var(--k)) 0 0 calc(-15px * var(--k));
  border: calc(1.5px * var(--k)) solid var(--red); border-radius:50%;
  will-change: transform, opacity;
}
.ow-nade-core {
  position:absolute; left:50%; top:50%; width:calc(15px * var(--k)); height:calc(15px * var(--k));
  margin:calc(-7.5px * var(--k)) 0 0 calc(-7.5px * var(--k));
}
.ow-nade-core svg { width:100%; height:100%; display:block; filter:drop-shadow(0 1px 2px rgba(0,0,0,.9)); }
.ow-nade-label {
  position:absolute; left:50%; top:calc(13px * var(--k)); transform:translateX(-50%);
  font-size: calc(9px * var(--k)); letter-spacing:.24em; color:var(--red); white-space:nowrap;
  text-shadow: var(--sh);
}

/* ======================================================== damage numbers */
.ow-dn {
  position:absolute; left:0; top:0; font-family: var(--fd);
  font-size: calc(17px * var(--k)); font-weight:700; letter-spacing:.03em;
  color: var(--ink); text-shadow: 0 1px 2px rgba(0,0,0,.95), 0 0 calc(8px * var(--k)) rgba(0,0,0,.6);
  will-change: transform, opacity;
}
.ow-dn.hs   { color: var(--amber); font-size: calc(21px * var(--k)); }
.ow-dn.kill { color: var(--red);   font-size: calc(23px * var(--k)); }
.ow-dn.armour { color: var(--cyan); }

/* ================================================================ prompt */
.ow-hud .ow-prompt.ow-prompt {
  position:absolute; left:50%; top:63%;
  transform: translate(-50%,-50%);
  min-width: calc(260px * var(--k)); padding: calc(6px * var(--k)) calc(16px * var(--k)) calc(7px * var(--k));
  background: rgba(0,0,0,.66); border-left: calc(4px * var(--k)) solid #ffc23a;
  text-align:center; line-height:1.25;
  will-change: opacity, transform;
}
.ow-prompt-row { display:flex; align-items:center; justify-content:center; gap: calc(6px * var(--k));
  font-size: calc(12.5px * var(--k)); color:#fff; }
.ow-hud .ow-prompt .ow-key.ow-key {
  min-width: calc(17px * var(--k)); height: calc(17px * var(--k)); padding: 0 calc(4px * var(--k));
  display:flex; align-items:center; justify-content:center;
  font-size: calc(11.5px * var(--k)); line-height:1; color:#ffd36a;
  border: 1px solid #e9b23c; background: rgba(0,0,0,.6);
}
.ow-hud .ow-prompt .ow-prompt-txt.ow-prompt-txt { font: 700 calc(19px * var(--k))/1.15 var(--fd); letter-spacing:.02em; margin-top: calc(2px * var(--k)); }
.ow-prompt-sub { font-size: calc(11.5px * var(--k)); color:#dfe6ea; }
.ow-hud .ow-prompt .ow-prompt-bar { height: calc(3px * var(--k)); margin-top: calc(6px * var(--k)); background: rgba(255,255,255,.18); }
.ow-prompt-bar i { display:block; height:100%; background:#fff; transform-origin:left; transform:scaleX(0); }

/* ================================================================ banner */
.ow-banner {
  position:absolute; left:50%; top:31%;
  transform: translate(-50%,-50%);
  text-align:center;
  /* wide side padding on purpose: the scrim's outer 20% is a feather, so the
     band has to be substantially wider than the type for the type to sit on
     the solid part of it */
  padding: calc(var(--u) * 4) calc(var(--u) * 30);
  will-change: opacity, transform;
}
/* A soft radial haze over a blown sky does nothing except add milk: at 62% in
   the middle and 0 at the edge, its average density is far too low to seat white
   type on a 236-luma cloud. This is a flat 60% dark band, feathered across the
   outer 20% at each end (and rolled off top/bottom so it is a band, not a box). */
.ow-banner::before {
  content:''; position:absolute; inset:0; z-index:-1;
  background: linear-gradient(to bottom,
    rgba(4,7,10,0) 0%, rgba(4,7,10,.60) 20%, rgba(4,7,10,.60) 80%, rgba(4,7,10,0) 100%);
  -webkit-mask-image: linear-gradient(to right, rgba(0,0,0,0) 0%, #000 20%, #000 80%, rgba(0,0,0,0) 100%);
          mask-image: linear-gradient(to right, rgba(0,0,0,0) 0%, #000 20%, #000 80%, rgba(0,0,0,0) 100%);
}
.ow-banner-t {
  font-family: var(--fd);
  font-size: calc(30px * var(--k)); letter-spacing:.3em; font-weight:700;
  text-shadow: var(--sh-o2);
}
.ow-banner-s {
  margin-top: calc(var(--u) * 1.4);
  font-size: calc(12px * var(--k)); letter-spacing:.3em; color: var(--amber); font-weight:700;
  text-shadow: var(--sh-o1);
}
.ow-banner-rule {
  margin: calc(var(--u) * 1.4) auto 0; width: calc(120px * var(--k)); height:1px;
  background: linear-gradient(to right, transparent, rgba(255,255,255,.5), transparent);
}

/* ================================================================== menu */
.ow-menu {
  position:absolute; inset:0; pointer-events:auto;
  background: linear-gradient(105deg, rgba(4,6,8,.90) 0%, rgba(4,6,8,.72) 46%, rgba(4,6,8,.42) 100%);
  backdrop-filter: blur(calc(9px * var(--k))) saturate(.7) brightness(.8);
  opacity:0; will-change: opacity;
}
.ow-menu-inner {
  position:absolute; left: calc(var(--u) * 22); top:50%;
  transform: translateY(-50%);
  width: calc(520px * var(--k));
  padding-left: calc(var(--u) * 4.5);
  border-left: calc(2px * var(--k)) solid var(--amber);
}
.ow-menu h1 {
  font-family: var(--fd);
  font-size: calc(46px * var(--k)); font-weight:700; letter-spacing:.3em;
  text-shadow: 0 2px 6px rgba(0,0,0,.8);
}
.ow-menu .sub {
  margin-top: calc(var(--u) * 1.2); font-size: calc(10px * var(--k));
  letter-spacing:.28em; color: var(--ink-3);
}
.ow-menu .rule {
  margin: calc(var(--u) * 5) 0 calc(var(--u) * 2); height:1px;
  background: linear-gradient(to right, rgba(255,255,255,.28), rgba(255,255,255,0));
}
.ow-row {
  display:flex; align-items:center; justify-content:space-between;
  gap: calc(var(--u) * 4); padding: calc(var(--u) * 3.2) 0;
  border-bottom: 1px solid var(--hair-2);
}
.ow-row > .name { font-size: calc(11.5px * var(--k)); letter-spacing:.2em; color: var(--ink); }
.ow-row > .val { font-family: var(--fm); font-size: calc(11px * var(--k)); color: var(--amber);
  letter-spacing:.04em; min-width: calc(46px * var(--k)); text-align:right; }
.ow-seg { display:flex; gap:0; }
.ow-seg button {
  appearance:none; border:1px solid var(--hair); border-right:0; background:rgba(255,255,255,.03);
  color: var(--ink-2); font-family:var(--ff); font-weight:600; text-transform:uppercase;
  font-size: calc(10px * var(--k)); letter-spacing:.16em;
  padding: calc(var(--u) * 1.3) calc(var(--u) * 2.2);
  cursor:pointer; position:relative; transition: color .12s, background .12s;
}
.ow-seg button:last-child { border-right:1px solid var(--hair); }
.ow-seg button:hover { color: var(--ink); background: rgba(255,255,255,.07); }
.ow-seg button.on { color:#0b0d0f; background: var(--ink); }
.ow-slider { position:relative; width: calc(190px * var(--k)); height: calc(18px * var(--k)); }
.ow-slider .track {
  position:absolute; left:0; right:0; top:50%; height: calc(2px * var(--k));
  transform: translateY(-50%); background: rgba(255,255,255,.16);
}
.ow-slider .fill {
  position:absolute; left:0; top:50%; height: calc(2px * var(--k));
  transform: translateY(-50%); background: var(--amber);
}
.ow-slider .knob {
  position:absolute; top:50%; width: calc(9px * var(--k)); height: calc(9px * var(--k));
  background: var(--amber); transform: translate(-50%,-50%) rotate(45deg);
  box-shadow: 0 0 calc(6px * var(--k)) rgba(255,176,42,.5);
}
.ow-slider input {
  position:absolute; inset:0; width:100%; height:100%; margin:0;
  appearance:none; background:transparent; cursor:pointer; opacity:0;
}
.ow-btns { margin-top: calc(var(--u) * 5); display:flex; gap: calc(var(--u) * 2.5); }
.ow-btn {
  appearance:none; border:1px solid var(--hair); background: rgba(255,255,255,.04);
  color: var(--ink); font-family: var(--ff); font-weight:600; text-transform:uppercase;
  font-size: calc(11px * var(--k)); letter-spacing:.2em;
  padding: calc(var(--u) * 2.2) calc(var(--u) * 5);
  cursor:pointer; transition: background .12s, border-color .12s;
}
.ow-btn:hover { background: rgba(255,255,255,.1); border-color: rgba(255,255,255,.4); }
.ow-btn.primary { background: var(--amber); border-color: var(--amber); color:#100b02; }
.ow-btn.primary:hover { background:#ffc251; }
.ow-menu .hint {
  margin-top: calc(var(--u) * 4); font-size: calc(9.5px * var(--k));
  letter-spacing:.2em; color: var(--ink-3);
}

/* ============================================= deploy lobby (CODM-style) */
.ow-lobby {
  position:absolute; inset:0; z-index:40;
  pointer-events:none;
  background: transparent;
  font-family: var(--ff);
  opacity:0; will-change:opacity;
  overflow:hidden;
  user-select:none;
}
.ow-lobby-drag {
  position:absolute; inset:0; z-index:1; pointer-events:auto; cursor:grab;
}
.ow-lobby-drag:active { cursor:grabbing; }
.codm-top, .codm-left, .codm-right, .codm-bottom-mid, .codm-start-area, .ff-drawer-wrap {
  position:absolute; z-index:5; pointer-events:auto;
}

/* Top Bar */
.codm-top {
  top: calc(10px * var(--k)); left: calc(14px * var(--k)); right: calc(14px * var(--k));
  display:flex; align-items:flex-start; justify-content:space-between;
}
.codm-profile {
  display:flex; align-items:center; gap: calc(8px * var(--k));
  background: linear-gradient(90deg, rgba(16,22,34,.88) 0%, rgba(18,26,40,.65) 100%);
  border:1px solid rgba(255,255,255,.22); padding: calc(4px * var(--k)) calc(12px * var(--k)) calc(4px * var(--k)) calc(4px * var(--k));
  cursor:pointer;
}
.codm-av {
  width: calc(38px * var(--k)); height: calc(38px * var(--k));
  background: linear-gradient(135deg, #b8253e, #1a243a);
  border:1px solid rgba(255,210,80,.7);
  display:flex; align-items:center; justify-content:center;
  font-family:var(--fd); font-weight:900; font-size: calc(15px * var(--k)); color:#ffe066;
}
.codm-prof-col { display:flex; flex-direction:column; gap: calc(2px * var(--k)); min-width: calc(110px * var(--k)); }
.codm-name { font-family:var(--fd); font-size: calc(13px * var(--k)); font-weight:700; color:#fff; letter-spacing:.05em; }
.codm-lv-row { display:flex; align-items:center; gap: calc(5px * var(--k)); font-family:var(--fm); font-size: calc(10px * var(--k)); color:#ffe044; font-weight:700; }
.codm-xp-bar { height: calc(4px * var(--k)); width:100%; background: rgba(255,255,255,.2); }
.codm-xp-fill { height:100%; background:#ffe02b; }

.codm-top-right { display:flex; align-items:center; gap: calc(8px * var(--k)); }
.codm-curr {
  display:flex; align-items:center; gap: calc(5px * var(--k));
  background: rgba(12,18,28,.8); border:1px solid rgba(255,255,255,.2);
  padding: calc(4px * var(--k)) calc(10px * var(--k));
  font-family:var(--fm); font-size: calc(11.5px * var(--k)); font-weight:700; color:#fff; cursor:pointer;
}
.codm-c-ico {
  display:inline-flex; align-items:center; justify-content:center;
  width: calc(16px * var(--k)); height: calc(16px * var(--k));
  background:#2a3444; border:1px solid #ffd24d; color:#ffd24d; font-size: calc(9.5px * var(--k)); font-weight:900;
}
.codm-cp-ico {
  display:inline-flex; align-items:center; justify-content:center;
  width: calc(16px * var(--k)); height: calc(16px * var(--k)); border-radius:50%;
  background: radial-gradient(circle, #ffe466, #d98e00); color:#201000; font-size: calc(8.5px * var(--k)); font-weight:900;
}
.codm-plus {
  width: calc(26px * var(--k)); height: calc(26px * var(--k));
  background:#ffe02b; color:#181000; border:0; font-weight:900; font-size: calc(16px * var(--k)); cursor:pointer;
}
.codm-ico-btn {
  position:relative; appearance:none; border:1px solid rgba(255,255,255,.2); background: rgba(14,20,32,.78);
  color:#fff; width: calc(30px * var(--k)); height: calc(28px * var(--k));
  display:inline-flex; align-items:center; justify-content:center; cursor:pointer; font-size: calc(13px * var(--k));
}
.codm-ico-btn:hover { border-color:#ffe02b; color:#ffe02b; }
.codm-badge-num {
  position:absolute; top:-4px; right:-4px; background:#e62838; color:#fff;
  font-family:var(--fm); font-size: calc(7.5px * var(--k)); padding: 0 4px; font-weight:700;
}
.codm-ping {
  font-family:var(--fm); font-size: calc(9.5px * var(--k)); color:#58ffa8;
  background: rgba(8,28,22,.82); border:1px solid rgba(88,255,168,.4); padding: calc(4px * var(--k)) calc(7px * var(--k));
}

/* Left Vertical Event/Store Banners */
.codm-left {
  top: calc(64px * var(--k)); left: calc(14px * var(--k)); bottom: calc(14px * var(--k));
  width: calc(146px * var(--k)); display:flex; flex-direction:column; gap: calc(8px * var(--k));
}
.codm-banner-card {
  position:relative; appearance:none; border:1px solid rgba(255,255,255,.28); cursor:pointer;
  text-align:left; padding: calc(8px * var(--k)) calc(10px * var(--k));
  height: calc(56px * var(--k)); display:flex; flex-direction:column; justify-content:flex-end;
  color:#fff; overflow:hidden; transition: transform .12s, border-color .12s;
}
.codm-banner-card:hover, .codm-banner-card.on { transform: translateX(3px); border-color:#ffe02b; }
.codm-banner-card * { pointer-events:none; }
.codm-banner-card.draw { background: linear-gradient(135deg, #a83c0c 0%, #3a120a 55%, #e86c1a 100%); }
.codm-banner-card.bp { background: linear-gradient(135deg, #27446b 0%, #6698c8 60%, #1d2a44 100%); }
.codm-banner-card.heist { background: linear-gradient(135deg, #242b38 0%, #484f5c 50%, #9c1a26 100%); }
.codm-banner-card.box { background: linear-gradient(135deg, #321244 0%, #9e1b72 60%, #16182a 100%); height: calc(46px * var(--k)); }
.codm-bc-tag {
  position:absolute; top:3px; left:4px; background:#e62232; color:#fff;
  font-family:var(--fm); font-size: calc(7.5px * var(--k)); padding: 1px 4px; font-weight:700;
}
.codm-bc-tier {
  position:absolute; top:6px; right:8px; background: rgba(10,18,30,.85); border:1px solid #88d8ff;
  font-family:var(--fd); font-size: calc(10px * var(--k)); color:#fff; padding: 1px 6px; font-weight:700;
}
.codm-bc-title { font-family:var(--fd); font-size: calc(14px * var(--k)); font-weight:900; letter-spacing:.06em; text-shadow:0 1px 4px #000; }
.codm-bc-sub { font-family:var(--fm); font-size: calc(8px * var(--k)); color:#ffd866; }

.codm-store-card {
  margin-top:auto; position:relative; appearance:none; cursor:pointer;
  height: calc(50px * var(--k)); background: rgba(16,22,34,.88);
  border:1px solid rgba(255,255,255,.3); border-bottom: calc(3px * var(--k)) solid #ffe02b;
  display:flex; align-items:center; justify-content:center; gap: calc(8px * var(--k));
  color:#fff; font-family:var(--fd); font-size: calc(17px * var(--k)); font-weight:900; letter-spacing:.1em;
}
.codm-store-card:hover { background: rgba(255,224,43,.2); border-color:#ffe02b; }

/* Bottom Center Chat + CODM Tabs */
.codm-bottom-mid {
  left: 50%; bottom: calc(14px * var(--k)); transform: translateX(-52%);
  display:flex; flex-direction:column; gap: calc(6px * var(--k)); align-items:stretch;
}
.codm-chat-row { display:flex; align-items:center; gap: calc(6px * var(--k)); }
.codm-chat-pill {
  flex:1; background: rgba(12,18,30,.76); border:1px solid rgba(255,255,255,.22);
  padding: calc(5px * var(--k)) calc(10px * var(--k)); color:#e6eef8;
  font-family:var(--fm); font-size: calc(9.5px * var(--k)); cursor:pointer;
  white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width: calc(320px * var(--k));
}
.codm-chat-pill b { color:#ffe02b; }
.codm-team-btn {
  appearance:none; border:1px solid rgba(255,255,255,.3); background: rgba(16,24,38,.86);
  color:#fff; font-family:var(--fd); font-size: calc(12px * var(--k)); font-weight:700;
  letter-spacing:.08em; padding: calc(5px * var(--k)) calc(12px * var(--k)); cursor:pointer;
}
.codm-team-btn:hover { border-color:#ffe02b; color:#ffe02b; }

.codm-dock-tabs { display:flex; gap: calc(6px * var(--k)); }
.codm-dock-btn {
  width: calc(106px * var(--k)); height: calc(46px * var(--k));
  appearance:none; cursor:pointer;
  background: rgba(14,20,32,.86); border:1px solid rgba(255,255,255,.28);
  border-bottom: calc(3px * var(--k)) solid rgba(255,224,43,.85);
  color:#e8f0fa; display:flex; flex-direction:column; align-items:center; justify-content:center; gap: 2px;
  font-family:var(--fd); font-size: calc(11.5px * var(--k)); font-weight:700; letter-spacing:.08em;
}
.codm-dock-btn:hover, .codm-dock-btn.on { background: rgba(255,224,43,.22); color:#ffe02b; border-color:#ffe02b; }
.codm-dock-btn * { pointer-events:none; }

/* Right Mode Stack & Deploy */
.codm-right {
  top: calc(74px * var(--k)); right: calc(14px * var(--k)); bottom: calc(14px * var(--k));
  width: calc(176px * var(--k)); display:flex; flex-direction:column; gap: calc(8px * var(--k));
}
.codm-mode-card {
  position:relative; appearance:none; cursor:pointer; text-align:center;
  height: calc(56px * var(--k)); border:1px solid rgba(255,255,255,.32);
  display:flex; flex-direction:column; justify-content:flex-end; padding: calc(5px * var(--k)) calc(8px * var(--k));
  color:#fff; transition: transform .12s, border-color .12s;
}
.codm-mode-card:hover, .codm-mode-card.on { transform: translateX(-3px); border-color:#ffe02b; box-shadow: 0 0 14px rgba(255,224,43,.35); }
.codm-mode-card * { pointer-events:none; }
.codm-mode-card.rk { background: linear-gradient(135deg, #1b4d8c 0%, #c83e1b 100%); height: calc(64px * var(--k)); }
.codm-mode-card.mp { background: linear-gradient(135deg, #543e16 0%, #1c2432 100%); }
.codm-mode-card.br { background: linear-gradient(135deg, #324a2c 0%, #1e2a28 100%); }
.codm-mode-card.zb { background: linear-gradient(135deg, #19264a 0%, #3a1a5e 100%); }
.codm-mc-title { font-family:var(--fd); font-size: calc(13.5px * var(--k)); font-weight:900; letter-spacing:.08em; text-shadow:0 1px 4px #000; }
.codm-mc-sub { font-family:var(--fm); font-size: calc(8px * var(--k)); color:#ffe066; }

.codm-247-pill {
  background: rgba(18,24,36,.88); border:1px solid rgba(255,224,43,.65);
  color:#ffe02b; font-family:var(--fd); font-size: calc(11px * var(--k)); font-weight:700;
  text-align:center; padding: calc(4px * var(--k)); cursor:pointer;
}
.codm-start-btn {
  margin-top:auto; height: calc(50px * var(--k)); appearance:none; cursor:pointer;
  background: linear-gradient(180deg, #ffe548 0%, #ffc400 58%, #e09800 100%);
  border:1px solid #fff6b0; color:#181000;
  font-family:var(--fd); font-size: calc(22px * var(--k)); font-weight:900; letter-spacing:.12em;
  box-shadow: 0 0 20px rgba(255,204,20,.55);
}
.codm-start-btn:hover { filter: brightness(1.08); transform: translateY(-1px); }

/* Floating Feature Drawer */
.ff-drawer-wrap {
  inset: calc(56px * var(--k)) calc(202px * var(--k)) calc(112px * var(--k)) calc(174px * var(--k));
  display:none; flex-direction:column; z-index: 9;
  background: linear-gradient(135deg, rgba(12,18,30,.95) 0%, rgba(20,28,44,.93) 100%);
  border:1px solid rgba(255,255,255,.28); border-top: calc(3px * var(--k)) solid #ffe02b;
  box-shadow: 0 14px 44px rgba(0,6,18,.84);
  backdrop-filter: blur(10px);
  overflow:hidden;
}
.ff-drawer-wrap.open { display:flex; }
.ff-drawer-hdr {
  display:flex; align-items:center; justify-content:space-between;
  padding: calc(10px * var(--k)) calc(16px * var(--k));
  border-bottom: 1px solid rgba(255,255,255,.15); flex-shrink:0;
}
.ff-drawer-title { font-family:var(--fd); font-size: calc(20px * var(--k)); font-weight:900; letter-spacing:.12em; color:#ffe02b; }
.ff-drawer-close {
  appearance:none; border:1px solid rgba(255,255,255,.35); background: rgba(255,255,255,.08);
  color:#fff; font-family:var(--fm); font-size: calc(11px * var(--k)); cursor:pointer;
  padding: calc(4px * var(--k)) calc(12px * var(--k));
}
.ff-drawer-close:hover { background:#e62838; border-color:#e62838; }
.ff-drawer-body { flex:1; min-height:0; overflow-y:auto; padding: calc(14px * var(--k)) calc(16px * var(--k)); }

.ow-tab-pane { display:none; }
.ow-tab-pane.on { display:block; }
.ow-two-col { display:grid; grid-template-columns: 1.25fr 1fr; gap: calc(var(--u) * 4); }
.ow-map-card *, .ow-wep-card *, .ow-mode-btn *, .ow-bot-btn *, .ow-store-card .ow-sc-head * { pointer-events: none; }
.ow-lobby-panel { display:flex; flex-direction:column; gap: calc(var(--u) * 2.2); }
.ow-lobby-sec {
  font-size: calc(10.5px * var(--k)); letter-spacing:.2em; color: #8eeeff;
  border-left: calc(2px * var(--k)) solid var(--amber); padding-left: calc(var(--u) * 2.2);
  display:flex; align-items:center; justify-content:space-between;
}
.ow-mode-row { display:grid; grid-template-columns: repeat(3, 1fr); gap: calc(var(--u) * 2); }
.ow-mode-btn, .ow-bot-btn {
  text-align:left; cursor:pointer; appearance:none;
  border:1px solid rgba(110,220,255,.28); background: rgba(14,28,48,.78);
  padding: calc(var(--u) * 2); color: var(--ink);
}
.ow-mode-btn.on, .ow-bot-btn.on { border-color: var(--amber); background: rgba(255,196,42,.18); }
.ow-mode-name { font-family: var(--fd); font-size: calc(15px * var(--k)); font-weight:700; letter-spacing:.1em; }
.ow-mode-tag { font-family: var(--fm); font-size: calc(8.5px * var(--k)); color: var(--amber); margin-top: calc(var(--u) * .4); }
.ow-map-cards { display:grid; grid-template-columns: 1fr 1fr; gap: calc(var(--u) * 2.2); }
.ow-map-card {
  text-align:left; cursor:pointer; appearance:none;
  border:1px solid rgba(110,220,255,.28); background: rgba(14,28,48,.76);
  padding: calc(var(--u) * 2.6); color: var(--ink);
}
.ow-map-card:hover { background: rgba(26,48,78,.9); border-color: rgba(255,255,255,.45); }
.ow-map-card.on { border-color: var(--amber); background: rgba(255,196,42,.16); box-shadow: inset 0 0 0 1px var(--amber); }
.ow-mc-tag { font-family: var(--fm); font-size: calc(8.5px * var(--k)); letter-spacing:.14em; color: var(--amber); }
.ow-mc-name { font-family: var(--fd); font-size: calc(18px * var(--k)); font-weight:700; letter-spacing:.1em; margin-top: calc(var(--u) * .6); }
.ow-mc-meta { font-family: var(--fm); font-size: calc(8.5px * var(--k)); color: #9be8ff; margin-top: calc(var(--u) * .4); }
.ow-mc-desc { font-size: calc(9.5px * var(--k)); color: var(--ink-3); line-height:1.3; margin-top: calc(var(--u) * .8); }

.ow-wep-grid { display:grid; grid-template-columns: repeat(4, 1fr); gap: calc(var(--u) * 1.8); }
.ow-wep-card {
  text-align:left; cursor:pointer; appearance:none;
  border:1px solid rgba(110,220,255,.28); background: rgba(14,28,48,.72);
  padding: calc(var(--u) * 2); color: var(--ink);
}
.ow-wep-card:hover { background: rgba(255,255,255,.1); }
.ow-wep-card.on { border-color: var(--amber); background: rgba(255,196,42,.2); }
.ow-wc-slot { font-family: var(--fm); font-size: calc(8px * var(--k)); color: #8eeeff; }
.ow-wc-name { font-family: var(--fd); font-size: calc(15px * var(--k)); font-weight:700; margin-top: calc(var(--u) * .3); }
.ow-wc-cal { font-family: var(--fm); font-size: calc(8px * var(--k)); color: var(--amber); margin-top: calc(var(--u) * .3); }

/* Luck Royale Wheel Panel */
.ff-wheel-box {
  display:flex; flex-direction:column; align-items:center; gap: calc(14px * var(--k)); padding: calc(10px * var(--k));
}
.ff-wheel-ring {
  width: calc(190px * var(--k)); height: calc(190px * var(--k)); border-radius:50%;
  border: 6px solid #ffd24d;
  background: conic-gradient(#1f6feb 0 60deg, #ff5468 60deg 120deg, #ffb824 120deg 180deg, #24d692 180deg 240deg, #8b4dff 240deg 300deg, #00c4ff 300deg 360deg);
  box-shadow: 0 0 28px rgba(60,210,255,.55), inset 0 0 18px rgba(0,0,0,.45);
  display:flex; align-items:center; justify-content:center;
  transition: transform 1.2s cubic-bezier(0.16, 1, 0.3, 1);
}
.ff-wheel-hub {
  width: calc(62px * var(--k)); height: calc(62px * var(--k)); border-radius:50%;
  background:#0c1e38; border:3px solid #ffe47a; color:#ffd84d;
  display:flex; align-items:center; justify-content:center; font-family:var(--fd); font-weight:900; font-size: calc(14px * var(--k));
}

/* Reusable Lobby Widgets: inputs, filters, cards, tables, chat */
.ow-card-box {
  border:1px solid rgba(110,220,255,.28); background: rgba(12,26,46,.82);
  padding: calc(var(--u) * 2.8); display:flex; flex-direction:column; gap: calc(var(--u) * 2);
}
.ow-store-grid { display:grid; grid-template-columns: repeat(3, 1fr); gap: calc(var(--u) * 2.2); }
.ow-store-card {
  border:1px solid rgba(110,220,255,.28); background: rgba(12,26,46,.85); padding: calc(var(--u) * 2.4);
  display:flex; flex-direction:column; justify-content:space-between; gap: calc(var(--u) * 1.8);
}
.ow-store-card.owned { border-color: rgba(70,240,150,.55); }
.ow-store-card.eq { border-color: var(--amber); background: rgba(255,196,42,.12); }
.ow-rarity { font-family: var(--fm); font-size: calc(8.5px * var(--k)); letter-spacing:.14em; color: #7ee8ff; }
.ow-sc-name { font-family: var(--fd); font-size: calc(17px * var(--k)); font-weight:700; letter-spacing:.08em; margin-top: calc(var(--u) * .3); }
.ow-sc-desc { font-size: calc(9.5px * var(--k)); color: var(--ink-3); line-height:1.3; margin-top: calc(var(--u) * .6); }
.ow-sc-foot { display:flex; align-items:center; justify-content:space-between; gap: calc(var(--u) * 1.6); }
.ow-price { font-family: var(--fm); font-size: calc(10.5px * var(--k)); color: var(--amber); font-weight:700; }

.ow-filter-row { display:flex; gap: calc(var(--u) * 1.6); flex-wrap:wrap; align-items:center; }
.ow-input, .ow-select {
  background: rgba(6,14,28,.9); border:1px solid rgba(110,220,255,.32); color: var(--ink);
  font-family: var(--fm); font-size: calc(10px * var(--k)); letter-spacing:.06em;
  padding: calc(var(--u) * 1.3) calc(var(--u) * 1.8); outline:none;
}
.ow-input:focus, .ow-select:focus { border-color: var(--amber); }
.ow-btn.sm { padding: calc(var(--u) * 1.2) calc(var(--u) * 2.4); font-size: calc(9.5px * var(--k)); letter-spacing:.12em; }

.ow-list { display:flex; flex-direction:column; gap: calc(var(--u) * 1.5); }
.ow-list-row {
  display:flex; align-items:center; justify-content:space-between; gap: calc(var(--u) * 2);
  border:1px solid rgba(110,220,255,.24); background: rgba(10,24,42,.82); padding: calc(var(--u) * 1.8) calc(var(--u) * 2.4);
}
.ow-list-row.self { border-color: var(--amber); background: rgba(255,196,42,.12); }
.ow-lr-main { display:flex; flex-direction:column; gap: calc(var(--u) * .4); }
.ow-lr-title { font-family: var(--fd); font-size: calc(15px * var(--k)); font-weight:700; letter-spacing:.08em; color: var(--ink); }
.ow-lr-sub { font-family: var(--fm); font-size: calc(9px * var(--k)); color: var(--ink-2); }
.ow-lr-actions { display:flex; align-items:center; gap: calc(var(--u) * 1.2); }

.ow-prog-track { width:100%; height: calc(7px * var(--k)); background: rgba(255,255,255,.12); border:1px solid rgba(110,220,255,.28); }
.ow-prog-fill { height:100%; background: linear-gradient(90deg, #00c4ff, #ffd22b); transition: width .2s; }

.ow-chat-log {
  height: calc(190px * var(--k)); overflow-y:auto; padding: calc(var(--u) * 2);
  border:1px solid rgba(110,220,255,.28); background: rgba(5,12,24,.9);
  font-family: var(--fm); font-size: calc(9.5px * var(--k)); line-height:1.5;
  display:flex; flex-direction:column; gap: calc(var(--u) * .6);
}
.ow-chat-line b { color: var(--amber); }
.ow-chat-line.sys b { color: #52d6a6; }

/* In-game live comms corner */
.ow-comms {
  position:absolute; left: calc(var(--u) * 8); bottom: calc(var(--u) * 22);
  width: calc(340px * var(--k)); pointer-events:none;
  display:flex; flex-direction:column; gap: calc(var(--u) * .6);
}
.ow-comms-line {
  background: rgba(8,11,16,.62); border-left: 2px solid var(--amber);
  padding: calc(var(--u) * .8) calc(var(--u) * 1.6);
  font-family: var(--fm); font-size: calc(9.5px * var(--k)); color: var(--ink);
  text-shadow: 0 1px 3px rgba(0,0,0,.9);
}
.ow-comms-line b { color: var(--amber); }
.ow-comms-hint {
  font-family: var(--fm); font-size: calc(8.5px * var(--k)); letter-spacing:.14em; color: var(--ink-3);
}

/* ============================================================ death KIA */
.ow-kia {
  position:absolute; inset:0; z-index:45;
  display:flex; align-items:center; justify-content:center;
  background: radial-gradient(circle at center, rgba(58,8,10,.78) 0%, rgba(12,4,5,.90) 100%);
  backdrop-filter: blur(calc(6px * var(--k)));
  opacity:0; will-change:opacity;
}
.ow-kia-box {
  text-align:center; padding: calc(var(--u) * 9) calc(var(--u) * 14);
  border-top: calc(2px * var(--k)) solid #ff4a4a;
  border-bottom: calc(2px * var(--k)) solid #ff4a4a;
  background: rgba(14,6,8,.76);
}
.ow-kia-kicker { font-family: var(--fm); font-size: calc(10px * var(--k)); letter-spacing:.26em; color: #ff6b6b; }
.ow-kia-title {
  font-family: var(--fd); font-size: calc(52px * var(--k)); font-weight:700;
  letter-spacing:.22em; color: #ffffff; margin-top: calc(var(--u) * 1.5);
  text-shadow: 0 3px 16px rgba(255,30,30,.45);
}
.ow-kia-sub { font-family: var(--fm); font-size: calc(11px * var(--k)); letter-spacing:.16em; color: var(--ink-2); margin-top: calc(var(--u) * 2); }
.ow-kia-box .ow-btns { justify-content:center; margin-top: calc(var(--u) * 6); }
.ow-kia-box .ow-lobby-hint { margin-top: calc(var(--u) * 4); }

/* ============================================================== fadeouts */
.ow-hidden { display:none !important; }
`;

const DEFS = `
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <!-- organic edge for the blood vignette: banded turbulence displacing the
         gradient so the hurt overlay never reads as a clean radial ramp -->
    <filter id="ow-warp" x="-12%" y="-12%" width="124%" height="124%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.006 0.011" numOctaves="4" seed="17" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="34" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
  </defs>
</svg>`;

let installed = false;

export function installStyles() {
  if (installed && document.getElementById('ow-ui-style')) return;
  const s = document.createElement('style');
  s.id = 'ow-ui-style';
  s.textContent = CSS;
  document.head.appendChild(s);
  const d = document.createElement('div');
  d.id = 'ow-ui-defs';
  d.innerHTML = DEFS;
  document.body.appendChild(d);
  installed = true;
}

export function removeStyles() {
  document.getElementById('ow-ui-style')?.remove();
  document.getElementById('ow-ui-defs')?.remove();
  installed = false;
}
