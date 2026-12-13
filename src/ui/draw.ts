// Drawing the board and its pieces as SVG. Each piece is one continuous outline:
// its cells joined into a single shape with rounded corners. Since 2026-12-13 (tabs and sockets as whole squares)
// each connector is one of its cells. The owner's "Shape keys" (2026-12-13, decided; it replaces "Dot and ring"): each
// connector colour keeps one shape (Red a triangle, Blue a circle, Green a rounded square), solid in a tab square and
// hollow in a socket square, and a link is a short tick across the seam. Sizes and placement are proposed.

import { onBoard, OPPOSITE, shapeOf, STEP } from '../rules';
import type { Board, ChainStep, Connector, Defs, Effect, Line, Link, Marks, PieceDef, Port, Rot, Side } from '../rules';
import { mainEffect } from '../rules/content';
import { iconAt } from './icons';

export const CELL = 48;
/** Margins round the board, in the same units: room for the spark arrows, the numbers and the pieces' shadows. */
export const MARGIN = { left: 22, top: 32, right: 32, bottom: 18 };

// The "Pop" look: flat bright colour, one dark outline colour, hard shadows.
export const INK = '#14142b';
/** One colour for each player: for their swatch, the tint of their panels, and a small mark on their pieces when several play. */
export const OWNER_COLOR = ['#ffd23f', '#ff8fb8', '#b79cff', '#f4f1e6'];
/**
 * A piece is coloured by what it mainly does (the owner's rule: red for damage,
 * blue for block). The other three are this prototype's choice: orange for
 * what costs the other side as the fight goes on, purple for what hinders it,
 * green for what helps your own pieces.
 */
const RED = '#ff7a6b';
const BLUE = '#6cb8ff';
const ORANGE = '#ffb347';
const PURPLE = '#cfa6ff';
const GREEN = '#8fe6a0';
const EFFECT_COLOR: Record<Effect['kind'], string> = {
  damage: RED,
  bash: RED,
  backlash: RED,
  block: BLUE,
  ward: BLUE,
  burn: ORANGE,
  thorns: ORANGE,
  weaken: PURPLE,
  expose: PURPLE,
  stagger: PURPLE,
  strip: PURPLE,
  steal: PURPLE,
  jam: PURPLE,
  cut: PURPLE,
  // A smash is a hit: red. A sever hinders the opponent: purple.
  smash: RED,
  sever: PURPLE,
  charge: GREEN,
  echo: GREEN,
  // Path-reading set-ups (proposed, 2026-12-12): Ignite adds burn (orange); Prime and Barb help your own pieces after them (green).
  ignite: ORANGE,
  prime: GREEN,
  barb: GREEN,
  clear: GREEN,
  heal: GREEN,
};
/** The colour of a piece, on either side's board. */
const pieceColor = (def: PieceDef): string => EFFECT_COLOR[mainEffect(def)];
/** Connectors are darker and stronger than any piece, with a dark edge, so they stand out on every colour. */
const CONNECTOR_COLOR: Record<Connector, string> = { ember: '#e01b14', tide: '#0b7fd6', gale: '#0e9a4f' };
const GOLD = '#ffd23f';
const BAD = '#f03e5a';
export const BOARD = '#1b1f5e';
export const BOARD_CELL = '#262b78';

/**
 * An enemy's own colour (2026-12-12, proposed): the trophy frame round its piece in a reward. Picked from the enemy's
 * id, so an enemy added to the content has one without a change here. Not the yellow of a rare card.
 */
const FOE_COLORS = ['#ff8a3d', '#f03e5a', '#b88cff', '#19a7f0', '#1fbf6b', '#ff6fb5', '#2fd3c4', '#8a6cff'];
export function foeColor(enemyId: string): string {
  let n = 0;
  for (const ch of enemyId) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return FOE_COLORS[n % FOE_COLORS.length];
}
/** How far a piece's shadow drops, as a share of a cell. */
const DROP = 0.075;

