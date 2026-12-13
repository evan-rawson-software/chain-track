// A fight in rounds. Both sides have a board. Each round the players see the
// enemy's board and make a few adjustments, then a spark runs through both
// boards at once, each piece firing as its spark reaches it, and every effect
// lands as its piece fires.

import { benchPiece, locate, occupancy, onBoard, pathOf, placePiece, rowsGainedBy, STEP } from './board';
import type { OnBoard, Visit } from './board';
import { changeFoe, foePool, makeFoe } from './foe';
import { isThreat, mainEffect } from './strength';
import { crossing, spreadOf } from './spread';
import type {
  Board,
  Carry,
  ChainStep,
  Defs,
  Effect,
  EffectResult,
  EnemyDef,
  Fatigue,
  Fight,
  FightEvent,
  Fired,
  Lasting,
  Marks,
  OpResult,
  Per,
  PieceDef,
  Rot,
  Rules,
  SideName,
  SimpleRule,
  Threat,
} from './types';

/** A board nobody has jammed or cut. */
export const NO_MARKS: Marks = { jamColumns: [], jamRows: [], cutColumns: [], cutRows: [] };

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

/**
 * Does Charge raise what this effect comes to? Not a bash (the owner's rule, 2026-12-11): it is a percent of
 * the block its side has, and that block was raised by Charge when it was gained. A Charge line leaves out what
 * this refuses. (Wards, jams, cuts and the like are not raised either, but their Charge lines list them, as before.)
 */
export function raisedByCharge(kind: Effect['kind']): boolean {
  // A smash is a threat whose size is meant to be read off the piece: Charge does not raise it either (proposed, 2026-12-12).
  // Nor a Barb (a percent) or a Prime (it has no amount) (proposed, 2026-12-12).
  return kind !== 'bash' && kind !== 'smash' && kind !== 'barb' && kind !== 'prime';
}

/** An amount on a piece that is `percent` as strong as written (an enemy's), rounded down but never below 1. */
export function atStrength(amount: number, percent: number): number {
  return Math.max(1, Math.floor((amount * percent) / 100));
}

/**
 * A piece's effects as they stand on a board whose pieces are `percent` as
 * strong as written, before Charge, round or neighbours add to them: what an
 * enemy's piece really does. Scaled and left alone exactly as `fire` does, so
 * at Charge 0, in round 1, with no neighbours, the amounts are what it does.
 * What `grow` and `near` add is scaled on its own and rounded down (it may
 * come to 0); `fire` scales the total, so later in a fight the sum can be
 * a point or so more than these parts add up to.
 */
export function effectsAt(effects: Effect[], percent: number, threat = percent, heavy = false): Effect[] {
  // A heavy piece's amounts, and every smash, are at the threat percent (`Fight.threatPercent`).
  if (heavy) percent = threat;
  const extra = (n: number | undefined) => (n ? Math.floor((n * percent) / 100) : n);
  return effects.map((e): Effect => {
    switch (e.kind) {
      case 'smash':
        return { ...e, amount: atStrength(e.amount, threat) };
      case 'sever':
        return e;
      // Counts, percents and Charge are not scaled with an enemy's other numbers (see `fire`).
      case 'charge':
      case 'ward':
      case 'weaken':
      case 'expose':
      case 'bash':
      case 'jam':
      case 'cut':
      case 'stagger':
      case 'clear':
      case 'echo':
      case 'prime':
      case 'barb':
        return e;
      case 'damage':
      case 'block': {
        const out = { ...e, amount: atStrength(e.amount, percent) };
        if (e.grow !== undefined) out.grow = extra(e.grow);
        if (e.near !== undefined) out.near = extra(e.near);
        if (e.per !== undefined) out.per = { ...e.per, amount: extra(e.per.amount) ?? 0 };
        return out;
      }
      default:
        return { ...e, amount: atStrength(e.amount, percent) };
    }
  });
}

/** One board's spark, part way through a round. */
interface Walk {
  pieces: Map<string, OnBoard>;
  path: Visit[];
  /** The Charge each stop passed on, once it has fired. */
  out: number[];
  /** Which stops were jammed. */
  jammed: boolean[];
  /** Stops below a sever's piece on its branch: they fire with no Charge and pass none on. */
  drained: Set<number>;
  /** How strong the pieces are, as a percent of what is written. */
  percent: number;
  /** How strong its smashes and heavy pieces are, as a percent of what is written. */
  threat: number;
  /** Countdown pieces that are waiting this round: crossed, passing their Charge on, and doing nothing else. */
  waiting: Set<string>;
  /** The round of the fight, for pieces that grow as it goes on. */
  round: number;
  /** How many other pieces touch each piece, for pieces that are stronger in a crowd. */
  touching: Map<string, number>;
  /** How many block pieces touch each piece, for a payoff that counts them (`wall`). */
  walls: Map<string, number>;
  /** Pieces with no other piece in any of their columns, for Alone. */
  alone: Set<string>;
  /** For each stop, the branch it is on: the stop where its branch began. And whether the spark looped back into it. */
  branch: number[];
  loop: boolean[];
  /** The record of the round so far on this side (`Fired`), and the hits the side has landed. */
  record: Fired[];
  hits: number;
  /** Set-ups that have fired this round, by stop: Ignite's burn, Barb's percent, and Primes not yet used. */
  ignites: { index: number; value: number }[];
  barbs: { index: number; value: number }[];
  primes: number[];
}

