// Copies of pieces. A written piece says what it is: its name, cells, effects,
// and how many sockets and tabs it has. Every copy of it that is put in front
// of a player, or onto an enemy's board, rolls its own connectors: where they
// sit, and their shapes. So two copies of one piece can link differently.
//
// The rules of a roll (proposed; the owner decided only that connectors are
// random per copy, may lean on the pool and the effect, and keep their counts):
//  - as many sockets and as many tabs as the written piece has;
//  - each on an outer edge of the piece, never two on one edge, every edge as likely;
//  - a piece with two sockets has them side by side (the owner's decision, 2026-12-12): on the same side of
//    the piece, on two neighbouring cells (`socketPairs`), so a two-tab piece or two neighbours can feed both;
//  - the copy can start a board: turned some way, one of its sockets takes the
//    spark at the entry of the smallest board with the piece standing legally.
//    Positions are rolled again until that holds;
//  - some connectors are rainbow and link with any colour (the owner's decision, 2026-12-13; the rates
//    are proposed, `connectors.rainbow`): each one by `percent`, and on a piece with two sockets one of
//    the two by `twoSocketsPercent` (`drawRainbows`);
//  - each other connector's colour is drawn by weight: the pool's leaning times the
//    main effect's leaning (`ConnectorRules`).

import { makeBoard, OPPOSITE, occupancy, onBoard, pathOf, placePiece, shapeOf, STEP } from './board';
import type { Rng } from './rng';
import { mainEffect } from './strength';
import { CONNECTORS, linksWith, RAINBOW, SIDES } from './types';
import type { Board, Connector, Defs, Leaning, PieceDef, PieceInstance, Port, PortType, Rot, Rules, Side } from './types';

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

type Edge = { x: number; y: number; side: Side };

/** Every outer edge of a piece's cells (one not shared with another of its cells), in a fixed order. */
export function outerEdges(cells: [number, number][]): Edge[] {
  const has = (x: number, y: number) => cells.some(([cx, cy]) => cx === x && cy === y);
  const out: Edge[] = [];
  for (const [x, y] of cells) for (const side of SIDES) if (!has(x + STEP[side].dx, y + STEP[side].dy)) out.push({ x, y, side });
  return out;
}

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

/**
 * Which of a piece's connectors are rainbow (`connectors.rainbow`; none when unset): on a piece with exactly two
 * sockets, one of them, either as likely, `twoSocketsPercent` of the time and never both; every other connector
 * `percent` of the time, each on its own. Draws nothing from the generator when the rules have no rainbows.
 */
export function drawRainbows(rng: Rng, ports: Port[], rules: Rules): boolean[] {
  const out = ports.map(() => false);
  const r = rules.connectors.rainbow;
  if (!r || (r.percent <= 0 && r.twoSocketsPercent <= 0)) return out;
  const sockets = ports.map((p, i) => (p.kind === 'socket' ? i : -1)).filter((i) => i >= 0);
  const pair = sockets.length === 2;
  if (pair && rng.int(100) < r.twoSocketsPercent) out[sockets[rng.int(2)]] = true;
  ports.forEach((p, i) => {
    if (!(pair && p.kind === 'socket') && rng.int(100) < r.percent) out[i] = true;
  });
  return out;
}

/** An empty board of the smallest size, holding these pieces as one player's spares. */
function smallestBoard(rules: Rules, pieces: PieceDef[]): { board: Board; defs: Defs } {
  const hand: PieceInstance[] = pieces.map((def, i) => ({ uid: `probe${i}`, def: def.id, owner: 0 }));
  return { board: makeBoard(rules, [hand]), defs: Object.fromEntries(pieces.map((def) => [def.id, def])) };
}

/**
 * Can this piece start a board? Turned some way, one of its sockets takes the
 * spark at an entry of the smallest board (one player), with the piece
 * standing legally there on its own. Asked of the rules' own `placePiece` and `pathOf`.
 */
