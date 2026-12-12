// The enemy's board. An enemy has a board of its own, the same size as the
// party's, built from its own set of pieces: some ordinary ones and at least
// one that only it has. Each round it adds a piece or moves one.
//
// Every piece it adds is a copy (see copies.ts) rolled to fit where it goes: the
// socket that takes the spark has the shape of the tab it hangs from (any shape
// at an entry), and the rest of its connectors are rolled as any copy's are,
// leaning by its effect only, since an enemy has no class. The copies are kept
// on the board itself (`Board.defs`), so they go when the fight ends. A piece
// that is moved keeps its connectors. A rare piece made for the fight is put
// down as it is.
//
// Early in a run (`SimpleRule`, set by the run) the enemy builds only from its
// simple pieces: none of its own, and nothing but plain damage and block by
// the run's data. That holds for its opening board and every change it makes.

import { boardFrame, defOf, findProblem, linksOf, occupancy, onBoard, OPPOSITE, pathOf, placePiece, shapeOf, STEP } from './board';
import { baseOf, copyId, drawType, effectLeaning, rollPlaces, turnsBetween } from './copies';
import { makeRng } from './rng';
import { isSimple, isThreat } from './strength';
import type { Rng } from './rng';
import type { Board, Connector, Defs, EnemyDef, PieceDef, Placed, Rot, Rules, Side, SimpleRule } from './types';

/**
 * Threats (proposed, 2026-12-12): how many the enemy keeps on its board, and the party's board it aims them at.
 * With `threats` 0 or unset an enemy builds and changes its board as it always has.
 */
export interface FoeAim {
  /** How many threats (pieces with an aimed effect) it keeps on its board. Each round its change is one new or moved threat. */
  threats?: number;
  /** The party's board: a threat is put where its lines hold the most of the party's pieces (a smash: the fewest guards first). Unset: anywhere it fits. */
  aimAt?: Board;
}

/**
 * How well a piece just put on the enemy's board aims at the party's board: for each aimed effect, the party's
 * cells in its lines; for a smash, first of all the fewest cells of the party's block and ward pieces there (each
 * counts as minus 100), since a guard stops it. Higher is better.
 */
export function aimScore(foe: Board, uid: string, defs: Defs, party: Board): number {
  const piece = onBoard(foe, defs).find((p) => p.uid === uid);
  if (!piece) return 0;
  const theirs = onBoard(party, defs);
  let score = 0;
  for (const e of piece.def.effects) {
    if (e.kind !== 'smash' && e.kind !== 'sever' && e.kind !== 'jam' && e.kind !== 'cut') continue;
    const lines = new Set(piece.cells.map((c) => (e.line === 'columns' ? c.x : c.y)));
    const inLines = (c: { x: number; y: number }) => lines.has(e.line === 'columns' ? c.x : c.y);
    score += theirs.reduce((n, p) => n + p.cells.filter(inLines).length, 0);
    if (e.kind === 'smash') {
      const guards = theirs.filter((p) => p.def.effects.some((x) => x.kind === 'block' || x.kind === 'ward'));
      score -= 100 * guards.reduce((n, p) => n + p.cells.filter(inLines).length, 0);
    }
  }
  return score;
}

/** Of the places found for a piece, the best: among those that leave room to grow if there are any, the highest score; the first of equals. */
function bestOf(found: { board: Board; open: boolean; score: number }[]): { board: Board; open: boolean } | null {
  const room = found.filter((f) => f.open);
  const from = room.length > 0 ? room : found;
  let best: (typeof found)[number] | null = null;
  for (const f of from) if (!best || f.score > best.score) best = f;
  return best ? { board: best.board, open: best.open } : null;
}

/** Every piece an enemy builds from: its own, its ordinary ones, and any made for this fight. */
export function foePool(enemy: EnemyDef, extra: string[] = []): string[] {
  return [...enemy.unique.map((p) => p.id), ...enemy.pool, ...extra];
}

