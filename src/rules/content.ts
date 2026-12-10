// Loads the content files and checks them, so a typo in the data fails loudly
// in tests instead of quietly in a fight.

import classesJson from '../../content/classes.json';
import enemiesJson from '../../content/enemies.json';
import eventsJson from '../../content/events.json';
import piecesJson from '../../content/pieces.json';
import rulesJson from '../../content/rules.json';
import runJson from '../../content/run.json';
import { findProblem, legalSpots, makeBoard, pathOf, placePiece, STEP } from './board';
import { changeFoe, foePool, makeFoe } from './foe';
import { cornersOf } from './generate';
import type { NodeKind } from './map';
import type { ClassDef, Content, EventDef, RunRules } from './run';
import { CONNECTORS, SIDES } from './types';
import type { Board, Defs, Effect, EnemyDef, PieceDef, Rot, Rules, Tier } from './types';

export const rules: Rules = rulesJson as Rules;
export const pieceList: PieceDef[] = piecesJson as PieceDef[];
export const enemyList: EnemyDef[] = enemiesJson as EnemyDef[];
export const runRules: RunRules = runJson as RunRules;
export const eventList: EventDef[] = eventsJson as EventDef[];
export const classList: ClassDef[] = classesJson as ClassDef[];

/** The pieces only one enemy has, each marked with that enemy. They are won from it and never dealt or sold. */
export const uniqueList: PieceDef[] = enemyList.flatMap((e) => e.unique.map((p) => ({ ...p, enemy: e.id })));
for (const e of enemyList) e.unique = uniqueList.filter((p) => p.enemy === e.id);

/** Every written piece: the ordinary ones and the enemies' own. */
export const defs: Defs = Object.fromEntries([...pieceList, ...uniqueList].map((p) => [p.id, p]));
export const enemies: Record<string, EnemyDef> = Object.fromEntries(enemyList.map((e) => [e.id, e]));

/** Everything a run reads. */
export const content: Content = { rules, run: runRules, classes: classList, pieces: pieceList, defs, enemies: enemyList, events: eventList };

/**
 * A rough measure of how hard a piece hits, for checking that strength follows
 * the connectors: damage counts every hit, block, heal and weaken count as
 * written, and a point of extra Charge counts as 4.
 */
export function pieceStrength(p: PieceDef): number {
  return p.effects.reduce((n, e) => n + effectStrength(e), 0) + (p.anchor ? 2 : 0);
}

/** What one effect adds to a piece's strength. */
export function effectStrength(e: Effect): number {
  // A piece that grows is counted as three rounds in, and one that likes a crowd as having two neighbours.
  const extra = (x: { grow?: number; near?: number }) => (x.grow ?? 0) * 3 + (x.near ?? 0) * 2;
  switch (e.kind) {
    case 'damage': {
      const base = e.amount * (e.hits ?? 1);
      // Ignoring block is worth a third more, and healing by the damage done half as much again.
      // So is doubling when one side or the other is at half health: it holds about half the time.
      return Math.floor((base * (e.pierce ? 4 : 3) * (e.leech ? 3 : 2) * (e.wounded || e.finish ? 3 : 2)) / 12) + extra(e);
    }
    case 'block':
      return Math.floor((e.amount * (e.wounded ? 3 : 2)) / 2) + extra(e);
    case 'charge':
      return e.amount * 4;
    // Weaken is a percent: three points of it count as one.
    case 'weaken':
      return Math.floor(e.amount / 3);
    case 'thorns':
      return e.amount * 4;
    // Burn lands once for each piece the other side has yet to fire: counted as four.
    case 'burn':
      return e.amount * 4;
    // A ward stops one hit, whatever its size.
    case 'ward':
      return e.amount * 5;
    // Expose is a percent, like weaken.
    case 'expose':
      return Math.floor(e.amount / 3);
    // Stolen block is only there to take when the other side has raised some.
    case 'steal':
      return Math.floor((e.amount * 2) / 3);
    // What an echo is worth depends on the piece after it.
    case 'echo':
      return 10;
    case 'jam':
    case 'cut':
      return 6;
    case 'strip':
      return Math.floor(e.amount / 2);
    case 'stagger':
      return 8;
    case 'clear':
      return 4;
    // What a piece costs its own side counts against it.
    case 'backlash':
      return -Math.floor(e.amount / 2);
    // A percent of the side's block: ten points of it count as one.
    case 'bash':
      return Math.floor(e.amount / 10);
    case 'heal':
      return e.amount;
  }
}

