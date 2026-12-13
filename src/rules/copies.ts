// Copies of pieces. A written piece says what it is: its name, cells, effects,
// and how many sockets and tabs it has. Every copy of it that is put in front
// of a player, or onto an enemy's board, rolls its own connectors: where they
// sit, and their shapes. So two copies of one piece can link differently.
//
// The rules of a roll (proposed; the owner decided only that connectors are
// random per copy, may lean on the pool and the effect, and keep their counts,
// and on 2026-12-13 that each is a whole square of the piece):
//  - as many socket squares and as many tab squares as the written piece has,
//    each on a cell of its own, every cell as likely; the other cells are plain;
//  - a piece with two sockets has them side by side (the owner's decision, 2026-12-12, read for squares as
//    two cells next to each other, `socketPairs`), so one tab square or two neighbours can feed both;
//  - the copy can start a board: turned some way, one of its socket squares lies on
//    the entry cell of the smallest board with the piece standing on the board.
//    Places are rolled again until that holds;
//  - each connector's colour is drawn by weight: the pool's leaning times the
//    main effect's leaning (`ConnectorRules`).

import { hangings, makeBoard, openingsOf, pathOf, placePiece } from './board';
import type { Rng } from './rng';
import { mainEffect } from './strength';
import { CONNECTORS } from './types';
import type { Board, Connector, Defs, Leaning, PieceDef, PieceInstance, Port, Rules } from './types';

/** What separates the piece's id from the rest of a copy's id. Written ids never contain it. */
export const COPY_MARK = '~';

/**
 * Which piece an id is: the written (or rare) piece a copy was made from, or
 * the id itself. Ask this whenever a rule cares which piece something is
 * (its class, whether a shelf or a board already has one, an enemy's own).
 */
export function baseOf(id: string): string {
  const at = id.indexOf(COPY_MARK);
  return at < 0 ? id : id.slice(0, at);
}

/** The id of a copy of `id`, told apart from other copies by `tag`. */
export const copyId = (id: string, tag: string | number): string => `${baseOf(id)}${COPY_MARK}${tag}`;

/** How many sockets and tabs a piece has. */
export function portCounts(def: PieceDef): { sockets: number; tabs: number } {
  const sockets = def.ports.filter((p) => p.kind === 'socket').length;
  return { sockets, tabs: def.ports.length - sockets };
}

type Cell = { x: number; y: number };

/** A piece's cells as `Cell`s, in the order written. */
const cellsOf = (cells: [number, number][]): Cell[] => cells.map(([x, y]) => ({ x, y }));

/** The leaning a piece's main effect gives its connectors. */
export function effectLeaning(def: PieceDef, rules: Rules): Leaning {
  const kind = mainEffect(def);
  return rules.connectors.effects.find((e) => e.kinds.includes(kind))?.weights ?? rules.connectors.otherEffects;
}

/** One connector shape, drawn by the pool's leaning times the effect's. */
export function drawType(rng: Rng, pool: Leaning, effect: Leaning): Connector {
  const weights = CONNECTORS.map((c) => Math.max(0, pool[c] ?? 0) * Math.max(0, effect[c] ?? 0));
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return CONNECTORS[rng.int(CONNECTORS.length)];
  let roll = rng.int(total);
  return CONNECTORS[weights.findIndex((w) => (roll -= w) < 0)];
}

/** An empty board of the smallest size, holding these pieces as one player's spares. */
function smallestBoard(rules: Rules, pieces: PieceDef[]): { board: Board; defs: Defs } {
  const hand: PieceInstance[] = pieces.map((def, i) => ({ uid: `probe${i}`, def: def.id, owner: 0 }));
  return { board: makeBoard(rules, [hand]), defs: Object.fromEntries(pieces.map((def) => [def.id, def])) };
}

/**
 * Can this piece start a board? Turned some way, one of its socket squares lies on
 * an entry cell of the smallest board (one player), with the piece
 * standing legally there on its own. Asked of the rules' own `placePiece` and `pathOf`.
 */
export function canStart(def: PieceDef, rules: Rules): boolean {
  // The answer depends only on the shape, where the connectors sit and the board's size, so it is remembered.
  // It is always asked of the smallest board (one player, no rows gained), whose size the key holds. That is
  // still right in a run whose board has grown: rows are only ever added, at the bottom, and the entries stay
  // where they were, so a piece that can start the smallest board can start every board it will meet.
  const key = JSON.stringify([rules.boardWidth, rules.rowsBase, rules.rowsPerPlayer, def.cells, def.ports.map((p) => [p.x, p.y, p.kind])]);
  const known = startable.get(key);
  if (known !== undefined) return known;
  const answer = startsFrom(def, rules);
  if (startable.size > 20000) startable.clear();
  startable.set(key, answer);
  return answer;
}

const startable = new Map<string, boolean>();

function startsFrom(def: PieceDef, rules: Rules): boolean {
  const { board, defs } = smallestBoard(rules, [def]);
  for (const source of board.sources) {
    for (const h of hangings(def, { x: source.x, y: source.y, type: null })) {
      const placed = placePiece(board, defs, 'probe0', h.x, h.y, h.rot);
      if (placed.ok && pathOf(placed.value, defs).length > 0) return true;
    }
  }
  return false;
}

/**
 * Every pair of cells where a piece's two socket squares may sit (the owner's decision, 2026-12-12: "Sockets rolled
 * side by side", read for squares on 2026-12-13 as two cells next to each other), in a fixed order.
 */