/** For each piece on the board, how many other pieces with a block effect have a cell next to one of its cells. */
export function wallsOf(board: Board, defs: Defs): Map<string, number> {
  const grid = occupancy(board, defs);
  const blocks = new Set(onBoard(board, defs).filter((p) => p.def.effects.some((e) => e.kind === 'block')).map((p) => p.uid));
  const out = new Map<string, number>();
  for (const p of onBoard(board, defs)) {
    const others = new Set<string>();
    for (const c of p.cells) {
      for (const { dx, dy } of Object.values(STEP)) {
        const [x, y] = [c.x + dx, c.y + dy];
        if (x < 0 || y < 0 || x >= board.width || y >= board.height) continue;
        const uid = grid[y * board.width + x];
        if (uid !== null && uid !== p.uid && blocks.has(uid)) others.add(uid);
      }
    }
    out.set(p.uid, others.size);
  }
  return out;
}

/** The pieces on a board that have no other piece in any of their columns. */
export function aloneOf(board: Board, defs: Defs): Set<string> {
  const pieces = onBoard(board, defs);
  return new Set(pieces.filter((p) => !pieces.some((q) => q.uid !== p.uid && q.cells.some((c) => p.cells.some((d) => d.x === c.x)))).map((p) => p.uid));
}

/** For each stop on a path, the stop where its branch began: at an entry, or the first stop after a split. */
export function branchesOf(path: Visit[]): number[] {
  const children = path.map((_, i) => path.filter((v) => v.parent === i).length);
  const out: number[] = [];
  path.forEach((v, i) => {
    out[i] = v.parent < 0 || children[v.parent] > 1 ? i : out[v.parent];
  });
  return out;
}

/** Is stop `a` before stop `b` on its branch: does the spark reach `b` through `a`? */
function isBefore(path: Visit[], a: number, b: number): boolean {
  for (let at = path[b].parent; at >= 0; at = path[at].parent) if (at === a) return true;
  return false;
}

/** For each piece on the board, how many other pieces have a cell next to one of its cells. */
export function touchingOf(board: Board, defs: Defs): Map<string, number> {
  const grid = occupancy(board, defs);
  const out = new Map<string, number>();
  for (const p of onBoard(board, defs)) {
    const others = new Set<string>();
    for (const c of p.cells) {
      for (const { dx, dy } of Object.values(STEP)) {
        const [x, y] = [c.x + dx, c.y + dy];
        if (x < 0 || y < 0 || x >= board.width || y >= board.height) continue;
        const uid = grid[y * board.width + x];
        if (uid !== null && uid !== p.uid) others.add(uid);
      }
    }
    out.set(p.uid, others.size);
  }
  return out;
}

function walkOf(board: Board, defs: Defs, percent: number, round: number, threat = percent, fuses: Record<string, number> = {}): Walk {
  const pieces = onBoard(board, defs);
  const path = pathOf(board, defs);
  return {
    pieces: new Map(pieces.map((p) => [p.uid, p])),
    path,
    walls: wallsOf(board, defs),
    alone: aloneOf(board, defs),
    branch: branchesOf(path),
    loop: path.map((v, i) => path.slice(0, i).some((w) => w.uid === v.uid)),
    record: [],
    hits: 0,
    ignites: [],
    barbs: [],
    primes: [],
    out: [],
    jammed: [],
    drained: new Set(),
    percent,
    threat,
    waiting: new Set(pieces.filter((p) => fuseLeft(fuses, p.uid, p.def) > 0).map((p) => p.uid)),
    round,
    touching: touchingOf(board, defs),
  };
}

/** How many of what a payoff counts its side has done this round so far, as this stop fires (`Per`). */
function perCount(walk: Walk, index: number, count: Per['count']): number {
  const uid = walk.path[index].uid;
  const landed = (kind: Effect['kind']) => walk.record.filter((f) => f.kinds.includes(kind)).length;
  switch (count) {
    case 'burn':
      return landed('burn');
    case 'block':
      return landed('block');
    case 'attack':
      return landed('damage');
    case 'steal':
      return landed('steal');
    case 'backlash':
      return landed('backlash');
    case 'hit':
      return walk.hits;
    // Pieces that have fired twice: looped back into, or echoed. A loop into this piece counts as it fires.
    case 'twice':
      return new Set([...walk.record.filter((f) => f.loop || f.twice).map((f) => f.uid), ...(walk.loop[index] ? [uid] : [])]).size;
    case 'wall':
      return walk.walls.get(uid) ?? 0;
  }
}

/** The rounds a countdown piece has left before it fires (0: it fires this round), from what a side carries. 0 for a piece with no countdown. */
export function fuseLeft(fuses: Record<string, number> | undefined, uid: string, def: PieceDef): number {
  if (!def.fuse || def.fuse <= 0) return 0;
  return fuses?.[uid] ?? def.fuse;
}

