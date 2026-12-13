// Drawing the board and its pieces as SVG. Each piece is one continuous jigsaw
// outline: its cells joined into a single shape with rounded corners, a knob on
// a neck for each tab and a matching cut-out for each socket.

import { onBoard, OPPOSITE, shapeOf, STEP } from '../rules';
import type { Board, ChainStep, Connector, Defs, Effect, Line, Link, Marks, PieceDef, Port, PortType, Rot, Side } from '../rules';
import { mainEffect } from '../rules/content';
import { iconAt } from './icons';

export const CELL = 48;
/** Margins round the board, in the same units: room for the spark arrows, the numbers and the pieces' shadows. */
// Room round the cells for the column and row numbers, and for a tab that faces the edge of the board (allowed since
// 2026-12-12): a knob reaches DEPTH of a cell out, so the margins hold one, and the column and row numbers
// stand past it.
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
/**
 * A rainbow connector (2026-12-13; the look is proposed) is painted in the three connector colours side by side,
 * across the knob: a gradient with hard stops, one running across the board for a knob on a north or south edge and
 * one running down it for an east or west one. Both live once in the page (`rainbowDefs`, put in by `main.ts`), not in
 * each picture, so that a picture hidden on the page never takes them with it.
 */
const RAINBOW_ACROSS = 'rainbow-across';
const RAINBOW_DOWN = 'rainbow-down';
function rainbowGradient(id: string, down: boolean): string {
  const [a, b, c] = [CONNECTOR_COLOR.ember, CONNECTOR_COLOR.tide, CONNECTOR_COLOR.gale];
  return (
    `<linearGradient id="${id}" x1="0" y1="0" x2="${down ? 0 : 1}" y2="${down ? 1 : 0}">` +
    `<stop offset="0" stop-color="${a}"/><stop offset="0.34" stop-color="${a}"/><stop offset="0.34" stop-color="${b}"/>` +
    `<stop offset="0.66" stop-color="${b}"/><stop offset="0.66" stop-color="${c}"/><stop offset="1" stop-color="${c}"/></linearGradient>`
  );
}
/** The page's one copy of the rainbow paints: an SVG of no size, kept in the page for as long as it runs. */
export const rainbowDefs = (): string =>
  `<svg width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false"><defs>` +
  rainbowGradient(RAINBOW_ACROSS, false) +
  rainbowGradient(RAINBOW_DOWN, true) +
  '</defs></svg>';
/** The paint of a connector on a piece's picture: its colour, or the rainbow running across the knob. */
const connectorPaint = (type: PortType, side: Side): string =>
  type === 'rainbow' ? `url(#${side === 'N' || side === 'S' ? RAINBOW_ACROSS : RAINBOW_DOWN})` : CONNECTOR_COLOR[type];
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

// Knob proportions, as shares of a cell.
/** How far a tab's knob reaches out of its piece, as a share of a cell. A piece's fill runs across its outline, knobs and all. */
export const DEPTH = 0.32;
const BASE = 0.21; // half the width of the flare where the neck meets the edge
const NECK = 0.09; // half the width of the neck
const CORNER = 0.14; // how far each corner is rounded

const SIDES_CLOCKWISE: Side[] = ['N', 'E', 'S', 'W'];
const portKey = (p: { x: number; y: number; side: Side }) => `${p.x},${p.y},${p.side}`;

interface Outline {
  /** The whole outline, closed. */
  d: string;
  /** Just the curve of each knob, by connector, for drawing rims over the outline. */
  knobs: Map<string, { d: string; head: { x: number; y: number } }>;
}

/**
 * The curve of one knob, starting from the point BASE before the middle of the
 * edge and ending BASE after it. `pt(along, out)` turns knob coordinates into
 * drawing coordinates; `out` is away from the piece for a tab and into it for a
 * socket, so a tab and the socket it fits trace the same curve.
 *
 * Every knob has the same flared neck, which is what makes it lock. The head is
 * round for blue (tide), pointed for red (ember) and square for green (gale). A
 * rainbow one (2026-12-13, proposed) is a gem: widest halfway out, with a flat
 * tip, so it differs from all three by its outline as well as by its colours.
 */
