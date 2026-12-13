// How strong a piece is and what kind of piece it is, worked out from its
// effects alone. No content is read here, so the run's rules can use it too.

import { spreadOf } from './spread';
import type { Effect, PieceDef, SimpleRule } from './types';

/**
 * Big pieces hit harder (the owner's answer of 2026-12-13: "price speed in: a 3–4 cell piece gets bigger numbers to
 * make up for slowing the spark, so big and small pieces stay worth taking"). Every beat a piece holds the spark up
 * beyond the first counts this percent against what its effects are worth (proposed, from the measured cost of a beat
 * on a side's spark), so a slower piece needs numbers this much bigger for the same strength.
 */
export const SPEED_PERCENT = 25;

/**
 * The beats a piece can hold the spark up on its branch: the longest way through its cells, side to side, counting
 * both ends (its diameter). A connector's place is rolled for each copy, so this goes by the shape alone: 1 for one
 * cell, 2 for two, 3 for a bar or an L of three, a square or a T of four, 4 for a bar, an L or a zigzag of four.
 */
export function beatsOf(p: Pick<PieceDef, 'cells'>): number {
  const cells = p.cells.map(([x, y]) => ({ x, y }));
  return Math.max(1, ...cells.map((c) => spreadOf(cells, c)));
}

/** What a piece's numbers are multiplied by to make up for its beats, in percent: 100 for one cell. */
export function speedPercent(p: Pick<PieceDef, 'cells'>): number {
  return 100 + SPEED_PERCENT * (beatsOf(p) - 1);
}

/**
 * A rough measure of how hard a piece hits, for checking that strength follows
 * the connectors: damage counts every hit, block and heal count as written, and
 * a point of extra Charge counts as 20. Effects that are not amounts (a percent,
 * a count of hits stopped, a stagger) are weighed in the same units as a hit,
 * so their weights were multiplied by 5 with every amount (2026-12-12). Since
 * 2026-12-13 what its amounts are worth is priced for speed (`speedPercent`, `SPED`).
 */
export function pieceStrength(p: PieceDef): number {
  const amounts = p.effects.filter((e) => SPED.includes(e.kind)).reduce((n, e) => n + effectStrength(e), 0);
  const rest = p.effects.filter((e) => !SPED.includes(e.kind)).reduce((n, e) => n + effectStrength(e), 0);
  return Math.floor((amounts * 100) / speedPercent(p)) + rest + (p.anchor ? 10 : 0);
}

/**
 * The effects whose numbers a slower piece makes up for with bigger ones (2026-12-13): amounts. Counts, percents and
 * what has no number (a ward, weaken, expose, bash, barb, extra Charge, a stagger, a jam) are worth what they were,
 * and so is a smash, an enemy's threat, whose size is tuned on its own.
 */
export const SPED: Effect['kind'][] = ['damage', 'block', 'heal', 'thorns', 'strip', 'backlash', 'burn', 'steal', 'ignite'];