/** The countdowns a side carries in a fight. */
export function fusesOf(fight: Fight, side: SideName): Record<string, number> {
  return fight.carry?.fuses[side] ?? {};
}

/** The columns or rows a piece's aimed effect names, from the cells where it stands on its own board. */
const linesOf = (cells: { x: number; y: number }[], line: 'columns' | 'rows'): number[] => unique(cells.map((c) => (line === 'columns' ? c.x : c.y)));

const unique = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);

/**
 * Fire the next stop on a board's path, given the jams and cuts on that board
 * right now. A jammed piece does nothing and passes the spark on with no
 * Charge. A piece standing in a cut column or row fires, but takes the spark
 * with no Charge, so the count starts again from it.
 */
function fire(walk: Walk, index: number, marks: Marks, rules: Rules, staggered = false): ChainStep {
  const visit = walk.path[index];
  const p = walk.pieces.get(visit.uid)!;
  const cut = visit.parent >= 0 && p.cells.some((c) => marks.cutColumns.includes(c.x) || marks.cutRows.includes(c.y));
  // Below a sever on its branch, the spark has no Charge at all: what fires there fires with none and passes none on.
  const drained = walk.drained.has(index);
  const broke: ChainStep['broke'] = cut ? 'cut' : drained ? 'sever' : visit.parent >= 0 && walk.jammed[visit.parent] ? 'jam' : undefined;
  const charge = visit.parent < 0 || cut || drained ? 0 : walk.out[visit.parent];
  const isJammed = !p.def.anchor && p.cells.some((c) => marks.jamColumns.includes(c.x) || marks.jamRows.includes(c.y));
  const stopped = isJammed || (staggered && !p.def.anchor);
  walk.jammed[index] = stopped;
  if (stopped) {
    walk.out[index] = 0;
    return { uid: visit.uid, fired: false, skipped: isJammed ? 'jam' : 'stagger', charge: 0, broke, results: [] };
  }
  // A countdown piece that is waiting is crossed and passes its Charge on as a piece that fired would, and does nothing else.
  if (walk.waiting.has(visit.uid)) {
    walk.out[index] = drained ? 0 : charge + 1;
    return { uid: visit.uid, fired: false, skipped: 'fuse', charge, broke, results: [] };
  }
  // A heavy piece (an enemy's big plain hit) is at the threat percent, and Charge does not raise it.
  const percent = p.def.heavy ? walk.threat : walk.percent;
  const strength = (amount: number) => atStrength(scaled(amount, p.def.heavy ? 0 : charge, rules), percent);
  /** What is written, plus what the piece has gained from the length of the fight, from its neighbours and from what it counts this round. */
  const grown = (e: { amount: number; grow?: number; near?: number; per?: Per }) =>
    e.amount + (e.grow ?? 0) * (walk.round - 1) + (e.near ?? 0) * (walk.touching.get(visit.uid) ?? 0) + (e.per ? e.per.amount * perCount(walk, index, e.per.count) : 0);
  const results: EffectResult[] = [];
  let extra = 0;
  for (const effect of p.def.effects) {
    if (effect.kind === 'ignite') {
      results.push({ kind: 'ignite', value: strength(effect.amount), hits: 1 });
    } else if (effect.kind === 'prime') {
      results.push({ kind: 'prime', value: 0, hits: 1 });
    } else if (effect.kind === 'barb') {
      // A percent: neither Charge nor an enemy's strength changes it.
      results.push({ kind: 'barb', value: effect.amount, hits: 1 });
    } else if (effect.kind === 'charge') {
      extra += effect.amount;
      results.push({ kind: 'charge', value: effect.amount, hits: 1 });
    } else if (effect.kind === 'jam' || effect.kind === 'cut' || effect.kind === 'sever') {
      // These land in the columns or rows where this piece stands on its own board.
      results.push({ kind: effect.kind, value: 0, hits: 1, line: effect.line, at: linesOf(p.cells, effect.line) });
    } else if (effect.kind === 'smash') {
      // Aimed like a jam; block softens it (the owner's answer of 2026-12-12); not raised by Charge; at the threat percent on an enemy's board.
      results.push({ kind: 'smash', value: atStrength(effect.amount, walk.threat), hits: 1, line: effect.line, at: linesOf(p.cells, effect.line) });
    } else if (effect.kind === 'stagger' || effect.kind === 'clear' || effect.kind === 'echo') {
      results.push({ kind: effect.kind, value: 0, hits: 1 });
    } else if (effect.kind === 'ward') {
      // A number of hits, not an amount: neither Charge nor an enemy's strength changes it.
      results.push({ kind: 'ward', value: effect.amount, hits: 1 });
    } else if (effect.kind === 'backlash') {
      // What a piece costs its own side does not grow with Charge.
      results.push({ kind: 'backlash', value: atStrength(effect.amount, percent), hits: 1 });
    } else if (effect.kind === 'weaken' || effect.kind === 'expose') {
      // These are percents, so they are not scaled down with an enemy's other numbers.
      results.push({ kind: effect.kind, value: scaled(effect.amount, charge, rules), hits: 1 });
    } else if (effect.kind === 'bash') {
      // A percent of the block its side has (the owner's rule: Charge does not raise it, since that block was raised by Charge
      // when it was gained). Nor is it scaled down with an enemy's other numbers: the enemy's block already is.
      results.push({ kind: 'bash', value: effect.amount, hits: 1 });
    } else if (effect.kind === 'damage') {
      const r: EffectResult = { kind: 'damage', value: strength(grown(effect)), hits: effect.hits ?? 1 };
      if (effect.alone && walk.alone.has(visit.uid)) {
        r.value *= 2;
        r.alone = true;
      }
      if (effect.pierce) r.pierce = true;
      if (effect.leech) r.leech = true;
      if (effect.wounded) r.wounded = true;
      if (effect.finish) r.finish = true;
      results.push(r);
    } else if (effect.kind === 'block') {
      const r: EffectResult = { kind: 'block', value: strength(grown(effect)), hits: 1 };
      if (effect.wounded) r.wounded = true;
      if (effect.lasting) r.lasting = true;
      results.push(r);
    } else {
      const r: EffectResult = { kind: effect.kind, value: strength(effect.amount), hits: 1 };
      if ((effect.kind === 'burn' || effect.kind === 'thorns') && effect.lasting) r.lasting = true;
      results.push(r);
    }
  }
  // Set-ups that fired before this piece on its branch (proposed, 2026-12-12). A Prime doubles the first attack after it;
  // an Ignite makes every attack after it add burn; a Barb makes every block piece after it also deal some of its block.
  const before = <T extends { index: number }>(list: T[]): T[] => list.filter((s) => isBefore(walk.path, s.index, index));
  if (results.some((r) => r.kind === 'damage')) {
    const prime = walk.primes.find((at) => isBefore(walk.path, at, index));
    if (prime !== undefined) {
      walk.primes = walk.primes.filter((at) => at !== prime);
      for (const r of results) if (r.kind === 'damage') Object.assign(r, { value: r.value * 2, primed: true });
    }
    const burn = before(walk.ignites).reduce((n, s) => n + s.value, 0);
    if (burn > 0) results.push({ kind: 'burn', value: burn, hits: 1, ignited: true });
  }
  const barb = before(walk.barbs).reduce((n, s) => n + s.value, 0);
  if (barb > 0) for (const r of results) if (r.kind === 'block') r.barb = barb;
  // This piece's own set-ups count only for the pieces after it.
  for (const r of results) {
    if (r.kind === 'ignite') walk.ignites.push({ index, value: r.value });
    else if (r.kind === 'barb') walk.barbs.push({ index, value: r.value });
    else if (r.kind === 'prime') walk.primes.push(index);
  }
  walk.out[index] = drained ? 0 : charge + 1 + extra;
  walk.record.push({
    index,
    uid: visit.uid,
    owner: p.owner,
    main: mainEffect(p.def),
    kinds: [...new Set(results.map((r) => r.kind))],
    branch: walk.branch[index],
    hits: 0,
    loop: walk.loop[index],
    twice: false,
    time: 0,
  });
  return { uid: visit.uid, fired: true, charge, broke, results };
}