/**
 * The effect that makes up most of a piece's strength, for showing at a glance
 * what kind of piece it is. Of two that count the same, the one written first.
 */
export function mainEffect(p: PieceDef): Effect['kind'] {
  let best = p.effects[0];
  for (const e of p.effects) if (effectStrength(e) > effectStrength(best)) best = e;
  return best.kind;
}

/** Does this piece restore health, by healing or by damage that heals? */
export function heals(p: PieceDef): boolean {
  return p.effects.some((e) => e.kind === 'heal' || (e.kind === 'damage' && e.leech === true));
}

/** How complex a piece's outline is: the number of corners in it. */
export function shapeComplexity(p: PieceDef): number {
  return cornersOf(p.cells);
}

/** Every problem with one piece, written or generated. Empty when it is sound. */
export function pieceProblems(p: PieceDef): string[] {
  const out: string[] = [];
  const has = (x: number, y: number) => p.cells.some(([cx, cy]) => cx === x && cy === y);
  if (!has(0, 0)) out.push(`${p.id}: the cells must include [0, 0].`);
  if (new Set(p.cells.map(([x, y]) => `${x},${y}`)).size !== p.cells.length) out.push(`${p.id}: a cell is listed twice.`);
  // Every cell must be reachable from the first, so the piece is one continuous shape.
  const seen = new Set(['0,0']);
  for (const queue: [number, number][] = [[0, 0]]; queue.length > 0; ) {
    const [x, y] = queue.pop()!;
    for (const s of SIDES) {
      const [nx, ny] = [x + STEP[s].dx, y + STEP[s].dy];
      if (has(nx, ny) && !seen.has(`${nx},${ny}`)) {
        seen.add(`${nx},${ny}`);
        queue.push([nx, ny]);
      }
    }
  }
  if (seen.size !== p.cells.length) out.push(`${p.id}: the cells are not joined into one shape.`);
  const [least, most] = p.rare ? [5, 8] : [1, 4];
  if (p.cells.length < least || p.cells.length > most) out.push(`${p.id}: ${p.rare ? 'a rare' : 'an ordinary'} piece has ${least} to ${most} cells.`);
  if (p.ports.length === 0) out.push(`${p.id}: no connectors.`);
  for (const port of p.ports) {
    if (!CONNECTORS.includes(port.type) || !SIDES.includes(port.side) || (port.kind !== 'tab' && port.kind !== 'socket')) {
      out.push(`${p.id}: unknown connector, side or kind.`);
    }
    else if (!has(port.x, port.y)) out.push(`${p.id}: a connector is on a cell the piece does not cover.`);
    else if (has(port.x + STEP[port.side].dx, port.y + STEP[port.side].dy)) {
      out.push(`${p.id}: a connector points into the piece itself.`);
    }
  }
  if (p.effects.length === 0) out.push(`${p.id}: no effect.`);
  const whole = (n: unknown) => Number.isInteger(n) && (n as number) > 0;
  for (const e of p.effects) {
    if (e.kind === 'jam' || e.kind === 'cut') {
      if (e.line !== 'columns' && e.line !== 'rows') out.push(`${p.id}: a jam or a cut must say columns or rows.`);
    } else if (e.kind === 'stagger' || e.kind === 'clear' || e.kind === 'echo') continue;
    else if (!whole(e.amount)) out.push(`${p.id}: effect amount must be a whole number above 0.`);
    else if ((e.kind === 'damage' || e.kind === 'block') && ((e.grow !== undefined && !whole(e.grow)) || (e.near !== undefined && !whole(e.near)))) {
      out.push(`${p.id}: what a piece gains each round or from each neighbour must be a whole number above 0.`);
    }
  }
  if (!p.ports.some((port) => port.kind === 'socket' && port.x === 0 && port.y === 0 && port.side === 'W')) {
    out.push(`${p.id}: there must be a socket on the west side of [0, 0].`);
  }
  return out;
}

