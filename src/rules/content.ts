// Loads the content files and checks them, so a typo in the data fails loudly
// in tests instead of quietly in a fight.

import classesJson from '../../content/classes.json';
import enemiesJson from '../../content/enemies.json';
import eventsJson from '../../content/events.json';
import piecesJson from '../../content/pieces.json';
import rulesJson from '../../content/rules.json';
import runJson from '../../content/run.json';
import { defOf, findProblem, STEP } from './board';
import { baseOf, canStart, COPY_MARK, firstStartable, portCounts } from './copies';
import { changeFoe, foePool, makeFoe, simplePool } from './foe';
import { cornersOf } from './generate';
import { EFFECT_KINDS, effectStrength, heals, isSimple, isThreat, mainEffect, pieceStrength } from './strength';
import { limitsOn } from './map';
import type { NodeKind } from './map';
import { enemiesFor, rowsGainedOn, SHELF_NEEDS } from './run';
import type { ClassDef, Content, EventDef, RunRules } from './run';
import { CONNECTORS, PER_COUNTS, SIDES } from './types';
import type { Defs, EnemyDef, PerCount, PieceDef, Rules, Tier } from './types';

export { effectStrength, heals, mainEffect, pieceStrength };

export const rules: Rules = rulesJson as Rules;
/**
 * The written pieces. Their `ports` say only how many sockets and how many tabs
 * each piece has: every copy a player is offered, and every piece on an
 * enemy's board, rolls where its connectors sit and their shapes (copies.ts).
 * Where they are written is used only if a roll never works out, and by
 * anything that uses a written piece as it is.
 */
export const pieceList: PieceDef[] = piecesJson as PieceDef[];
export const enemyList: EnemyDef[] = enemiesJson as EnemyDef[];
export const runRules: RunRules = runJson as unknown as RunRules;
export const eventList: EventDef[] = eventsJson as EventDef[];
export const classList: ClassDef[] = classesJson as ClassDef[];

/** The pieces only one enemy has, each marked with that enemy. They are won from it and never dealt or sold. */
export const uniqueList: PieceDef[] = enemyList.flatMap((e) => e.unique.map((p) => ({ ...p, enemy: e.id })));
for (const e of enemyList) e.unique = uniqueList.filter((p) => p.enemy === e.id);

/** The big plain hit every enemy has in a run's first fights (the owner's answer of 2026-12-12), if the run's rules name one. */
const bigHits: PieceDef[] = runRules.earlyFights.bigHit ? [runRules.earlyFights.bigHit] : [];

/** Every written piece: the ordinary ones, the enemies' own and the early fights' big plain hit. */
export const defs: Defs = Object.fromEntries([...pieceList, ...uniqueList, ...bigHits].map((p) => [p.id, p]));
export const enemies: Record<string, EnemyDef> = Object.fromEntries(enemyList.map((e) => [e.id, e]));

