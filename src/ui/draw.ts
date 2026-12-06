// Drawing the board and its pieces as SVG. Shapes are polyominoes, drawn cell by
// cell with an outline round the outside, a knob for each tab and a notch for each socket.

import { onBoard, OPPOSITE, shapeOf, STEP } from '../rules';
import type { Board, ChainStep, Connector, Defs, EffectResult, Link, PieceDef, Port, ResolvedIntent, Rot, Side } from '../rules';
import { iconAt } from './icons';

export const CELL = 48;
/** Margins round the board, in the same units: room for the spark arrows and the numbers. */
export const MARGIN = { left: 22, top: 16, right: 14, bottom: 4 };

export const OWNER_COLOR = ['#b9a0ff', '#ff8fc0', '#e8d66a', '#cfd6e6'];
const CONNECTOR_COLOR: Record<Connector, string> = { ember: '#ff8a4c', tide: '#4db2ff', gale: '#5fd6a0' };
const FX_COLOR: Record<EffectResult['kind'], string> = {
  damage: '#ff9b8f',
  block: '#8fcbff',
  heal: '#6fdc8c',
  weaken: '#d5a6ff',
  charge: '#ffd166',
};
const GOLD = '#ffd166';
const BAD = '#ff6b6b';
const DARK = '#13151b';
/** How far a knob reaches, as a share of a cell. */
const KNOB = 0.3;
/** The colour seen through a socket: the board behind the piece. */
const HOLE = '#0d0f14';

/** The middle of one edge of a cell. */
function edge(x: number, y: number, side: Side, cell: number): { mx: number; my: number } {
  const cx = x * cell + cell / 2;
  const cy = y * cell + cell / 2;
  return { mx: cx + (STEP[side].dx * cell) / 2, my: cy + (STEP[side].dy * cell) / 2 };
}

/**
 * A jigsaw knob based on the middle of a cell edge. With dir 1 it sticks out of
 * the cell (a tab); with dir -1 it is cut into the cell (a socket). Ember is
 * pointed, Tide is round, Gale is square, so a tab and its socket are the same outline.
 */
function knob(port: Port, cell: number, dir: 1 | -1, attrs: string): string {
  const { mx, my } = edge(port.x, port.y, port.side, cell);
  const ux = STEP[port.side].dx * dir;
  const uy = STEP[port.side].dy * dir;
  const px = -STEP[port.side].dy;
  const py = STEP[port.side].dx;
  const at = (along: number, across: number) => `${(mx + ux * along + px * across).toFixed(2)} ${(my + uy * along + py * across).toFixed(2)}`;
  const depth = cell * KNOB;
  let d: string;
  if (port.type === 'ember') {
    const half = cell * 0.2;
    d = `M${at(-1, -half)}L${at(depth, 0)}L${at(-1, half)}Z`;
  } else if (port.type === 'gale') {
    const half = cell * 0.15;
    d = `M${at(-1, -half)}L${at(depth * 0.85, -half)}L${at(depth * 0.85, half)}L${at(-1, half)}Z`;
  } else {
    const r = cell * 0.15;
    const neck = r * 0.55;
    const c = depth - r;
    const k = Math.sqrt(r * r - neck * neck);
    d = `M${at(-1, -neck)}L${at(c - k, -neck)}A${r} ${r} 0 1 ${dir === 1 ? 1 : 0} ${at(c - k, neck)}L${at(-1, neck)}Z`;
  }
  return `<path d="${d}" ${attrs} stroke-linejoin="round"/>`;
}

/** A tab is part of its piece: outlined in the piece's colour and filled with the connector's. Gold-edged when it sits in a socket. */
const tab = (port: Port, cell: number, color: string, linked: boolean) =>
  knob(port, cell, 1, `fill="${CONNECTOR_COLOR[port.type]}" stroke="${linked ? GOLD : color}" stroke-width="${cell * 0.055}"`);
/** A socket is a notch cut out of its piece, rimmed in the connector's colour. */
const socket = (port: Port, cell: number) =>
  knob(port, cell, -1, `fill="${HOLE}" stroke="${CONNECTOR_COLOR[port.type]}" stroke-width="${cell * 0.05}"`);