/** Every problem found in the content. Empty when it is sound. */
export function contentProblems(): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  for (const p of pieceList) {
    if (ids.has(p.id)) out.push(`Piece id ${p.id} is used twice.`);
    ids.add(p.id);
    out.push(...pieceProblems(p));
  }
  for (const [size, count] of Object.entries(rules.deal)) {
    const have = pieceList.filter((p) => !p.rare && p.cells.length === Number(size)).length;
    if (have < count) out.push(`The deal wants ${count} pieces of ${size} cells but the pool has ${have}.`);
  }
  for (const p of uniqueList) {
    if (ids.has(p.id)) out.push(`Piece id ${p.id} is used twice.`);
    ids.add(p.id);
    out.push(...pieceProblems(p));
  }
  // The owner's rule: players heal at rests, not with pieces. No piece a player can be given may heal.
  // A boss's own pieces cannot be won, since the boss ends the run, so a boss may still heal itself.
  const bosses = new Set(enemyList.filter((e) => e.tier === 'boss').map((e) => e.id));
  for (const p of [...pieceList, ...uniqueList]) {
    if (p.enemy !== undefined && bosses.has(p.enemy)) continue;
    if (heals(p)) out.push(`${p.id}: a piece that players can be given must not heal.`);
  }
  out.push(...runProblems(content));
  return out;
}

const KINDS: NodeKind[] = ['fight', 'elite', 'event', 'shop', 'rest', 'boss'];
const TIERS: Tier[] = ['normal', 'elite', 'boss'];
const OPS = ['gainCoins', 'loseCoins', 'heal', 'healPercent', 'loseHealth', 'gainMaxHealth', 'gainPiece', 'gainRare', 'losePiece', 'copyPiece', 'pick', 'fight'];

/** How many pieces the spark reaches. */
const reached = (board: Board, defs: Defs): number => new Set(pathOf(board, defs).map((visit) => visit.uid)).size;

/** Can all of these spare pieces be put on the spark's path at once? Tries every way of adding them one at a time. */
function canLinkAll(board: Board, defs: Defs, left: string[]): boolean {
  if (left.length === 0) return true;
  const before = reached(board, defs);
  for (const uid of left) {
    for (const rot of [0, 1, 2, 3] as Rot[]) {
      for (const spot of legalSpots(board, defs, uid, rot)) {
        const placed = placePiece(board, defs, uid, spot.x, spot.y, rot);
        if (!placed.ok || reached(placed.value, defs) !== before + 1) continue;
        if (canLinkAll(placed.value, defs, left.filter((other) => other !== uid))) return true;
      }
    }
  }
  return false;
}