/** Everything a run reads. */
export const content: Content = { rules, run: runRules, classes: classList, pieces: pieceList, defs, enemies: enemyList, events: eventList };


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
    if (e.kind === 'jam' || e.kind === 'cut' || e.kind === 'sever') {
      if (e.line !== 'columns' && e.line !== 'rows') out.push(`${p.id}: a jam, a cut or a sever must say columns or rows.`);
    } else if (e.kind === 'smash') {
      if (e.line !== 'columns' && e.line !== 'rows') out.push(`${p.id}: a smash must say columns or rows.`);
      if (!whole(e.amount)) out.push(`${p.id}: effect amount must be a whole number above 0.`);
    } else if (e.kind === 'stagger' || e.kind === 'clear' || e.kind === 'echo' || e.kind === 'prime') continue;
    else if (!whole(e.amount)) out.push(`${p.id}: effect amount must be a whole number above 0.`);
    else if (e.kind === 'barb' && e.amount > 100) out.push(`${p.id}: a Barb is a percent of the block, at most 100.`);
    else if ((e.kind === 'damage' || e.kind === 'block') && ((e.grow !== undefined && !whole(e.grow)) || (e.near !== undefined && !whole(e.near)))) {
      out.push(`${p.id}: what a piece gains each round or from each neighbour must be a whole number above 0.`);
    }
  }
  // A payoff counts one thing it knows, by a whole number above 0; Alone is for damage only.
  for (const e of p.effects) {
    if ((e.kind === 'damage' || e.kind === 'block') && e.per !== undefined && (!PER_COUNTS.includes(e.per.count) || !whole(e.per.amount))) out.push(`${p.id}: a payoff must count one of ${PER_COUNTS.join(', ')}, by a whole number above 0.`);
    if ('alone' in e && e.alone !== undefined && e.kind !== 'damage') out.push(`${p.id}: only damage can be Alone.`);
  }
  // Lasting (proposed, 2026-12-12) is for block, burn and thorns only: what they leave on a side can carry on.
  for (const e of p.effects) if ('lasting' in e && e.lasting !== undefined && !(e.kind === 'block' || e.kind === 'burn' || e.kind === 'thorns')) out.push(`${p.id}: only block, burn and thorns can be Lasting.`);
  if (p.fuse !== undefined && !whole(p.fuse)) out.push(`${p.id}: a countdown must be a whole number of rounds above 0.`);
  if (!p.ports.some((port) => port.kind === 'socket')) out.push(`${p.id}: it needs a socket.`);
  else if (new Set(p.ports.map((port) => `${port.x},${port.y},${port.side}`)).size !== p.ports.length) out.push(`${p.id}: two connectors on one edge.`);
  // Every copy must be able to start a board, so there must be a way to place its sockets and tabs that can.
  // A written piece with two sockets has them side by side on every copy (2026-12-12): there must be such a placing that can start.
  else if (!p.rare && portCounts(p).sockets === 2 && !firstStartable(p, rules)) out.push(`${p.id}: no placing with its two sockets side by side lets it take the spark at the entry of the smallest board.`);
  else if (!canStart(p, rules) && !firstStartable(p, rules)) out.push(`${p.id}: no way of placing its sockets and tabs lets it take the spark at the entry of the smallest board.`);
  if (p.id.includes(COPY_MARK) && !p.base) out.push(`${p.id}: "${COPY_MARK}" marks a copy and cannot be in a written piece's id.`);
  return out;
}

/**
 * What a written piece is once its amounts are left out: its number of cells, of
 * sockets and of tabs, whether it is anchored, and each effect's kind, hits,
 * line and flags. Where its connectors are written does not count, since every
 * copy rolls its own.
 */
export function lookalikeKey(p: PieceDef): string {
  const { sockets, tabs } = portCounts(p);
  const effects = p.effects.map((e) => {
    // A payoff's flag names what it counts: two payoffs that count different things are not lookalikes.
    const flags = Object.entries(e).filter(([key, value]) => !['kind', 'amount', 'hits', 'line'].includes(key) && Boolean(value)).map(([key, value]) => (key === 'per' ? `per:${(value as { count: string }).count}` : key)).sort();
    return [e.kind, 'hits' in e ? (e.hits ?? 1) : 1, 'line' in e ? e.line : '', ...flags].join(' ');
  }).sort();
  return JSON.stringify([p.cells.length, sockets, tabs, Boolean(p.anchor), effects]);
}

/**
 * Two written pieces that differ only in their amounts (and in where their
 * connectors were written) look the same to a player, so the content may not
 * have both, whatever their class. Rare pieces and an enemy's own are not asked.
 */
export function lookalikeProblems(pieces: PieceDef[]): string[] {
  const out: string[] = [];
  const first = new Map<string, PieceDef>();
  for (const p of pieces) {
    if (p.rare || p.enemy !== undefined) continue;
    const key = lookalikeKey(p);
    const other = first.get(key);
    if (other) out.push(`${other.id} and ${p.id} are lookalikes: the same cells, sockets, tabs and effects apart from the amounts. Keep one.`);
    else first.set(key, p);
  }
  return out;
}

/**
 * How thoroughly the content check lays out and changes every enemy's board: `full` tries 10 seeds on the
 * smallest board and 5 at each other height, `quick` 2 and 1. The game and the full test set use `full`; only
 * the fast test set uses `quick`, which the test reviewer found catches 21 of 25 planted breakages of an
 * enemy's set (2026-12-12).
 */