const CORNER = 0.14; // how far each corner of a piece is rounded
const SIDES_CLOCKWISE: Side[] = ['N', 'E', 'S', 'W'];

/** Walk clockwise round a shape's cells and build its outline, closed, with rounded corners. */
function outlineOf(cells: { x: number; y: number }[], cell: number): string {
  const has = (x: number, y: number) => cells.some((c) => c.x === x && c.y === y);
  interface Edge {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  }
  const edges: Edge[] = [];
  for (const c of cells) {
    for (const side of SIDES_CLOCKWISE) {
      if (has(c.x + STEP[side].dx, c.y + STEP[side].dy)) continue;
      const [x0, y0, x1, y1] =
        side === 'N'
          ? [c.x, c.y, c.x + 1, c.y]
          : side === 'E'
            ? [c.x + 1, c.y, c.x + 1, c.y + 1]
            : side === 'S'
              ? [c.x + 1, c.y + 1, c.x, c.y + 1]
              : [c.x, c.y + 1, c.x, c.y];
      edges.push({ x0, y0, x1, y1 });
    }
  }
  const from = new Map(edges.map((e) => [`${e.x0},${e.y0}`, e]));
  const loop: Edge[] = [];
  for (let e: Edge | undefined = edges[0]; e && loop.length < edges.length; e = from.get(`${e.x1},${e.y1}`)) loop.push(e);

  const f = (n: number) => n.toFixed(2);
  const r = cell * CORNER;
  let d = '';
  loop.forEach((e, i) => {
    const tx = e.x1 - e.x0;
    const ty = e.y1 - e.y0;
    const start = `${f(e.x0 * cell + tx * r)} ${f(e.y0 * cell + ty * r)}`;
    // Round the corner coming into this edge. On a straight run this is just a straight line.
    d += i === 0 ? `M${start}` : `Q${f(e.x0 * cell)} ${f(e.y0 * cell)} ${start}`;
    d += `L${f(e.x1 * cell - tx * r)} ${f(e.y1 * cell - ty * r)}`;
  });
  const first = loop[0];
  d += `Q${f(first.x0 * cell)} ${f(first.y0 * cell)} ${f(first.x0 * cell + (first.x1 - first.x0) * r)} ${f(first.y0 * cell + (first.y1 - first.y0) * r)}Z`;
  return d;
}

/** Each connector colour keeps one shape, as the chips do: Red a triangle, Blue a circle, Green a rounded square. */
const CONNECTOR_SHAPE: Record<Connector, 'triangle' | 'circle' | 'square'> = { ember: 'triangle', tide: 'circle', gale: 'square' };
/**
 * The shape's size, from its centre (proposed): a triangle a little under two fifths of a cell across, the circle and
 * the square a little smaller, so the three look about as big. A floor keeps it readable on the smallest pictures.
 */
const shapeSize = (cell: number): number => Math.max(cell * 0.185, 2.6);
/** A tab's thin dark edge, and a socket's thick stroke in its colour. */
const tabEdge = (cell: number): number => Math.max(cell * 0.037, 0.7);
const socketStroke = (cell: number): number => Math.max(cell * 0.058, 1.1);