/** Every problem with the content a run reads. Empty when it is sound. */
export function runProblems(c: Content): string[] {
  const out: string[] = [];
  const run = c.run;
  const sizes = new Set(c.pieces.filter((p) => !p.rare).map((p) => p.cells.length));
  const whole = (n: unknown) => Number.isInteger(n) && (n as number) > 0;

  if (!whole(run.maxPlayers)) out.push('A run needs a most number of players.');
  if (c.classes.length === 0) out.push('There are no classes to choose from.');
  const owned = new Map<string, string>();
  for (const cls of c.classes) {
    if (c.classes.filter((x) => x.id === cls.id).length > 1) out.push(`Class id ${cls.id} is used twice.`);
    if (cls.starters.length === 0) out.push(`${cls.id}: it has no starting pieces.`);
    if (cls.pool.length === 0) out.push(`${cls.id}: it has no pieces of its own.`);
    for (const id of cls.pool) {
      if (!c.pieces.some((p) => p.id === id)) out.push(`${cls.id}: its set names ${id}, which is not an ordinary piece.`);
      if (owned.has(id)) out.push(`${id} is in the sets of both ${owned.get(id)} and ${cls.id}.`);
      owned.set(id, cls.id);
    }
    // Its players must be able to be offered a piece of their own of every size.
    for (const size of sizes) {
      if (!cls.pool.some((id) => c.defs[id]?.cells.length === size)) out.push(`${cls.id}: it has no piece of its own of ${size} cell${size > 1 ? 's' : ''}.`);
    }
  }
  for (const cls of c.classes) {
    const kit = cls.starters;
    for (const id of kit) {
      if (!c.pieces.some((p) => p.id === id)) out.push(`${cls.id}: it starts with ${id}, which is not an ordinary piece.`);
      else if (owned.has(id) && owned.get(id) !== cls.id) out.push(`${cls.id}: it starts with ${id}, which belongs to ${owned.get(id)}.`);
    }
    // The owner's rule: a starting set has one piece with two tabs and one with none.
    const tabs = kit.filter((id) => c.defs[id]).map((id) => c.defs[id].ports.filter((port) => port.kind === 'tab').length);
    if (tabs.filter((n) => n === 2).length !== 1) out.push(`${cls.id}: its starting pieces must include exactly one with two tabs.`);
    if (tabs.filter((n) => n === 0).length !== 1) out.push(`${cls.id}: its starting pieces must include exactly one with no tabs.`);
    // The owner's rule: a starting set has at least one attack and one block piece. A piece is counted by the
    // effect that makes up most of it, which is also its colour on the board; a hit with your block is an attack.
    const mains = kit.filter((id) => c.defs[id]).map((id) => mainEffect(c.defs[id]));
    if (!mains.some((kind) => kind === 'damage' || kind === 'bash')) out.push(`${cls.id}: its starting pieces must include an attack.`);
    if (!mains.includes('block')) out.push(`${cls.id}: its starting pieces must include a block piece.`);
    // The owner's rule: a starting set is themed. A proposal for holding it: most of the set is the class's own pieces.
    if (kit.filter((id) => owned.get(id) === cls.id).length * 2 <= kit.length) out.push(`${cls.id}: most of its starting pieces must be its own.`);
    // The owner's rule: the whole set can be played. A player alone has the smallest board, and must be able
    // to link up everything they start with.
    if (kit.every((id) => c.defs[id])) {
      const board = makeBoard(c.rules, [kit.map((def, i) => ({ uid: `k${i}`, def, owner: 0 }))]);
      if (!canLinkAll(board, c.defs, board.benches[0])) out.push(`${cls.id}: its starting pieces cannot all be linked on a board for one player.`);
    }
  }
  // Something generic of every size, for shops, events and the last place in a reward.
  for (const size of sizes) {
    if (!c.pieces.some((p) => !owned.has(p.id) && p.cells.length === size)) out.push(`No generic piece has ${size} cell${size > 1 ? 's' : ''}.`);
  }

  for (const tier of TIERS) {
    if (!c.enemies.some((e) => (e.tier ?? 'normal') === tier)) out.push(`There is no ${tier} enemy.`);
    if (!run.tiers[tier]) out.push(`The run has no numbers for ${tier} enemies.`);
  }
  for (const e of c.enemies) {
    if (e.tier !== undefined && !TIERS.includes(e.tier)) out.push(`${e.id}: unknown tier.`);
    if (e.unique.length === 0) out.push(`${e.id}: an enemy needs at least one piece of its own.`);
    for (const p of e.unique) if (c.defs[p.id]?.enemy !== e.id) out.push(`${e.id}: its piece ${p.id} is not marked as its own.`);
    for (const id of e.pool) {
      if (!c.defs[id]) out.push(`${e.id}: its set names an unknown piece, ${id}.`);
      else if (c.defs[id].enemy || c.defs[id].rare) out.push(`${e.id}: ${id} is not an ordinary piece.`);
    }
    if (new Set(e.pool).size !== e.pool.length) out.push(`${e.id}: a piece is in its set twice.`);
    if (e.pool.length < c.run.rewards.offers) out.push(`${e.id}: its set is too small to choose a reward from.`);
    if (!whole(e.pieces)) out.push(`${e.id}: it needs at least one piece on its board.`);
    // Every enemy must be able to lay out a full board with one of its own pieces on it, for any party.
    for (let players = 1; players <= c.run.maxPlayers; players++) {
      const want = e.pieces + c.rules.foe.piecesPerExtraPlayer * (players - 1);
      for (let seed = 1; seed <= 10; seed++) {
        const foe = makeFoe(e, c.defs, c.rules, players, seed * 7919);
        const own = foe.placed.some((p) => c.defs[foe.pieces[p.uid].def].enemy === e.id);
        if (foe.placed.length < want || !own || findProblem(foe, c.defs)) {
          out.push(`${e.id}: could not lay out its board for ${players} player${players > 1 ? 's' : ''} (seed ${seed * 7919}).`);
        }
        // And it must find something to change before each of the next few rounds.
        let board = foe;
        for (let round = 1; round <= 6; round++) {
          const next = changeFoe(board, c.defs, foePool(e), c.rules, players, seed * 7919, round);
          if (next.changed.length === 0) out.push(`${e.id}: its board stopped changing in round ${round} for ${players} (seed ${seed * 7919}).`);
          board = next.board;
        }
      }
    }
  }

  const map = run.map;
  if (!whole(map.floors) || !whole(map.nodesMin) || map.nodesMax < map.nodesMin) out.push('The map needs at least one floor and one place on each.');
  for (const [floor, kinds] of Object.entries(map.fixed)) {
    if (!whole(Number(floor)) || Number(floor) > map.floors) out.push(`The map sets floor ${floor}, which it does not have.`);
    for (const kind of kinds) if (!KINDS.includes(kind) || kind === 'boss') out.push(`The map sets floor ${floor} to an unknown kind of place.`);
  }
  for (const kind of [...Object.keys(map.weights), ...Object.keys(map.minFloor), ...map.noRepeat]) {
    if (!KINDS.includes(kind as NodeKind) || kind === 'boss') out.push(`The map names an unknown kind of place, ${kind}.`);
  }
  if ((map.weights.fight ?? 0) <= 0) out.push('The map must be able to place an ordinary fight anywhere.');

  for (const entry of run.rewards.sizeWeights) {
    for (const size of Object.keys(entry.weights)) if (!sizes.has(Number(size))) out.push(`Rewards name pieces of ${size} cells, and there are none.`);
  }
  if (run.rewards.sizeWeights.length === 0 || !whole(run.rewards.offers)) out.push('Rewards need at least one offer and one set of sizes.');
  for (const size of sizes) if (!whole(run.shop.prices[String(size)])) out.push(`The shop has no price for pieces of ${size} cells.`);

  const ids = new Set<string>();
  for (const e of c.events) {
    if (ids.has(e.id)) out.push(`Event id ${e.id} is used twice.`);
    ids.add(e.id);
    if (e.choices.length === 0) out.push(`${e.id}: no choices.`);
    if (!e.choices.some((choice) => !choice.effects.some((x) => x.op === 'loseCoins'))) out.push(`${e.id}: every choice costs coins, so a party with none would be stuck.`);
    for (const choice of e.choices) {
      for (const x of choice.effects) {
        if (!OPS.includes(x.op)) out.push(`${e.id}: "${choice.label}" has an unknown effect.`);
        else if ('amount' in x && !whole(x.amount)) out.push(`${e.id}: "${choice.label}" needs a whole number above 0.`);
        else if ((x.op === 'gainPiece' || x.op === 'losePiece') && !sizes.has(x.size)) out.push(`${e.id}: "${choice.label}" names a size with no pieces.`);
        else if (x.op === 'pick' && (x.sizes.length === 0 || x.sizes.some((n) => !sizes.has(n)))) out.push(`${e.id}: "${choice.label}" names a size with no pieces.`);
        else if (x.op === 'fight' && !TIERS.includes(x.tier)) out.push(`${e.id}: "${choice.label}" names an unknown tier.`);
      }
    }
  }
  if (!ids.has(run.restEvent)) out.push(`The rest event, ${run.restEvent}, is not in the events.`);
  if (c.events.length < 2) out.push('There must be at least one event besides the rest.');
  return out;
}
