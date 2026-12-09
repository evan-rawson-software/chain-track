// Drawing the board and its pieces as SVG. Each piece is one continuous jigsaw
// outline: its cells joined into a single shape with rounded corners, a knob on
// a neck for each tab and a matching cut-out for each socket.

import { onBoard, OPPOSITE, shapeOf, STEP } from '../rules';
import type { Board, ChainStep, Connector, Defs, EffectResult, Link, Marks, PieceDef, Port, Rot, Side } from '../rules';
import { iconAt } from './icons';

export const CELL = 48;
/** Margins round the board, in the same units: room for the spark arrows, the numbers and the pieces' shadows. */
export const MARGIN = { left: 22, top: 16, right: 14, bottom: 7 };

// The "Pop" look: flat bright colour, one dark outline colour, hard shadows.
const INK = '#14142b';
/** One colour for each player's pieces. They differ in lightness as well as hue. */
export const OWNER_COLOR = ['#ffd23f', '#ff8fb8', '#b79cff', '#f4f1e6'];
/** The colour of every piece on an enemy's board. Pass -1 as the owner to draw a piece in it. */
export const FOE_COLOR = '#8fd6c9';
const colorOf = (owner: number): string => (owner < 0 ? FOE_COLOR : OWNER_COLOR[owner]);
const CONNECTOR_COLOR: Record<Connector, string> = { ember: '#ff5a1f', tide: '#19a7f0', gale: '#1fbf6b' };
const GOLD = '#ffd23f';
const BAD = '#f03e5a';
const BOARD = '#1b1f5e';
const BOARD_CELL = '#262b78';
/** How far a piece's shadow drops, as a share of a cell. */
const DROP = 0.075;

// Knob proportions, as shares of a cell.
const DEPTH = 0.3; // how far a knob reaches
const BASE = 0.19; // half the width of the flare where the neck meets the edge
const NECK = 0.075; // half the width of the neck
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
 * round for Tide, pointed for Ember and square for Gale.
 */
