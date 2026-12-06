// Icons are drawn in code so they look the same on every phone.

import type { Connector, Effect } from '../rules';

/** Wrap icon paths as an inline SVG the size of the surrounding text. */
const svg = (body: string) =>
  `<svg viewBox="0 0 16 16" width="1em" height="1em" fill="currentColor" aria-hidden="true">${body}</svg>`;

const BODY: Record<Effect['kind'] | 'jam' | 'cut' | 'thorns' | 'exposed' | 'shop' | 'rest' | 'boss' | 'coin' | 'heart', string> = {
  damage: '<path d="M14 2l-1 3.5L6.5 12 4 9.5 10.5 3z"/><path d="M2.6 9.1l.9-.9 4.3 4.3-.9.9z"/><path d="M4.4 11.6l-2.2 2.2.9.9 2.2-2.2z"/>',
  block: '<path d="M8 1.5l5.5 2v4.2c0 3.3-2.3 5.7-5.5 6.8-3.2-1.1-5.5-3.5-5.5-6.8V3.5z"/>',
  heal: '<path d="M6.5 2h3v4.5H14v3H9.5V14h-3V9.5H2v-3h4.5z"/>',
  weaken: '<path d="M6.5 2h3v7h3L8 14 3.5 9h3z"/>',
  charge: '<path d="M9.5 1L3.5 9H7l-1 6 6.5-8.5H8.8z"/>',
  jam: '<path d="M5 7V5a3 3 0 016 0v2h1v7H4V7zm1.5 0h3V5a1.5 1.5 0 00-3 0z"/>',
  cut: '<path d="M3 2l5 5.2L13 2l1 1-5 5 5 5-1 1-5-5.2L3 14l-1-1 5-5-5-5z"/>',
  thorns: '<path d="M8 1l1.6 4.2L14 4l-2.6 3.6L15 10l-4.4.2L11 15l-3-3.4L5 15l.4-4.8L1 10l3.6-2.4L2 4l4.4 1.2z"/>',
  exposed: '<path d="M8 1.5l5.5 2v4.2c0 3.3-2.3 5.7-5.5 6.8-3.2-1.1-5.5-3.5-5.5-6.8V3.5z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2.2 1.6"/>',
  shop: '<path d="M3 6h10l-.9 8.5H3.9z"/><path d="M5.6 6.4V4.6a2.4 2.4 0 014.8 0v1.8" fill="none" stroke="currentColor" stroke-width="1.4"/>',
  rest: '<path d="M10.8 1.6a6.6 6.6 0 100 12.8 5.6 5.6 0 010-12.8z"/>',
  boss: '<path d="M2 13h12l1-8.2-4 3.2L8 3 5 8 1 4.8z"/>',
  coin: '<circle cx="8" cy="8" r="6.2"/><circle cx="8" cy="8" r="3.4" fill="none" stroke="#1a1400" stroke-opacity="0.45" stroke-width="1.2"/>',
  heart: '<path d="M8 14.2S1.8 10.1 1.8 5.9A3.3 3.3 0 018 4.2a3.3 3.3 0 016.2 1.7c0 4.2-6.2 8.3-6.2 8.3z"/>',
};

export const ICONS = Object.fromEntries(Object.entries(BODY).map(([k, body]) => [k, svg(body)])) as Record<keyof typeof BODY, string>;

/** An icon placed inside another SVG, at x, y, `size` units square. */
export function iconAt(name: keyof typeof BODY, x: number, y: number, size: number, color: string): string {
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 16 16" fill="${color}" color="${color}">${BODY[name]}</svg>`;
}

/** Each connector has its own shape as well as its own colour. */
export const CONNECTOR_SHAPE: Record<Connector, string> = {
  ember: svg('<path d="M8 2l6.5 12h-13z"/>'),
  tide: svg('<circle cx="8" cy="8" r="6"/>'),
  gale: svg('<path d="M2.5 2.5h11v11h-11z"/>'),
};

export const CONNECTOR_NAME: Record<Connector, string> = { ember: 'Ember', tide: 'Tide', gale: 'Gale' };