export type SweepDepth = 'quick' | 'full';
const SWEEP_SEEDS: Record<SweepDepth, { base: number; other: number }> = { quick: { base: 2, other: 1 }, full: { base: 10, other: 5 } };

/** Every problem found in the content. Empty when it is sound. */
export function contentProblems(depth: SweepDepth = 'full'): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  for (const p of pieceList) {
    if (ids.has(p.id)) out.push(`Piece id ${p.id} is used twice.`);
    ids.add(p.id);
    out.push(...pieceProblems(p));
  }
  out.push(...lookalikeProblems(pieceList));
  for (const [size, count] of Object.entries(rules.deal)) {
    const have = pieceList.filter((p) => !p.rare && p.cells.length === Number(size)).length;
    if (have < count) out.push(`The deal wants ${count} pieces of ${size} cells but the pool has ${have}.`);
  }
  for (const p of uniqueList) {
    if (ids.has(p.id)) out.push(`Piece id ${p.id} is used twice.`);
    ids.add(p.id);
    out.push(...pieceProblems(p));
  }
  for (const p of bigHits) {
    if (ids.has(p.id)) out.push(`Piece id ${p.id} is used twice.`);
    ids.add(p.id);
    out.push(...pieceProblems(p));
  }
  out.push(...healingProblems([...pieceList, ...uniqueList, ...bigHits], enemyList));
  out.push(...runProblems(content, depth));
  return out;
}

/**
 * The owner's rule: players heal at rests, not with pieces. No piece a player can be given may heal: a written
 * piece (generic or a class's) or an enemy's own. A boss may still heal itself: a boss's own piece that heals is
 * never offered after beating it (`fightOffers`).
 */
export function healingProblems(pieces: PieceDef[], enemies: EnemyDef[]): string[] {
  const bosses = new Set(enemies.filter((e) => e.tier === 'boss').map((e) => e.id));
  return pieces.filter((p) => !(p.enemy !== undefined && bosses.has(p.enemy)) && heals(p)).map((p) => `${p.id}: a piece that players can be given must not heal.`);
}

const KINDS: NodeKind[] = ['fight', 'elite', 'event', 'shop', 'rest', 'boss'];
const TIERS: Tier[] = ['normal', 'elite', 'boss'];
const OPS = ['gainCoins', 'loseCoins', 'heal', 'healPercent', 'loseHealth', 'gainMaxHealth', 'gainPiece', 'gainRare', 'losePiece', 'copyPiece', 'pick', 'fight'];

/**
 * The floors (from 1) where an enemy can be met, as `enemiesFor` picks: a boss on its own floor and where one lets
 * it in as a hard fight, any other on the floors it names, or every floor.
 */
function floorsMeeting(c: Content, e: EnemyDef): number[] {
  const floors = (c.run.floors ?? []).map((_, i) => i + 1);
  if (floors.length === 0) return e.tier === 'boss' ? [] : [1];
  return floors.filter((f) => TIERS.some((t) => enemiesFor(c, f, t).includes(e)));
}

/**
 * The fewest fights a party has won on reaching this floor (from 1): each floor before it has a boss, and any stop
 * of its map set to fights only must be won to pass. So a floor where this is at least the run's early fights is
 * never met early.
 */
function winsBefore(c: Content, floor: number): number {
  let wins = 0;
  for (let f = 1; f < floor; f++) {
    const fixed = Object.values(limitsOn(c.run.map, f).fixed);
    wins += 1 + fixed.filter((kinds) => kinds.length > 0 && kinds.every((k) => k === 'fight' || k === 'elite')).length;
  }
  return wins;
}