/**
 * What the enemy may build from under the early rule: the pieces of its pool
 * that are simple by it, never one of its own. With no rule, the whole pool.
 */
export function simplePool(pool: string[], defs: Defs, simple?: SimpleRule): string[] {
  if (!simple) return pool;
  return pool.filter((id) => defs[id] && !defs[baseOf(id)]?.enemy && isSimple(defs[id], simple));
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

/**
 * An empty board for an enemy facing this many players, whose board has gained
 * `gained` rows in the run: the same size as theirs, with the same entries.
 */
function emptyFoe(rules: Rules, players: number, gained: number): Board {
  return { ...boardFrame(rules, players, gained), pieces: {}, placed: [], benches: [[]] };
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

function openSlots(board: Board, defs: Defs): Slot[] {
  const grid = occupancy(board, defs);
  const empty = (x: number, y: number) => x >= 0 && y >= 0 && x < board.width && y < board.height && grid[y * board.width + x] === null;
  const slots: Slot[] = [];
  for (const s of board.sources) if (empty(s.x, s.y)) slots.push({ x: s.x, y: s.y, side: s.side, type: null });
  for (const p of onBoard(board, defs)) {
    for (const port of p.ports) {
      if (port.kind !== 'tab') continue;
      const [x, y] = [port.x + STEP[port.side].dx, port.y + STEP[port.side].dy];
      if (empty(x, y)) slots.push({ x, y, side: OPPOSITE[port.side], type: port.type });
    }
  }
  return slots;
}

const ROTS: Rot[] = [0, 1, 2, 3];

/**
 * Put a spare piece where it takes the spark. Returns the first spot that
 * leaves the board at least `need` places to grow from, or failing that the
 * first spot of any kind. `not` rules out the spot a moved piece came from.
 */
function attach(board: Board, defs: Defs, uid: string, rng: Rng, need: number, not: Placed | null, aim?: Board): { board: Board; open: boolean } | null {
  const def = defOf(board, defs, uid);
  // Aimed: every place is tried, and the one aimed best is taken.
  const found: { board: Board; open: boolean; score: number }[] = [];
  const aimed = aim !== undefined && isThreat(def);
  let closing: Board | null = null;
  for (const slot of shuffled(openSlots(board, defs), rng)) {
    for (const rot of shuffled(ROTS, rng)) {
      const shape = shapeOf(def, rot);
      for (const port of shape.ports) {
        if (port.kind !== 'socket' || port.side !== slot.side || (slot.type !== null && port.type !== slot.type)) continue;
        const [left, top] = [slot.x - port.x, slot.y - port.y];
        if (not && not.x === left && not.y === top && not.rot === rot) continue;
        const placed = placePiece(board, defs, uid, left + shape.handle.x, top + shape.handle.y, rot);
        if (!placed.ok) continue;
        const open = openSlots(placed.value, defs).length >= need;
        if (aimed) {
          found.push({ board: placed.value, open, score: aimScore(placed.value, uid, defs, aim) });
          continue;
        }
        if (open) return { board: placed.value, open: true };
        closing ??= placed.value;
      }
    }
  }
  if (aimed) return bestOf(found);
  return closing ? { board: closing, open: false } : null;
}

/** How many tries a new copy gets at each open place before the enemy looks elsewhere. */
const FITS = 3;

/**
 * Put down a new copy of `def` as piece `uid`, rolled to fit where it goes: its
 * connectors are rolled as any copy's, one of its sockets is turned to face the
 * open place and given the shape of the tab there (any shape at an entry), and
 * the rest take shapes by the effect's leaning. Like `attach`, it returns the
 * first that leaves `need` places to grow from, or failing that the first that fits.
 */
function attachCopy(board: Board, defs: Defs, def: PieceDef, uid: string, rng: Rng, rules: Rules, need: number, aim?: Board): { board: Board; open: boolean } | null {
  const lean = effectLeaning(def, rules);
  const found: { board: Board; open: boolean; score: number }[] = [];
  const aimed = aim !== undefined && isThreat(def);
  let closing: Board | null = null;
  for (const slot of shuffled(openSlots(board, defs), rng)) {
    for (let t = 0; t < FITS; t++) {
      const places = rollPlaces(rng, def, rules);
      const sockets = places.map((p, i) => (p.kind === 'socket' ? i : -1)).filter((i) => i >= 0);
      const at = sockets[rng.int(sockets.length)];
      const ports = places.map((p, i) => ({ ...p, type: i === at && slot.type !== null ? slot.type : drawType(rng, rules.connectors.generic, lean) }));
      const copy: PieceDef = { ...def, id: copyId(def.id, uid), base: baseOf(def.id), ports };
      const rot = turnsBetween(places[at].side, slot.side);
      const shape = shapeOf(copy, rot);
      const port = shape.ports[at];
      const spare: Board = {
        ...board,
        defs: { ...board.defs, [copy.id]: copy },
        pieces: { ...board.pieces, [uid]: { uid, def: copy.id, owner: 0 } },
        benches: [[...board.benches[0], uid]],
      };
      const placed = placePiece(spare, defs, uid, slot.x - port.x + shape.handle.x, slot.y - port.y + shape.handle.y, rot);
      if (!placed.ok) continue;
      const open = openSlots(placed.value, defs).length >= need;
      if (aimed) {
        found.push({ board: placed.value, open, score: aimScore(placed.value, uid, defs, aim) });
        continue;
      }
      if (open) return { board: placed.value, open: true };
      closing ??= placed.value;
    }
  }
  if (aimed) return bestOf(found);
  return closing ? { board: closing, open: false } : null;
}

/** How many of this piece (or copies of it) are on the board. */
const countOf = (board: Board, def: string): number => board.placed.filter((p) => baseOf(board.pieces[p.uid].def) === baseOf(def)).length;

function nextUid(board: Board): string {
  const most = Object.keys(board.pieces).reduce((n, uid) => Math.max(n, Number(uid.slice(1)) || 0), 0);
  return `f${most + 1}`;
}

const isOrdinary = (defs: Defs, id: string): boolean => !defs[baseOf(id)]?.enemy && !defs[baseOf(id)]?.rare && !defs[baseOf(id)]?.heavy;

/**
 * Add one piece from the pool, trying `first` before the rest. A piece that
 * leaves the board room to grow is taken before one that closes it off. A
 * piece it already has `foe.copies` of goes down only when nothing else fits;
 * with `roomFirst` (laying out the opening board, which must reach its number
 * of pieces), when nothing else fits and leaves room to grow.
 * Null when nothing fits.
 */
function grow(
  board: Board,
  defs: Defs,
  rules: Rules,
  pool: string[],
  rng: Rng,
  first: string[],
  last = false,
  not: string[] = [],
  sizes?: SizeWeights,
  roomFirst = false,
  aim?: Board,
): { board: Board; uid: string } | null {
  // Keep two places to grow from where there are two, so one dead end does not finish the board.
  const need = last ? 0 : Math.min(2, openSlots(board, defs).length);
  const rest = inOrder([...new Set(pool)].filter((id) => !first.includes(id)), defs, rng, sizes);
  const uid = nextUid(board);
  let closing: Board | null = null;
  // The second pass is for when nothing else fits: one more copy of a piece it already has enough of.
  // With `roomFirst`, such a copy that leaves room to grow is taken before a piece that closes the board off.
  for (const crowded of [false, true]) {
    for (const def of [...first, ...rest]) {
      // How many of the same ordinary piece it puts down is data (`foe.copies`); never two of its own or a rare one.
      const full = countOf(board, def) >= (isOrdinary(defs, def) ? rules.foe.copies : 1);
      const written = defs[def];
      if (!written || not.includes(baseOf(def)) || full !== crowded || (full && !isOrdinary(defs, def))) continue;
      // A rare piece made for the fight goes down as it is; anything else as a new copy that fits.
      const grown = written.rare
        ? attach({ ...board, pieces: { ...board.pieces, [uid]: { uid, def, owner: 0 } }, benches: [[...board.benches[0], uid]] }, defs, uid, rng, need, null, aim)
        : attachCopy(board, defs, written, uid, rng, rules, need, aim);
      if (grown?.open) return { board: grown.board, uid };
      if (grown) closing ??= grown.board;
    }
    if (closing && !roomFirst) return { board: closing, uid };
  }
  return closing ? { board: closing, uid } : null;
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

/**
 * Move one piece that nothing hangs from to another spot. Null when nothing can move. With `only`, just those pieces
 * may move; with `aim`, a threat goes where it aims best at the party's board (never back to where it was).
 */
function move(board: Board, defs: Defs, rng: Rng, skip: string[], only?: string[], aim?: Board): { board: Board; uid: string } | null {
  for (const was of shuffled(looseEnds(board, defs).filter((p) => !skip.includes(p.uid) && (!only || only.includes(p.uid))), rng)) {
    const lifted: Board = { ...board, placed: board.placed.filter((p) => p.uid !== was.uid), benches: [[...board.benches[0], was.uid]] };
    const moved = attach(lifted, defs, was.uid, rng, 1, was, aim);
    if (moved) return { board: moved.board, uid: was.uid };
  }
  return null;
}

/** The threats on a board: its pieces with an aimed effect. */
const threatsOn = (board: Board, defs: Defs): string[] => board.placed.filter((p) => isThreat(defOf(board, defs, p.uid))).map((p) => p.uid);

/**
 * The enemy's change for its threats before a round: with fewer on its board than it keeps, it adds one of its own
 * threat pieces (a new copy rolled to fit); otherwise it moves one of those on its board that nothing hangs from.
 * Either way the threat is aimed at the party's board when `aim` is given. Null when it can do neither.
 */
function threatChange(board: Board, defs: Defs, rules: Rules, pool: string[], rng: Rng, most: number, aim?: Board): { board: Board; uid: string } | null {
  const on = threatsOn(board, defs);
  if (on.length < most) {
    const own = shuffled(pool.filter((id) => defs[id]?.enemy && isThreat(defs[id]) && countOf(board, id) === 0), rng);
    for (const id of own) {
      const added = grow(board, defs, rules, [id], rng, [id], false, [], undefined, false, aim);
      if (added) return added;
    }
  }
  return move(board, defs, rng, [], on, aim);
}

/** The same pieces in the same places with the same connectors, whatever they are called. */
const layout = (board: Board, defs: Defs): string =>
  JSON.stringify(onBoard(board, defs).map((p) => JSON.stringify([baseOf(p.def.id), p.cells, p.ports])).sort());

/**
 * Take the last piece or few off the end of a branch and build that end again
 * differently. This is what an enemy does when its board has nowhere left to
 * grow. It keeps at least one of its own pieces, except early in a run, when it has none.
 */
function rebuild(board: Board, defs: Defs, rules: Rules, pool: string[], rng: Rng, sizes?: SizeWeights, early = false, aim?: Board): { board: Board; changed: string[] } | null {
  // Early in a run the enemy keeps its heavy piece (the big plain hit) where it has one; otherwise one of its own.
  const own = pool.filter((id) => (early ? defs[id]?.heavy : defs[id]?.enemy));
  const keeps = (b: Board) => own.length === 0 || b.placed.some((p) => own.includes(baseOf(b.pieces[p.uid].def)) || (!early && defOf(b, defs, p.uid).enemy));
  for (const depth of [1, 2, 3, 4]) {
    for (const start of shuffled(looseEnds(board, defs), rng)) {
      let cut: Board = { ...board, pieces: { ...board.pieces } };
      const gone: string[] = [];
      let next: Placed | undefined = start;
      while (next && gone.length < depth) {
        const uid: string = next.uid;
        // The piece that fed this one is the next to go, if nothing else hangs from it.
        const feeder = linksOf(cut, defs).find((l) => l.to === uid)?.from;
        gone.push(baseOf(cut.pieces[uid].def));
        cut = { ...cut, placed: cut.placed.filter((p) => p.uid !== uid) };
        // Failing that, another loose end: two dead ends on one piece have to go before that piece can.
        const loose = looseEnds(cut, defs);
        next = loose.find((p) => p.uid === feeder) ?? loose[0];
      }
      if (gone.length < depth) continue;
      const changed: string[] = [];
      let grown: Board = cut;
      for (let i = 0; i < depth; i++) {
        // If its last own piece came off, one of its own goes back first.
        const lacking = !keeps(grown);
        // The first piece back must not be the one that came off that spot, or the branch would grow back the same.
        const step = grow(grown, defs, rules, pool, rng, lacking ? shuffled(own, rng) : [], false, i === 0 ? [gone[gone.length - 1]] : [], sizes, false, aim);
        // A shorter branch than before will do, so long as it is a different one.
        if (!step) break;
        grown = step.board;
        changed.push(step.uid);
      }
      if (changed.length === 0 || layout(grown, defs) === layout(board, defs)) continue;
      if (!keeps(grown)) continue;
      // Forget the pieces that came off, and their copies.
      const pieces = Object.fromEntries(Object.entries(grown.pieces).filter(([uid]) => grown.placed.some((p) => p.uid === uid)));
      const kept = new Set(Object.values(pieces).map((p) => p.def));
      const copies = Object.fromEntries(Object.entries(grown.defs ?? {}).filter(([id]) => kept.has(id)));
      return { board: { ...grown, pieces, benches: [[]], defs: copies }, changed };
    }
  }
  return null;
}

/**
 * An enemy's opening board. It holds `enemy.pieces` pieces, and more for a
 * bigger party, every one of them on the spark's path, and at least one of the
 * enemy's own. `sizes` leans it towards small pieces early in a run and big
 * ones late. `gained` is the rows the party's board has gained in the run: the
 * enemy's board is always the same size as the party's. With `simple`, early in
 * a run, it holds only pieces simple by that rule and none of the enemy's own;
 * a piece made for the fight that is not simple is left off. The same seed
 * always gives the same board.
 */
export function makeFoe(
  enemy: EnemyDef,
  defs: Defs,
  rules: Rules,
  players: number,
  seed: number,
  extra: string[] = [],
  sizes?: SizeWeights,
  gained = 0,
  simple?: SimpleRule,
  aim: FoeAim = {},
): Board {
  const all = simplePool(foePool(enemy, extra), defs, simple);
  const own = simple ? [] : enemy.unique.map((p) => p.id);
  // With threats it keeps that many of its own threat pieces on the board, aimed at the party's, and no other threat.
  const most = simple ? 0 : aim.threats ?? 0;
  const ownThreats = own.filter((id) => isThreat(defs[id]));
  const threats = most > 0 && ownThreats.length > 0;
  const pool = threats ? all.filter((id) => !isThreat(defs[id]) || ownThreats.includes(id)) : all;
  const want = enemy.pieces + rules.foe.piecesPerExtraPlayer * (players - 1);
  // Early in a run, the heavy piece made for the early fights (the big plain hit) must be on the board.
  const needed = simple ? extra.filter((id) => defs[id]?.heavy && pool.includes(id)) : [];
  let best: Board | null = null;
  let bestScore = -1;
  for (let attempt = 0; attempt < 40; attempt++) {
    const rng = makeRng(mix(seed, attempt));
    // One of its own pieces and any piece made for the fight each get a turn to go down first.
    // Early in a run it has none of its own to put down, and only a simple piece made for the fight.
    // With threats, its own threat pieces, up to the number it keeps, go down first of all, in turn.
    // A boss puts its countdown threat down first: the blow it builds to is what it is about.
    const fusedFirst = (ids: string[]) => (enemy.tier === 'boss' ? [...ids.filter((id) => defs[id].fuse), ...ids.filter((id) => !defs[id].fuse)] : ids);
    const chosen = threats ? fusedFirst(shuffled(ownThreats, rng)).slice(0, most) : [];
    const featured = simple ? extra.filter((id) => pool.includes(id)) : threats ? [...chosen, ...extra] : [own[rng.int(own.length)], ...extra];
    // The big plain hit of the early fights goes down last, so the party's block has time to come up before it fires.
    const turn = featured.map((id, k) => (threats && k < chosen.length ? k : needed.includes(id) ? want - 1 : rng.int(want)));
    let board = emptyFoe(rules, players, gained);
    for (let i = 0; i < want; i++) {
      const has = (id: string) => countOf(board, id) > 0;
      const last = i === want - 1;
      const first = featured.filter((id, k) => !has(id) && (turn[k] <= i || (last && (own.includes(id) || needed.includes(id)))));
      // Only a threat put down first is aimed; with threats, the rest of the pool has none.
      const grown = grow(board, defs, rules, threats ? pool.filter((id) => !ownThreats.includes(id)) : pool, rng, first, last, [], sizes, true, threats ? aim.aimAt : undefined);
      if (!grown) break;
      board = grown.board;
    }
    const hasOwn = simple !== undefined ? needed.every((id) => countOf(board, id) > 0) : threats ? chosen.every((id) => countOf(board, id) > 0) : own.some((id) => countOf(board, id) > 0);
    const score = board.placed.length + (hasOwn ? 1000 : 0);
    if (score > bestScore) [best, bestScore] = [board, score];
    if (hasOwn && board.placed.length === want) break;
  }
  return best!;
}

/**
 * What the enemy does to its board before the next round: it adds a piece, or
 * moves one that nothing hangs from, or, when it can do neither, builds the end
 * of a branch again. A bigger party faces more changes. The board keeps its
 * size, whatever it is: it was made the size of the party's. With `simple`,
 * early in a run, it adds only pieces simple by that rule and none of its own.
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
  simple?: SimpleRule,
  aim: FoeAim = {},
): { board: Board; changed: string[] } {
  const all = simplePool(pool, defs, simple);
  const rng = makeRng(mix(seed ^ 0x51ed, round));
  const most = simple ? 0 : aim.threats ?? 0;
  // With threats, the change before each round is one new or moved threat, and only a bigger party's extra changes
  // add or move other pieces (proposed, 2026-12-12). Those draw from no threat, and leave the threats where they are.
  const threats = most > 0 && all.some((id) => defs[id]?.enemy && isThreat(defs[id]));
  const from = threats ? all.filter((id) => !isThreat(defs[id])) : all;
  let times = (threats ? 0 : rules.foe.changesPerRound) + Math.floor((players - 1) / 2);
  let board = foe;
  const changed: string[] = [];
  if (threats) {
    const done = threatChange(board, defs, rules, all, rng, most, aim.aimAt);
    if (done) {
      board = done.board;
      changed.push(done.uid);
    } else times += 1; // nothing to add and nothing loose to move: an ordinary change instead
  }
  const still = () => (threats ? threatsOn(board, defs) : []);
  for (let i = 0; i < times; i++) {
    const wantsMove = rng.int(100) < rules.foe.movePercent;
    const done =
      (wantsMove ? move(board, defs, rng, [...changed, ...still()]) : null) ??
      grow(board, defs, rules, from, rng, [], false, [], sizes) ??
      move(board, defs, rng, [...changed, ...still()]);
    if (done) {
      board = done.board;
      changed.push(done.uid);
      continue;
    }
    const rebuilt = rebuild(board, defs, rules, from, rng, sizes, simple !== undefined, threats ? aim.aimAt : undefined);
    if (!rebuilt) break;
    board = rebuilt.board;
    changed.push(...rebuilt.changed);
  }
  if (findProblem(board, defs)) return { board: foe, changed: [] };
  return { board, changed };
}
