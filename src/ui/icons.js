/**
 * Match icons. The first five are the icon shapes of T6-Battle-Royale's own HUD
 * (https://github.com/SoyRA/T6-Battle-Royale, MIT, Copyright (c) 2026 Soy R.A.;
 * the full notice is in public/models/CREDITS.md). `uav` and `drink` are ours.
 */
const PATHS = {
  armor: '<path d="M18 8H82A10 10 0 0 1 90 12V42C66.6 92.7 52 94 50 94S33.4 92.7 10 42V12A10 10 0 0 1 18 8Z"/>',
  health: '<path d="M35 10h30v25h25v30H65v25H35V65H10V35h25Z"/>',
  medkit: '<path fill-rule="evenodd" d="M34 28V14h32v14h18a8 8 0 0 1 8 8v44a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8V36a8 8 0 0 1 8-8Z M42 20h16v8H42Z M43 42h14v9h9v14h-9v9H43v-9h-9V51h9Z"/>',
  person: '<circle cx="50" cy="30" r="19"/><path d="M12 94a38 38 0 0 1 76 0Z"/>',
  warn: '<path fill-rule="evenodd" d="M50 8L96 90H4Z M44.5 34h11v32h-11Z M44 77a6 6 0 1 0 12 0a6 6 0 1 0-12 0Z"/>',
  uav: '<path d="M46 12h8l4 26 36 16v9l-36-7-3 18 11 9v7l-16-4-16 4v-7l11-9-3-18-36 7v-9l36-16Z"/>',
  drink: '<path fill-rule="evenodd" d="M32 8h36l6 12v64l-6 10H32l-6-10V20Z M56 30L38 56h10l-4 20 18-27H51Z"/>',
};
export const icon = (name) => `<svg viewBox="0 0 100 100" fill="currentColor">${PATHS[name]}</svg>`;