const knobs = (ports: Port[], cell: number, kind: Port['kind'], color: string, linked: (p: Port) => boolean = () => false) =>
  ports.filter((p) => p.kind === kind).map((p) => (kind === 'tab' ? tab(p, cell, color, linked(p)) : socket(p, cell))).join('');

/** Where to centre the label in the handle cell: nudged away from any socket cut into that cell. */
function labelCentre(ports: Port[], handle: { x: number; y: number }, cell: number): { x: number; y: number } {
  let x = handle.x * cell + cell / 2;
  let y = handle.y * cell + cell / 2;
  for (const p of ports) {
    if (p.kind !== 'socket' || p.x !== handle.x || p.y !== handle.y) continue;
    x -= STEP[p.side].dx * cell * KNOB * 0.42;
    y -= STEP[p.side].dy * cell * KNOB * 0.42;
  }
  return { x, y };
}

/** The cells and outline of a shape, with its top-left at 0, 0. */
function body(cells: { x: number; y: number }[], cell: number, color: string, fillOpacity: number, dashed: boolean): string {
  const has = (x: number, y: number) => cells.some((c) => c.x === x && c.y === y);
  const inset = cell * 0.04;
  let out = '';
  for (const c of cells) {
    out += `<rect x="${c.x * cell}" y="${c.y * cell}" width="${cell}" height="${cell}" fill="${color}" fill-opacity="${fillOpacity}"/>`;
  }
  let d = '';
  for (const c of cells) {
    const x0 = c.x * cell + inset;
    const y0 = c.y * cell + inset;
    const x1 = (c.x + 1) * cell - inset;
    const y1 = (c.y + 1) * cell - inset;
    // Stretch each outer edge to the cell boundary where the shape carries on, so corners meet.
    const l = has(c.x - 1, c.y) ? c.x * cell : x0;
    const r = has(c.x + 1, c.y) ? (c.x + 1) * cell : x1;
    const t = has(c.x, c.y - 1) ? c.y * cell : y0;
    const b = has(c.x, c.y + 1) ? (c.y + 1) * cell : y1;
    if (!has(c.x, c.y - 1)) d += `M${l} ${y0}H${r}`;
    if (!has(c.x, c.y + 1)) d += `M${l} ${y1}H${r}`;
    if (!has(c.x - 1, c.y)) d += `M${x0} ${t}V${b}`;
    if (!has(c.x + 1, c.y)) d += `M${x1} ${t}V${b}`;
  }
  out += `<path class="outline" d="${d}" fill="none" stroke="${color}" stroke-width="${cell * 0.055}" stroke-linecap="round"${dashed ? ` stroke-dasharray="${cell * 0.1} ${cell * 0.1}"` : ''}/>`;
  return out;
}

function fxText(r: EffectResult): string {
  if (r.kind === 'charge') return `+${r.value}`;
  return r.kind === 'damage' && r.hits > 1 ? `${r.value}×${r.hits}` : `${r.value}`;
}

/** The effect numbers, stacked and centred in one cell. */
function label(results: EffectResult[], cx: number, cy: number, cell: number): string {
  const size = cell * (results.length > 1 ? 0.25 : 0.29);
  const gap = size * 1.12;
  let out = '';
  results.forEach((r, i) => {
    const text = fxText(r);
    const y = cy + (i - (results.length - 1) / 2) * gap;
    const width = size * 0.95 + text.length * size * 0.56;
    const x = cx - width / 2;
    out += iconAt(r.kind, x, y - size / 2, size * 0.9, FX_COLOR[r.kind]);
    out += `<text x="${x + size * 0.98}" y="${y}" font-size="${size}" fill="${FX_COLOR[r.kind]}" dominant-baseline="central">${text}</text>`;
  });
  return out;
}

function baseResults(def: PieceDef): EffectResult[] {
  return def.effects.map((e) => ({ kind: e.kind, value: e.amount, hits: e.kind === 'damage' ? e.hits ?? 1 : 1 }));
}