/** Every problem with the shape of a run: its floors and their bosses, what a boss brings, each floor's map, and piece sizes along the run. */
export function floorProblems(c: Content): string[] {
  const out: string[] = [];
  const run = c.run;
  const sizes = new Set(c.pieces.filter((p) => !p.rare).map((p) => p.cells.length));
  const whole = (n: unknown) => Number.isInteger(n) && (n as number) > 0;
  // The floors: a boss for each, in order, and what beating one brings.
  if (!Array.isArray(run.floors) || run.floors.length === 0) out.push('A run needs at least one floor.');
  for (const [i, floor] of (run.floors ?? []).entries()) {
    const boss = c.enemies.find((e) => e.id === floor.boss);
    if (!boss || boss.tier !== 'boss') out.push(`Floor ${i + 1} needs a boss, and ${floor.boss} is not one.`);
    for (const id of floor.alsoHard ?? []) if (!c.enemies.some((e) => e.id === id)) out.push(`Floor ${i + 1} lets in an unknown enemy, ${id}, as a hard fight.`);
  }
  // An enemy kept to some floors names floors the run has; every floor still has an ordinary and a hard enemy.
  const floorCount = (run.floors ?? []).length;
  for (const e of c.enemies) {
    if (e.floors === undefined) continue;
    if (e.tier === 'boss') out.push(`${e.id}: a boss is met on the floors the run gives it, so it cannot name floors of its own.`);
    else if (!Array.isArray(e.floors) || e.floors.length === 0) out.push(`${e.id}: it names no floor to be met on.`);
    else for (const f of e.floors) if (!Number.isInteger(f) || f < 1 || f > floorCount) out.push(`${e.id}: it names floor ${f}, and a run has ${floorCount}.`);
  }
  for (let f = 1; f <= floorCount; f++) {
    if (enemiesFor(c, f, 'normal').length === 0) out.push(`Floor ${f} has no ordinary enemy.`);
    if (enemiesFor(c, f, 'elite').length === 0) out.push(`Floor ${f} has no hard enemy.`);
  }
  const after = run.afterBoss;
  if (!after || !Number.isInteger(after.rows) || after.rows < 0 || !Number.isInteger(after.mostRows) || after.mostRows < 0) out.push('Beating a boss needs a whole number of rows gained, and a most.');
  if (!after || !Number.isInteger(after.healPercent) || after.healPercent < 0 || after.healPercent > 100) out.push('Beating a boss needs a percent of health healed, from 0 to 100.');

  const map = run.map;
  if (!whole(map.stops) || !whole(map.nodesMin) || map.nodesMax < map.nodesMin) out.push('A floor\'s map needs at least one stop and one place at each.');
  for (const [which, limits] of [['first floor', map], ['later floors', map.laterFloors]] as const) {
    if (!limits) continue;
    for (const [stop, kinds] of Object.entries(limits.fixed)) {
      if (!whole(Number(stop)) || Number(stop) > map.stops) out.push(`The map of the ${which} sets stop ${stop}, which it does not have.`);
      for (const kind of kinds) if (!KINDS.includes(kind) || kind === 'boss') out.push(`The map of the ${which} sets stop ${stop} to an unknown kind of place.`);
    }
    for (const kind of Object.keys(limits.minStop)) if (!KINDS.includes(kind as NodeKind) || kind === 'boss') out.push(`The map names an unknown kind of place, ${kind}.`);
  }
  for (const kind of [...Object.keys(map.weights), ...map.noRepeat]) {
    if (!KINDS.includes(kind as NodeKind) || kind === 'boss') out.push(`The map names an unknown kind of place, ${kind}.`);
  }
  if ((map.weights.fight ?? 0) <= 0) out.push('The map must be able to place an ordinary fight anywhere.');

  for (const entry of run.rewards.sizeWeights) {
    for (const size of Object.keys(entry.weights)) if (!sizes.has(Number(size))) out.push(`Rewards name pieces of ${size} cells, and there are none.`);
    if (!whole(entry.floor) || !whole(entry.stop)) out.push('Each set of reward sizes needs the floor and stop it starts at, from 1.');
  }
  // Fatigue: a round to start in for every tier (0 for none), and a share of health that grows, so a fight with it ends.
  const fatigue = run.fatigue;
  const count = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;
  if (!fatigue || !TIERS.every((t) => count(fatigue.fromRound?.[t])) || Object.keys(fatigue.fromRound ?? {}).some((t) => !TIERS.includes(t as Tier))) {
    out.push('Fatigue needs the round it starts in for each tier of enemy, a whole number, or 0 for none.');
  }
  if (!fatigue || !whole(fatigue.percent) || fatigue.percent > 100 || !count(fatigue.percentPerRound)) {
    out.push('Fatigue needs a percent of full health from 1 to 100 for its first round, and a whole number 0 or more added each round.');
  }
  const skipCoins = run.rewards.skipCoins;
  if (!Number.isInteger(skipCoins) || skipCoins < 0) out.push('Skipping a reward must pay a whole number of coins, 0 or more.');
  // Skipping an event's offer of pieces pays as after a fight, so such a choice must cost each player at least what a skip pays.
  for (const e of c.events) {
    for (const choice of e.choices) {
      if (!choice.effects.some((x) => x.op === 'pick')) continue;
      const cost = choice.effects.reduce((n, x) => n + (x.op === 'loseCoins' ? x.amount : x.op === 'gainCoins' ? -x.amount : 0), 0);
      if (Number.isInteger(skipCoins) && skipCoins > 0 && cost < skipCoins) out.push(`${e.id}: "${choice.label}" offers pieces for ${cost} coins, less than skipping pays.`);
    }
  }
  return out;
}

