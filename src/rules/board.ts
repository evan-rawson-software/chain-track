// The board: one grid shared by the whole party, where shaped pieces sit and
// link, and whether an arrangement is legal.
//
// Tabs and sockets as whole squares (the owner's decision of 2026-12-13: "a socket or a tab take an entire 1x1
// square each and a tab square will connect to any socket square that is adjacent to it on the board"):
//  - each of a piece's cells is a socket square, a tab square or plain;
//  - a tab square feeds every socket square of its colour beside it on the board, side to side (colours must match:
//    the owner's answer), that belongs to another piece (proposed: never its own);
//  - a piece lies wholly on the board and overlaps nothing. Nothing else is refused (proposed, following "open it
//    up"): a tab square beside nothing, the edge, a plain square, a tab or a socket of another colour feeds nothing there.
// The spark travels along links.

import type { Board, Connector, Defs, OpResult, PieceDef, PieceInstance, Placed, Port, Rot, Rules, Side, Source } from './types';
import { SIDES } from './types';

export const STEP: Record<Side, { dx: number; dy: number }> = {
  N: { dx: 0, dy: -1 },
  E: { dx: 1, dy: 0 },
  S: { dx: 0, dy: 1 },
  W: { dx: -1, dy: 0 },
};
export const OPPOSITE: Record<Side, Side> = { N: 'S', E: 'W', S: 'N', W: 'E' };

export interface Shape {
  cells: { x: number; y: number }[];
  ports: Port[];
  width: number;
  height: number;
  /** Where the piece's [0, 0] cell ended up after turning. Pieces are placed by this cell. */
  handle: { x: number; y: number };
}

/**
 * Shapes already worked out, by definition. Kept by the definition itself, not
 * its id: two copies, or a copy from another run, can share an id and differ.
 */
const shapeCache = new WeakMap<PieceDef, Shape[]>();

/** A piece's cells and connector squares after `rot` quarter turns clockwise, shifted to start at 0, 0. */
export function shapeOf(def: PieceDef, rot: Rot): Shape {
  let known = shapeCache.get(def);
  if (!known) shapeCache.set(def, (known = []));
  const cached = known[rot];
  if (cached) return cached;
  let cells = def.cells.map(([x, y]) => ({ x, y }));
  let ports = def.ports.map((p) => ({ ...p }));
  for (let i = 0; i < rot; i++) {
    cells = cells.map((c) => ({ x: -c.y, y: c.x }));
    ports = ports.map((p) => ({ x: -p.y, y: p.x, type: p.type, kind: p.kind }));
  }
  const minX = Math.min(...cells.map((c) => c.x));
  const minY = Math.min(...cells.map((c) => c.y));
  cells = cells.map((c) => ({ x: c.x - minX, y: c.y - minY }));
  ports = ports.map((p) => ({ ...p, x: p.x - minX, y: p.y - minY }));
  const shape: Shape = {
    cells,
    ports,
    width: Math.max(...cells.map((c) => c.x)) + 1,
    height: Math.max(...cells.map((c) => c.y)) + 1,
    handle: cells[def.cells.findIndex(([x, y]) => x === 0 && y === 0)],
  };
  known[rot] = shape;
  return shape;
}

/** A piece's definition: a copy kept by the board itself (an enemy's), or one from `defs`. */
export function defOf(board: Board, defs: Defs, uid: string): PieceDef {
  const piece = board.pieces[uid];
  if (!piece) throw new Error(`Unknown piece ${uid}`);
  const def = board.defs?.[piece.def] ?? defs[piece.def];
  if (!def) throw new Error(`Unknown piece definition ${piece.def}`);
  return def;
}

export interface OnBoard {
  uid: string;
  owner: number;
  def: PieceDef;
  placed: Placed;
  /** Absolute cells and connectors. */
  cells: { x: number; y: number }[];
  ports: Port[];
}

/** Every piece on the board with its absolute cells, in a fixed order. */
export function onBoard(board: Board, defs: Defs): OnBoard[] {
  return board.placed.map((placed) => {
    const def = defOf(board, defs, placed.uid);
    const shape = shapeOf(def, placed.rot);
    return {
      uid: placed.uid,
      owner: board.pieces[placed.uid].owner,
      def,
      placed,
      cells: shape.cells.map((c) => ({ x: c.x + placed.x, y: c.y + placed.y })),
      ports: shape.ports.map((p) => ({ ...p, x: p.x + placed.x, y: p.y + placed.y })),
    };
  });
}

