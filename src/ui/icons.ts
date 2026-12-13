// Icons are drawn in code so they look the same on every phone.

import type { Effect, PortType } from '../rules';

/** Wrap icon paths as an inline SVG the size of the surrounding text. */
const svg = (body: string) =>
  `<svg viewBox="0 0 16 16" width="1em" height="1em" fill="currentColor" aria-hidden="true">${body}</svg>`;

const BODY: Record<Effect['kind'] | 'pierce' | 'leech' | 'finish' | 'wounded' | 'per' | 'alone' | 'across' | 'down' | 'shop' | 'rest' | 'boss' | 'coin' | 'heart', string> = {
  damage: '<path d="M14 2l-1 3.5L6.5 12 4 9.5 10.5 3z"/><path d="M2.6 9.1l.9-.9 4.3 4.3-.9.9z"/><path d="M4.4 11.6l-2.2 2.2.9.9 2.2-2.2z"/>',
  block: '<path d="M8 1.5l5.5 2v4.2c0 3.3-2.3 5.7-5.5 6.8-3.2-1.1-5.5-3.5-5.5-6.8V3.5z"/>',
  heal: '<path d="M6.5 2h3v4.5H14v3H9.5V14h-3V9.5H2v-3h4.5z"/>',
  weaken: '<path d="M6.5 2h3v7h3L8 14 3.5 9h3z"/>',
  charge: '<path d="M9.5 1L3.5 9H7l-1 6 6.5-8.5H8.8z"/>',
  jam: '<path d="M5 7V5a3 3 0 016 0v2h1v7H4V7zm1.5 0h3V5a1.5 1.5 0 00-3 0z"/>',
  cut: '<path d="M3 2l5 5.2L13 2l1 1-5 5 5 5-1 1-5-5.2L3 14l-1-1 5-5-5-5z"/>',
  thorns: '<path d="M8 1l1.6 4.2L14 4l-2.6 3.6L15 10l-4.4.2L11 15l-3-3.4L5 15l.4-4.8L1 10l3.6-2.4L2 4l4.4 1.2z"/>',
  // A smash: a mallet. A sever: a link pulled apart. Both are followed by the way they run, as a jam is.
  smash: '<path d="M1.5 2h9v5h-9z"/><path d="M10.5 3h4v3h-4z"/><path d="M4.6 7h2.8v7.5H4.6z"/>',
  sever: '<path d="M1 8a3.5 3.5 0 013.5-3.5H7v2H4.5a1.5 1.5 0 000 3H7v2H4.5A3.5 3.5 0 011 8z"/><path d="M15 8a3.5 3.5 0 01-3.5 3.5H9v-2h2.5a1.5 1.5 0 000-3H9v-2h2.5A3.5 3.5 0 0115 8z"/>',
  // Which way a jam or a cut runs: across the board (rows) or down it (columns).
  across: '<path d="M1 8l3.6-3.6v2.4h6.8V4.4L15 8l-3.6 3.6V9.2H4.6v2.4z"/>',
  down: '<path d="M8 1l3.6 3.6H9.2v6.8h2.4L8 15l-3.6-3.6h2.4V4.6H4.4z"/>',
  // Damage that ignores block: an arrow. Damage that heals: a drop.
  pierce: '<path d="M15 1l-1.2 6.2-1.9-1.9-6.6 6.6-2.2-2.2 6.6-6.6-1.9-1.9z"/><path d="M3.4 11.4l1.2 1.2L2.2 15 1 13.8z"/>',
  leech: '<path d="M8 1.5c2.6 3.4 4.5 5.7 4.5 8.2a4.5 4.5 0 01-9 0C3.5 7.2 5.4 4.9 8 1.5z"/>',
  // A cracked shield, an hourglass, a four-point star, an arrow turning back, a shield with an arrow.
  strip: '<path d="M8 1.5l5.5 2v4.2c0 3.3-2.3 5.7-5.5 6.8-3.2-1.1-5.5-3.5-5.5-6.8V3.5z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M9.2 3.2L6.6 7.6h2.6l-2 4.6" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  stagger: '<path d="M4 2h8v2.2L9.4 8 12 11.8V14H4v-2.2L6.6 8 4 4.2z"/>',
  clear: '<path d="M8 1l1.8 5.2L15 8l-5.2 1.8L8 15l-1.8-5.2L1 8l5.2-1.8z"/>',
  backlash: '<path d="M8 3V.6L3.6 4 8 7.4V5a4 4 0 11-4 4H2a6 6 0 106-6z"/>',
  bash: '<path d="M8 1.5l5.5 2v4.2c0 3.3-2.3 5.7-5.5 6.8-3.2-1.1-5.5-3.5-5.5-6.8V3.5z"/><path d="M5.4 8.4h2.8V6.2L11 9l-2.8 2.8V9.6H5.4z" fill="#ffffff"/>',
  // An open, dashed shield: every hit on that side does more.
  expose: '<path d="M8 1.5l5.5 2v4.2c0 3.3-2.3 5.7-5.5 6.8-3.2-1.1-5.5-3.5-5.5-6.8V3.5z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2.2 1.6"/>',
  // A dome over a dot, a flame, a magnet, a fast-forward mark.
  ward: '<path d="M1.5 9.5a6.5 6.5 0 0113 0h-2.2a4.3 4.3 0 00-8.6 0z"/><circle cx="8" cy="11.4" r="2.2"/>',
  burn: '<path d="M8.6 1c.4 2.4 3.6 4.2 3.6 8.2a4.2 4.2 0 01-8.4 0c0-1.7.8-3 1.7-3.9.1 1.3.7 2.1 1.4 2.4C6.6 5.4 7.2 3 8.6 1z"/>',
  steal: '<path d="M2.5 2h4v6.2a1.5 1.5 0 003 0V2h4v6.2a5.5 5.5 0 01-11 0z"/><path d="M2.5 4.6h4M9.5 4.6h4" stroke="#ffffff" stroke-width="1.2"/>',
  echo: '<path d="M1.5 3l5.5 5-5.5 5z"/><path d="M8.5 3L14 8l-5.5 5z"/>',
  // Doubled while the other side is hurt: a target. Doubled while your own side is hurt: a cracked heart.
  finish: '<circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="8" cy="8" r="1.9"/><path d="M7.2 0h1.6v3.2H7.2zM7.2 12.8h1.6V16H7.2zM0 7.2h3.2v1.6H0zM12.8 7.2H16v1.6h-3.2z"/>',
  wounded: '<path d="M8 14.2S1.8 10.1 1.8 5.9A3.3 3.3 0 018 4.2a3.3 3.3 0 016.2 1.7c0 4.2-6.2 8.3-6.2 8.3z"/><path d="M8.8 4.2L6.9 7.4l2.3 1.3-1.5 3.2" fill="none" stroke="#ffffff" stroke-width="1.3"/>',
  shop: '<path d="M3 6h10l-.9 8.5H3.9z"/><path d="M5.6 6.4V4.6a2.4 2.4 0 014.8 0v1.8" fill="none" stroke="currentColor" stroke-width="1.4"/>',
  rest: '<path d="M10.8 1.6a6.6 6.6 0 100 12.8 5.6 5.6 0 010-12.8z"/>',
  boss: '<path d="M2 13h12l1-8.2-4 3.2L8 3 5 8 1 4.8z"/>',
  // A coin has colours of its own, so it is the same coin on a white counter and on a yellow button.
  coin: '<circle cx="8" cy="8" r="6.4" fill="#ffb300" stroke="#14142b" stroke-width="1.5"/><circle cx="8" cy="8" r="3.1" fill="none" stroke="#14142b" stroke-opacity="0.5" stroke-width="1.2"/>',
  heart: '<path d="M8 14.2S1.8 10.1 1.8 5.9A3.3 3.3 0 018 4.2a3.3 3.3 0 016.2 1.7c0 4.2-6.2 8.3-6.2 8.3z"/>',
  // Path-reading pieces (proposed, 2026-12-12). Ignite: a flame with a spark beside it. Prime: two chevrons pointing on.
  // Barb: a shield with a spike. A payoff: tally marks (it counts). Alone: one column standing by itself.
  ignite: '<path d="M7.1 2c.3 2 3 3.6 3 7a3.6 3.6 0 01-7.2 0c0-1.4.7-2.6 1.5-3.4.1 1.1.6 1.8 1.2 2C5.4 5.6 5.9 3.6 7.1 2z"/><path d="M12.5 1l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z"/>',
  prime: '<path d="M2 3h3l5 5-5 5H2l5-5z"/><path d="M8 3h3l5 5-5 5H8l5-5z" opacity="0.55"/>',
  barb: '<path d="M7 2.5l4.5 1.6v3.5c0 2.7-1.9 4.7-4.5 5.6-2.6-.9-4.5-2.9-4.5-5.6V4.1z"/><path d="M11 6.2L15.5 7.8 11 9.4z"/>',
  per: '<path d="M2.5 2.5h1.8v11H2.5zM6 2.5h1.8v11H6zM9.5 2.5h1.8v11H9.5z"/><path d="M1 10.6l13.4-5.4.7 1.6L1.7 12.2z"/>',
  alone: '<path d="M6.3 1.5h3.4v13H6.3z"/><path d="M1.5 1.5h1.4v13H1.5zM13.1 1.5h1.4v13h-1.4z" opacity="0.35"/>',
};

export const ICONS = Object.fromEntries(Object.entries(BODY).map(([k, body]) => [k, svg(body)])) as Record<keyof typeof BODY, string>;

/** An icon placed inside another SVG, at x, y, `size` units square. */
export function iconAt(name: keyof typeof BODY, x: number, y: number, size: number, color: string): string {
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 16 16" fill="${color}" color="${color}">${BODY[name]}</svg>`;
}

/** Each connector has its own shape as well as its own colour. A rainbow one is a gem, as its knob is (2026-12-13, proposed). */
export const CONNECTOR_SHAPE: Record<PortType, string> = {
  ember: svg('<path d="M8 2l6.5 12h-13z"/>'),
  tide: svg('<circle cx="8" cy="8" r="6"/>'),
  gale: svg('<path d="M2.5 2.5h11v11h-11z"/>'),
  rainbow: svg('<path d="M4.6 2h6.8l3.4 4.8L8 14.5 1.2 6.8z"/>'),
};

/* What players read for each connector, CONNECTOR_NAME, lives in src/rules/types.ts, so the rules' messages use it too. */