/**
 * In a run's first few fights (`earlyFights`) an enemy builds only from the
 * simple pieces of its set, none of its own. It must still be able to lay out a
 * full board and keep changing it, for every party size, on the smallest
 * board where it can be met early (`heights`), where pieces are tightest. That
 * may be past floor 1, since how many fights it takes to climb depends on the
 * map. It stops at the first problem.
 */
function earlyProblems(c: Content, e: EnemyDef, heights: number[]): string[] {
  const early = c.run.earlyFights;
  if (!early || early.fights <= 0 || !Array.isArray(early.simple?.kinds)) return [];
  // Every enemy puts the big plain hit down in those fights, if the run's rules name one.
  const extra = early.bigHit && c.defs[early.bigHit.id] ? [early.bigHit.id] : [];
  const pool = simplePool(foePool(e, extra), c.defs, early.simple);
  const first = `the run's first ${early.fights} fight${early.fights > 1 ? 's' : ''}`;
  if (simplePool(foePool(e), c.defs, early.simple).length === 0) return [`${e.id}: its set has no simple pieces for ${first}.`];
  for (const gained of [Math.min(...heights)]) {
    for (let players = 1; players <= c.run.maxPlayers; players++) {
      const want = e.pieces + c.rules.foe.piecesPerExtraPlayer * (players - 1);
      const where = `${players} player${players > 1 ? 's' : ''}${gained > 0 ? ` and ${gained} row${gained > 1 ? 's' : ''} gained` : ''}`;
      for (let seed = 1; seed <= 3; seed++) {
        const foe = makeFoe(e, c.defs, c.rules, players, seed * 7919, extra, undefined, gained, early.simple);
        const plain = foe.placed.every((p) => isSimple(defOf(foe, c.defs, p.uid), early.simple) && !defOf(foe, c.defs, p.uid).enemy);
        const big = extra.every((id) => foe.placed.some((p) => baseOf(foe.pieces[p.uid].def) === id));
        if (foe.placed.length < want || !plain || !big || findProblem(foe, c.defs)) {
          return [`${e.id}: has too few simple pieces to lay out its board in ${first}, for ${where} (seed ${seed * 7919}).`];
        }
        let board = foe;
        for (let round = 1; round <= 6; round++) {
          const next = changeFoe(board, c.defs, pool, c.rules, players, seed * 7919, round, undefined, early.simple);
          if (next.changed.length === 0) {
            return [`${e.id}: has too few simple pieces to keep changing its board in ${first}: it stopped in round ${round} for ${where} (seed ${seed * 7919}).`];
          }
          board = next.board;
          if (!board.placed.every((p) => isSimple(defOf(board, c.defs, p.uid), early.simple) && !defOf(board, c.defs, p.uid).enemy)) {
            return [`${e.id}: put a piece that is not simple on its board in round ${round} of an early fight, for ${where} (seed ${seed * 7919}).`];
          }
          if (!extra.every((id) => board.placed.some((p) => baseOf(board.pieces[p.uid].def) === id))) {
            return [`${e.id}: lost its big plain hit in round ${round} of an early fight, for ${where} (seed ${seed * 7919}).`];
          }
        }
      }
    }
  }
  return [];
}