/** What one effect adds to a piece's strength. */
export function effectStrength(e: Effect): number {
  // A piece that grows is counted as three sparks in, and one that likes a crowd as having two neighbours.
  // A payoff that counts what fired before it (proposed, 2026-12-12) is priced by what it does alone, which is little:
  // its count is taken as one.
  const extra = (x: { grow?: number; near?: number; per?: { amount: number } }) => (x.grow ?? 0) * 3 + (x.near ?? 0) * 2 + (x.per?.amount ?? 0);
  switch (e.kind) {
    case 'damage': {
      const base = e.amount * (e.hits ?? 1);
      // Ignoring block is worth a third more, and healing by the damage done half as much again.
      // So is doubling when one side or the other is at half health, or when alone in its columns: it holds about half the time.
      return Math.floor((base * (e.pierce ? 4 : 3) * (e.leech ? 3 : 2) * (e.wounded || e.finish || e.alone ? 3 : 2)) / 12) + extra(e);
    }
    // Set-ups do nothing alone; they are priced at about what they add to one piece after them (proposed, 2026-12-12).
    case 'ignite':
      return e.amount * 2;
    case 'prime':
      return 40;
    case 'barb':
      return Math.floor(e.amount / 10) * 5;
    // Block lasts the whole fight (the owner's decision, 2026-12-12), so a point of it is worth more than it was when it
    // ended with the round: counted as 5/3 (proposed; every block amount was multiplied by 0.6 with it, so a piece's
    // strength stayed where it was).
    case 'block':
      return Math.floor((e.amount * (e.wounded ? 3 : 2) * 5) / 6) + extra(e);
    case 'charge':
      return e.amount * 20;
    // Weaken is a percent: three points of it count as five.
    case 'weaken':
      return Math.floor(e.amount / 3) * 5;
    case 'thorns':
      return e.amount * 4;
    // Burn is stacks that tick as the other side's spark starts again and then halve (2026-12-12): about twice its
    // stacks in all, so counted as two.
    case 'burn':
      return e.amount * 2;
    // A ward stops one hit, whatever its size.
    case 'ward':
      return e.amount * 25;
    // Expose is a percent, like weaken.
    case 'expose':
      return Math.floor(e.amount / 3) * 5;
    // Stolen block is only there to take when the other side has raised some.
    case 'steal':
      return Math.floor((e.amount * 2) / 3);
    // What an echo is worth depends on the piece after it.
    case 'echo':
      return 50;
    case 'jam':
    case 'cut':
      return 30;
    // A smash is one hit that a guard stops entirely and block softens, and Charge does not raise it: counted at its amount (proposed).
    case 'smash':
      return e.amount;
    // A sever stops a branch of the opponent's: weighed as a jam.
    case 'sever':
      return 30;
    case 'strip':
      return Math.floor(e.amount / 2);
    case 'stagger':
      return 40;
    case 'clear':
      return 20;
    // What a piece costs its own side counts against it.
    case 'backlash':
      return -Math.floor(e.amount / 2);
    // A percent of the side's block. Block lasts the whole fight (2026-12-12), so a bash reads all that has piled up:
    // a point of percent counts as 8/5 (proposed; it was 1/2, and the bash pieces' percents were cut to match).
    case 'bash':
      return Math.floor((e.amount * 8) / 5);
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

/** Does this piece restore health, by healing or by damage that heals? No piece a player can be given may. */
export function heals(p: PieceDef): boolean {
  return p.effects.some((e) => e.kind === 'heal' || (e.kind === 'damage' && e.leech === true));
}

/** Every kind of effect. The compiler checks that none is missing. */
const KIND_LIST: Record<Effect['kind'], true> = {
  damage: true, block: true, heal: true, weaken: true, charge: true, thorns: true, strip: true, stagger: true, clear: true,
  backlash: true, bash: true, ward: true, expose: true, burn: true, steal: true, echo: true, jam: true, cut: true,
  smash: true, sever: true, ignite: true, prime: true, barb: true,
};

/** The kinds of effect that set up the pieces after them on their branch (proposed, 2026-12-12). */
export const SETUPS: Effect['kind'][] = ['ignite', 'prime', 'barb'];

/**
 * Does this piece read the spark's path: a set-up (Ignite, Prime, Barb) or a payoff (`per`, `alone`)? The owner's
 * strength rules of 2026-12-06 hold for plain pieces only (2026-12-12), so the strength tests leave these out.
 */
export function readsPath(p: PieceDef): boolean {
  return p.effects.some((e) => SETUPS.includes(e.kind) || ((e.kind === 'damage' || e.kind === 'block') && (e.per !== undefined || (e.kind === 'damage' && e.alone === true))));
}
export const EFFECT_KINDS = Object.keys(KIND_LIST) as Effect['kind'][];

/** The parts of an effect that are not a flag: what it is, how much, how many hits and which way it runs. */
const PLAIN = new Set(['kind', 'amount', 'hits', 'line']);

/** Does this effect carry a flag that changes how it works, such as pierce, leech, grow, near, wounded or finish? */
export function flagged(e: Effect): boolean {
  return Object.entries(e).some(([key, value]) => !PLAIN.has(key) && Boolean(value));
}

/**
 * Is this piece simple by the rule: every effect of a kind the rule allows and,
 * unless it allows flags, none flagged and the piece not anchored?
 */
export function isSimple(p: PieceDef, rule: SimpleRule): boolean {
  if (p.effects.length === 0) return false;
  if (!rule.flagged && p.anchor) return false;
  return p.effects.every((e) => rule.kinds.includes(e.kind) && (rule.flagged || !flagged(e)));
}

/** The effects that are aimed: they land in the columns or rows where their piece stands. */
export const AIMED: Effect['kind'][] = ['smash', 'sever', 'jam', 'cut'];

/** Is this piece a threat: does it have an aimed effect? On an enemy's board its lines are marked on the party's board. */
export function isThreat(p: PieceDef): boolean {
  return p.effects.some((e) => AIMED.includes(e.kind));
}