/** One connector shape centred on a point: solid with a dark edge for a tab, hollow (a thick stroke over a pale fill) for a socket. */
function keyShape(type: Connector, kind: Port['kind'], cx: number, cy: number, cell: number): string {
  const s = shapeSize(cell);
  const color = CONNECTOR_COLOR[type];
  const cls = kind === 'tab' ? 'tab-key' : 'socket-key';
  const paint =
    kind === 'tab'
      ? `fill="${color}" stroke="${INK}" stroke-width="${tabEdge(cell)}"`
      : `fill="#ffffff" fill-opacity="0.55" stroke="${color}" stroke-width="${socketStroke(cell)}"`;
  const f = (n: number) => n.toFixed(2);
  switch (CONNECTOR_SHAPE[type]) {
    case 'triangle':
      return `<path class="${cls}" d="M${f(cx)} ${f(cy - s)}L${f(cx + s * 1.05)} ${f(cy + s * 0.8)}L${f(cx - s * 1.05)} ${f(cy + s * 0.8)}Z" stroke-linejoin="round" ${paint}/>`;
    case 'circle':
      return `<circle class="${cls}" cx="${f(cx)}" cy="${f(cy)}" r="${f(s * 0.9)}" ${paint}/>`;
    case 'square':
      return `<rect class="${cls}" x="${f(cx - s * 0.85)}" y="${f(cy - s * 0.85)}" width="${f(s * 1.7)}" height="${f(s * 1.7)}" rx="${f(s * 0.23)}" ${paint}/>`;
  }
}

/**
 * The marks that show which squares are connectors (the owner's "Shape keys", 2026-12-13): in the middle of each tab
 * square its colour's shape, solid, and in the middle of each socket square the same shape, hollow. Plain squares have none.
 */
function connectorMarks(ports: Port[], cell: number, kind: Port['kind']): string {
  let out = '';
  for (const port of ports) {
    if (port.kind !== kind) continue;
    out += keyShape(port.type, kind, port.x * cell + cell / 2, port.y * cell + cell / 2, cell);
  }
  return out;
}

type Glyph = Parameters<typeof iconAt>[0];

/**
 * A piece shows what kind of thing it does, as icons, and no numbers: the
 * owner found numbers on pieces too small to read. The amounts are in the
 * tooltip and in the card shown when a piece is tapped. A jam or a cut is
 * followed by an arrow for the way it runs: across the board or down it.
 */
function glyphs(effects: Effect[]): Glyph[] {
  return effects.flatMap((e): Glyph[] => {
    // A piece that doubles shows what it does and then when: a target for a hurt enemy, a cracked heart for a hurt self.
    // A payoff shows what it does, then a tally (it counts what fired before it) or a lone column (Alone).
    if (e.kind === 'damage') return [e.pierce ? 'pierce' : e.leech ? 'leech' : 'damage', ...(e.finish ? (['finish'] as const) : []), ...(e.wounded ? (['wounded'] as const) : []), ...(e.per ? (['per'] as const) : []), ...(e.alone ? (['alone'] as const) : [])];
    if (e.kind === 'block') return ['block', ...(e.wounded ? (['wounded'] as const) : []), ...(e.per ? (['per'] as const) : [])];
    if (e.kind === 'jam' || e.kind === 'cut' || e.kind === 'smash' || e.kind === 'sever') return [e.kind, e.line === 'rows' ? 'across' : 'down'];
    return [e.kind];
  });
}

/**
 * Where a piece's icons go: centred on its first plain cell (the handle first), or, on a piece with no plain cell,
 * in the top left corner of its handle, clear of the connector's shape in the middle of the square (`corner`; the
 * owner's "Shape keys", 2026-12-13; the corner and the sizes are proposed). `x`, `y` are the centre of the label,
 * or in a corner the top left of the handle square.
 */
interface Spot {
  x: number;
  y: number;
  corner: boolean;
}

function labelSpot(cells: { x: number; y: number }[], ports: Port[], handle: { x: number; y: number }, cell: number): Spot {
  const portOf = (c: { x: number; y: number }) => ports.find((p) => p.x === c.x && p.y === c.y);
  const ordered = [handle, ...cells.filter((c) => c.x !== handle.x || c.y !== handle.y)];
  const plain = ordered.find((c) => !portOf(c));
  if (plain) return { x: plain.x * cell + cell / 2, y: plain.y * cell + cell / 2, corner: false };
  return { x: handle.x * cell, y: handle.y * cell, corner: true };
}