/** For each cell (y * width + x), the uid of the piece covering it, or null. */
export function occupancy(board: Board, defs: Defs): (string | null)[] {
  const grid: (string | null)[] = new Array(board.width * board.height).fill(null);
  for (const p of onBoard(board, defs)) {
    for (const c of p.cells) {
      if (c.x >= 0 && c.y >= 0 && c.x < board.width && c.y < board.height) grid[c.y * board.width + c.x] = p.uid;
    }
  }
  return grid;
}

export interface Link {
  from: string;
  to: string;
  /** The tab square of `from` the link leaves by, and the way to the socket square of `to` beside it. */
  x: number;
  y: number;
  side: Side;
}

interface Scan {
  problem: string | null;
  links: Link[];
}

/** The connector square of a piece at an absolute cell, if it has one there. */
export const portAt = (piece: { ports: Port[] }, x: number, y: number): Port | undefined => piece.ports.find((p) => p.x === x && p.y === y);

function scan(board: Board, defs: Defs): Scan {
  const pieces = onBoard(board, defs);
  const grid: (string | null)[] = new Array(board.width * board.height).fill(null);
  for (const p of pieces) {
    for (const c of p.cells) {
      if (c.x < 0 || c.y < 0 || c.x >= board.width || c.y >= board.height) {
        return { problem: `${p.def.name} does not fit on the board there.`, links: [] };
      }
      const i = c.y * board.width + c.x;
      if (grid[i] !== null) {
        const other = pieces.find((q) => q.uid === grid[i])!;
        return { problem: `${p.def.name} overlaps ${other.def.name}.`, links: [] };
      }
      grid[i] = p.uid;
    }
  }
  const byUid = new Map(pieces.map((p) => [p.uid, p]));
  const links: Link[] = [];
  // Each tab square, in the order its piece lists them, looks at its four neighbours in a fixed order (N, E, S, W).
  for (const p of pieces) {
    for (const port of p.ports) {
      if (port.kind !== 'tab') continue;
      for (const side of SIDES) {
        const nx = port.x + STEP[side].dx;
        const ny = port.y + STEP[side].dy;
        if (nx < 0 || ny < 0 || nx >= board.width || ny >= board.height) continue;
        const otherUid = grid[ny * board.width + nx];
        if (otherUid === null || otherUid === p.uid) continue;
        const socket = portAt(byUid.get(otherUid)!, nx, ny);
        if (socket?.kind === 'socket' && socket.type === port.type) links.push({ from: p.uid, to: otherUid, x: port.x, y: port.y, side });
      }
    }
  }
  return { problem: null, links };
}

/** The first problem with the board, or null when the arrangement is legal. */
export function findProblem(board: Board, defs: Defs): string | null {
  const seen = new Set<string>();
  const all = [...board.placed.map((p) => p.uid), ...board.benches.flat()];
  for (const uid of all) {
    if (!board.pieces[uid]) return `Unknown piece ${uid}.`;
    if (seen.has(uid)) return `${defOf(board, defs, uid).name} is in two places.`;
    seen.add(uid);
  }
  return scan(board, defs).problem;
}

/** Every link on a legal board, from a tab square to a socket square beside it: by piece, then tab square, then N, E, S, W. */
export function linksOf(board: Board, defs: Defs): Link[] {
  return scan(board, defs).links;
}

/** One stop on the spark's path: it enters one socket square of one piece. */
export interface Visit {
  uid: string;
  /** The stop it came from, as an index into the path. -1 when it came from a source. */
  parent: number;
  /** The socket square of this piece that took the spark (2026-12-12: the spark spreads through the piece from here). */
  entry: { x: number; y: number };
  /** The tab square of the piece before that the spark left by, to come here. Unset when it came from a source. */
  exit?: { x: number; y: number };
}