function knobCurve(type: PortType, cell: number, pt: (along: number, out: number) => string, sweep: 0 | 1): { d: string; headOut: number } {
  const w = cell * BASE;
  const nk = cell * NECK;
  const depth = cell * DEPTH;
  if (type === 'rainbow') {
    const o1 = cell * 0.08;
    const mid = cell * 0.19;
    const wide = cell * 0.2;
    const tip = cell * 0.09;
    const head = `L${pt(-wide, mid)}L${pt(-tip, depth)}L${pt(tip, depth)}L${pt(wide, mid)}`;
    return {
      d: `C${pt(-w * 0.3, 0)} ${pt(-nk, o1 * 0.2)} ${pt(-nk, o1)}${head}L${pt(nk, o1)}C${pt(nk, o1 * 0.2)} ${pt(w * 0.3, 0)} ${pt(w, 0)}`,
      headOut: (mid + depth) / 2,
    };
  }
  if (type === 'tide') {
    const r = cell * 0.15;
    const centre = depth - r;
    const o1 = centre - Math.sqrt(r * r - nk * nk);
    return {
      d: `C${pt(-w * 0.3, 0)} ${pt(-nk, o1 * 0.2)} ${pt(-nk, o1)}A${r} ${r} 0 1 ${sweep} ${pt(nk, o1)}C${pt(nk, o1 * 0.2)} ${pt(w * 0.3, 0)} ${pt(w, 0)}`,
      headOut: centre,
    };
  }
  const o1 = cell * 0.08;
  const half = cell * (type === 'ember' ? 0.19 : 0.145);
  const head =
    type === 'ember'
      ? `L${pt(-half, o1)}L${pt(0, depth)}L${pt(half, o1)}`
      : `L${pt(-half, o1)}L${pt(-half, depth)}L${pt(half, depth)}L${pt(half, o1)}`;
  return {
    d: `C${pt(-w * 0.3, 0)} ${pt(-nk, o1 * 0.2)} ${pt(-nk, o1)}${head}L${pt(nk, o1)}C${pt(nk, o1 * 0.2)} ${pt(w * 0.3, 0)} ${pt(w, 0)}`,
    headOut: type === 'ember' ? o1 + (depth - o1) * 0.42 : (o1 + depth) / 2,
  };
}

/** Walk clockwise round a shape's cells and build its jigsaw outline. */
function outlineOf(cells: { x: number; y: number }[], ports: Port[], cell: number): Outline {
  const has = (x: number, y: number) => cells.some((c) => c.x === x && c.y === y);
  const portAt = new Map(ports.map((p) => [portKey(p), p]));
  interface Edge {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    cx: number;
    cy: number;
    side: Side;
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
      edges.push({ x0, y0, x1, y1, cx: c.x, cy: c.y, side });
    }
  }
  const from = new Map(edges.map((e) => [`${e.x0},${e.y0}`, e]));
  const loop: Edge[] = [];
  for (let e: Edge | undefined = edges[0]; e && loop.length < edges.length; e = from.get(`${e.x1},${e.y1}`)) loop.push(e);

  const f = (n: number) => n.toFixed(2);
  const r = cell * CORNER;
  const knobs: Outline['knobs'] = new Map();
  let d = '';
  loop.forEach((e, i) => {
    const tx = e.x1 - e.x0;
    const ty = e.y1 - e.y0;
    const start = `${f(e.x0 * cell + tx * r)} ${f(e.y0 * cell + ty * r)}`;
    // Round the corner coming into this edge. On a straight run this is just a straight line.
    d += i === 0 ? `M${start}` : `Q${f(e.x0 * cell)} ${f(e.y0 * cell)} ${start}`;
    const port = portAt.get(portKey({ x: e.cx, y: e.cy, side: e.side }));
    if (port) {
      const out = port.kind === 'tab' ? 1 : -1;
      const mx = ((e.x0 + e.x1) / 2) * cell;
      const my = ((e.y0 + e.y1) / 2) * cell;
      const nx = STEP[e.side].dx * out;
      const ny = STEP[e.side].dy * out;
      const xy = (along: number, o: number) => ({ x: mx + tx * along + nx * o, y: my + ty * along + ny * o });
      const pt = (along: number, o: number) => `${f(xy(along, o).x)} ${f(xy(along, o).y)}`;
      const curve = knobCurve(port.type, cell, pt, port.kind === 'tab' ? 1 : 0);
      d += `L${pt(-cell * BASE, 0)}${curve.d}`;
      knobs.set(portKey(port), { d: `M${pt(-cell * BASE, 0)}${curve.d}`, head: xy(0, curve.headOut) });
    }
    d += `L${f(e.x1 * cell - tx * r)} ${f(e.y1 * cell - ty * r)}`;
  });
  const first = loop[0];
  d += `Q${f(first.x0 * cell)} ${f(first.y0 * cell)} ${f(first.x0 * cell + (first.x1 - first.x0) * r)} ${f(first.y0 * cell + (first.y1 - first.y0) * r)}Z`;
  return { d, knobs };
}

/**
 * The marks that show what kind each connector is: every tab is filled with
 * its colour, and every socket is lined with a thick band of its colour. Both
 * have a dark edge, so they read on a piece of any colour.
 */