/**
 * In a corner the icons make an L in the square's top left quarter: the first in the corner, the second beside it along
 * the top, the third under it down the left side. So they stay clear of the connector's shape in the middle and of a
 * link's tick across the middle of the top or the left edge. One icon is bigger; an anchored piece's are a little
 * smaller and further apart, to leave room for the dashed ring round the first. Four or more (rare) are smaller still.
 */
function cornerLayout(count: number, spot: Spot, cell: number, anchored: boolean): { size: number; at: { x: number; y: number }[] } {
  const slots: [number, number][] = [[0, 0], [1, 0], [0, 1], [2, 0], [0, 2], [1, 1]];
  const [size, pad, step] =
    count === 1 ? (anchored ? [0.24, 0.08, 0] : [0.27, 0.09, 0]) : count <= 3 ? (anchored ? [0.15, 0.07, 0.2] : [0.175, 0.07, 0.182]) : [0.13, 0.07, 0.14];
  return {
    size: size * cell,
    at: Array.from({ length: count }, (_, i) => {
      const [col, row] = slots[i % slots.length];
      return { x: spot.x + (pad + col * step) * cell, y: spot.y + (pad + row * step) * cell };
    }),
  };
}

/**
 * The icons for what a piece does. On a plain cell they are centred: one large, two side by side, more in rows of two.
 * In a corner they are smaller (`cornerLayout`).
 */
function label(effects: Effect[], spot: Spot, cell: number, anchored = false): string {
  const list = glyphs(effects);
  let out = '';
  if (spot.corner) {
    const { size, at } = cornerLayout(list.length, spot, cell, anchored);
    list.forEach((glyph, i) => (out += iconAt(glyph, at[i].x, at[i].y, size, INK)));
    return out;
  }
  const size = cell * (list.length === 1 ? 0.44 : list.length === 2 ? 0.34 : 0.29);
  const gap = size * 1.08;
  const rows = Math.ceil(list.length / 2);
  list.forEach((glyph, i) => {
    const row = Math.floor(i / 2);
    const inRow = Math.min(2, list.length - row * 2);
    const x = spot.x + (i % 2 - (inRow - 1) / 2) * gap - size / 2;
    const y = spot.y + (row - (rows - 1) / 2) * gap - size / 2;
    out += iconAt(glyph, x, y, size, INK);
  });
  return out;
}

/** An anchored piece's dashed ring round its icons: a circle round a centred label, or in a corner round the first icon. */
function anchorRing(effects: Effect[], spot: Spot, cell: number, width: number, dash: string): string {
  const style = `fill="none" stroke="${INK}" stroke-width="${width}" stroke-dasharray="${dash}"`;
  if (!spot.corner) return `<circle cx="${spot.x}" cy="${spot.y}" r="${cell * 0.4}" ${style}/>`;
  const { size, at } = cornerLayout(glyphs(effects).length, spot, cell, true);
  return `<circle cx="${at[0].x + size / 2}" cy="${at[0].y + size / 2}" r="${size / 2 + cell * 0.035}" ${style}/>`;
}

/** The jam mark that stands in for a jammed piece's icons, where the icons would be. */
function jamMark(spot: Spot, cell: number): string {
  if (!spot.corner) return iconAt('jam', spot.x - cell * 0.1875, spot.y - cell * 0.083, cell * 0.375, INK);
  const { size, at } = cornerLayout(1, spot, cell, false);
  return iconAt('jam', at[0].x, at[0].y, size, INK);
}