/**
 * When the spark reaches each stop on a path, in beats. It reaches the first piece at 0. Inside a piece it spreads from
 * the cell it came in by, a beat a cell (the owner's decision of 2026-12-12, "Spread from the socket"), and each branch
 * leaves when the spread reaches the cell of its tab: a stop is reached the beats after its parent was that it takes to
 * cross the parent from its entry to that tab, counting both cells (spread.ts, `crossing`). So a tab beside the socket
 * sends its branch sooner. A piece that does not fire is crossed all the same. Every branch sets off as its tab is reached.
 */
function reachedAt(walk: Walk): number[] {
  const at: number[] = [];
  // A stop's parent always comes before it on the path, so its time is already known.
  walk.path.forEach((visit, i) => {
    const parent = walk.path[visit.parent];
    at[i] = visit.parent < 0 || !parent ? 0 : at[visit.parent] + crossing(walk.pieces.get(parent.uid)!.cells, parent.entry, visit.exit ?? parent.entry);
  });
  return at;
}

/** How long each stop's piece takes to be crossed, in beats: the spread from its entry to its farthest cell (`spreadOf`). */
function spansOf(walk: Walk): number[] {
  return walk.path.map((visit) => spreadOf(walk.pieces.get(visit.uid)!.cells, visit.entry));
}

/** Add a piece's jam or cut to the other side's board. Columns and rows that board does not have are dropped. */
function mark(marks: Marks, r: EffectResult, board: Board): Marks {
  const at = (r.at ?? []).filter((n) => n < (r.line === 'columns' ? board.width : board.height));
  const key = r.kind === 'jam' ? (r.line === 'columns' ? 'jamColumns' : 'jamRows') : r.line === 'columns' ? 'cutColumns' : 'cutRows';
  return { ...marks, [key]: unique([...marks[key], ...at]) };
}

/**
 * What a board's spark does on its own, with these jams and cuts on the board
 * from the start. A fight runs two boards against each other (`playRound`);
 * this is for showing a board and for the tests.
 */