/** A small picture of one piece on its own, for the bench and the detail panel. */
export function pieceSvg(def: PieceDef, rot: Rot, owner: number, cell: number, showHandle = false): string {
  const shape = shapeOf(def, rot);
  const pad = cell * 0.38;
  const w = shape.width * cell + pad * 2;
  const h = shape.height * cell + pad * 2;
  const hx = shape.handle.x * cell + cell / 2;
  const hy = shape.handle.y * cell + cell / 2;
  const at = labelCentre(shape.ports, shape.handle, cell);
  return (
    `<svg viewBox="${-pad} ${-pad} ${w} ${h}" width="${w}" height="${h}" class="piece-svg" aria-hidden="true">` +
    body(shape.cells, cell, OWNER_COLOR[owner], 0.3, false) +
    (def.anchor ? `<circle cx="${hx}" cy="${hy}" r="${cell * 0.42}" fill="none" stroke="${GOLD}" stroke-width="${cell * 0.05}"/>` : '') +
    knobs(shape.ports, cell, 'socket', OWNER_COLOR[owner]) +
    label(baseResults(def), at.x, at.y, cell) +
    knobs(shape.ports, cell, 'tab', OWNER_COLOR[owner]) +
    (showHandle ? `<circle cx="${shape.handle.x * cell + cell * 0.16}" cy="${shape.handle.y * cell + cell * 0.16}" r="${cell * 0.07}" fill="#fff"/>` : '') +
    '</svg>'
  );
}

export interface BoardView {
  intent: ResolvedIntent;
  steps: ChainStep[];
  links: Link[];
  selected: string | null;
  /** Cells where the selected piece's handle may go. */
  legal: { x: number; y: number }[];
  chargePercent: number;
}