/** A small picture of one piece on its own, for the spare pieces and the detail panel. */
export function pieceSvg(def: PieceDef, rot: Rot, cell: number, showHandle = false): string {
  const shape = shapeOf(def, rot);
  const pad = cell * 0.12;
  const w = shape.width * cell + pad * 2;
  const h = shape.height * cell + pad * 2;
  const color = pieceColor(def);
  const outline = outlineOf(shape.cells, cell);
  const spot = labelSpot(shape.cells, shape.ports, shape.handle, cell);
  // The handle's white dot sits in its top left corner, or its bottom left when the icons take the top left.
  const hy = shape.handle.y * cell + cell * (spot.corner ? 0.8 : 0.2);
  return (
    `<svg viewBox="${-pad} ${-pad} ${w} ${h}" width="${w}" height="${h}" class="piece-svg" aria-hidden="true">` +
    `<path d="${outline}" transform="translate(0 ${cell * DROP})" fill="${INK}"/>` +
    `<path d="${outline}" fill="${color}" stroke="${INK}" stroke-width="${cell * 0.06}" stroke-linejoin="round"/>` +
    (def.anchor ? anchorRing(def.effects, spot, cell, cell * 0.05, `${cell * 0.1} ${cell * 0.08}`) : '') +
    label(def.effects, spot, cell, def.anchor === true) +
    connectorMarks(shape.ports, cell, 'socket') +
    connectorMarks(shape.ports, cell, 'tab') +
    (showHandle ? `<circle cx="${shape.handle.x * cell + cell * 0.2}" cy="${hy}" r="${cell * 0.08}" fill="#fff" stroke="${INK}" stroke-width="${cell * 0.03}"/>` : '') +
    '</svg>'
  );
}

export interface BoardView {
  /** The jams and cuts on this board just now. */
  marks: Marks;
  steps: ChainStep[];
  links: Link[];
  selected: string | null;
  /** An enemy's board: its pieces carry no player's mark. */
  foe?: boolean;
  /** Pieces that are new or have just moved. Each is drawn with a bright ring. */
  fresh?: string[];
  /** Pieces that cannot be moved. Each is drawn with a pin through it. */
  locked?: string[];
  /**
   * The party's board before and in a fight: the lines the enemy's threats aim at (`threatsOf`), each a band in the
   * threat's colour, faint and dashed for a countdown threat that waits before it first fires. No amounts.
   */
  aims?: { kind: 'smash' | 'sever' | 'jam' | 'cut'; line: Line; at: number[]; waiting?: boolean }[];
  /** The enemy's board: its threats, each drawn with a warning edge (dashed while a countdown waits). */
  threats?: { uid: string; waiting: boolean }[];
  /** Countdown pieces: the sparks each waits and its whole countdown, drawn as dots, one for each spark it waits. */
  pips?: Record<string, { left: number; of: number }>;
}

/** The colour of a threat's lines: red for a smash, purple for what hinders. */
const aimColor = (kind: 'smash' | 'sever' | 'jam' | 'cut'): string => (kind === 'smash' ? RED : PURPLE);

/**
 * The dots of a countdown piece, in the top right corner of its handle cell: a white dot for each spark it waits,
 * and a small dark one for each it has used, so the whole countdown shows. With none left it fires in its side's next spark.
 * When the handle is a connector square (`keyed`) the dots are smaller and tucked into the corner (proposed), clear of
 * its shape in the middle, of the icons in the top left and of a link's tick across the middle of the top edge.
 */
function pips(handle: { x: number; y: number }, left: number, of: number, keyed = false): string {
  const [edge, step, r, ring, used] = keyed ? [6.2, 9.6, 4, 1.8, 2.6] : [10.5, 16.5, 7.4, 2.8, 4.2];
  let out = '';
  for (let i = 0; i < of; i++) {
    const cx = (handle.x + 1) * CELL - edge - i * step;
    const cy = handle.y * CELL + edge;
    out +=
      i < left
        ? `<circle class="pip" cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff" stroke="${INK}" stroke-width="${ring}"/>`
        : `<circle class="pip used" cx="${cx}" cy="${cy}" r="${used}" fill="${INK}" stroke="#ffffff" stroke-width="1.4"/>`;
  }
  return out;
}