export function resolveChain(board: Board, defs: Defs, rules: Rules, marks: Marks = NO_MARKS, percent = 100, round = 1, threat = percent, fuses: Record<string, number> = {}): ChainStep[] {
  const walk = walkOf(board, defs, percent, round, threat, fuses);
  return walk.path.map((_, i) => {
    const step = fire(walk, i, marks, rules);
    // On its own, with nobody to ward them, every hit lands.
    const hits = step.results.filter((r) => r.kind === 'damage' && r.value > 0).reduce((n, r) => n + r.hits, 0);
    walk.hits += hits;
    if (step.fired) walk.record[walk.record.length - 1].hits = hits;
    return step;
  });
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
  /** How likely the enemy is to reach for a piece of each size. A run sets this by how far through it the party is. */
  sizes?: Record<string, number>;
  /** Set early in a run: the enemy builds and changes its board only with pieces simple by this rule, and none of its own. */
  simple?: SimpleRule;
  /** When fatigue starts and how much it takes. Unset: no fatigue. */
  fatigue?: Fatigue;
  /** The enemy's smashes and heavy pieces are this percent as strong as written. Unset: as its other pieces. */
  threatPercent?: number;
  /** How many threats the enemy keeps. A run sets it by the tier the enemy is met at. Unset: by the enemy's own tier. */
  threats?: number;
}

/**
 * The share of its full health, in percent, that fatigue takes from each side
 * at the end of this round of a fight: 0 before it starts, then `percent`,
 * and `percentPerRound` more each round after that.
 */
export function fatigueShare(fatigue: Fatigue | undefined, round: number): number {
  if (!fatigue || fatigue.from <= 0 || round < fatigue.from) return 0;
  return fatigue.percent + fatigue.percentPerRound * (round - fatigue.from);
}

/** Has fatigue started in the round the fight is at? The screen shows the rule from then on. */
export function fatigueOn(fight: Fight): boolean {
  return fatigueShare(fight.fatigue, fight.round) > 0;
}

/** What fatigue takes from a side with this much full health: its share, rounded down, and at least 1. */
export function fatigueAmount(share: number, maxHealth: number): number {
  return Math.max(1, Math.floor((maxHealth * share) / 100));
}

