// The board: one grid shared by the whole party, where shaped pieces sit and
// connect, and whether an arrangement is legal.
//
// Fit rules. Pieces fit like jigsaw pieces:
//  - a piece lies wholly on the board and overlaps nothing;
//  - a tab may face the edge of the board, an empty cell or a flat side of another
//    piece (the owner's decision, 2026-12-12): the spark simply goes no further
//    that way. It cannot press against another tab or a socket it does not link
//    with (proposed: the owner named only the edge and a side with no socket);
//  - a socket may face anything. It links only when a tab it links with sits in it:
//    one of its colour, or either of them rainbow (`linksWith`, the owner's decision
//    of 2026-12-13), so a rainbow tab never meets a socket it cannot link with.
// Two pieces are linked where a tab sits in a socket. The spark travels along links.

import type { Board, Defs, OpResult, PieceDef, PieceInstance, Placed, Port, Rot, Rules, Side, Source } from './types';
import { CONNECTOR_NAME, linksWith } from './types';

export const STEP: Record<Side, { dx: number; dy: number }> = {
  N: { dx: 0, dy: -1 },
  E: { dx: 1, dy: 0 },
  S: { dx: 0, dy: 1 },
  W: { dx: -1, dy: 0 },
};
export const OPPOSITE: Record<Side, Side> = { N: 'S', E: 'W', S: 'N', W: 'E' };
const TURN: Record<Side, Side> = { N: 'E', E: 'S', S: 'W', W: 'N' };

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

/** A piece's cells and connectors after `rot` quarter turns clockwise, shifted to start at 0, 0. */
export function shapeOf(def: PieceDef, rot: Rot): Shape {
  let known = shapeCache.get(def);
  if (!known) shapeCache.set(def, (known = []));
  const cached = known[rot];
  if (cached) return cached;
  let cells = def.cells.map(([x, y]) => ({ x, y }));
  let ports = def.ports.map((p) => ({ ...p }));
  for (let i = 0; i < rot; i++) {
    cells = cells.map((c) => ({ x: -c.y, y: c.x }));
    ports = ports.map((p) => ({ x: -p.y, y: p.x, side: TURN[p.side], type: p.type, kind: p.kind }));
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
  /** The cell and side of `from` where the link leaves. */
  x: number;
  y: number;
  side: Side;
}

interface Scan {
  problem: string | null;
  links: Link[];
}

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
  for (const p of pieces) {
    for (const port of p.ports) {
      const nx = port.x + STEP[port.side].dx;
      const ny = port.y + STEP[port.side].dy;
      const tab = port.kind === 'tab';
      // A tab facing the edge of the board, an empty cell or a flat side leads nowhere: the spark stops there.
      if (nx < 0 || ny < 0 || nx >= board.width || ny >= board.height) continue;
      const otherUid = grid[ny * board.width + nx];
      if (otherUid === null || otherUid === p.uid) continue;
      const other = byUid.get(otherUid)!;
      const facing = other.ports.find((q) => q.x === nx && q.y === ny && q.side === OPPOSITE[port.side]);
      if (!facing) continue;
      if (facing.kind === port.kind) {
        if (tab) return { problem: `${p.def.name}'s tab meets ${other.def.name}'s tab. A tab needs a socket.`, links: [] };
        continue;
      }
      const [t, sk, tabOwner, socketOwner] = tab ? [port, facing, p, other] : [facing, port, other, p];
      if (!linksWith(t.type, sk.type)) {
        return {
          problem: `${tabOwner.def.name}'s ${CONNECTOR_NAME[t.type].toLowerCase()} tab does not fit ${socketOwner.def.name}'s ${CONNECTOR_NAME[sk.type].toLowerCase()} socket.`,
          links: [],
        };
      }
      links.push({ from: p.uid, to: otherUid, x: port.x, y: port.y, side: port.side });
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

/** Every link on a legal board. Each joined pair appears twice, once from each side. */
export function linksOf(board: Board, defs: Defs): Link[] {
  return scan(board, defs).links;
}

/** One stop on the spark's path: it enters one socket of one piece. */
export interface Visit {
  uid: string;
  /** The stop it came from, as an index into the path. -1 when it came from a source. */
  parent: number;
  /** The cell of this piece whose socket took the spark (2026-12-12: the spark spreads through the piece from here). */
  entry: { x: number; y: number };
  /** The cell of the piece before whose tab the spark left by, to come here. Unset when it came from a source. */
  exit?: { x: number; y: number };
}

/**
 * The path of the spark. It enters at each source through a socket, fires the
 * piece there, then leaves through that piece's tabs, in the order they are
 * written, following each branch to its end before starting the next.
 *
 * Each socket takes the spark once a spark, and a piece fires every time one of
 * its sockets takes it. So a piece with one socket fires once, and a piece with
 * two sockets fires twice if the spark finds its way back round to the second:
 * that is a loop. The loop then ends, because the sockets beyond it are used up.
 *
 * Jams and cuts do not change the path, only what happens along it. Pieces the
 * spark never reaches do not appear.
 */
export function pathOf(board: Board, defs: Defs): Visit[] {
  const pieces = new Map(onBoard(board, defs).map((p) => [p.uid, p]));
  const links = linksOf(board, defs);
  const path: Visit[] = [];
  /** Sockets that have taken the spark in this spark, as "uid|x,y,side". */
  const used = new Set<string>();

  const enter = (uid: string, socket: string, parent: number, exit?: { x: number; y: number }): void => {
    const key = `${uid}|${socket}`;
    if (used.has(key)) return;
    used.add(key);
    const index = path.length;
    const [x, y] = socket.split(',').map(Number);
    path.push(exit ? { uid, parent, entry: { x, y }, exit } : { uid, parent, entry: { x, y } });
    // Leave through the tabs, in the order the piece lists them.
    for (const port of pieces.get(uid)!.ports) {
      if (port.kind !== 'tab') continue;
      const link = links.find((l) => l.from === uid && l.x === port.x && l.y === port.y && l.side === port.side);
      if (!link) continue;
      const { dx, dy } = STEP[port.side];
      enter(link.to, `${port.x + dx},${port.y + dy},${OPPOSITE[port.side]}`, index, { x: port.x, y: port.y });
    }
  };

  for (const source of board.sources) {
    for (const p of pieces.values()) {
      if (p.ports.some((port) => port.kind === 'socket' && port.x === source.x && port.y === source.y && port.side === source.side)) {
        enter(p.uid, `${source.x},${source.y},${source.side}`, -1);
      }
    }
  }
  return path;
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
