// A fight in rounds. Both sides have a board. Each round the players see the
// enemy's board and make a few adjustments, then a spark runs through both
// boards at once, a piece at a time, and every effect lands as its piece fires.

import { benchPiece, locate, onBoard, pathOf, placePiece } from './board';
import type { OnBoard, Visit } from './board';
import { changeFoe, foePool, makeFoe } from './foe';
import type {
  Board,
  ChainStep,
  Cut,
  Defs,
  EffectResult,
  EnemyDef,
  Fight,
  FightEvent,
  Marks,
  OpResult,
  Rot,
  Rules,
  SideName,
} from './types';

/** A board nobody has jammed or cut. */
export const NO_MARKS: Marks = { jamColumns: [], jamRows: [], cuts: [] };

/** The percent that this much Charge adds. Later points are worth less than earlier ones. */
export function chargeBonus(charge: number, rules: Rules): number {
  let bonus = 0;
  let from = 0;
  for (const step of rules.chargeSteps) {
    const to = step.upTo === null ? charge : Math.min(charge, step.upTo);
    if (to > from) bonus += (to - from) * step.percent;
    from = Math.max(from, to);
    if (step.upTo === null || charge <= step.upTo) break;
  }
  return bonus;
}

/** Amount after Charge, rounded down. */
export function scaled(amount: number, charge: number, rules: Rules): number {
  return Math.floor((amount * (100 + chargeBonus(charge, rules))) / 100);
}

/** One board's spark, part way through a round. */
interface Walk {
  pieces: Map<string, OnBoard>;
  path: Visit[];
  /** The Charge each stop passed on, once it has fired. */
  out: number[];
  /** Which stops were jammed. */
  jammed: boolean[];
  /** How strong the pieces are, as a percent of what is written. */
  percent: number;
}

function walkOf(board: Board, defs: Defs, percent: number): Walk {
  return { pieces: new Map(onBoard(board, defs).map((p) => [p.uid, p])), path: pathOf(board, defs), out: [], jammed: [], percent };
}

const crosses = (cuts: Cut[], via: NonNullable<Visit['via']>): boolean =>
  cuts.some((cut) =>
    cut.axis === 'v' ? via.dx !== 0 && Math.min(via.x, via.x + via.dx) === cut.after : via.dy !== 0 && Math.min(via.y, via.y + via.dy) === cut.after,
  );

const unique = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);

/**
 * Fire the next stop on a board's path, given the jams and cuts on that board
 * right now. A jammed piece does nothing and passes the spark on with no
 * Charge; a link that crosses a cut carries no Charge either.
 */
function fire(walk: Walk, index: number, marks: Marks, rules: Rules): ChainStep {
  const visit = walk.path[index];
  const p = walk.pieces.get(visit.uid)!;
  const cut = visit.via !== null && crosses(marks.cuts, visit.via);
  const broke: ChainStep['broke'] = cut ? 'cut' : visit.parent >= 0 && walk.jammed[visit.parent] ? 'jam' : undefined;
  const charge = visit.parent < 0 || cut ? 0 : walk.out[visit.parent];
  const isJammed = !p.def.anchor && p.cells.some((c) => marks.jamColumns.includes(c.x) || marks.jamRows.includes(c.y));
  walk.jammed[index] = isJammed;
  if (isJammed) {
    walk.out[index] = 0;
    return { uid: visit.uid, from: visit.from, fired: false, skipped: 'jam', charge: 0, broke, results: [] };
  }
  const strength = (amount: number) => Math.max(1, Math.floor((scaled(amount, charge, rules) * walk.percent) / 100));
  const results: EffectResult[] = [];
  let extra = 0;
  for (const effect of p.def.effects) {
    if (effect.kind === 'charge') {
      extra += effect.amount;
      results.push({ kind: 'charge', value: effect.amount, hits: 1 });
    } else if (effect.kind === 'jam') {
      const at = unique(p.cells.map((c) => (effect.line === 'columns' ? c.x : c.y)));
      results.push({ kind: 'jam', value: 0, hits: 1, line: effect.line, at });
    } else if (effect.kind === 'cut') {
      const at = [Math.max(...p.cells.map((c) => (effect.line === 'columns' ? c.x : c.y)))];
      results.push({ kind: 'cut', value: 0, hits: 1, line: effect.line, at });
    } else {
      // Weaken is a percent, so it is not scaled down with an enemy's other numbers.
      const value = effect.kind === 'weaken' ? scaled(effect.amount, charge, rules) : strength(effect.amount);
      results.push({ kind: effect.kind, value, hits: effect.kind === 'damage' ? effect.hits ?? 1 : 1 });
    }
  }
  walk.out[index] = charge + 1 + extra;
  return { uid: visit.uid, from: visit.from, fired: true, charge, broke, results };
}