/**
 * The early-fight check for one enemy, wherever it can be met in the run's first few fights (`earlyProblems`), on
 * its own: empty for an enemy that cannot be met that early. `boardProblems` runs it after its sweep.
 */
export function earlyBoardProblems(c: Content, e: EnemyDef): string[] {
  const early = floorsMeeting(c, e).filter((floor) => winsBefore(c, floor) < (c.run.earlyFights?.fights ?? 0));
  return early.length > 0 ? earlyProblems(c, e, [...new Set(early.map((floor) => rowsGainedOn(c, floor)))]) : [];
}

/** What `boardProblems` found for an enemy, with the content and depth it was found for: the same enemy in the same content gives the same answer. */
const boardChecked = new WeakMap<EnemyDef, { defs: Defs; rules: Rules; run: RunRules; depth: SweepDepth; out: string[] }>();

/**
 * Can this enemy lay out and keep changing its board wherever it can be met, and from its simple pieces where it can
 * be met early? It reads only the enemy, the pieces, the rules and the run's rules, so the answer is kept for as long
 * as those are the same objects: the tests check many changes to the classes and pieces of one content.
 */
function boardProblems(c: Content, e: EnemyDef, depth: SweepDepth): string[] {
  const kept = boardChecked.get(e);
  if (kept && kept.defs === c.defs && kept.rules === c.rules && kept.run === c.run && kept.depth === depth) return kept.out;
  const seeds = SWEEP_SEEDS[depth];
  const out: string[] = [];
  // Every enemy must be able to lay out a full board with one of its own pieces on it, for any party and
  // for every height a board can reach in a run (`rowsGainedOn`), on the floors where it can be met.
  const heights = [...new Set(floorsMeeting(c, e).map((floor) => rowsGainedOn(c, floor)))];
  for (const gained of heights) {
    for (let players = 1; players <= c.run.maxPlayers; players++) {
      const want = e.pieces + c.rules.foe.piecesPerExtraPlayer * (players - 1);
      const where = `${players} player${players > 1 ? 's' : ''}${gained > 0 ? ` and ${gained} row${gained > 1 ? 's' : ''} gained` : ''}`;
      // The smallest board, where pieces are tightest, is tried with the most seeds.
      for (let seed = 1; seed <= (gained === 0 ? seeds.base : seeds.other); seed++) {
        // With threats, as a run has them: that many of its own threat pieces go down first (not aimed: there is no party board here).
        const aim = { threats: c.rules.foe.threats?.[e.tier ?? 'normal'] ?? 0 };
        const foe = makeFoe(e, c.defs, c.rules, players, seed * 7919, [], undefined, gained, undefined, aim);
        const own = foe.placed.some((p) => defOf(foe, c.defs, p.uid).enemy === e.id) && (aim.threats === 0 || foe.placed.some((p) => isThreat(defOf(foe, c.defs, p.uid))));
        if (foe.placed.length < want || !own || findProblem(foe, c.defs)) out.push(`${e.id}: could not lay out its board for ${where} (seed ${seed * 7919}).`);
        // And it must find something to change before each of the next few rounds.
        let board = foe;
        for (let round = 1; round <= 6; round++) {
          const next = changeFoe(board, c.defs, foePool(e), c.rules, players, seed * 7919, round, undefined, undefined, aim);
          if (next.changed.length === 0) out.push(`${e.id}: its board stopped changing in round ${round} for ${where} (seed ${seed * 7919}).`);
          board = next.board;
        }
      }
    }
  }
  out.push(...earlyBoardProblems(c, e));
  boardChecked.set(e, { defs: c.defs, rules: c.rules, run: c.run, depth, out });
  return out;
}