export function socketPairs(cells: [number, number][]): [Cell, Cell][] {
  const all = cellsOf(cells);
  const out: [Cell, Cell][] = [];
  for (const a of all) {
    for (const b of all) {
      if ((b.x === a.x + 1 && b.y === a.y) || (b.x === a.x && b.y === a.y + 1)) out.push([a, b]);
    }
  }
  return out;
}

/** Are a piece's socket squares side by side: any cell for one socket, two cells next to each other for two? */
export function socketsSideBySide(ports: Port[]): boolean {
  const sockets = ports.filter((p) => p.kind === 'socket');
  if (sockets.length !== 2) return true;
  const [a, b] = sockets;
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
}

function shuffle<T>(list: T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Which of a copy's cells are its socket and tab squares: as many of each as the
 * piece has, each on a cell of its own, every cell as likely, two sockets side by side,
 * rolled again until the copy can start a board. If no roll does in `connectors.tries`, the first
 * placing that can, in a fixed order, is used (`firstStartable`). Colours are
 * left as written, to be drawn after.
 */
export function rollPlaces(rng: Rng, def: PieceDef, rules: Rules): Port[] {
  const { sockets, tabs } = portCounts(def);
  const cells = cellsOf(def.cells);
  const pairs = socketPairs(def.cells);
  for (let attempt = 0; attempt < rules.connectors.tries; attempt++) {
    let chosen: Cell[];
    if (sockets === 2 && pairs.length > 0) {
      // Two sockets go side by side; the tabs take other cells, every one as likely.
      const pair = pairs[rng.int(pairs.length)];
      const rest = cells.filter((c) => !pair.some((q) => q.x === c.x && q.y === c.y));
      chosen = [...pair, ...shuffle(rest, rng).slice(0, tabs)];
    } else chosen = shuffle(cells, rng).slice(0, sockets + tabs);
    if (chosen.length < sockets + tabs) break;
    const ports: Port[] = chosen.map((c, i) => ({ ...c, type: CONNECTORS[0], kind: i < sockets ? 'socket' : 'tab' }));
    if (canStart({ ...def, ports }, rules)) return ports;
  }
  return firstStartable(def, rules) ?? def.ports.map((p) => ({ ...p }));
}

/** Every way to choose `k` of `n` things, as lists of indexes, in a fixed order. */
function choose(n: number, k: number, from = 0): number[][] {
  if (k === 0) return [[]];
  const out: number[][] = [];
  for (let i = from; i <= n - k; i++) for (const rest of choose(n, k - 1, i + 1)) out.push([i, ...rest]);
  return out;
}

/**
 * The first placing of a piece's socket and tab squares on its cells, in a
 * fixed order, with which it can start a board; null when there is none. The
 * content check asks this of every written piece, so a roll always has
 * somewhere to fall back on.
 */
export function firstStartable(def: PieceDef, rules: Rules): Port[] | null {
  const { sockets, tabs } = portCounts(def);
  const cells = cellsOf(def.cells);
  for (const socketAt of choose(cells.length, sockets)) {
    const socketCells = socketAt.map((i) => cells[i]);
    // Two sockets only side by side.
    if (sockets === 2 && Math.abs(socketCells[0].x - socketCells[1].x) + Math.abs(socketCells[0].y - socketCells[1].y) !== 1) continue;
    const rest = cells.map((_, i) => i).filter((i) => !socketAt.includes(i));
    for (const tabAt of choose(rest.length, tabs)) {
      const ports: Port[] = [
        ...socketCells.map((c): Port => ({ ...c, type: CONNECTORS[0], kind: 'socket' })),
        ...tabAt.map((i): Port => ({ ...cells[rest[i]], type: CONNECTORS[0], kind: 'tab' })),
      ];
      if (canStart({ ...def, ports }, rules)) return ports;
    }
  }
  return null;
}

/**
 * A copy of `def` with connectors of its own: placed by `rollPlaces`, each shape
 * drawn by the pool's leaning times the effect's. The same generator state
 * always gives the same copy.
 */
export function makeCopy(rng: Rng, def: PieceDef, id: string, pool: Leaning, rules: Rules): PieceDef {
  const effect = effectLeaning(def, rules);
  const ports = rollPlaces(rng, def, rules).map((p) => ({ ...p, type: drawType(rng, pool, effect) }));
  return { ...def, id, base: baseOf(def.id), ports };
}

/**
 * Could these pieces all be put on the smallest board together, so that the
 * spark reaches every one of them? Searched exactly: the first piece goes at
 * an entry, and each one after hangs from a tab square of one already down. Any
 * arrangement in which the spark reaches them all can be built that way, in the
 * order the spark reaches them, and part of a legal board is always legal.
 */
export function canLinkAll(pieces: PieceDef[], rules: Rules): boolean {
  if (pieces.length === 0) return true;
  const start = smallestBoard(rules, pieces);
  const defs = start.defs;
  const uids = pieces.map((_, i) => `probe${i}`);

  const search = (board: Board, left: string[]): boolean => {
    if (left.length === 0) return new Set(pathOf(board, defs).map((v) => v.uid)).size === uids.length;
    // Where the next piece's socket square can go: an entry, for the first; beside an open tab square after that.
    const slots = openingsOf(board, defs).filter((o) => (board.placed.length === 0 ? o.type === null : o.type !== null));
    for (const uid of left) {
      const def = defs[board.pieces[uid].def];
      for (const slot of slots) {
        for (const h of hangings(def, slot)) {
          const placed = placePiece(board, defs, uid, h.x, h.y, h.rot);
          if (placed.ok && search(placed.value, left.filter((u) => u !== uid))) return true;
        }
      }
    }
    return false;
  };
  return search(start.board, uids);
}