/** Add a piece's jam or cut to the other side's board. Lines that board does not have are dropped. */
function mark(marks: Marks, r: EffectResult, board: Board): Marks {
  const at = r.at ?? [];
  if (r.kind === 'jam') {
    return r.line === 'columns'
      ? { ...marks, jamColumns: unique([...marks.jamColumns, ...at.filter((c) => c < board.width)]) }
      : { ...marks, jamRows: unique([...marks.jamRows, ...at.filter((y) => y < board.height)]) };
  }
  const axis = r.line === 'columns' ? 'v' : 'h';
  const most = r.line === 'columns' ? board.width - 1 : board.height - 1;
  const fresh = at.filter((n) => n < most && !marks.cuts.some((c) => c.axis === axis && c.after === n)).map((after): Cut => ({ axis, after }));
  return { ...marks, cuts: [...marks.cuts, ...fresh] };
}

/**
 * What a board's spark does on its own, with these jams and cuts on the board
 * from the start. A fight runs two boards against each other (`playRound`);
 * this is for showing a board and for the tests.
 */
export function resolveChain(board: Board, defs: Defs, rules: Rules, marks: Marks = NO_MARKS, percent = 100): ChainStep[] {
  const walk = walkOf(board, defs, percent);
  return walk.path.map((_, i) => fire(walk, i, marks, rules));
}

export interface ChainTotals {
  damage: number;
  hits: number;
  block: number;
  heal: number;
  weaken: number;
}

export function chainTotals(steps: ChainStep[]): ChainTotals {
  const totals: ChainTotals = { damage: 0, hits: 0, block: 0, heal: 0, weaken: 0 };
  for (const step of steps) {
    for (const r of step.results) {
      if (r.kind === 'damage') {
        totals.damage += r.value * r.hits;
        totals.hits += r.hits;
      } else if (r.kind === 'block') totals.block += r.value;
      else if (r.kind === 'heal') totals.heal += r.value;
      else if (r.kind === 'weaken') totals.weaken += r.value;
    }
  }
  return totals;
}

export interface FightOptions {
  /** In a run the party brings the health it has left. Without this it starts at full health. */
  party?: { health: number; maxHealth: number };
  /** Pieces on the board cannot be moved once a round begins with them there. */
  fixed?: boolean;
  /** Decides the enemy's opening board, when none is given, and how it changes. */
  seed?: number;
  /** The enemy's opening board, when the party has already been shown it. */
  foe?: Board;
  /** The enemy's pieces are this percent as strong as written. */
  foePercent?: number;
  /** Pieces the enemy has on top of its own, such as a rare one made for this fight. */
  extraPool?: string[];
  /** How likely the enemy is to reach for a piece of each size. A run sets this by floor. */
  sizes?: Record<string, number>;
}

export function startFight(board: Board, enemy: EnemyDef, rules: Rules, defs: Defs, options: FightOptions = {}): Fight {
  const players = board.benches.length;
  const partyHealth = rules.partyHealthPerPlayer * players;
  const enemyHealth = Math.floor((enemy.healthPerPlayer * players * (100 + rules.enemyHealthPerExtraPlayerPercent * (players - 1))) / 100);
  const seed = options.seed ?? 1;
  const pool = foePool(enemy, options.extraPool);
  const fight: Fight = {
    board,
    foe: options.foe ?? makeFoe(enemy, defs, rules, players, seed, options.extraPool, options.sizes),
    foeChanged: [],
    foePercent: options.foePercent ?? 100,
    foePool: pool,
    seed,
    enemyId: enemy.id,
    round: 1,
    party: options.party ? { health: options.party.health, maxHealth: options.party.maxHealth } : { health: partyHealth, maxHealth: partyHealth },
    enemy: { health: enemyHealth, maxHealth: enemyHealth },
    movesLeft: board.benches.map(() => rules.adjustmentsPerRound),
    result: 'ongoing',
  };
  if (options.sizes) fight.foeSizes = options.sizes;
  if (options.fixed) fight.locked = board.placed.map((p) => p.uid);
  return fight;
}

export type Adjustment =
  | { kind: 'place'; uid: string; x: number; y: number; rot: Rot }
  | { kind: 'bench'; uid: string };

/** One adjustment between rounds. It costs the piece's owner one of their adjustments. */
export function adjust(fight: Fight, defs: Defs, op: Adjustment): OpResult<Fight> {
  if (fight.result !== 'ongoing') return { ok: false, reason: 'The fight is over.' };
  const owner = fight.board.pieces[op.uid].owner;
  if (fight.movesLeft[owner] <= 0) {
    return { ok: false, reason: `Player ${owner + 1} has no adjustments left this round.` };
  }
  if (fight.locked?.includes(op.uid)) {
    return { ok: false, reason: 'Pieces on the board cannot be moved in this mode. You can still put a spare piece down.' };
  }
  const result =
    op.kind === 'place' ? placePiece(fight.board, defs, op.uid, op.x, op.y, op.rot) : benchPiece(fight.board, defs, op.uid);
  if (!result.ok) return result;
  if (op.kind === 'place') {
    const before = locate(fight.board, op.uid);
    const after = locate(result.value, op.uid)!;
    if (before && before.x === after.x && before.y === after.y && before.rot === after.rot) {
      return { ok: false, reason: 'That piece is already there.' };
    }
  }
  const movesLeft = [...fight.movesLeft];
  movesLeft[owner] -= 1;
  return { ok: true, value: { ...fight, board: result.value, movesLeft } };
}