function knobCurve(type: Connector, cell: number, pt: (along: number, out: number) => string, sweep: 0 | 1): { d: string; headOut: number } {
  const w = cell * BASE;
  const nk = cell * NECK;
  const depth = cell * DEPTH;
  if (type === 'tide') {
    const r = cell * 0.13;
    const centre = depth - r;
    const o1 = centre - Math.sqrt(r * r - nk * nk);
    return {
      d: `C${pt(-w * 0.3, 0)} ${pt(-nk, o1 * 0.2)} ${pt(-nk, o1)}A${r} ${r} 0 1 ${sweep} ${pt(nk, o1)}C${pt(nk, o1 * 0.2)} ${pt(w * 0.3, 0)} ${pt(w, 0)}`,
      headOut: centre,
    };
  }
  const o1 = cell * 0.08;
  const half = cell * (type === 'ember' ? 0.16 : 0.125);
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
 * The marks that show what kind each connector is: a rim in its colour round
 * every socket, and a dot of its colour in the head of every tab.
 */
function connectorMarks(outline: Outline, ports: Port[], cell: number, kind: Port['kind']): string {
  let out = '';
  for (const port of ports) {
    if (port.kind !== kind) continue;
    const knob = outline.knobs.get(portKey(port));
    if (!knob) continue;
    const color = CONNECTOR_COLOR[port.type];
    out +=
      kind === 'socket'
        ? `<path d="${knob.d}" fill="none" stroke="${color}" stroke-width="${cell * 0.07}" stroke-linejoin="round" stroke-linecap="round"/>`
        : `<circle cx="${knob.head.x.toFixed(2)}" cy="${knob.head.y.toFixed(2)}" r="${cell * 0.068}" fill="${color}" stroke="${INK}" stroke-width="${cell * 0.028}"/>`;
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
function glyphs(results: EffectResult[]): Glyph[] {
  return results.flatMap((r): Glyph[] => {
    // A piece that doubles shows what it does and then when: a target for a hurt enemy, a cracked heart for a hurt self.
    if (r.kind === 'damage') return [r.pierce ? 'pierce' : r.leech ? 'leech' : 'damage', ...(r.finish ? (['finish'] as const) : []), ...(r.wounded ? (['wounded'] as const) : [])];
    if (r.kind === 'block' && r.wounded) return ['block', 'wounded'];
    if (r.kind === 'jam' || r.kind === 'cut') return [r.kind, r.line === 'rows' ? 'across' : 'down'];
    return [r.kind];
  });
}

/** The effect icons, centred on a point: one large, two side by side, more in rows of two. */
function label(results: EffectResult[], cx: number, cy: number, cell: number): string {
  const list = glyphs(results);
  const size = cell * (list.length === 1 ? 0.44 : list.length === 2 ? 0.34 : 0.29);
  const gap = size * 1.08;
  const rows = Math.ceil(list.length / 2);
  let out = '';
  list.forEach((glyph, i) => {
    const row = Math.floor(i / 2);
    const inRow = Math.min(2, list.length - row * 2);
    const x = cx + (i % 2 - (inRow - 1) / 2) * gap - size / 2;
    const y = cy + (row - (rows - 1) / 2) * gap - size / 2;
    out += iconAt(glyph, x, y, size, INK);
  });
  return out;
}

function baseResults(def: PieceDef): EffectResult[] {
  return def.effects.map((e): EffectResult => {
    if (e.kind === 'jam' || e.kind === 'cut') return { kind: e.kind, value: 0, hits: 1, line: e.line };
    if (e.kind === 'stagger' || e.kind === 'clear' || e.kind === 'echo') return { kind: e.kind, value: 0, hits: 1 };
    if (e.kind === 'damage') return { kind: 'damage', value: e.amount, hits: e.hits ?? 1, pierce: e.pierce, leech: e.leech, wounded: e.wounded, finish: e.finish };
    if (e.kind === 'block') return { kind: 'block', value: e.amount, hits: 1, wounded: e.wounded };
    return { kind: e.kind, value: e.amount, hits: 1 };
  });
}

/** Where to centre the label in the handle cell: nudged away from any socket cut into that cell. */
function labelCentre(ports: Port[], handle: { x: number; y: number }, cell: number): { x: number; y: number } {
  let x = handle.x * cell + cell / 2;
  let y = handle.y * cell + cell / 2;
  for (const p of ports) {
    if (p.kind !== 'socket' || p.x !== handle.x || p.y !== handle.y) continue;
    x -= STEP[p.side].dx * cell * DEPTH * 0.6;
    y -= STEP[p.side].dy * cell * DEPTH * 0.6;
  }
  return { x, y };
}

/** A small picture of one piece on its own, for the spare pieces and the detail panel. */
export function pieceSvg(def: PieceDef, rot: Rot, owner: number, cell: number, showHandle = false): string {
  const shape = shapeOf(def, rot);
  const pad = cell * (DEPTH + 0.1);
  const w = shape.width * cell + pad * 2;
  const h = shape.height * cell + pad * 2;
  const color = colorOf(owner);
  const outline = outlineOf(shape.cells, shape.ports, cell);
  const at = labelCentre(shape.ports, shape.handle, cell);
  return (
    `<svg viewBox="${-pad} ${-pad} ${w} ${h}" width="${w}" height="${h}" class="piece-svg" aria-hidden="true">` +
    `<path d="${outline.d}" transform="translate(0 ${cell * DROP})" fill="${INK}"/>` +
    `<path d="${outline.d}" fill="${color}" stroke="${INK}" stroke-width="${cell * 0.06}" stroke-linejoin="round"/>` +
    connectorMarks(outline, shape.ports, cell, 'socket') +
    connectorMarks(outline, shape.ports, cell, 'tab') +
    (def.anchor ? `<circle cx="${at.x}" cy="${at.y}" r="${cell * 0.4}" fill="none" stroke="${INK}" stroke-width="${cell * 0.05}" stroke-dasharray="${cell * 0.1} ${cell * 0.08}"/>` : '') +
    label(baseResults(def), at.x, at.y, cell) +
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
  /** Cells where the selected piece's handle may go. */
  legal: { x: number; y: number }[];
  /** An enemy's board: every piece is drawn in the enemy's colour. */
  foe?: boolean;
  /** Pieces that are new or have just moved. Each is drawn with a bright ring. */
  fresh?: string[];
  /** The percent a piece gains at this much Charge. */
  /** Pieces that cannot be moved. Each is drawn with a pin through it. */
  locked?: string[];
}

/** The whole board: cells, jams, cuts, spark sources, pieces, links and firing order. */
export function boardSvg(board: Board, defs: Defs, view: BoardView): string {
  const W = board.width * CELL;
  const H = board.height * CELL;
  const { jamColumns, jamRows, cuts } = view.marks;
  // A piece in a loop fires twice: keep its first place in the order, and add its firings together.
  const order = new Map<string, { step: ChainStep; n: number; times: number }>();
  view.steps.forEach((s, i) => {
    const seen = order.get(s.uid);
    if (!seen) order.set(s.uid, { step: s, n: i + 1, times: 1 });
    else {
      const results = seen.step.results.map((r, k) => (r.kind === 'charge' ? r : { ...r, value: r.value + (s.results[k]?.value ?? 0) }));
      order.set(s.uid, { step: { ...seen.step, results, charge: s.charge }, n: seen.n, times: seen.times + 1 });
    }
  });
  const pieces = onBoard(board, defs);
  let out =
    `<svg viewBox="${-MARGIN.left} ${-MARGIN.top} ${W + MARGIN.left + MARGIN.right} ${H + MARGIN.top + MARGIN.bottom}" class="board-svg" role="img" aria-label="The board">` +
    `<defs><pattern id="hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="10" fill="${BAD}" fill-opacity="0.62"/></pattern></defs>`;

  // Column and row numbers.
  for (let x = 0; x < board.width; x++) {
    const hot = jamColumns.includes(x);
    out += `<text class="axis${hot ? ' hot' : ''}" x="${x * CELL + CELL / 2}" y="-5" font-size="11" text-anchor="middle">${x + 1}</text>`;
  }
  for (let y = 0; y < board.height; y++) {
    const hot = jamRows.includes(y);
    out += `<text class="axis${hot ? ' hot' : ''}" x="${W + 8}" y="${y * CELL + CELL / 2}" font-size="11" text-anchor="middle" dominant-baseline="central">${y + 1}</text>`;
  }

  // Cells.
  out += `<rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="${BOARD}" stroke="${INK}" stroke-width="3"/>`;
  for (let y = 0; y < board.height; y++) {
    for (let x = 0; x < board.width; x++) {
      out += `<rect x="${x * CELL + 3.5}" y="${y * CELL + 3.5}" width="${CELL - 7}" height="${CELL - 7}" rx="8" fill="${BOARD_CELL}"/>`;
    }
  }

  // Pieces: every shadow first, so that no shadow falls across another piece; then the bodies; then
  // the tabs, so that every tab can be seen sitting in its socket.
  let shadows = '';
  let bodies = '';
  let overlays = '';
  for (const p of pieces) {
    const hit = order.get(p.uid);
    const isJammed = hit !== undefined && !hit.step.fired;
    const shape = shapeOf(p.def, p.placed.rot);
    const color = view.foe ? FOE_COLOR : OWNER_COLOR[p.owner];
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
    if (hit) shadows += `<path d="${outline.d}" transform="translate(${p.placed.x * CELL} ${p.placed.y * CELL + CELL * DROP})" fill="${INK}" pointer-events="none"/>`;
    bodies += `<g class="${classes.join(' ')}" data-uid="${p.uid}" ${move}>`;
    if (view.fresh?.includes(p.uid)) bodies += `<path class="ring" d="${outline.d}" fill="none" stroke="#ffffff" stroke-width="9" stroke-linejoin="round"/>`;
    bodies += `<path class="outline" d="${outline.d}" fill="${color}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"${hit ? '' : ' stroke-dasharray="5 4"'}/>`;
    bodies += connectorMarks(outline, shape.ports, CELL, 'socket');
    if (p.def.anchor) bodies += `<circle cx="${at.x}" cy="${at.y}" r="${CELL * 0.4}" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="5 4"/>`;
    if (isJammed) bodies += iconAt('jam', at.x - 9, at.y - 4, 18, INK);
    else bodies += label(baseResults(p.def), at.x, at.y + (hit ? 5 : 0), CELL);
    if (hit) {
      const bx = shape.handle.x * CELL + 12;
      const by = shape.handle.y * CELL + 12;
      // The place in the firing order: the one number a piece carries, drawn large enough to read.
      bodies += `<circle cx="${bx}" cy="${by}" r="10" fill="${isJammed ? BAD : '#ffffff'}" stroke="${INK}" stroke-width="1.8"/><text x="${bx}" y="${by + 0.5}" font-size="13" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${isJammed ? '#ffffff' : INK}">${hit.n}</text>`;
    }
    if (view.locked?.includes(p.uid)) {
      // A pin in the corner of the handle cell below the firing number, clear of the label.
      const px = shape.handle.x * CELL + 10;
      const py = shape.handle.y * CELL + CELL - 9;
      bodies += `<circle cx="${px}" cy="${py}" r="5" fill="#ffffff" stroke="${INK}" stroke-width="1.6"/><circle cx="${px}" cy="${py}" r="1.9" fill="${INK}"/>`;
    }
    bodies += '</g>';

    // Over everything: a white rim where a tab sits in a socket, then the tabs' coloured dots.
    let rims = '';
    for (const port of shape.ports) {
      if (port.kind !== 'tab') continue;
      const linked = view.links.some(
        (l) => l.from === p.uid && l.x === port.x + p.placed.x && l.y === port.y + p.placed.y && l.side === port.side,
      );
      const knob = outline.knobs.get(portKey(port));
      if (linked && knob) rims += `<path d="${knob.d}" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    overlays += `<g pointer-events="none" ${move}${hit ? '' : ' opacity="0.55"'}>${rims}${connectorMarks(outline, shape.ports, CELL, 'tab')}</g>`;
  }
  out += shadows + bodies + overlays;

  // Jammed cells and cut lines go over the pieces so they can always be seen.
  for (let y = 0; y < board.height; y++) {
    for (let x = 0; x < board.width; x++) {
      if (jamColumns.includes(x) || jamRows.includes(y)) {
        out += `<rect x="${x * CELL}" y="${y * CELL}" width="${CELL}" height="${CELL}" fill="url(#hatch)" pointer-events="none"/>`;
      }
    }
  }
  for (const cut of cuts) {
    const at = (cut.after + 1) * CELL;
    const line = cut.axis === 'v' ? `x1="${at}" y1="-4" x2="${at}" y2="${H + 3}"` : `x1="-4" y1="${at}" x2="${W + 3}" y2="${at}"`;
    // A dashed white line with a dark edge, so it shows on the board and on every colour of piece.
    out += `<line ${line} stroke="${INK}" stroke-width="7" stroke-dasharray="8 8" stroke-linecap="round" pointer-events="none"/>`;
    out += `<line ${line} stroke="#ffffff" stroke-width="3.4" stroke-dasharray="8 8" stroke-linecap="round" pointer-events="none"/>`;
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

  // Cells the selected piece may go to.
  for (const spot of view.legal) {
    out += `<circle class="spot" cx="${spot.x * CELL + CELL / 2}" cy="${spot.y * CELL + CELL / 2}" r="8" fill="#7df2a8" stroke="${INK}" stroke-width="2" pointer-events="none"/>`;
  }
  return out + '</svg>';
}