/** The whole board: cells, jams, cuts, spark sources, pieces and links. */
export function boardSvg(board: Board, defs: Defs, view: BoardView): string {
  const W = board.width * CELL;
  const H = board.height * CELL;
  const { jamColumns, jamRows, cutColumns, cutRows } = view.marks;
  // The first time the spark reaches each piece. A piece it never reaches is not here.
  const reached = new Map<string, ChainStep>();
  for (const step of view.steps) if (!reached.has(step.uid)) reached.set(step.uid, step);
  const pieces = onBoard(board, defs);
  let out =
    `<svg viewBox="${-MARGIN.left} ${-MARGIN.top} ${W + MARGIN.left + MARGIN.right} ${H + MARGIN.top + MARGIN.bottom}" class="board-svg" role="img" aria-label="The board">` +
    `<defs><pattern id="hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="10" fill="${BAD}" fill-opacity="0.62"/></pattern>` +
    // Where Charge is lost: thin white stripes leaning the other way, so the two can be told apart and can overlap.
    `<pattern id="drain" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="2.2" height="9" fill="#ffffff" fill-opacity="0.55"/></pattern></defs>`;

  const aimed = (line: Line, n: number) => (view.aims ?? []).some((a) => a.line === line && a.at.includes(n));
  // Column and row numbers.
  for (let x = 0; x < board.width; x++) {
    const hot = jamColumns.includes(x) || cutColumns.includes(x) || aimed('columns', x);
    out += `<text class="axis${hot ? ' hot' : ''}" x="${x * CELL + CELL / 2}" y="-21" font-size="11" text-anchor="middle">${x + 1}</text>`;
  }
  for (let y = 0; y < board.height; y++) {
    const hot = jamRows.includes(y) || cutRows.includes(y) || aimed('rows', y);
    out += `<text class="axis${hot ? ' hot' : ''}" x="${W + 24}" y="${y * CELL + CELL / 2}" font-size="11" text-anchor="middle" dominant-baseline="central">${y + 1}</text>`;
  }

  // Cells.
  out += `<rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="${BOARD}" stroke="${INK}" stroke-width="3"/>`;
  for (let y = 0; y < board.height; y++) {
    for (let x = 0; x < board.width; x++) {
      out += `<rect x="${x * CELL + 3.5}" y="${y * CELL + 3.5}" width="${CELL - 7}" height="${CELL - 7}" rx="8" fill="${BOARD_CELL}"/>`;
    }
  }

  // The lines the enemy's threats aim at: a band under the pieces, so they stay readable, and an edge over them (below).
  // Lines next to each other make one band.
  const runs = (at: number[]): [number, number][] =>
    [...at].sort((p, q) => p - q).reduce<[number, number][]>((out, n) => {
      const last = out[out.length - 1];
      if (last && n === last[1] + 1) last[1] = n;
      else out.push([n, n]);
      return out;
    }, []);
  const bands = (view.aims ?? []).flatMap((a) =>
    runs(a.at).map(([from, to]) => {
      const span = (to - from + 1) * CELL;
      const [x, y, w, h] = a.line === 'columns' ? [from * CELL, 0, span, H] : [0, from * CELL, W, span];
      return { x, y, w, h, color: aimColor(a.kind), waiting: a.waiting === true };
    }),
  );
  for (const b of bands) out += `<rect class="aim" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${b.color}" fill-opacity="${b.waiting ? 0.14 : 0.32}" pointer-events="none"/>`;

  // Pieces: every shadow first, so that no shadow falls across another piece; then the bodies; then
  // the tab squares' shapes and the links' ticks, so that every link can be seen.
  let shadows = '';
  let bodies = '';
  let overlays = '';
  for (const p of pieces) {
    const hit = reached.get(p.uid);
    // A countdown piece that is waiting is crossed, not stopped: it is not drawn as jammed.
    const isJammed = hit !== undefined && !hit.fired && hit.skipped !== 'fuse';
    const shape = shapeOf(p.def, p.placed.rot);
    const color = pieceColor(p.def);
    const outline = { d: outlineOf(shape.cells, CELL) };
    const classes = ['pc'];
    if (view.fresh?.includes(p.uid)) classes.push('fresh');
    if (!hit) classes.push('unreached');
    if (isJammed) classes.push('jammed');
    if (view.selected === p.uid) classes.push('selected');
    if (view.locked?.includes(p.uid)) classes.push('locked');
    const move = `transform="translate(${p.placed.x * CELL} ${p.placed.y * CELL})"`;
    const spot = labelSpot(shape.cells, shape.ports, shape.handle, CELL);
    // A piece the spark reaches stands up off the board. One it does not reach lies flat and faded.
    if (hit) shadows += `<path class="shadow" data-sh="${p.uid}" d="${outline.d}" transform="translate(${p.placed.x * CELL} ${p.placed.y * CELL + CELL * DROP})" fill="${INK}" pointer-events="none"/>`;
    bodies += `<g class="${classes.join(' ')}" data-uid="${p.uid}" ${move}>`;
    const threat = view.threats?.find((t) => t.uid === p.uid);
    // A threat has a warning edge in the enemy's bad colour, dashed while its countdown waits; a new or moved one is ringed in white as well.
    if (threat) bodies += `<path class="threat-ring" d="${outline.d}" fill="none" stroke="${BAD}" stroke-width="${view.fresh?.includes(p.uid) ? 14 : 9}" stroke-linejoin="round"${threat.waiting ? ' stroke-dasharray="7 5"' : ''}/>`;
    if (view.fresh?.includes(p.uid)) bodies += `<path class="ring" d="${outline.d}" fill="none" stroke="#ffffff" stroke-width="${threat ? 6 : 9}" stroke-linejoin="round"/>`;
    bodies += `<path class="outline" d="${outline.d}" fill="${color}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"${hit ? '' : ' stroke-dasharray="5 4"'}/>`;
    // A lighter copy of the piece, hidden until it fires: then it is uncovered from left to right, like a bar filling,
    // over the time the spark takes to cross it. It lies under the icons so they stay sharp.
    bodies += `<path class="wipe" d="${outline.d}" pointer-events="none"/>`;
    if (p.def.anchor) bodies += anchorRing(p.def.effects, spot, CELL, 2, '5 4');
    if (isJammed) bodies += jamMark(spot, CELL);
    // No number for the firing order: the owner had it removed. The order is read by following the spark from piece to piece.
    else bodies += label(p.def.effects, spot, CELL, p.def.anchor === true);
    bodies += connectorMarks(shape.ports, CELL, 'socket');
    // With several players, a dot in the owner's colour in the corner of the handle cell says whose piece it is: the top
    // left, or the top right when the icons take the top left.
    if (!view.foe && board.benches.length > 1) {
      bodies += `<circle cx="${shape.handle.x * CELL + (spot.corner ? CELL - 10 : 10)}" cy="${shape.handle.y * CELL + 10}" r="5.5" fill="${OWNER_COLOR[p.owner]}" stroke="${INK}" stroke-width="2"/>`;
    }
    if (view.locked?.includes(p.uid)) {
      // A pin in the corner of the handle cell, clear of the label.
      const px = shape.handle.x * CELL + 10;
      const py = shape.handle.y * CELL + CELL - 9;
      bodies += `<circle cx="${px}" cy="${py}" r="5" fill="#ffffff" stroke="${INK}" stroke-width="1.6"/><circle cx="${px}" cy="${py}" r="1.9" fill="${INK}"/>`;
    }
    bodies += '</g>';

    // Over everything: the tab squares' shapes, and a short tick across the seam between a tab square and every
    // socket square it feeds ("Shape keys", 2026-12-13): a line in the tab's colour over a wider dark one, about a third
    // of a cell long, centred on the shared edge.
    let lines = '';
    const half = CELL / 6;
    for (const link of view.links) {
      if (link.from !== p.uid) continue;
      const port = shape.ports.find((q) => q.kind === 'tab' && q.x === link.x - p.placed.x && q.y === link.y - p.placed.y);
      if (!port) continue;
      const { dx, dy } = STEP[link.side];
      const mx = port.x * CELL + CELL / 2 + (dx * CELL) / 2;
      const my = port.y * CELL + CELL / 2 + (dy * CELL) / 2;
      const ends = `x1="${mx - dx * half}" y1="${my - dy * half}" x2="${mx + dx * half}" y2="${my + dy * half}"`;
      lines += `<line class="link-edge" ${ends} stroke="${INK}" stroke-width="${CELL * 0.117}" stroke-linecap="round"/>`;
      // `link-line`, and the piece it links into: after a drop, the links a piece makes flicker (`snap` in feel.ts).
      lines += `<line class="link-line" data-to="${link.to}" ${ends} stroke="${CONNECTOR_COLOR[port.type]}" stroke-width="${CELL * 0.058}" stroke-linecap="round"/>`;
    }
    // A countdown's dots go over the tabs, so a tab never hides one.
    const countdown = view.pips?.[p.uid];
    const keyed = shape.ports.some((q) => q.x === shape.handle.x && q.y === shape.handle.y);
    const dots = countdown ? pips(shape.handle, countdown.left, countdown.of, keyed) : '';
    overlays += `<g pointer-events="none" data-of="${p.uid}" ${move}${hit ? '' : ' opacity="0.55"'}>${lines}${connectorMarks(shape.ports, CELL, 'tab')}${dots}</g>`;
  }
  out += shadows + bodies + overlays;

  // Jammed cells and cells where Charge is lost go over the pieces so they can always be seen.
  for (let y = 0; y < board.height; y++) {
    for (let x = 0; x < board.width; x++) {
      const at = `x="${x * CELL}" y="${y * CELL}" width="${CELL}" height="${CELL}"`;
      if (cutColumns.includes(x) || cutRows.includes(y)) out += `<rect ${at} fill="url(#drain)" pointer-events="none"/>`;
      if (jamColumns.includes(x) || jamRows.includes(y)) out += `<rect ${at} fill="url(#hatch)" pointer-events="none"/>`;
    }
  }

  // The edge of each threat's lines, over the pieces: solid when it fires in its first spark, dashed while a countdown waits.
  for (const b of bands) {
    out += `<rect class="aim-edge" x="${b.x + 1.5}" y="${b.y + 1.5}" width="${b.w - 3}" height="${b.h - 3}" rx="6" fill="none" stroke="${b.color}" stroke-width="3"${b.waiting ? ' stroke-dasharray="6 5" stroke-opacity="0.8"' : ''} pointer-events="none"/>`;
  }

  // Where the spark comes in: a gold point at the entry cell, gold when a socket square lies on that cell.
  for (const s of board.sources) {
    const taken = pieces.some((p) => p.ports.some((port) => port.kind === 'socket' && port.x === s.x && port.y === s.y));
    const d = STEP[OPPOSITE[s.side]];
    const mx = s.x * CELL + CELL / 2 - (d.dx * CELL) / 2;
    const my = s.y * CELL + CELL / 2 - (d.dy * CELL) / 2;
    const tip = { x: mx + d.dx * 12, y: my + d.dy * 12 };
    const back = { x: mx - d.dx * 17, y: my - d.dy * 17 };
    const pts = [
      [tip.x, tip.y],
      [back.x + d.dy * 10, back.y + d.dx * 10],
      [back.x - d.dy * 10, back.y - d.dx * 10],
    ];
    out += `<polygon points="${pts.map((p) => p.join(',')).join(' ')}" fill="${taken ? GOLD : '#ffffff'}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" pointer-events="none"/>`;
  }
  return out + '</svg>';
}