/**
 * The path of the spark. It enters at each source through a socket square on the entry cell (any colour), fires the
 * piece there, then leaves by that piece's tab squares, in the order the piece lists them, and from each tab square
 * into the socket squares beside it, looking N, E, S, then W (proposed), following each branch to its end before
 * starting the next.
 *
 * Each socket square takes the spark once a spark, and a piece fires every time one of
 * them takes it. So a piece with one socket fires once, and a piece with
 * two sockets fires twice if the spark finds its way back round to the second:
 * that is a loop. The loop then ends, because the sockets beyond it are used up.
 *
 * Jams and cuts do not change the path, only what happens along it. Pieces the
 * spark never reaches do not appear.
 */
export function pathOf(board: Board, defs: Defs): Visit[] {
  const pieces = new Map(onBoard(board, defs).map((p) => [p.uid, p]));
  const out = new Map<string, Link[]>();
  for (const l of linksOf(board, defs)) {
    const key = `${l.from}|${l.x},${l.y}`;
    out.set(key, [...(out.get(key) ?? []), l]);
  }
  const path: Visit[] = [];
  /** Socket squares that have taken the spark in this spark, as "uid|x,y". */
  const used = new Set<string>();

  const enter = (uid: string, entry: { x: number; y: number }, parent: number, exit?: { x: number; y: number }): void => {
    const key = `${uid}|${entry.x},${entry.y}`;
    if (used.has(key)) return;
    used.add(key);
    const index = path.length;
    path.push(exit ? { uid, parent, entry, exit } : { uid, parent, entry });
    // Leave by the tab squares, in the order the piece lists them, into each socket square beside them.
    for (const port of pieces.get(uid)!.ports) {
      if (port.kind !== 'tab') continue;
      for (const link of out.get(`${uid}|${port.x},${port.y}`) ?? []) {
        enter(link.to, { x: port.x + STEP[link.side].dx, y: port.y + STEP[link.side].dy }, index, { x: port.x, y: port.y });
      }
    }
  };

  for (const source of board.sources) {
    for (const p of pieces.values()) {
      if (portAt(p, source.x, source.y)?.kind === 'socket') enter(p.uid, { x: source.x, y: source.y }, -1);
    }
  }
  return path;
}

/**
 * Somewhere a new piece could take the spark: an empty entry cell (any colour of socket square), or an empty cell
 * beside a tab square (a socket square of the tab's colour). In a fixed order, without repeats.
 */
export interface Opening {
  x: number;
  y: number;
  /** The colour the socket square there must be. Null at an entry, where any colour takes the spark. */
  type: Connector | null;
}

