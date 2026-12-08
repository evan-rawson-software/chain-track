// The enemy's board. An enemy has a board of its own, the same size as the
// party's, built from its own set of pieces: some ordinary ones and at least
// one that only it has. Each round it adds a piece or moves one.

import { findProblem, linksOf, occupancy, onBoard, OPPOSITE, pathOf, placePiece, shapeOf, sourcesFor, STEP } from './board';
import { makeRng } from './rng';
import type { Rng } from './rng';
import type { Board, Connector, Defs, EnemyDef, Placed, Rot, Rules, Side } from './types';

/** How many of the same ordinary piece an enemy will put down. It never doubles a piece of its own or a rare one. */
const COPIES = 2;

/** Every piece an enemy builds from: its own, its ordinary ones, and any made for this fight. */
export function foePool(enemy: EnemyDef, extra: string[] = []): string[] {
  return [...enemy.unique.map((p) => p.id), ...enemy.pool, ...extra];
}

const mix = (seed: number, n: number): number => (Math.imul(seed, 0x9e3779b1) ^ Math.imul(n + 1, 0x85ebca6b)) >>> 0;

function shuffled<T>(list: T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** How likely the enemy is to reach for a piece of each size (cell count). With none given, every size is as likely. */
export type SizeWeights = Record<string, number>;

/**
 * The pool in the order the enemy will try it: drawn one at a time, a piece of
 * a likelier size more often first. Sizes with no weight come last, so they are
 * still there when nothing else fits.
 */
function inOrder(ids: string[], defs: Defs, rng: Rng, sizes?: SizeWeights): string[] {
  if (!sizes) return shuffled(ids, rng);
  const weight = (id: string) => sizes[String(defs[id]?.cells.length ?? 0)] ?? 0;
  const left = shuffled(ids.filter((id) => weight(id) > 0), rng);
  const out: string[] = [];
  while (left.length > 0) {
    let roll = rng.int(left.reduce((n, id) => n + weight(id), 0));
    const at = left.findIndex((id) => (roll -= weight(id)) < 0);
    out.push(...left.splice(at, 1));
  }
  return [...out, ...shuffled(ids.filter((id) => weight(id) <= 0), rng)];
}

/** An empty board for an enemy facing this many players: the same size as theirs. */
export function emptyFoe(rules: Rules, players: number): Board {
  const height = rules.rowsBase + rules.rowsPerPlayer * players;
  return { width: rules.boardWidth, height, sources: sourcesFor(height, players), pieces: {}, placed: [], benches: [[]] };
}

/** Somewhere a new piece could take the spark: an empty entry cell, or the empty cell a tab points at. */
interface Slot {
  x: number;
  y: number;
  /** The side of that cell the socket must be on. */
  side: Side;
  /** The shape the socket must be. Any shape fits an entry. */
  type: Connector | null;
}

function openSlots(board: Board, defs: Defs, takes: Set<Connector>): Slot[] {
  const grid = occupancy(board, defs);
  const empty = (x: number, y: number) => x >= 0 && y >= 0 && x < board.width && y < board.height && grid[y * board.width + x] === null;
  const slots: Slot[] = [];
  for (const s of board.sources) if (empty(s.x, s.y)) slots.push({ x: s.x, y: s.y, side: s.side, type: null });
  for (const p of onBoard(board, defs)) {
    for (const port of p.ports) {
      if (port.kind !== 'tab' || !takes.has(port.type)) continue;
      const [x, y] = [port.x + STEP[port.side].dx, port.y + STEP[port.side].dy];
      if (empty(x, y)) slots.push({ x, y, side: OPPOSITE[port.side], type: port.type });
    }
  }
  return slots;
}

/** The shapes of socket the pieces in a pool have: a tab of any other shape leads nowhere. */
function socketsOf(defs: Defs, pool: string[]): Set<Connector> {
  return new Set(pool.flatMap((id) => (defs[id]?.ports ?? []).filter((port) => port.kind === 'socket').map((port) => port.type)));
}

const ROTS: Rot[] = [0, 1, 2, 3];

/**
 * Put a spare piece where it takes the spark. Returns the first spot that
 * leaves the board at least `need` places to grow from, or failing that the
 * first spot of any kind. `not` rules out the spot a moved piece came from.
 */
function attach(
  board: Board,
  defs: Defs,
  uid: string,
  rng: Rng,
  takes: Set<Connector>,
  need: number,
  not: Placed | null,
): { board: Board; open: boolean } | null {
  const def = defs[board.pieces[uid].def];
  let closing: Board | null = null;
  for (const slot of shuffled(openSlots(board, defs, takes), rng)) {
    for (const rot of shuffled(ROTS, rng)) {
      const shape = shapeOf(def, rot);
      for (const port of shape.ports) {
        if (port.kind !== 'socket' || port.side !== slot.side || (slot.type !== null && port.type !== slot.type)) continue;
        const [left, top] = [slot.x - port.x, slot.y - port.y];
        if (not && not.x === left && not.y === top && not.rot === rot) continue;
        const placed = placePiece(board, defs, uid, left + shape.handle.x, top + shape.handle.y, rot);
        if (!placed.ok) continue;
        if (openSlots(placed.value, defs, takes).length >= need) return { board: placed.value, open: true };
        closing ??= placed.value;
      }
    }
  }
  return closing ? { board: closing, open: false } : null;
}

const countOf = (board: Board, def: string): number => board.placed.filter((p) => board.pieces[p.uid].def === def).length;

function nextUid(board: Board): string {
  const most = Object.keys(board.pieces).reduce((n, uid) => Math.max(n, Number(uid.slice(1)) || 0), 0);
  return `f${most + 1}`;
}

const isOrdinary = (defs: Defs, id: string): boolean => !defs[id]?.enemy && !defs[id]?.rare;

/**
 * Add one piece from the pool, trying `first` before the rest. A piece that
 * leaves the board room to grow is taken before one that closes it off.
 * Null when nothing fits.
 */
function grow(
  board: Board,
  defs: Defs,
  pool: string[],
  rng: Rng,
  first: string[],
  last = false,
  not: string[] = [],
  sizes?: SizeWeights,
): { board: Board; uid: string } | null {
  const takes = socketsOf(defs, pool);
  // Keep two places to grow from where there are two, so one dead end does not finish the board.
  const need = last ? 0 : Math.min(2, openSlots(board, defs, takes).length);
  const rest = inOrder([...new Set(pool)].filter((id) => !first.includes(id)), defs, rng, sizes);
  const uid = nextUid(board);
  let closing: Board | null = null;
  // The second pass is for when nothing else fits: one more copy of a piece it already has enough of.
  for (const crowded of [false, true]) {
    for (const def of [...first, ...rest]) {
      const full = countOf(board, def) >= (isOrdinary(defs, def) ? COPIES : 1);
      if (!defs[def] || not.includes(def) || full !== crowded || (full && !isOrdinary(defs, def))) continue;
      const spare: Board = { ...board, pieces: { ...board.pieces, [uid]: { uid, def, owner: 0 } }, benches: [[...board.benches[0], uid]] };
      const grown = attach(spare, defs, uid, rng, takes, need, null);
      if (grown?.open) return { board: grown.board, uid };
      if (grown) closing ??= grown.board;
    }
    if (closing) return { board: closing, uid };
  }
  return null;
}

/** The pieces nothing hangs from: taking one away leaves the rest of the path as it was. */
function looseEnds(board: Board, defs: Defs): Placed[] {
  const pieces = new Map(onBoard(board, defs).map((p) => [p.uid, p]));
  // A link is listed from both ends. The end that passes the spark on is the one with the tab.
  const feeds = new Set(
    linksOf(board, defs)
      .filter((l) => pieces.get(l.from)!.ports.some((port) => port.kind === 'tab' && port.x === l.x && port.y === l.y && port.side === l.side))
      .map((l) => l.from),
  );
  const loose = board.placed.filter((p) => !feeds.has(p.uid));
  if (loose.length > 0 || board.placed.length === 0) return loose;
  // A board that is all one loop has no loose end: the piece the spark reaches last stands in for one.
  const order = [...new Set(pathOf(board, defs).map((v) => v.uid))];
  return board.placed.filter((p) => p.uid === order[order.length - 1]);
}

/** Move one piece that nothing hangs from to another spot. Null when nothing can move. */
function move(board: Board, defs: Defs, pool: string[], rng: Rng, skip: string[]): { board: Board; uid: string } | null {
  const takes = socketsOf(defs, pool);
  for (const was of shuffled(looseEnds(board, defs).filter((p) => !skip.includes(p.uid)), rng)) {
    const lifted: Board = { ...board, placed: board.placed.filter((p) => p.uid !== was.uid), benches: [[...board.benches[0], was.uid]] };
    const moved = attach(lifted, defs, was.uid, rng, takes, 1, was);
    if (moved) return { board: moved.board, uid: was.uid };
  }
  return null;
}

/** The same pieces in the same places, whatever they are called. */
const layout = (board: Board): string =>
  JSON.stringify(board.placed.map((p) => [board.pieces[p.uid].def, p.x, p.y, p.rot]).sort());

/**
 * Take the last piece or few off the end of a branch and build that end again
 * differently. This is what an enemy does when its board has nowhere left to
 * grow. It keeps at least one of its own pieces.
 */
function rebuild(board: Board, defs: Defs, pool: string[], rng: Rng, sizes?: SizeWeights): { board: Board; changed: string[] } | null {
  for (const depth of [1, 2, 3, 4]) {
    for (const start of shuffled(looseEnds(board, defs), rng)) {
      let cut: Board = { ...board, pieces: { ...board.pieces } };
      const gone: string[] = [];
      let next: Placed | undefined = start;
      while (next && gone.length < depth) {
        const uid: string = next.uid;
        // The piece that fed this one is the next to go, if nothing else hangs from it.
        const feeder = linksOf(cut, defs).find((l) => l.to === uid)?.from;
        gone.push(cut.pieces[uid].def);
        cut = { ...cut, placed: cut.placed.filter((p) => p.uid !== uid) };
        // Failing that, another loose end: two dead ends on one piece have to go before that piece can.
        const loose = looseEnds(cut, defs);
        next = loose.find((p) => p.uid === feeder) ?? loose[0];
      }
      if (gone.length < depth) continue;
      const own = pool.filter((id) => defs[id]?.enemy);
      const changed: string[] = [];
      let grown: Board = cut;
      for (let i = 0; i < depth; i++) {
        // If its last own piece came off, one of its own goes back first.
        const lacking = !grown.placed.some((p) => defs[grown.pieces[p.uid].def].enemy);
        // The first piece back must not be the one that came off that spot, or the branch would grow back the same.
        const step = grow(grown, defs, pool, rng, lacking ? shuffled(own, rng) : [], false, i === 0 ? [gone[gone.length - 1]] : [], sizes);
        // A shorter branch than before will do, so long as it is a different one.
        if (!step) break;
        grown = step.board;
        changed.push(step.uid);
      }
      if (changed.length === 0 || layout(grown) === layout(board)) continue;
      if (!grown.placed.some((p) => defs[grown.pieces[p.uid].def].enemy)) continue;
      // Forget the pieces that came off.
      const pieces = Object.fromEntries(Object.entries(grown.pieces).filter(([uid]) => grown.placed.some((p) => p.uid === uid)));
      return { board: { ...grown, pieces, benches: [[]] }, changed };
    }
  }
  return null;
}

/**
 * An enemy's opening board. It holds `enemy.pieces` pieces, and more for a
 * bigger party, every one of them on the spark's path, and at least one of the
 * enemy's own. `sizes` leans it towards small pieces early in a run and big
 * ones late. The same seed always gives the same board.
 */
export function makeFoe(
  enemy: EnemyDef,
  defs: Defs,
  rules: Rules,
  players: number,
  seed: number,
  extra: string[] = [],
  sizes?: SizeWeights,
): Board {
  const pool = foePool(enemy, extra);
  const own = enemy.unique.map((p) => p.id);
  const want = enemy.pieces + rules.foe.piecesPerExtraPlayer * (players - 1);
  let best: Board | null = null;
  let bestScore = -1;
  for (let attempt = 0; attempt < 40; attempt++) {
    const rng = makeRng(mix(seed, attempt));
    // One of its own pieces and any piece made for the fight each get a turn to go down first.
    const featured = [own[rng.int(own.length)], ...extra];
    const turn = featured.map(() => rng.int(want));
    let board = emptyFoe(rules, players);
    for (let i = 0; i < want; i++) {
      const has = (id: string) => countOf(board, id) > 0;
      const last = i === want - 1;
      const first = featured.filter((id, k) => !has(id) && (turn[k] <= i || (last && own.includes(id))));
      const grown = grow(board, defs, pool, rng, first, last, [], sizes);
      if (!grown) break;
      board = grown.board;
    }
    const hasOwn = own.some((id) => countOf(board, id) > 0);
    const score = board.placed.length + (hasOwn ? 1000 : 0);
    if (score > bestScore) [best, bestScore] = [board, score];
    if (hasOwn && board.placed.length === want) break;
  }
  return best!;
}

/**
 * What the enemy does to its board before the next round: it adds a piece, or
 * moves one that nothing hangs from, or, when it can do neither, builds the end
 * of a branch again. A bigger party faces more changes.
 */
export function changeFoe(
  foe: Board,
  defs: Defs,
  pool: string[],
  rules: Rules,
  players: number,
  seed: number,
  round: number,
  sizes?: SizeWeights,
): { board: Board; changed: string[] } {
  const rng = makeRng(mix(seed ^ 0x51ed, round));
  const times = rules.foe.changesPerRound + Math.floor((players - 1) / 2);
  let board = foe;
  const changed: string[] = [];
  for (let i = 0; i < times; i++) {
    const wantsMove = rng.int(100) < rules.foe.movePercent;
    const done =
      (wantsMove ? move(board, defs, pool, rng, changed) : null) ?? grow(board, defs, pool, rng, [], false, [], sizes) ?? move(board, defs, pool, rng, changed);
    if (done) {
      board = done.board;
      changed.push(done.uid);
      continue;
    }
    const rebuilt = rebuild(board, defs, pool, rng, sizes);
    if (!rebuilt) break;
    board = rebuilt.board;
    changed.push(...rebuilt.changed);
  }
  if (findProblem(board, defs)) return { board: foe, changed: [] };
  return { board, changed };
}