function connectorMarks(outline: Outline, ports: Port[], cell: number, kind: Port['kind']): string {
  let out = '';
  for (const port of ports) {
    if (port.kind !== kind) continue;
    const knob = outline.knobs.get(portKey(port));
    if (!knob) continue;
    const color = connectorPaint(port.type, port.side);
    out +=
      kind === 'socket'
        ? `<path d="${knob.d}" fill="none" stroke="${INK}" stroke-width="${cell * 0.15}" stroke-linejoin="round" stroke-linecap="round"/>` +
          `<path d="${knob.d}" fill="none" stroke="${color}" stroke-width="${cell * 0.085}" stroke-linejoin="round" stroke-linecap="round"/>`
        : `<path d="${knob.d}Z" fill="${color}" stroke="${INK}" stroke-width="${cell * 0.055}" stroke-linejoin="round"/>`;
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
 * The icons for what a piece does, centred on a point: one large, two side by
 * side, more in rows of two. Two icons go one above the other when `stacked`,
 * which is when a socket takes room at the side.
 */
function label(effects: Effect[], cx: number, cy: number, cell: number, stacked = false): string {
  const list = glyphs(effects);
  const size = cell * (list.length === 1 ? 0.44 : list.length === 2 ? 0.34 : 0.29);
  const gap = size * 1.08;
  const rows = Math.ceil(list.length / 2);
  let out = '';
  list.forEach((glyph, i) => {
    if (stacked && list.length === 2) {
      out += iconAt(glyph, cx - size / 2, cy + (i - 0.5) * gap - size / 2, size, INK);
      return;
    }
    const row = Math.floor(i / 2);
    const inRow = Math.min(2, list.length - row * 2);
    const x = cx + (i % 2 - (inRow - 1) / 2) * gap - size / 2;
    const y = cy + (row - (rows - 1) / 2) * gap - size / 2;
    out += iconAt(glyph, x, y, size, INK);
  });
  return out;
}

/** Where to centre the label in the handle cell: nudged away from any socket cut into that cell. */
function labelCentre(ports: Port[], handle: { x: number; y: number }, cell: number): { x: number; y: number; stacked: boolean } {
  let x = handle.x * cell + cell / 2;
  let y = handle.y * cell + cell / 2;
  let stacked = false;
  for (const p of ports) {
    if (p.kind !== 'socket' || p.x !== handle.x || p.y !== handle.y) continue;
    x -= STEP[p.side].dx * cell * DEPTH * 0.62;
    y -= STEP[p.side].dy * cell * DEPTH * 0.62;
    if (STEP[p.side].dx !== 0) stacked = true;
  }
  return { x, y, stacked };
}

/** A small picture of one piece on its own, for the spare pieces and the detail panel. */
export function pieceSvg(def: PieceDef, rot: Rot, cell: number, showHandle = false): string {
  const shape = shapeOf(def, rot);
  const pad = cell * (DEPTH + 0.1);
  const w = shape.width * cell + pad * 2;
  const h = shape.height * cell + pad * 2;
  const color = pieceColor(def);
  const outline = outlineOf(shape.cells, shape.ports, cell);
  const at = labelCentre(shape.ports, shape.handle, cell);
  return (
    `<svg viewBox="${-pad} ${-pad} ${w} ${h}" width="${w}" height="${h}" class="piece-svg" aria-hidden="true">` +
    `<path d="${outline.d}" transform="translate(0 ${cell * DROP})" fill="${INK}"/>` +
    `<path d="${outline.d}" fill="${color}" stroke="${INK}" stroke-width="${cell * 0.06}" stroke-linejoin="round"/>` +
    connectorMarks(outline, shape.ports, cell, 'socket') +
    connectorMarks(outline, shape.ports, cell, 'tab') +
    (def.anchor ? `<circle cx="${at.x}" cy="${at.y}" r="${cell * 0.4}" fill="none" stroke="${INK}" stroke-width="${cell * 0.05}" stroke-dasharray="${cell * 0.1} ${cell * 0.08}"/>` : '') +
    label(def.effects, at.x, at.y, cell, at.stacked) +
    (showHandle ? `<circle cx="${shape.handle.x * cell + cell * 0.2}" cy="${shape.handle.y * cell + cell * 0.2}" r="${cell * 0.08}" fill="#fff" stroke="${INK}" stroke-width="${cell * 0.03}"/>` : '') +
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
 */
function pips(handle: { x: number; y: number }, left: number, of: number): string {
  let out = '';
  for (let i = 0; i < of; i++) {
    const cx = (handle.x + 1) * CELL - 10.5 - i * 16.5;
    const cy = handle.y * CELL + 10.5;
    out +=
      i < left
        ? `<circle class="pip" cx="${cx}" cy="${cy}" r="7.4" fill="#ffffff" stroke="${INK}" stroke-width="2.8"/>`
        : `<circle class="pip used" cx="${cx}" cy="${cy}" r="4.2" fill="${INK}" stroke="#ffffff" stroke-width="1.4"/>`;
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
    // Above the knob of a tab that faces the top edge, so the number is never under it.
    out += `<text class="axis${hot ? ' hot' : ''}" x="${x * CELL + CELL / 2}" y="-21" font-size="11" text-anchor="middle">${x + 1}</text>`;
  }
  for (let y = 0; y < board.height; y++) {
    const hot = jamRows.includes(y) || cutRows.includes(y) || aimed('rows', y);
    // Past the knob of a tab that faces the right-hand edge, so the number is never under it.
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
  // the tabs, so that every tab can be seen sitting in its socket.
  let shadows = '';
  let bodies = '';
  let overlays = '';
  for (const p of pieces) {
    const hit = reached.get(p.uid);
    // A countdown piece that is waiting is crossed, not stopped: it is not drawn as jammed.
    const isJammed = hit !== undefined && !hit.fired && hit.skipped !== 'fuse';
    const shape = shapeOf(p.def, p.placed.rot);
    const color = pieceColor(p.def);
    const outline = outlineOf(shape.cells, shape.ports, CELL);
    const classes = ['pc'];
    if (view.fresh?.includes(p.uid)) classes.push('fresh');
    if (!hit) classes.push('unreached');
    if (isJammed) classes.push('jammed');
    if (view.selected === p.uid) classes.push('selected');
    if (view.locked?.includes(p.uid)) classes.push('locked');
    const move = `transform="translate(${p.placed.x * CELL} ${p.placed.y * CELL})"`;
    const at = labelCentre(shape.ports, shape.handle, CELL);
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
    bodies += connectorMarks(outline, shape.ports, CELL, 'socket');
    if (p.def.anchor) bodies += `<circle cx="${at.x}" cy="${at.y}" r="${CELL * 0.4}" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="5 4"/>`;
    if (isJammed) bodies += iconAt('jam', at.x - 9, at.y - 4, 18, INK);
    // No number for the firing order: the owner had it removed. The order is read by following the spark from piece to piece.
    else bodies += label(p.def.effects, at.x, at.y, CELL, at.stacked);
    // With several players, a dot in the owner's colour in the corner of the handle cell says whose piece it is.
    if (!view.foe && board.benches.length > 1) {
      bodies += `<circle cx="${shape.handle.x * CELL + 10}" cy="${shape.handle.y * CELL + 10}" r="5.5" fill="${OWNER_COLOR[p.owner]}" stroke="${INK}" stroke-width="2"/>`;
    }
    if (view.locked?.includes(p.uid)) {
      // A pin in the corner of the handle cell, clear of the label.
      const px = shape.handle.x * CELL + 10;
      const py = shape.handle.y * CELL + CELL - 9;
      bodies += `<circle cx="${px}" cy="${py}" r="5" fill="#ffffff" stroke="${INK}" stroke-width="1.6"/><circle cx="${px}" cy="${py}" r="1.9" fill="${INK}"/>`;
    }
    bodies += '</g>';

    // Over everything: the tabs in their colours, and a white rim where one sits in a socket.
    let rims = '';
    for (const port of shape.ports) {
      if (port.kind !== 'tab') continue;
      const link = view.links.find((l) => l.from === p.uid && l.x === port.x + p.placed.x && l.y === port.y + p.placed.y && l.side === port.side);
      const knob = outline.knobs.get(portKey(port));
      // `rim`, and the piece it links into: after a drop, the links a piece makes flicker (`snap` in feel.ts).
      if (link && knob) rims += `<path class="rim" data-to="${link.to}" d="${knob.d}" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    // A countdown's dots go over the tabs, so a tab never hides one.
    const countdown = view.pips?.[p.uid];
    const dots = countdown ? pips(shape.handle, countdown.left, countdown.of) : '';
    overlays += `<g pointer-events="none" data-of="${p.uid}" ${move}${hit ? '' : ' opacity="0.55"'}>${connectorMarks(outline, shape.ports, CELL, 'tab')}${rims}${dots}</g>`;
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

  // Where the spark comes in: a gold point that reaches into the first piece's socket.
  for (const s of board.sources) {
    const taken = pieces.some((p) => p.ports.some((port) => port.kind === 'socket' && port.x === s.x && port.y === s.y && port.side === s.side));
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