/** The whole board: cells, jams, cuts, spark sources, pieces, links and firing order. */
export function boardSvg(board: Board, defs: Defs, view: BoardView): string {
  const W = board.width * CELL;
  const H = board.height * CELL;
  const jammed = new Set(view.intent.jammed);
  const order = new Map(view.steps.map((s, i) => [s.uid, { step: s, n: i + 1 }]));
  const pieces = onBoard(board, defs);
  let out =
    `<svg viewBox="${-MARGIN.left} ${-MARGIN.top} ${W + MARGIN.left + MARGIN.right} ${H + MARGIN.top + MARGIN.bottom}" class="board-svg" role="img" aria-label="The board">` +
    `<defs><pattern id="hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="10" fill="${BAD}" fill-opacity="0.42"/></pattern></defs>`;

  // Column and row numbers.
  for (let x = 0; x < board.width; x++) {
    const hot = view.intent.jamColumns.includes(x);
    out += `<text x="${x * CELL + CELL / 2}" y="-5" font-size="11" text-anchor="middle" fill="${hot ? BAD : '#9aa3b5'}"${hot ? ' font-weight="700"' : ''}>${x + 1}</text>`;
  }
  for (let y = 0; y < board.height; y++) {
    const hot = view.intent.jamRows.includes(y);
    out += `<text x="${W + 8}" y="${y * CELL + CELL / 2}" font-size="11" text-anchor="middle" dominant-baseline="central" fill="${hot ? BAD : '#9aa3b5'}"${hot ? ' font-weight="700"' : ''}>${y + 1}</text>`;
  }

  // Cells.
  out += `<rect x="0" y="0" width="${W}" height="${H}" rx="6" fill="#0d0f14" stroke="#333a4a"/>`;
  for (let y = 0; y < board.height; y++) {
    for (let x = 0; x < board.width; x++) {
      out += `<rect x="${x * CELL + 1.5}" y="${y * CELL + 1.5}" width="${CELL - 3}" height="${CELL - 3}" rx="5" fill="none" stroke="#262c3a" stroke-dasharray="3 3"/>`;
    }
  }

  // Pieces.
  for (const p of pieces) {
    const hit = order.get(p.uid);
    const isJammed = hit !== undefined && !hit.step.fired;
    const shape = shapeOf(p.def, p.placed.rot);
    const color = OWNER_COLOR[p.owner];
    const classes = ['pc'];
    if (!hit) classes.push('unreached');
    if (isJammed) classes.push('jammed');
    if (view.selected === p.uid) classes.push('selected');
    const hx = shape.handle.x * CELL + CELL / 2;
    const hy = shape.handle.y * CELL + CELL / 2;
    out += `<g class="${classes.join(' ')}" data-uid="${p.uid}" transform="translate(${p.placed.x * CELL} ${p.placed.y * CELL})">`;
    out += body(shape.cells, CELL, color, hit ? 0.3 : 0.12, !hit);
    if (p.def.anchor) out += `<circle cx="${hx}" cy="${hy}" r="${CELL * 0.42}" fill="none" stroke="${GOLD}" stroke-width="2"/>`;
    const at = labelCentre(shape.ports, shape.handle, CELL);
    out += knobs(shape.ports, CELL, 'socket', color);
    if (isJammed) out += iconAt('jam', at.x - 9, at.y - 4, 18, BAD);
    else out += label(hit ? hit.step.results : baseResults(p.def), at.x, at.y + (hit ? 5 : 0), CELL);
    if (hit) {
      const bx = shape.handle.x * CELL + 11;
      const by = shape.handle.y * CELL + 12;
      out += `<circle cx="${bx}" cy="${by}" r="7.5" fill="${isJammed ? BAD : GOLD}"/><text x="${bx}" y="${by}" font-size="10" font-weight="800" text-anchor="middle" dominant-baseline="central" fill="#1a1400">${hit.n}</text>`;
      if (hit.step.fired && hit.step.charge > 0) {
        out += `<text x="${bx + 9}" y="${by}" font-size="8.5" font-weight="800" dominant-baseline="central" fill="${GOLD}">+${hit.step.charge * view.chargePercent}%</text>`;
      }
    }
    if (view.selected === p.uid) {
      out += `<path d="${shape.cells.map((c) => `M${c.x * CELL} ${c.y * CELL}h${CELL}v${CELL}h${-CELL}z`).join('')}" fill="#fff" fill-opacity="0.1" stroke="none"/>`;
    }
    out += '</g>';
  }

  // Tabs go on top of everything, because a tab reaches into the piece next door.
  // A tab that sits in a socket gets a gold edge.
  for (const p of pieces) {
    const linked = (port: Port) => view.links.some((l) => l.from === p.uid && l.x === port.x && l.y === port.y && l.side === port.side);
    out += `<g pointer-events="none"${order.has(p.uid) ? '' : ' opacity="0.6"'}>${knobs(p.ports, CELL, 'tab', OWNER_COLOR[p.owner], linked)}</g>`;
  }

  // Jammed cells and cut lines go over the pieces so they can always be seen.
  for (let y = 0; y < board.height; y++) {
    for (let x = 0; x < board.width; x++) {
      if (jammed.has(y * board.width + x)) {
        out += `<rect x="${x * CELL}" y="${y * CELL}" width="${CELL}" height="${CELL}" fill="url(#hatch)" pointer-events="none"/>`;
      }
    }
  }
  for (const cut of view.intent.cuts) {
    const at = (cut.after + 1) * CELL;
    out +=
      cut.axis === 'v'
        ? `<line x1="${at}" y1="-4" x2="${at}" y2="${H + 2}" stroke="${BAD}" stroke-width="3" stroke-dasharray="7 5"/>`
        : `<line x1="-4" y1="${at}" x2="${W + 2}" y2="${at}" stroke="${BAD}" stroke-width="3" stroke-dasharray="7 5"/>`;
  }

  // Where the spark comes in.
  for (const s of board.sources) {
    const taken = pieces.some((p) => p.ports.some((port) => port.kind === 'socket' && port.x === s.x && port.y === s.y && port.side === s.side));
    const { mx, my } = edge(s.x, s.y, s.side, CELL);
    const d = STEP[OPPOSITE[s.side]];
    const tip = { x: mx + d.dx * 14, y: my + d.dy * 14 };
    const back = { x: mx - d.dx * 17, y: my - d.dy * 17 };
    const pts = [
      [tip.x, tip.y],
      [back.x + d.dy * 10, back.y + d.dx * 10],
      [back.x - d.dy * 10, back.y - d.dx * 10],
    ];
    out += `<polygon points="${pts.map((p) => p.join(',')).join(' ')}" fill="${taken ? GOLD : 'none'}" stroke="${GOLD}" stroke-width="2" stroke-linejoin="round"/>`;
  }

  // Cells the selected piece may go to.
  for (const spot of view.legal) {
    out += `<circle class="spot" cx="${spot.x * CELL + CELL / 2}" cy="${spot.y * CELL + CELL / 2}" r="7" fill="#6fdc8c" fill-opacity="0.85" stroke="${DARK}" stroke-width="1.5" pointer-events="none"/>`;
  }
  return out + '</svg>';
}