export function startFight(board: Board, enemy: EnemyDef, rules: Rules, defs: Defs, options: FightOptions = {}): Fight {
  const players = board.benches.length;
  const partyHealth = rules.partyHealthPerPlayer * players;
  const enemyHealth = Math.floor((enemy.healthPerPlayer * players * (100 + rules.enemyHealthPerExtraPlayerPercent * (players - 1))) / 100);
  const seed = options.seed ?? 1;
  const pool = foePool(enemy, options.extraPool);
  const fight: Fight = {
    board,
    // Made here, the enemy's board is the size of the party's, rows gained in the run and all.
    foe: options.foe ?? makeFoe(enemy, defs, rules, players, seed, options.extraPool, options.sizes, rowsGainedBy(board, rules, players), options.simple),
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
  if (options.simple) fight.foeSimple = options.simple;
  if (options.fatigue && options.fatigue.from > 0) fight.fatigue = { ...options.fatigue };
  // Threats (proposed, 2026-12-12): how many the enemy keeps, by its tier; none in a run's first fights.
  const threats = options.simple ? 0 : options.threats ?? rules.foe.threats?.[enemy.tier ?? 'normal'] ?? 0;
  if (threats > 0) fight.foeThreats = threats;
  if (options.threatPercent !== undefined) fight.threatPercent = options.threatPercent;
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
  /** What Lasting effects carry into the next round, by side. */
  lasting: Record<SideName, Lasting>;
  /** The record of the round on each side: every firing, in order (`Fired`). */
  record: Record<SideName, Fired[]>;
}

/** Nothing carried by Lasting effects. */
const NO_LASTING: Lasting = { block: 0, burn: 0, thorns: 0 };

/** What Lasting effects carried into the round a fight is at, for a side: the block it starts with, the burn on it and its thorns. */
export function carriedOf(fight: Fight, side: SideName): Lasting {
  return fight.carry?.lasting?.[side] ?? NO_LASTING;
}

/**
 * Run both sparks at once. They set off together and each piece fires when
 * its spark reaches it, which is once every cell before it on its path has
 * been crossed, a beat a cell. Every effect lands when its piece fires, so block only stops the
 * hits that come after it, and a jam or a cut only troubles the pieces that
 * have yet to fire. Block, weaken, thorns, wards, burn, jams and cuts all end
 * with the round, except that half of what Lasting block, burn and thorns left
 * carries into the next round (`Clash.lasting`). Once fatigue has started, both sides lose a share of their
 * full health after the sparks have run (`fatigueShare`).
 */
export function clash(fight: Fight, defs: Defs, rules: Rules): Clash {
  const walks: Record<SideName, Walk> = {
    party: walkOf(fight.board, defs, 100, fight.round, 100, fusesOf(fight, 'party')),
    foe: walkOf(fight.foe, defs, fight.foePercent, fight.round, fight.threatPercent ?? fight.foePercent, fusesOf(fight, 'foe')),
  };
  const boards: Record<SideName, Board> = { party: fight.board, foe: fight.foe };
  /** When each stop on each side's path is reached. */
  const times: Record<SideName, number[]> = { party: reachedAt(walks.party), foe: reachedAt(walks.foe) };
  const spans: Record<SideName, number[]> = { party: spansOf(walks.party), foe: spansOf(walks.foe) };
  /** Jams and cuts on each side's own board. */
  const marks: Record<SideName, Marks> = { party: NO_MARKS, foe: NO_MARKS };
  const health: Record<SideName, number> = { party: fight.party.health, foe: fight.enemy.health };
  const most: Record<SideName, number> = { party: fight.party.maxHealth, foe: fight.enemy.maxHealth };
  // A side starts the round with what Lasting effects carried into it (nothing, in a fight that has none).
  const carried: Record<SideName, Lasting> = { party: carriedOf(fight, 'party'), foe: carriedOf(fight, 'foe') };
  const block: Record<SideName, number> = { party: carried.party.block, foe: carried.foe.block };
  /** What Lasting effects put on each side this round, carried part included: the most of its block, burn and thorns that can carry on. */
  const lasting: Record<SideName, Lasting> = { party: { ...carried.party }, foe: { ...carried.foe } };
  /** The percent each of this side's hits has lost. */
  const weak: Record<SideName, number> = { party: 0, foe: 0 };
  /** What the other side takes for every hit it lands on this side. */
  const thorns: Record<SideName, number> = { party: carried.party.thorns, foe: carried.foe.thorns };
  /** How many of this side's next pieces will not fire. */
  const staggered: Record<SideName, number> = { party: 0, foe: 0 };
  /** How many of the next hits on this side will do nothing. */
  const ward: Record<SideName, number> = { party: 0, foe: 0 };
  /** The percent more that every hit on this side does. */
  const exposed: Record<SideName, number> = { party: 0, foe: 0 };
  /** What this side takes each time one of its pieces fires. */
  const burn: Record<SideName, number> = { party: carried.party.burn, foe: carried.foe.burn };
  /** How many of this side's next pieces to fire will do everything twice. */
  const echo: Record<SideName, number> = { party: 0, foe: 0 };
  /** This side's pieces with a block or ward effect that have fired so far this round: what stops a smash aimed at their lines. */
  const guards: Record<SideName, { uid: string; cells: { x: number; y: number }[] }[]> = { party: [], foe: [] };
  /** Severs waiting on this side's board: below the first piece still to be reached in their lines, the spark has no Charge. */
  const severs: Record<SideName, { line: 'columns' | 'rows'; at: number[] }[]> = { party: [], foe: [] };
  /** Does a piece stand in any of these columns or rows? */
  const inLines = (cells: { x: number; y: number }[], line: 'columns' | 'rows', at: number[]) => cells.some((c) => at.includes(line === 'columns' ? c.x : c.y));
  /** Is this side at or below half health? */
  const half = (side: SideName) => health[side] * 2 <= most[side];
  const events: FightEvent[] = [];
  const over = () => health.foe <= 0 || health.party <= 0;

  /** Take health off a side, through its block unless the damage ignores block. Returns what got through. */
  const hurt = (side: SideName, amount: number, pierce = false): number => {
    const blocked = pierce ? 0 : Math.min(block[side], amount);
    block[side] -= blocked;
    const through = Math.min(health[side], amount - blocked);
    health[side] -= through;
    return through;
  };

  const act = (side: SideName, index: number): void => {
    const other: SideName = side === 'party' ? 'foe' : 'party';
    const stopped = staggered[side] > 0;
    if (stopped) staggered[side] -= 1;
    const fired = fire(walks[side], index, marks[side], rules, stopped);
    /** This firing's entry in the side's record, when it fired. */
    const entry = fired.fired ? walks[side].record[walks[side].record.length - 1] : undefined;
    if (entry) entry.time = times[side][index];
    let dealt = 0;
    let thornsTaken = 0;
    let warded = 0;
    // A burning side pays as its piece fires, before the piece does anything, so only block raised earlier helps.
    const burnTaken = fired.fired ? burn[side] : 0;
    if (burnTaken > 0) hurt(side, burnTaken);
    const twice = fired.fired && echo[side] > 0;
    if (twice) echo[side] -= 1;
    if (entry && twice) entry.twice = true;
    /** One hit on the other side, with everything that follows from landing it. A warded hit does not land. */
    const hit = (value: number, r: EffectResult): void => {
      if (ward[other] > 0) {
        ward[other] -= 1;
        warded += 1;
        return;
      }
      const amount = Math.floor((value * (100 - weak[side]) * (100 + exposed[other])) / 10000);
      const through = hurt(other, amount, r.pierce);
      dealt += amount;
      // A hit that lands counts for the side's record (a payoff that counts hits reads it).
      walks[side].hits += 1;
      if (entry) entry.hits += 1;
      if (r.leech) health[side] = Math.min(most[side], health[side] + through);
      if (thorns[other] > 0) {
        hurt(side, thorns[other]);
        thornsTaken += thorns[other];
      }
    };
    /** Land one effect. Returns it as it came out, which for some effects is only known now. */
    const land = (r: EffectResult): EffectResult => {
      if (health[side] <= 0) return r;
      if (r.kind === 'damage') {
        const doubled = (r.wounded === true && half(side)) || (r.finish === true && half(other));
        const value = doubled ? r.value * 2 : r.value;
        for (let h = 0; h < r.hits && health[other] > 0 && health[side] > 0; h++) hit(value, r);
        if (doubled) return { ...r, value, doubled: true };
      } else if (r.kind === 'block') {
        const doubled = r.wounded === true && half(side);
        const value = doubled ? r.value * 2 : r.value;
        block[side] += value;
        if (r.lasting) lasting[side].block += value;
        // A Barb before it on its branch: some of the block it gains is also a hit.
        const barbed = r.barb ? Math.floor((value * r.barb) / 100) : 0;
        if (barbed > 0 && health[other] > 0) hit(barbed, { kind: 'damage', value: barbed, hits: 1 });
        if (doubled) return { ...r, value, doubled: true };
      } else if (r.kind === 'steal') {
        // What is reported is the block it took, not the most it could take.
        const value = Math.min(block[other], r.value);
        block[other] -= value;
        block[side] += value;
        return { ...r, value };
      } else if (r.kind === 'ward') ward[side] += r.value;
      else if (r.kind === 'expose') exposed[other] = Math.min(rules.exposeCap, exposed[other] + r.value);
      else if (r.kind === 'burn') {
        burn[other] += r.value;
        if (r.lasting) lasting[other].burn += r.value;
      }
      else if (r.kind === 'echo') echo[side] += 1;
      else if (r.kind === 'bash') {
        // What is reported is the damage it came to, not the percent.
        const value = Math.floor((block[side] * r.value) / 100);
        if (value > 0 && health[other] > 0) hit(value, r);
        return { ...r, value };
      } else if (r.kind === 'smash') {
        // Stopped entirely by a guard of the other side's in its lines that has already fired; otherwise one hit, which block softens.
        const at = (r.at ?? []).filter((n) => n < (r.line === 'columns' ? boards[other].width : boards[other].height));
        const guard = guards[other].find((g) => inLines(g.cells, r.line!, at));
        if (guard) return { ...r, guard: guard.uid };
        if (health[other] > 0) hit(r.value, r);
      } else if (r.kind === 'sever') {
        const at = (r.at ?? []).filter((n) => n < (r.line === 'columns' ? boards[other].width : boards[other].height));
        severs[other].push({ line: r.line!, at });
      } else if (r.kind === 'strip') block[other] = Math.max(0, block[other] - r.value);
      else if (r.kind === 'stagger') staggered[other] += 1;
      else if (r.kind === 'clear') marks[side] = NO_MARKS;
      else if (r.kind === 'backlash') hurt(side, r.value);
      else if (r.kind === 'heal') health[side] = Math.min(most[side], health[side] + r.value);
      else if (r.kind === 'weaken') weak[other] = Math.min(rules.weakenCap, weak[other] + r.value);
      else if (r.kind === 'thorns') {
        thorns[side] += r.value;
        if (r.lasting) lasting[side].thorns += r.value;
      }
      else if (r.kind === 'jam' || r.kind === 'cut') marks[other] = mark(marks[other], r, boards[other]);
      return r;
    };
    const results = fired.results.map(land);
    // An echoed piece does it all again. What is reported is the first time through.
    if (twice) for (const r of fired.results) if (!over()) land(r);
    const step: ChainStep = { ...fired, results };
    if (twice) step.twice = true;
    const here = walks[side].pieces.get(fired.uid)!;
    // A block or ward piece that has fired guards its lines against a smash for the rest of the round.
    if (fired.fired && fired.results.some((r) => r.kind === 'block' || r.kind === 'ward')) guards[side].push({ uid: fired.uid, cells: here.cells });
    // The first piece reached in a sever's lines fires as usual; everything below it on this branch fires with no Charge.
    const sever = severs[side].findIndex((s) => inLines(here.cells, s.line, s.at));
    if (sever >= 0) {
      severs[side].splice(sever, 1);
      step.severed = true;
      const path = walks[side].path;
      const below = new Set([index]);
      for (let j = index + 1; j < path.length; j++) if (below.has(path[j].parent)) below.add(j);
      below.delete(index);
      for (const j of below) walks[side].drained.add(j);
    }
    events.push({
      type: 'piece',
      side,
      step,
      time: times[side][index],
      takes: spans[side][index],
      dealt,
      thornsTaken,
      warded,
      burnTaken,
      enemyHealth: health.foe,
      enemyBlock: block.foe,
      partyHealth: health.party,
      partyBlock: block.party,
      partyMarks: marks.party,
      foeMarks: marks.foe,
    });
  };

  // Both sparks set off together, and a piece fires when its spark reaches it (the owner's choice: by distance).
  // Two pieces reached at the same moment fire party first, and on one board in the order of its path.
  const order = (['party', 'foe'] as SideName[]).flatMap((side) => times[side].map((time, index) => ({ side, index, time })));
  order.sort((a, b) => a.time - b.time || (a.side === b.side ? a.index - b.index : a.side === 'party' ? -1 : 1));
  for (const next of order) {
    if (over()) break;
    act(next.side, next.index);
  }

  // Fatigue (the owner's rule): from its round, once both sparks have run, each side loses its share of its full health.
  // It is not a hit: block, wards, weaken, expose and thorns do not touch it, and an enemy's strength does not scale it.
  // The enemy takes its share first and the fight ends the moment a side reaches 0, so if both would fall, the party wins.
  const share = fatigueShare(fight.fatigue, fight.round);
  if (share > 0) {
    const end = events.reduce((t, ev) => (ev.type === 'piece' ? Math.max(t, ev.time + ev.takes) : t), 0);
    for (const side of ['foe', 'party'] as SideName[]) {
      if (over()) break;
      const amount = fatigueAmount(share, most[side]);
      health[side] = Math.max(0, health[side] - amount);
      events.push({ type: 'fatigue', side, amount, time: end, enemyHealth: health.foe, partyHealth: health.party });
    }
  }

  const result: Fight['result'] = health.foe <= 0 ? 'won' : health.party <= 0 ? 'lost' : 'ongoing';
  if (result !== 'ongoing') events.push({ type: 'result', result });
  // Half of what Lasting effects left on each side carries on: of its block, only what is still there.
  const halved = (n: number) => Math.floor(n / 2);
  const carry = (side: SideName): Lasting => ({ block: halved(Math.min(block[side], lasting[side].block)), burn: halved(lasting[side].burn), thorns: halved(lasting[side].thorns) });
  return { events, partyHealth: health.party, enemyHealth: health.foe, result, lasting: { party: carry('party'), foe: carry('foe') }, record: { party: walks.party.record, foe: walks.foe.record } };
}

/** Play a round, then let the enemy change its board for the next one. */
export function playRound(fight: Fight, defs: Defs, rules: Rules): { fight: Fight; events: FightEvent[] } {
  if (fight.result !== 'ongoing') return { fight, events: [] };
  const { events, partyHealth, enemyHealth, result, lasting } = clash(fight, defs, rules);
  const players = fight.board.benches.length;
  const changed =
    result === 'ongoing'
      ? changeFoe(fight.foe, defs, fight.foePool, rules, players, fight.seed, fight.round, fight.foeSizes, fight.foeSimple, {
          threats: fight.foeThreats,
          aimAt: rules.foe.aim ? fight.board : undefined,
        })
      : { board: fight.foe, changed: [] };
  const next: Fight = {
    ...fight,
    carry: carryOn(fight, events, changed.board, defs, lasting),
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

/**
 * The countdowns after a round: each countdown piece that was on a side's board this round has a round less to wait;
 * one that fired starts again from its full countdown; one that was due and did not fire (jammed, staggered or not
 * reached) stays due. A piece the enemy moved keeps its count; a new one starts full; one that is gone is forgotten.
 */
function carryOn(fight: Fight, events: FightEvent[], foeAfter: Board, defs: Defs, lasting: Record<SideName, Lasting>): Carry {
  const fuses: Carry['fuses'] = { party: {}, foe: {} };
  const boards: Record<SideName, Board> = { party: fight.board, foe: fight.foe };
  for (const side of ['party', 'foe'] as SideName[]) {
    const before = fusesOf(fight, side);
    const blew = new Set(events.flatMap((ev) => (ev.type === 'piece' && ev.side === side && ev.step.fired ? [ev.step.uid] : [])));
    const kept = side === 'foe' ? foeAfter : fight.board;
    // What a side carries for pieces that are off the board (a spare piece of the party's) stays as it was.
    for (const [uid, left] of Object.entries(before)) if (kept.pieces[uid]) fuses[side][uid] = left;
    for (const p of onBoard(boards[side], defs)) {
      if (!p.def.fuse || p.def.fuse <= 0 || !kept.pieces[p.uid]) continue;
      const left = fuseLeft(before, p.uid, p.def);
      fuses[side][p.uid] = left > 0 ? left - 1 : blew.has(p.uid) ? p.def.fuse : 0;
    }
  }
  // What Lasting effects left is carried only when there is some, so a fight without them carries what it always did.
  const some = (l: Lasting) => l.block > 0 || l.burn > 0 || l.thorns > 0;
  return some(lasting.party) || some(lasting.foe) ? { fuses, lasting } : { fuses };
}

/**
 * The enemy's threats on its board as it stands: every aimed effect (a smash, a sever, a jam or a cut) of every piece
 * on it, with the columns or rows of the party's board it aims at (those the party's board has), and for a countdown
 * piece the rounds it has left. The screens mark the lines on the party's board before the round; they work nothing out.
 */
export function threatsOf(fight: Fight, defs: Defs): Threat[] {
  const out: Threat[] = [];
  for (const p of onBoard(fight.foe, defs)) {
    if (!isThreat(p.def)) continue;
    for (const e of p.def.effects) {
      if (e.kind !== 'smash' && e.kind !== 'sever' && e.kind !== 'jam' && e.kind !== 'cut') continue;
      const at = linesOf(p.cells, e.line).filter((n) => n < (e.line === 'columns' ? fight.board.width : fight.board.height));
      const threat: Threat = { uid: p.uid, kind: e.kind, line: e.line, at };
      if (p.def.fuse) threat.fuse = fuseLeft(fusesOf(fight, 'foe'), p.uid, p.def);
      out.push(threat);
    }
  }
  return out;
}