/** What gives a payoff something to count (proposed, 2026-12-12): a piece that sets it up. */
export const SETS_UP: Record<PerCount, (p: PieceDef) => boolean> = {
  burn: (p) => p.effects.some((e) => e.kind === 'burn' || e.kind === 'ignite'),
  block: (p) => p.effects.some((e) => e.kind === 'block'),
  attack: (p) => p.effects.some((e) => e.kind === 'damage'),
  steal: (p) => p.effects.some((e) => e.kind === 'steal'),
  backlash: (p) => p.effects.some((e) => e.kind === 'backlash'),
  hit: (p) => p.effects.some((e) => e.kind === 'damage'),
  twice: (p) => p.effects.some((e) => e.kind === 'echo') || portCounts(p).sockets >= 2,
  wall: (p) => p.effects.some((e) => e.kind === 'block'),
};

/**
 * A payoff needs a set-up: every piece that counts something (`per`) must find another piece that gives it something
 * to count among the pieces a player who may take it can be offered. A class's payoff looks in that class's pool and
 * the generic pieces; a generic payoff, in the generic pieces alone.
 */
export function payoffProblems(c: Content): string[] {
  const out: string[] = [];
  const owner = new Map(c.classes.flatMap((cls) => cls.pool.map((id) => [id, cls.id] as const)));
  for (const p of c.pieces) {
    const cls = owner.get(p.id);
    const near = c.pieces.filter((q) => q !== p && (!owner.has(q.id) || (cls !== undefined && owner.get(q.id) === cls)));
    for (const e of p.effects) {
      if ((e.kind !== 'damage' && e.kind !== 'block') || !e.per) continue;
      const count = e.per.count;
      if (SETS_UP[count] && !near.some(SETS_UP[count])) out.push(`${p.id}: it counts ${count}, and no piece ${cls ? `of ${cls}'s or ` : ''}generic sets it up.`);
    }
  }
  return out;
}

/** Every problem with the content a run reads. Empty when it is sound. `depth` is how thoroughly enemies' boards are tried (`SweepDepth`). */
export function runProblems(c: Content, depth: SweepDepth = 'full'): string[] {
  const out: string[] = [];
  const run = c.run;
  const sizes = new Set(c.pieces.filter((p) => !p.rare).map((p) => p.cells.length));
  const whole = (n: unknown) => Number.isInteger(n) && (n as number) > 0;

  if (!whole(run.maxPlayers)) out.push('A run needs a most number of players.');
  // How copies roll their connectors.
  const conn = c.rules.connectors;
  const leaning = (l: unknown) =>
    typeof l === 'object' && l !== null && CONNECTORS.every((k) => Number.isInteger((l as Record<string, number>)[k]) && (l as Record<string, number>)[k] >= 0) &&
    CONNECTORS.some((k) => (l as Record<string, number>)[k] > 0);
  if (!conn || !leaning(conn.generic) || !leaning(conn.otherEffects) || !conn.effects.every((e) => leaning(e.weights))) out.push('Every connector leaning needs a whole number of 0 or more for each shape, and one above 0.');
  if (!conn || !whole(conn.tries) || !whole(conn.shelfTries)) out.push('Rolling connectors needs a number of tries.');
  if (!whole(c.rules.foe?.copies)) out.push('An enemy needs a most number of the same ordinary piece on its board, 1 or more.');
  if (typeof run.fewerRepeats !== 'boolean') out.push('The run needs to say whether it avoids offering pieces a player owns (fewerRepeats, true or false).');
  for (const cls of c.classes) if (cls.connectors !== undefined && !leaning(cls.connectors)) out.push(`${cls.id}: its connector leaning needs a whole number of 0 or more for each shape, and one above 0.`);
  if (c.classes.length === 0) out.push('There are no classes to choose from.');
  const owned = new Map<string, string>();
  for (const cls of c.classes) {
    if (c.classes.filter((x) => x.id === cls.id).length > 1) out.push(`Class id ${cls.id} is used twice.`);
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
  // A class's signature piece is one of its own (proposed, 2026-12-12).
  for (const cls of c.classes) if (cls.signature !== undefined && !cls.pool.includes(cls.signature)) out.push(`${cls.id}: its signature piece, ${cls.signature}, is not one of its own pieces.`);
  out.push(...payoffProblems(c));
  // A starting shop puts an attack, a block piece and a piece with two tabs on every shelf, so each class must
  // be able to find each of those among its own pieces and the generic ones.
  for (const cls of c.classes) {
    const offered = c.pieces.filter((p) => !p.rare && (!owned.has(p.id) || owned.get(p.id) === cls.id));
    for (const [name, ok] of SHELF_NEEDS) if (!offered.some(ok)) out.push(`${cls.id}: neither its own pieces nor the generic ones include ${name}.`);
  }
  if (!whole(run.startShop.stock) || run.startShop.classPercent < 0 || run.startShop.classPercent > 100) out.push('The starting shop needs a number of pieces and a percent of them from the class.');
  if (!whole(run.shop.reroll.start) || run.shop.reroll.step < 0) out.push('A reroll needs a price.');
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
    // Threats (2026-12-12): with threats on, every enemy has one among its own pieces, and a boss has a countdown one.
    const keeps = c.rules.foe.threats?.[e.tier ?? 'normal'] ?? 0;
    if (keeps > 0 && !e.unique.some(isThreat)) out.push(`${e.id}: it keeps threats, so one of its own pieces must have an aimed effect (a smash, a sever, a jam or a cut).`);
    if (keeps > 0 && e.tier === 'boss' && !e.unique.some((p) => isThreat(p) && (p.fuse ?? 0) > 0)) out.push(`${e.id}: a boss needs a threat of its own with a countdown.`);
    for (const p of e.unique) if (c.defs[p.id]?.enemy !== e.id) out.push(`${e.id}: its piece ${p.id} is not marked as its own.`);
    for (const id of e.pool) {
      if (!c.defs[id]) out.push(`${e.id}: its set names an unknown piece, ${id}.`);
      else if (c.defs[id].enemy || c.defs[id].rare) out.push(`${e.id}: ${id} is not an ordinary piece.`);
    }
    if (new Set(e.pool).size !== e.pool.length) out.push(`${e.id}: a piece is in its set twice.`);
    if (e.pool.length < c.run.rewards.offers) out.push(`${e.id}: its set is too small to choose a reward from.`);
    if (!whole(e.pieces)) out.push(`${e.id}: it needs at least one piece on its board.`);
    out.push(...boardProblems(c, e, depth));
  }

  out.push(...floorProblems(c));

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
  const early = run.earlyFights;
  if (!early || !Number.isInteger(early.fights) || early.fights < 0) out.push('The early fights need a number of fights, 0 or more.');
  else if (!Array.isArray(early.simple?.kinds) || early.simple.kinds.length === 0 || early.simple.kinds.some((k) => !EFFECT_KINDS.includes(k)) || typeof early.simple.flagged !== 'boolean') {
    out.push('The early fights need the kinds of effect a simple piece may have, all known kinds, and whether flagged effects count.');
  }
  // The early fights' big plain hit: simple by the early rule (no tricks), heavy, never a threat, never healing.
  const big = early?.bigHit;
  if (big) {
    if (!big.heavy) out.push(`${big.id}: the early fights' big hit must be heavy, so it is at the threat percent.`);
    if (isThreat(big) || (early.simple && !isSimple(big, early.simple))) out.push(`${big.id}: the early fights' big hit must be a plain piece, simple by the early rule.`);
    if (c.defs[big.id] !== undefined && c.defs[big.id] !== big && JSON.stringify(c.defs[big.id]) !== JSON.stringify(big)) out.push(`${big.id}: the early fights' big hit has the id of another piece.`);
    if (!c.defs[big.id]) out.push(`${big.id}: the early fights' big hit is not among the pieces.`);
  }
  for (const tier of TIERS) {
    const t = run.tiers[tier];
    if (t && t.threatPercent !== undefined && !whole(t.threatPercent)) out.push(`The ${tier} tier's threat percent must be a whole number above 0.`);
  }
  if (!ids.has(run.restEvent)) out.push(`The rest event, ${run.restEvent}, is not in the events.`);
  if (c.events.length < 2) out.push('There must be at least one event besides the rest.');
  return out;
}