/** How a round comes out, before the enemy changes its board. */
export interface Clash {
  events: FightEvent[];
  partyHealth: number;
  enemyHealth: number;
  result: Fight['result'];
}

/**
 * Run both sparks at once, a piece at a time: the party's first piece fires,
 * then the enemy's first, then the party's second, and so on until both paths
 * are done. Every effect lands when its piece fires, so block only stops the
 * hits that come after it, and a jam or a cut only troubles the pieces that
 * have yet to fire. Block, weaken, thorns, jams and cuts all end with the round.
 */
export function clash(fight: Fight, defs: Defs, rules: Rules): Clash {
  const walks: Record<SideName, Walk> = { party: walkOf(fight.board, defs, 100), foe: walkOf(fight.foe, defs, fight.foePercent) };
  const boards: Record<SideName, Board> = { party: fight.board, foe: fight.foe };
  /** Jams and cuts on each side's own board. */
  const marks: Record<SideName, Marks> = { party: NO_MARKS, foe: NO_MARKS };
  const health: Record<SideName, number> = { party: fight.party.health, foe: fight.enemy.health };
  const most: Record<SideName, number> = { party: fight.party.maxHealth, foe: fight.enemy.maxHealth };
  const block: Record<SideName, number> = { party: 0, foe: 0 };
  /** The percent each of this side's hits has lost. */
  const weak: Record<SideName, number> = { party: 0, foe: 0 };
  /** What the other side takes for every hit it lands on this side. */
  const thorns: Record<SideName, number> = { party: 0, foe: 0 };
  const events: FightEvent[] = [];

  const hurt = (side: SideName, amount: number): void => {
    const blocked = Math.min(block[side], amount);
    block[side] -= blocked;
    health[side] = Math.max(0, health[side] - (amount - blocked));
  };

  const act = (side: SideName, index: number): void => {
    const other: SideName = side === 'party' ? 'foe' : 'party';
    const step = fire(walks[side], index, marks[side], rules);
    let dealt = 0;
    let thornsTaken = 0;
    for (const r of step.results) {
      if (r.kind === 'damage') {
        for (let h = 0; h < r.hits && health[other] > 0 && health[side] > 0; h++) {
          const amount = Math.floor((r.value * (100 - weak[side])) / 100);
          hurt(other, amount);
          dealt += amount;
          if (thorns[other] > 0) {
            hurt(side, thorns[other]);
            thornsTaken += thorns[other];
          }
        }
      } else if (r.kind === 'block') block[side] += r.value;
      else if (r.kind === 'heal') health[side] = Math.min(most[side], health[side] + r.value);
      else if (r.kind === 'weaken') weak[other] = Math.min(rules.weakenCap, weak[other] + r.value);
      else if (r.kind === 'thorns') thorns[side] += r.value;
      else if (r.kind === 'jam' || r.kind === 'cut') marks[other] = mark(marks[other], r, boards[other]);
    }
    events.push({
      type: 'piece',
      side,
      step,
      dealt,
      thornsTaken,
      enemyHealth: health.foe,
      enemyBlock: block.foe,
      partyHealth: health.party,
      partyBlock: block.party,
      partyMarks: marks.party,
      foeMarks: marks.foe,
    });
  };

  const over = () => health.foe <= 0 || health.party <= 0;
  const beats = Math.max(walks.party.path.length, walks.foe.path.length);
  for (let beat = 0; beat < beats && !over(); beat++) {
    if (beat < walks.party.path.length) act('party', beat);
    if (!over() && beat < walks.foe.path.length) act('foe', beat);
  }

  const result: Fight['result'] = health.foe <= 0 ? 'won' : health.party <= 0 ? 'lost' : 'ongoing';
  if (result !== 'ongoing') events.push({ type: 'result', result });
  return { events, partyHealth: health.party, enemyHealth: health.foe, result };
}

/** Play a round, then let the enemy change its board for the next one. */
export function playRound(fight: Fight, defs: Defs, rules: Rules): { fight: Fight; events: FightEvent[] } {
  if (fight.result !== 'ongoing') return { fight, events: [] };
  const { events, partyHealth, enemyHealth, result } = clash(fight, defs, rules);
  const players = fight.board.benches.length;
  const changed =
    result === 'ongoing'
      ? changeFoe(fight.foe, defs, fight.foePool, rules, players, fight.seed, fight.round, fight.foeSizes)
      : { board: fight.foe, changed: [] };
  const next: Fight = {
    ...fight,
    foe: changed.board,
    foeChanged: changed.changed,
    round: result === 'ongoing' ? fight.round + 1 : fight.round,
    party: { health: partyHealth, maxHealth: fight.party.maxHealth },
    enemy: { health: enemyHealth, maxHealth: fight.enemy.maxHealth },
    movesLeft: fight.board.benches.map(() => rules.adjustmentsPerRound),
    result,
  };
  if (fight.locked) next.locked = fight.board.placed.map((p) => p.uid);
  return { fight: next, events };
}