export function canStart(def: PieceDef, rules: Rules): boolean {
  // The answer depends only on the shape, where the connectors sit and the board's size, so it is remembered.
  // It is always asked of the smallest board (one player, no rows gained), whose size the key holds. That is
  // still right in a run whose board has grown: rows are only ever added, at the bottom, and the entries stay
  // where they were, so a piece that can start the smallest board can start every board it will meet.
  const key = JSON.stringify([rules.boardWidth, rules.rowsBase, rules.rowsPerPlayer, def.cells, def.ports.map((p) => [p.x, p.y, p.side, p.kind])]);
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
    for (const rot of [0, 1, 2, 3] as Rot[]) {
      const shape = shapeOf(def, rot);
      for (const port of shape.ports) {
        if (port.kind !== 'socket' || port.side !== source.side) continue;
        const placed = placePiece(board, defs, 'probe0', source.x - port.x + shape.handle.x, source.y - port.y + shape.handle.y, rot);
        if (placed.ok && pathOf(placed.value, defs).length > 0) return true;
      }
    }
  }
  return false;
}

/**
 * Every pair of outer edges where a piece's two sockets may sit (the owner's decision, 2026-12-12: "Sockets rolled
 * side by side"): the same side of two neighbouring cells, so the edges are next to each other along that side.
 * In a fixed order. Empty for a piece whose shape has no such pair.
 */
export function socketPairs(cells: [number, number][]): [Edge, Edge][] {
  const edges = outerEdges(cells);
  const out: [Edge, Edge][] = [];
  for (const a of edges) {
    // The neighbour along the side: to the east for a north or south edge, to the south for an east or west one.
    const along = a.side === 'N' || a.side === 'S' ? { dx: 1, dy: 0 } : { dx: 0, dy: 1 };
    const b = edges.find((e) => e.side === a.side && e.x === a.x + along.dx && e.y === a.y + along.dy);
    if (b) out.push([a, b]);
  }
  return out;
}

