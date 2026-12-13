// A fight with no rounds (the owner's decision of 2026-12-12, "Separate spark timers"). Both sides have a board, and
// nothing on either changes once the fight begins. Each side's spark runs through its board, each piece firing as the
// spark reaches it and every effect landing as its piece fires; as soon as a side's last spark has finished, it starts
// again, on its own timer, until one side falls. Since nothing changes, the rules play the whole fight at once
// (`playFight`) and the screens show it.

import { occupancy, onBoard, pathOf, rowsGainedBy, STEP } from './board';
import type { OnBoard, Visit } from './board';
import { foePool, makeFoe } from './foe';
import { isThreat, mainEffect } from './strength';
import { crossing, spreadOf } from './spread';
import type {
  Board,
  ChainStep,
  Defs,
  Effect,
  EffectResult,
  EnemyDef,
  Fatigue,
  Fight,
  FightEvent,
  Fired,
  Marks,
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
 * strong as written, before Charge, sparks or neighbours add to them: what an
 * enemy's piece really does. Scaled and left alone exactly as `fire` does, so
 * at Charge 0, in its side's first spark, with no neighbours, the amounts are what it does.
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


/** One board's spark, part way through. What is made afresh each time the side's spark starts again is reset by `freshSpark`. */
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
  /** Countdown pieces that are waiting in this spark: crossed, passing their Charge on, and doing nothing else. */
  waiting: Set<string>;
  /** Which of its side's sparks this is, from 1, for pieces that grow as the fight goes on. */
  spark: number;
  /** How many other pieces touch each piece, for pieces that are stronger in a crowd. */
  touching: Map<string, number>;
  /** How many block pieces touch each piece, for a payoff that counts them (`wall`). */
  walls: Map<string, number>;
  /** Pieces with no other piece in any of their columns, for Alone. */
  alone: Set<string>;
  /** For each stop, the branch it is on: the stop where its branch began. And whether the spark looped back into it. */
  branch: number[];
  loop: boolean[];
  /** The record of this spark so far on this side (`Fired`), and the hits the side has landed in it. */
  record: Fired[];
  hits: number;
  /** Set-ups that have fired in this spark, by stop: Ignite's burn, Barb's percent, and Primes not yet used. */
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

function walkOf(board: Board, defs: Defs, percent: number, spark: number, threat = percent, fuses: Record<string, number> = {}): Walk {
  const pieces = onBoard(board, defs);
  const path = pathOf(board, defs);
  const walk: Walk = {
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
    waiting: new Set(),
    spark,
    touching: touchingOf(board, defs),
  };
  freshSpark(walk, spark, fuses);
  return walk;
}

/** Start a side's spark again: its Charge, its record, its set-ups and the countdowns waiting in it are made afresh. */
function freshSpark(walk: Walk, spark: number, fuses: Record<string, number>): void {
  walk.spark = spark;
  walk.out = [];
  walk.jammed = [];
  walk.drained = new Set();
  walk.record = [];
  walk.hits = 0;
  walk.ignites = [];
  walk.barbs = [];
  walk.primes = [];
  walk.waiting = new Set([...walk.pieces.values()].filter((p) => fuseLeft(fuses, p.uid, p.def) > 0).map((p) => p.uid));
}

/** How many of what a payoff counts its side has done in this spark so far, as this stop fires (`Per`). */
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

/** The sparks a countdown piece still waits before it fires (0: it fires in this spark), from a side's countdowns. 0 for a piece with no countdown. */
export function fuseLeft(fuses: Record<string, number> | undefined, uid: string, def: PieceDef): number {
  if (!def.fuse || def.fuse <= 0) return 0;
  return fuses?.[uid] ?? def.fuse;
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
  /** What is written, plus what the piece has gained from the length of the fight, from its neighbours and from what it counts in this spark. */
  const grown = (e: { amount: number; grow?: number; near?: number; per?: Per }) =>
    e.amount + (e.grow ?? 0) * (walk.spark - 1) + (e.near ?? 0) * (walk.touching.get(visit.uid) ?? 0) + (e.per ? e.per.amount * perCount(walk, index, e.per.count) : 0);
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
      results.push(r);
    } else {
      results.push({ kind: effect.kind, value: strength(effect.amount), hits: 1 });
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
 * When the spark reaches each stop on a path, in beats from the start of its spark. It reaches the first piece at 0.
 * Inside a piece it spreads from the cell it came in by, a beat a cell (the owner's decision of 2026-12-12, "Spread from
 * the socket"), and each branch leaves when the spread reaches the cell of its tab: a stop is reached the beats after
 * its parent was that it takes to cross the parent from its entry to that tab, counting both cells (spread.ts,
 * `crossing`). So a tab beside the socket sends its branch sooner. A piece that does not fire is crossed all the same.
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

/**
 * How long a board's spark takes, in beats: until the last of its branches has finished crossing its last piece, and
 * never less than `rules.fight.leastBeats`. Nothing on a board changes in a fight, so every spark of a side takes as long.
 */
export function sparkLength(board: Board, defs: Defs, rules: Rules): number {
  const walk = walkOf(board, defs, 100, 1);
  const at = reachedAt(walk);
  const spans = spansOf(walk);
  return Math.max(rules.fight.leastBeats, ...at.map((t, i) => t + spans[i]));
}

/**
 * What a board's spark does on its own, with these jams and cuts on the board
 * from the start, in its side's spark number `spark`. A fight runs two boards
 * against each other (`playFight`); this is for showing a board and for the tests.
 */
export function resolveChain(board: Board, defs: Defs, rules: Rules, marks: Marks = NO_MARKS, percent = 100, spark = 1, threat = percent, fuses: Record<string, number> = {}): ChainStep[] {
  const walk = walkOf(board, defs, percent, spark, threat, fuses);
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
  /** Decides the enemy's opening board, when none is given. */
  seed?: number;
  /** The enemy's opening board, when the party has already been shown it. */
  foe?: Board;
  /** The enemy's pieces are this percent as strong as written. */
  foePercent?: number;
  /** Pieces the enemy has on top of its own, such as a rare one made for this fight. */
  extraPool?: string[];
  /** How likely the enemy is to reach for a piece of each size. A run sets this by how far through it the party is. */
  sizes?: Record<string, number>;
  /** Set early in a run: the enemy lays out its board only with pieces simple by this rule, and none of its own. */
  simple?: SimpleRule;
  /** When fatigue starts and how much it takes. Unset: no fatigue. */
  fatigue?: Fatigue;
  /** The enemy's smashes and heavy pieces are this percent as strong as written. Unset: as its other pieces. */
  threatPercent?: number;
  /** How many threats the enemy keeps. A run sets it by the tier the enemy is met at. Unset: by the enemy's own tier. */
  threats?: number;
}

/**
 * The share of its full health, in percent, that fatigue takes from each side the `tick`th time it comes (from 0):
 * `percent`, and `percentPerTick` more each time after that. 0 with no fatigue.
 */
export function fatigueShare(fatigue: Fatigue | undefined, tick: number): number {
  if (!fatigue || fatigue.from <= 0 || tick < 0) return 0;
  return fatigue.percent + fatigue.percentPerTick * tick;
}

/** Did fatigue start in this fight, as it has been played? The screen shows the rule from then on. */
export function fatigueOn(fight: Fight): boolean {
  return (fight.tired ?? 0) > 0;
}

/** What fatigue takes from a side with this much full health: its share, rounded down, and at least 1. */
export function fatigueAmount(share: number, maxHealth: number): number {
  return Math.max(1, Math.floor((maxHealth * share) / 100));
}

export function startFight(board: Board, enemy: EnemyDef, rules: Rules, defs: Defs, options: FightOptions = {}): Fight {
  const players = board.benches.length;
  const partyHealth = rules.partyHealthPerPlayer * players;
  const enemyHealth = Math.floor((enemy.healthPerPlayer * (100 + rules.enemyHealthExtraPlayerPercent * (players - 1))) / 100);
  const seed = options.seed ?? 1;
  const pool = foePool(enemy, options.extraPool);
  const party = options.party ? { health: options.party.health, maxHealth: options.party.maxHealth } : { health: partyHealth, maxHealth: partyHealth };
  const fight: Fight = {
    board,
    // Made here, the enemy's board is the size of the party's, rows gained in the run and all.
    foe: options.foe ?? makeFoe(enemy, defs, rules, players, seed, options.extraPool, options.sizes, rowsGainedBy(board, rules, players), options.simple),
    foePercent: options.foePercent ?? 100,
    foePool: pool,
    seed,
    enemyId: enemy.id,
    party,
    enemy: { health: enemyHealth, maxHealth: enemyHealth },
    start: { party: party.health, enemy: enemyHealth },
    result: 'ongoing',
  };
  if (options.sizes) fight.foeSizes = options.sizes;
  if (options.simple) fight.foeSimple = options.simple;
  if (options.fatigue && options.fatigue.from > 0) fight.fatigue = { ...options.fatigue };
  // Threats (proposed, 2026-12-12): how many the enemy keeps, by its tier; none in a run's first fights.
  const threats = options.simple ? 0 : options.threats ?? rules.foe.threats?.[enemy.tier ?? 'normal'] ?? 0;
  if (threats > 0) fight.foeThreats = threats;
  if (options.threatPercent !== undefined) fight.threatPercent = options.threatPercent;
  return fight;
}

/** A fight as it stood before it was played: its start's health, nothing played. For the screens, which show it from there. */
export function fightAtStart(fight: Fight): Fight {
  const { beats: _beats, sparks: _sparks, tired: _tired, ...rest } = fight;
  return { ...rest, party: { ...fight.party, health: fight.start.party }, enemy: { ...fight.enemy, health: fight.start.enemy }, result: 'ongoing' };
}

/** A change to the board while arranging (before a fight, on the map, in the starting shop): put a piece down, move or turn it, or take it off. Once a fight begins nothing on the board can change (the owner's decision of 2026-12-12). */
export type Adjustment =
  | { kind: 'place'; uid: string; x: number; y: number; rot: Rot }
  | { kind: 'bench'; uid: string };

/** A fight that has been played: as it ended, everything that happened in it in time order, and the record of each side's sparks. */
export interface Played {
  fight: Fight;
  events: FightEvent[];
  /** The record of each spark on each side (`Fired`), one list a spark, in order. */
  record: Record<SideName, Fired[][]>;
}

/** Something a side holds until its spark has started again: `until` is the spark number at which it ends. */
interface Held {
  until: number;
}

const SIDES: SideName[] = ['party', 'foe'];
const otherOf = (side: SideName): SideName => (side === 'party' ? 'foe' : 'party');

/**
 * Play a fight from its start (the owner's decision of 2026-12-12, "Separate spark timers"), from the health each side
 * has in `fight` (a fight as `startFight` made it, or `fightAtStart` of one played). Each side's spark sets off
 * at beat 0 and runs its path as it always has: it spreads from the socket, splits at once, and each piece fires as it is
 * reached. As soon as the last of its branches has finished, that side's spark starts again from its entries, on its
 * own timer, so a side with a shorter path fires more often. The fight ends the moment either side reaches 0 health,
 * or, with `until`, at that beat (the fight is then still 'ongoing': for the tests and for the automated party, which
 * look at a stretch of a fight).
 *
 * Block lasts the whole fight (decided). What a side holds for a while (weaken, expose, jams, cuts, severs, staggers,
 * thorns, wards and echoes) lasts until that side's spark has started again `rules.fight.lasts` times (proposed).
 * Burn is stacks on a side: each time its spark starts again it takes that much, through its block, which then halves
 * (decided). Charge, the record of the spark, Ignite, Prime, Barb, guards and each socket's one
 * firing are for one spark. Countdowns count their side's sparks. Fatigue comes by time.
 *
 * At one moment, sparks start again first (the party's, then the enemy's), then pieces fire (the party's first, and
 * on one board in the order of its path), then fatigue lands (the enemy's first).
 */
export function playFight(fight: Fight, defs: Defs, rules: Rules, until = Infinity): Played {
  // It plays from the health the fight is given, which is where it begins (`start` is set from it).
  const { beats: _beats, sparks: _sparks, tired: _tired, ...start } = { ...fight, start: { party: fight.party.health, enemy: fight.enemy.health } };
  const fusesOf: Record<SideName, Record<string, number>> = { party: {}, foe: {} };
  const walks: Record<SideName, Walk> = {
    party: walkOf(start.board, defs, 100, 1, 100),
    foe: walkOf(start.foe, defs, start.foePercent, 1, start.threatPercent ?? start.foePercent),
  };
  const boards: Record<SideName, Board> = { party: start.board, foe: start.foe };
  /** When each stop on each side's path is reached, from the start of its spark, and how long each piece takes. */
  const times: Record<SideName, number[]> = { party: reachedAt(walks.party), foe: reachedAt(walks.foe) };
  const spans: Record<SideName, number[]> = { party: spansOf(walks.party), foe: spansOf(walks.foe) };
  /** Each side's stops in the order they fire: by time, then by the order of the path. */
  const order: Record<SideName, number[]> = {
    party: times.party.map((_, i) => i).sort((a, b) => times.party[a] - times.party[b] || a - b),
    foe: times.foe.map((_, i) => i).sort((a, b) => times.foe[a] - times.foe[b] || a - b),
  };
  const length: Record<SideName, number> = {
    party: Math.max(rules.fight.leastBeats, ...times.party.map((t, i) => t + spans.party[i])),
    foe: Math.max(rules.fight.leastBeats, ...times.foe.map((t, i) => t + spans.foe[i])),
  };
  const lasts = rules.fight.lasts;
  /** Which spark each side is in, from 1, when it began, and the next of its stops to fire. */
  const spark: Record<SideName, number> = { party: 1, foe: 1 };
  const began: Record<SideName, number> = { party: 0, foe: 0 };
  const next: Record<SideName, number> = { party: 0, foe: 0 };
  const health: Record<SideName, number> = { party: start.party.health, foe: start.enemy.health };
  const most: Record<SideName, number> = { party: start.party.maxHealth, foe: start.enemy.maxHealth };
  /** Block lasts until the fight ends. */
  const block: Record<SideName, number> = { party: 0, foe: 0 };
  /** Burn stacks on each side: it takes that much each time its spark starts again, and they halve. */
  const burn: Record<SideName, number> = { party: 0, foe: 0 };
  /** What each side holds for a while, by the spark number at which it ends. All on the side named. */
  const weak: Record<SideName, (Held & { amount: number })[]> = { party: [], foe: [] };
  const exposed: Record<SideName, (Held & { amount: number })[]> = { party: [], foe: [] };
  const thorns: Record<SideName, (Held & { amount: number })[]> = { party: [], foe: [] };
  /** Wards, echoes and staggers are counts: each is used up one at a time, the one that ends soonest first. */
  const ward: Record<SideName, (Held & { left: number })[]> = { party: [], foe: [] };
  const echo: Record<SideName, (Held & { left: number })[]> = { party: [], foe: [] };
  const staggered: Record<SideName, (Held & { left: number })[]> = { party: [], foe: [] };
  /** Jams and cuts on each side's own board, and severs waiting there. */
  const lines: Record<SideName, (Held & { kind: 'jam' | 'cut'; line: 'columns' | 'rows'; at: number[] })[]> = { party: [], foe: [] };
  const severs: Record<SideName, (Held & { line: 'columns' | 'rows'; at: number[] })[]> = { party: [], foe: [] };
  /** This side's pieces with a block or ward effect that have fired so far in its spark: what stops a smash aimed at their lines. */
  const guards: Record<SideName, { uid: string; cells: { x: number; y: number }[] }[]> = { party: [], foe: [] };
  /** The pieces that fired in each side's spark: a countdown that is due and does not fire stays due. */
  const blew: Record<SideName, Set<string>> = { party: new Set(), foe: new Set() };
  const record: Record<SideName, Fired[][]> = { party: [], foe: [] };

  const sum = (list: { amount: number }[]) => list.reduce((n, x) => n + x.amount, 0);
  const weakOf = (side: SideName) => Math.min(rules.weakenCap, sum(weak[side]));
  const exposedOf = (side: SideName) => Math.min(rules.exposeCap, sum(exposed[side]));
  /** Use one of a count (a ward, an echo, a stagger), the one that ends soonest. */
  const useOne = (list: (Held & { left: number })[]): boolean => {
    const at = list.reduce((best, x, i) => (x.left > 0 && (best < 0 || x.until < list[best].until) ? i : best), -1);
    if (at < 0) return false;
    list[at].left -= 1;
    if (list[at].left <= 0) list.splice(at, 1);
    return true;
  };
  const marksOf = (side: SideName): Marks => {
    const out: Marks = { jamColumns: [], jamRows: [], cutColumns: [], cutRows: [] };
    for (const m of lines[side]) {
      const key = m.kind === 'jam' ? (m.line === 'columns' ? 'jamColumns' : 'jamRows') : m.line === 'columns' ? 'cutColumns' : 'cutRows';
      out[key].push(...m.at);
    }
    return { jamColumns: unique(out.jamColumns), jamRows: unique(out.jamRows), cutColumns: unique(out.cutColumns), cutRows: unique(out.cutRows) };
  };
  /** The marks on each board as they stand, made again only when they change. */
  const marks: Record<SideName, Marks> = { party: NO_MARKS, foe: NO_MARKS };
  const remark = (side: SideName) => {
    marks[side] = lines[side].length === 0 ? NO_MARKS : marksOf(side);
  };
  /** What lands on `side` now lasts until its spark has started again `lasts.landed` times; what it gives itself, `lasts.own`. */
  const landedUntil = (side: SideName) => spark[side] + lasts.landed;
  const ownUntil = (side: SideName) => spark[side] + lasts.own;
  /** Does a piece stand in any of these columns or rows? */
  const inLines = (cells: { x: number; y: number }[], line: 'columns' | 'rows', at: number[]) => cells.some((c) => at.includes(line === 'columns' ? c.x : c.y));
  /** The lines an aimed effect names that the other board has. */
  const onto = (r: EffectResult, side: SideName) => (r.at ?? []).filter((n) => n < (r.line === 'columns' ? boards[side].width : boards[side].height));
  /** Is this side at or below half health? */
  const half = (side: SideName) => health[side] * 2 <= most[side];
  const events: FightEvent[] = [];
  const over = () => health.foe <= 0 || health.party <= 0;
  let now = 0;

  /** Take health off a side, through its block unless the damage ignores block. Returns what got through. */
  const hurt = (side: SideName, amount: number, pierce = false): number => {
    const blocked = pierce ? 0 : Math.min(block[side], amount);
    block[side] -= blocked;
    const through = Math.min(health[side], amount - blocked);
    health[side] -= through;
    return through;
  };
  const snapshot = () => ({
    enemyHealth: health.foe,
    enemyBlock: block.foe,
    partyHealth: health.party,
    partyBlock: block.party,
    partyMarks: marks.party,
    foeMarks: marks.foe,
  });

  /** A side's spark starts again: what it held for a while may end, its burn ticks and halves, its countdowns move on. */
  const restart = (side: SideName): void => {
    record[side].push(walks[side].record);
    const n = spark[side] + 1;
    spark[side] = n;
    began[side] = now;
    next[side] = 0;
    const live = <T extends Held>(list: T[]) => list.filter((x) => x.until > n);
    weak[side] = live(weak[side]);
    exposed[side] = live(exposed[side]);
    thorns[side] = live(thorns[side]);
    ward[side] = live(ward[side]);
    echo[side] = live(echo[side]);
    staggered[side] = live(staggered[side]);
    const before = lines[side].length;
    lines[side] = live(lines[side]);
    if (lines[side].length !== before) remark(side);
    severs[side] = live(severs[side]);
    guards[side] = [];
    // Each countdown piece has a spark less to wait; one that fired starts again from its full count; one that was due
    // and did not fire (jammed, staggered or not reached) stays due.
    for (const p of walks[side].pieces.values()) {
      if (!p.def.fuse || p.def.fuse <= 0) continue;
      const left = fuseLeft(fusesOf[side], p.uid, p.def);
      fusesOf[side][p.uid] = left > 0 ? left - 1 : blew[side].has(p.uid) ? p.def.fuse : 0;
    }
    blew[side] = new Set();
    freshSpark(walks[side], n, fusesOf[side]);
    // Burn: block stops it, and is used up by it, as by any hit (the owner's answer of 2026-12-13); it is not a hit, so
    // wards, weaken, expose and thorns do not touch it. Then the stacks halve.
    const burnt = burn[side];
    const burnTaken = burnt > 0 ? hurt(side, burnt) : 0;
    burn[side] = Math.floor(burn[side] / 2);
    events.push({ type: 'spark', side, spark: n, time: now, burn: burnt, burnTaken, ...snapshot() });
  };

  const act = (side: SideName, index: number): void => {
    const other = otherOf(side);
    const stopped = useOne(staggered[side]);
    const fired = fire(walks[side], index, marks[side], rules, stopped);
    /** This firing's entry in the side's record, when it fired. */
    const entry = fired.fired ? walks[side].record[walks[side].record.length - 1] : undefined;
    if (entry) entry.time = now;
    if (fired.fired) blew[side].add(fired.uid);
    let dealt = 0;
    let thornsTaken = 0;
    let warded = 0;
    const twice = fired.fired && useOne(echo[side]);
    if (entry && twice) entry.twice = true;
    /** One hit on the other side, with everything that follows from landing it. A warded hit does not land. */
    const hit = (value: number, r: EffectResult): void => {
      if (useOne(ward[other])) {
        warded += 1;
        return;
      }
      const amount = Math.floor((value * (100 - weakOf(side)) * (100 + exposedOf(other))) / 10000);
      const through = hurt(other, amount, r.pierce);
      dealt += amount;
      // A hit that lands counts for the side's record (a payoff that counts hits reads it).
      walks[side].hits += 1;
      if (entry) entry.hits += 1;
      if (r.leech) health[side] = Math.min(most[side], health[side] + through);
      const spikes = sum(thorns[other]);
      if (spikes > 0) {
        hurt(side, spikes);
        thornsTaken += spikes;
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
      } else if (r.kind === 'ward') ward[side].push({ left: r.value, until: ownUntil(side) });
      else if (r.kind === 'expose') exposed[other].push({ amount: r.value, until: landedUntil(other) });
      else if (r.kind === 'burn') burn[other] += r.value;
      else if (r.kind === 'echo') echo[side].push({ left: 1, until: ownUntil(side) });
      else if (r.kind === 'bash') {
        // What is reported is the damage it came to, not the percent.
        const value = Math.floor((block[side] * r.value) / 100);
        if (value > 0 && health[other] > 0) hit(value, r);
        return { ...r, value };
      } else if (r.kind === 'smash') {
        // Stopped entirely by a guard of the other side's in its lines that has fired in its spark; otherwise one hit, which block softens.
        const guard = guards[other].find((g) => inLines(g.cells, r.line!, onto(r, other)));
        if (guard) return { ...r, guard: guard.uid };
        if (health[other] > 0) hit(r.value, r);
      } else if (r.kind === 'sever') severs[other].push({ line: r.line!, at: onto(r, other), until: landedUntil(other) });
      else if (r.kind === 'strip') block[other] = Math.max(0, block[other] - r.value);
      else if (r.kind === 'stagger') staggered[other].push({ left: 1, until: landedUntil(other) });
      else if (r.kind === 'clear') {
        lines[side] = [];
        remark(side);
      } else if (r.kind === 'backlash') hurt(side, r.value);
      else if (r.kind === 'heal') health[side] = Math.min(most[side], health[side] + r.value);
      else if (r.kind === 'weaken') weak[other].push({ amount: r.value, until: landedUntil(other) });
      else if (r.kind === 'thorns') thorns[side].push({ amount: r.value, until: ownUntil(side) });
      else if (r.kind === 'jam' || r.kind === 'cut') {
        const at = onto(r, other);
        if (at.length > 0) {
          lines[other].push({ kind: r.kind, line: r.line!, at, until: landedUntil(other) });
          remark(other);
        }
      }
      return r;
    };
    const results = fired.results.map(land);
    // An echoed piece does it all again. What is reported is the first time through.
    if (twice) for (const r of fired.results) if (!over()) land(r);
    const step: ChainStep = { ...fired, results };
    if (twice) step.twice = true;
    const here = walks[side].pieces.get(fired.uid)!;
    // A block or ward piece that has fired guards its lines against a smash for the rest of its side's spark.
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
    events.push({ type: 'piece', side, spark: spark[side], step, time: now, takes: spans[side][index], dealt, thornsTaken, warded, ...snapshot() });
  };

  const fatigue = start.fatigue;
  let tick = 0;
  const tickAt = () => (fatigue && fatigue.from > 0 ? fatigue.from + tick * Math.max(1, fatigue.every) : Infinity);
  // Each side's first spark starts at beat 0.
  for (const side of SIDES) events.push({ type: 'spark', side, spark: 1, time: 0, burn: 0, burnTaken: 0, ...snapshot() });
  let result: Fight['result'] = 'ongoing';
  for (;;) {
    // The next thing to happen: a side's next piece, or its spark starting again once its last has finished, or fatigue.
    type Next = { time: number; rank: number; side: SideName; kind: 'restart' | 'piece' | 'fatigue' };
    const candidates: Next[] = SIDES.map((side, s) =>
      next[side] < order[side].length
        ? { time: began[side] + times[side][order[side][next[side]]], rank: 2 + s, side, kind: 'piece' }
        : { time: began[side] + length[side], rank: s, side, kind: 'restart' },
    );
    candidates.push({ time: tickAt(), rank: 4, side: 'foe', kind: 'fatigue' });
    const pick = candidates.reduce((a, b) => (b.time < a.time || (b.time === a.time && b.rank < a.rank) ? b : a));
    if (pick.time >= until) {
      now = until;
      break;
    }
    if (pick.time > rules.fight.mostBeats) {
      // A fight with nothing to end it (no fatigue) that has stalled: the party has not won it.
      now = rules.fight.mostBeats;
      result = 'lost';
      break;
    }
    now = pick.time;
    if (pick.kind === 'restart') restart(pick.side);
    else if (pick.kind === 'piece') {
      act(pick.side, order[pick.side][next[pick.side]]);
      next[pick.side] += 1;
    } else {
      // Fatigue (the owner's rule): not a hit. Block, wards, weaken, expose and thorns do not touch it, and an enemy's
      // strength does not scale it. The enemy takes its share first and the fight ends the moment a side reaches 0, so if
      // both would fall, the party wins.
      const share = fatigueShare(fatigue, tick);
      tick += 1;
      for (const side of ['foe', 'party'] as SideName[]) {
        if (over()) break;
        const amount = fatigueAmount(share, most[side]);
        health[side] = Math.max(0, health[side] - amount);
        events.push({ type: 'fatigue', side, amount, time: now, enemyHealth: health.foe, partyHealth: health.party });
      }
    }
    if (over()) {
      result = health.foe <= 0 ? 'won' : 'lost';
      break;
    }
  }
  if (result !== 'ongoing') events.push({ type: 'result', result });
  for (const side of SIDES) record[side].push(walks[side].record);
  return {
    fight: {
      ...start,
      party: { health: health.party, maxHealth: start.party.maxHealth },
      enemy: { health: health.foe, maxHealth: start.enemy.maxHealth },
      result,
      beats: now,
      sparks: { party: spark.party, foe: spark.foe },
      ...(tick > 0 ? { tired: tick } : {}),
    },
    events,
    record,
  };
}

/**
 * The enemy's threats on its board: every aimed effect (a smash, a sever, a jam or a cut) of every piece on it, with
 * the columns or rows of the party's board it aims at (those the party's board has), and for a countdown piece the
 * sparks it waits before it first fires. Nothing on the enemy's board changes in a fight, so they stand for the whole
 * fight. The screens mark the lines on the party's board; they work nothing out.
 */
export function threatsOf(fight: Fight, defs: Defs): Threat[] {
  const out: Threat[] = [];
  for (const p of onBoard(fight.foe, defs)) {
    if (!isThreat(p.def)) continue;
    for (const e of p.def.effects) {
      if (e.kind !== 'smash' && e.kind !== 'sever' && e.kind !== 'jam' && e.kind !== 'cut') continue;
      const at = linesOf(p.cells, e.line).filter((n) => n < (e.line === 'columns' ? fight.board.width : fight.board.height));
      const threat: Threat = { uid: p.uid, kind: e.kind, line: e.line, at };
      if (p.def.fuse) threat.fuse = p.def.fuse;
      out.push(threat);
    }
  }
  return out;
}