/** Every opening on a board (`Opening`). */
export function openingsOf(board: Board, defs: Defs): Opening[] {
  const grid = occupancy(board, defs);
  const empty = (x: number, y: number) => x >= 0 && y >= 0 && x < board.width && y < board.height && grid[y * board.width + x] === null;
  const out: Opening[] = [];
  const seen = new Set<string>();
  const add = (o: Opening) => {
    const key = `${o.x},${o.y},${o.type}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(o);
  };
  for (const s of board.sources) if (empty(s.x, s.y)) add({ x: s.x, y: s.y, type: null });
  for (const p of onBoard(board, defs)) {
    for (const port of p.ports) {
      if (port.kind !== 'tab') continue;
      for (const side of SIDES) {
        const [x, y] = [port.x + STEP[side].dx, port.y + STEP[side].dy];
        if (empty(x, y)) add({ x, y, type: port.type });
      }
    }
  }
  return out;
}

/**
 * Every way to put a piece so that one of its socket squares lies on an opening's cell, with the colour it asks for:
 * where its handle goes and its turn, by turn and then by socket square. `rots` limits the turns tried. Whether it
 * then stands legally is for `placePiece` to say.
 */
export function hangings(def: PieceDef, at: Opening, rots: readonly Rot[] = [0, 1, 2, 3]): { x: number; y: number; rot: Rot; socket: number }[] {
  const out: { x: number; y: number; rot: Rot; socket: number }[] = [];
  for (const rot of rots) {
    const shape = shapeOf(def, rot);
    shape.ports.forEach((port, i) => {
      if (port.kind !== 'socket' || (at.type !== null && port.type !== at.type)) return;
      out.push({ x: at.x - port.x + shape.handle.x, y: at.y - port.y + shape.handle.y, rot, socket: i });
    });
  }
  return out;
}

function cloneBoard(board: Board): Board {
  return {
    ...board,
    placed: board.placed.map((p) => ({ ...p })),
    benches: board.benches.map((b) => [...b]),
  };
}

function lift(board: Board, uid: string): void {
  board.placed = board.placed.filter((p) => p.uid !== uid);
  board.benches = board.benches.map((b) => b.filter((u) => u !== uid));
}

/** Where a piece is now, or null when it is on a bench. */
export function locate(board: Board, uid: string): Placed | null {
  return board.placed.find((p) => p.uid === uid) ?? null;
}

/** The absolute cell of a placed piece's handle. */
export function handleOf(board: Board, defs: Defs, uid: string): { x: number; y: number } | null {
  const placed = locate(board, uid);
  if (!placed) return null;
  const shape = shapeOf(defOf(board, defs, uid), placed.rot);
  return { x: placed.x + shape.handle.x, y: placed.y + shape.handle.y };
}

/**
 * Put a piece on the board, from a bench or from elsewhere on the board, turned
 * `rot` quarter turns, with its handle cell at x, y.
 */
export function placePiece(board: Board, defs: Defs, uid: string, x: number, y: number, rot: Rot): OpResult<Board> {
  const def = defOf(board, defs, uid);
  const shape = shapeOf(def, rot);
  const next = cloneBoard(board);
  lift(next, uid);
  next.placed.push({ uid, x: x - shape.handle.x, y: y - shape.handle.y, rot });
  next.placed.sort((a, b) => (a.uid < b.uid ? -1 : 1));
  const problem = findProblem(next, defs);
  return problem ? { ok: false, reason: problem } : { ok: true, value: next };
}

/** Take a piece off the board and put it on its owner's bench. */
export function benchPiece(board: Board, _defs: Defs, uid: string): OpResult<Board> {
  if (!locate(board, uid)) return { ok: false, reason: 'That piece is already on the bench.' };
  const next = cloneBoard(board);
  lift(next, uid);
  next.benches[board.pieces[uid].owner].push(uid);
  return { ok: true, value: next };
}

/** Every cell the piece's handle could legally go, at this turn. */
export function legalSpots(board: Board, defs: Defs, uid: string, rot: Rot): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let y = 0; y < board.height; y++) {
    for (let x = 0; x < board.width; x++) {
      if (placePiece(board, defs, uid, x, y, rot).ok) out.push({ x, y });
    }
  }
  return out;
}

/** Where the spark enters a board of this height, for this many players. */
export function sourcesFor(height: number, players: number): Source[] {
  if (players <= 2) return [{ x: 0, y: Math.floor((height - 1) / 2), side: 'W' }];
  const q = Math.floor(height / 4);
  return [
    { x: 0, y: q, side: 'W' },
    { x: 0, y: height - 1 - q, side: 'W' },
  ];
}

/** The rows of a board for this many players before any are gained: `rowsBase + rowsPerPlayer` each. */
export const baseRows = (rules: Rules, players: number): number => rules.rowsBase + rules.rowsPerPlayer * players;

/**
 * The size of a board for this many players that has gained `gained` rows in
 * the run. Gained rows are added at the bottom, and the spark enters on the
 * rows it entered on before any were gained, so nothing on a board moves or
 * comes off the path when it grows.
 */
export function boardFrame(rules: Rules, players: number, gained = 0): Pick<Board, 'width' | 'height' | 'sources'> {
  const rows = baseRows(rules, players);
  return { width: rules.boardWidth, height: rows + gained, sources: sourcesFor(rows, players) };
}

/** How many rows this board has gained over a new board for its players. */
export const rowsGainedBy = (board: Board, rules: Rules, players: number): number => Math.max(0, board.height - baseRows(rules, players));

/** The same board with `rows` more rows at the bottom. Every piece and every entry stays where it was. */
export function growBoard(board: Board, rows: number): Board {
  return rows > 0 ? { ...cloneBoard(board), height: board.height + rows } : board;
}

/** An empty board for these players, with every piece on its owner's bench, after `gained` rows gained in the run. */
export function makeBoard(rules: Rules, hands: PieceInstance[][], gained = 0): Board {
  const pieces: Record<string, PieceInstance> = {};
  for (const hand of hands) for (const piece of hand) pieces[piece.uid] = piece;
  return {
    ...boardFrame(rules, hands.length, gained),
    pieces,
    placed: [],
    benches: hands.map((hand) => hand.map((p) => p.uid)),
  };
}