/** Can these edges hold a piece's sockets: any edges for one socket, side by side for two (`socketPairs`)? */
export function socketsSideBySide(ports: Port[]): boolean {
  const sockets = ports.filter((p) => p.kind === 'socket');
  if (sockets.length !== 2) return true;
  const [a, b] = sockets;
  if (a.side !== b.side) return false;
  return a.side === 'N' || a.side === 'S' ? a.y === b.y && Math.abs(a.x - b.x) === 1 : a.x === b.x && Math.abs(a.y - b.y) === 1;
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
 * Where a copy's connectors sit, and which are sockets: as many of each as the
 * piece has, on different outer edges, every edge as likely, rolled again until
 * the copy can start a board. If no roll does in `connectors.tries`, the first
 * placing that can, in a fixed order, is used (`firstStartable`). Shapes are
 * left as written, to be drawn after.
 */
export function rollPlaces(rng: Rng, def: PieceDef, rules: Rules): Port[] {
  const { sockets, tabs } = portCounts(def);
  const edges = outerEdges(def.cells);
  const pairs = socketPairs(def.cells);
  for (let attempt = 0; attempt < rules.connectors.tries; attempt++) {
    let chosen: Edge[];
    if (sockets === 2 && pairs.length > 0) {
      // Two sockets go side by side; the tabs take other edges, every one as likely.
      const pair = pairs[rng.int(pairs.length)];
      const rest = edges.filter((e) => !pair.some((q) => q.x === e.x && q.y === e.y && q.side === e.side));
      chosen = [...pair, ...shuffle(rest, rng).slice(0, tabs)];
    } else chosen = shuffle(edges, rng).slice(0, sockets + tabs);
    if (chosen.length < sockets + tabs) break;
    const ports: Port[] = chosen.map((e, i) => ({ ...e, type: CONNECTORS[0], kind: i < sockets ? 'socket' : 'tab' }));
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
 * The first placing of a piece's sockets and tabs on its outer edges, in a
 * fixed order, with which it can start a board; null when there is none. The
 * content check asks this of every written piece, so a roll always has
 * somewhere to fall back on.
 */
export function firstStartable(def: PieceDef, rules: Rules): Port[] | null {
  const { sockets, tabs } = portCounts(def);
  const edges = outerEdges(def.cells);
  // Two sockets only side by side (`socketPairs`).
  const key = (e: Edge) => `${e.x},${e.y},${e.side}`;
  const pairs = new Set(socketPairs(def.cells).map(([a, b]) => `${key(a)}|${key(b)}`));
  for (const socketAt of choose(edges.length, sockets)) {
    if (sockets === 2 && !pairs.has(`${key(edges[socketAt[0]])}|${key(edges[socketAt[1]])}`) && !pairs.has(`${key(edges[socketAt[1]])}|${key(edges[socketAt[0]])}`)) continue;
    const rest = edges.map((_, i) => i).filter((i) => !socketAt.includes(i));
    for (const tabAt of choose(rest.length, tabs)) {
      const ports: Port[] = [
        ...socketAt.map((i): Port => ({ ...edges[i], type: CONNECTORS[0], kind: 'socket' })),
        ...tabAt.map((i): Port => ({ ...edges[rest[i]], type: CONNECTORS[0], kind: 'tab' })),
      ];
      if (canStart({ ...def, ports }, rules)) return ports;
    }
  }
  return null;
}

/**
 * A copy of `def` with connectors of its own: placed by `rollPlaces`, some made
 * rainbow by `drawRainbows`, each other colour drawn by the pool's leaning times the effect's. The same generator state
 * always gives the same copy.
 */
export function makeCopy(rng: Rng, def: PieceDef, id: string, pool: Leaning, rules: Rules): PieceDef {
  const effect = effectLeaning(def, rules);
  const places = rollPlaces(rng, def, rules);
  const rainbow = drawRainbows(rng, places, rules);
  const ports = places.map((p, i) => ({ ...p, type: rainbow[i] ? RAINBOW : drawType(rng, pool, effect) }));
  return { ...def, id, base: baseOf(def.id), ports };
}

/** The quarter turns that bring a connector on `from` round to `to`. */
export function turnsBetween(from: Side, to: Side): Rot {
  return ((SIDES.indexOf(to) - SIDES.indexOf(from) + 4) % 4) as Rot;
}

/**
 * Could these pieces all be put on the smallest board together, so that the
 * spark reaches every one of them? Searched exactly: the first piece goes at
 * an entry, and each one after hangs from a tab of one already down. Any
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
    const grid = occupancy(board, defs);
    const free = (x: number, y: number) => x >= 0 && y >= 0 && x < board.width && y < board.height && grid[y * board.width + x] === null;
    // Where the next piece's socket can go: an entry, for the first; in front of an open tab after that.
    const slots: { x: number; y: number; side: Side; type: PortType | null }[] = [];
    if (board.placed.length === 0) for (const s of board.sources) slots.push({ ...s, type: null });
    for (const p of onBoard(board, defs)) {
      for (const port of p.ports) {
        if (port.kind !== 'tab') continue;
        const [x, y] = [port.x + STEP[port.side].dx, port.y + STEP[port.side].dy];
        if (free(x, y)) slots.push({ x, y, side: OPPOSITE[port.side], type: port.type });
      }
    }
    for (const uid of left) {
      const def = defs[board.pieces[uid].def];
      for (const slot of slots) {
        for (const rot of [0, 1, 2, 3] as Rot[]) {
          const shape = shapeOf(def, rot);
          for (const port of shape.ports) {
            if (port.kind !== 'socket' || port.side !== slot.side || (slot.type !== null && !linksWith(slot.type, port.type))) continue;
            const placed = placePiece(board, defs, uid, slot.x - port.x + shape.handle.x, slot.y - port.y + shape.handle.y, rot);
            if (placed.ok && search(placed.value, left.filter((u) => u !== uid))) return true;
          }
        }
      }
    }
    return false;
  };
  return search(start.board, uids);
}
