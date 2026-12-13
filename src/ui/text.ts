// Plain-language descriptions of what pieces do.

import { raisedByCharge } from '../rules';
import type { Effect, EffectResult, FightEvent, PerCount, PieceDef, Run } from '../rules';
import { rules } from '../rules/content';

/**
 * How long what a side holds lasts, in words (2026-12-12: fights have no rounds; what lands on a side lasts until its
 * spark has started again `rules.fight.lasts.landed` times, what a side gives itself `lasts.own` times; both 2 since
 * the owner's answer of 2026-12-13, "Two sparks": the rest of this spark and the whole of the next). `whose` is the side
 * that holds it: "its" for the opponent, "your" for you. "through its next spark", "through its next 2 sparks".
 */
export function untilText(whose: 'its' | 'your', times: number = whose === 'its' ? rules.fight.lasts.landed : rules.fight.lasts.own): string {
  return times <= 1 ? `until ${whose} spark starts again` : times === 2 ? `through ${whose} next spark` : `through ${whose} next ${times - 1} sparks`;
}

/**
 * A keyword is one word on a piece that stands for a rule. A piece's facts show
 * only the word, as a chip beside its connectors; resting the pointer on the
 * chip, or tapping it, says what it means (the owner's request).
 */
export interface Keyword {
  name: string;
  about: string;
}

export const KEYWORDS = {
  anchored: { name: 'Anchored', about: 'Cannot be jammed or staggered.' },
  piercing: { name: 'Piercing', about: 'Its damage ignores block.' },
  fixed: { name: 'Fixed', about: 'It has been through a fight on the board, and stays where it is.' },
  // A rule of the fight, not of a piece: shown from the moment fatigue starts (2026-12-12: by time, not by round).
  fatigue: { name: 'Fatigue', about: 'Both sides lose health every few seconds, more each time.' },
  // A piece that fires only every few sparks (2026-12-12): the dots on it are the sparks it waits.
  countdown: { name: 'Countdown', about: 'Fires only when its dots run out, then starts again.' },
  // Burn as stacks (the owner's rule of 2026-12-12, in the owner's example's words).
  burn: { name: 'Burn', about: "Each time the opponent's spark starts again, it takes damage equal to its Burn, which then halves. Block stops it." },
  // Path-reading pieces (2026-12-12, proposed): set-ups for the pieces after them, and a payoff that stands alone.
  ignite: { name: 'Ignite', about: 'Your attacks after it on its branch also add this much burn.' },
  prime: { name: 'Prime', about: 'Your next attack after it on its branch deals ×2.' },
  barb: { name: 'Barb', about: 'Your block pieces after it on its branch also deal this share of their block as damage.' },
  alone: { name: 'Alone', about: '×2 while no other piece stands in its columns.' },
} satisfies Record<string, Keyword>;

/** What a rainbow tab or socket means, shown when its chip is hovered or tapped (2026-12-13; the words are proposed). */
export const RAINBOW_ABOUT = 'Links with any colour.';

/** The keywords a piece has by what it is. One it has by where it stands, like Fixed, is added by the screen. */
export function keywordsOf(def: PieceDef): Keyword[] {
  const out: Keyword[] = [];
  if (def.anchor) out.push(KEYWORDS.anchored);
  if (def.effects.some((e) => e.kind === 'damage' && e.pierce)) out.push(KEYWORDS.piercing);
  if ((def.fuse ?? 0) > 0) out.push(KEYWORDS.countdown);
  if (def.effects.some((e) => e.kind === 'burn')) out.push(KEYWORDS.burn);
  if (def.effects.some((e) => e.kind === 'ignite')) out.push(KEYWORDS.ignite);
  if (def.effects.some((e) => e.kind === 'prime')) out.push(KEYWORDS.prime);
  if (def.effects.some((e) => e.kind === 'barb')) out.push(KEYWORDS.barb);
  if (def.effects.some((e) => e.kind === 'damage' && e.alone)) out.push(KEYWORDS.alone);
  return out;
}

/** What a payoff counts, after "+N per" (proposed, 2026-12-12). "In this spark" and "before it" say when. */
export const PER_WORDS: Record<PerCount, string> = {
  burn: 'piece that burned before it in this spark',
  block: 'block piece before it in this spark',
  attack: 'attack before it in this spark',
  steal: 'piece that stole before it in this spark',
  backlash: 'piece that hurt you before it in this spark',
  hit: 'hit you have landed in this spark',
  twice: 'piece that has fired twice in this spark',
  wall: 'block piece touching it',
};

// Doubling, said the same way in a piece's description and in its Charge line (the owner approved "×2 while ... at half health or less").
const FINISH = ', ×2 while the opponent is at half health or less';
const WOUNDED = ', ×2 while you are at half health or less';

/** "the next hit", "the next 2 hits": what a ward stops. */
const hitsWord = (n: number): string => (n === 1 ? 'the next hit' : `the next ${n} hits`);

export function effectText(e: Effect): string {
  // What a piece gains from a long fight or a crowded board, said after its amount as "+N" (the owner's wording).
  const more = (x: { grow?: number; near?: number; per?: { count: PerCount; amount: number } }) =>
    `${x.grow ? `, +${x.grow} per spark` : ''}${x.near ? `, +${x.near} per piece touching it` : ''}${x.per ? `, +${x.per.amount} per ${PER_WORDS[x.per.count]}` : ''}`;
  switch (e.kind) {
    case 'damage': {
      // Damage that ignores block is not said here: the piece has the Piercing chip.
      const times = (e.hits ?? 1) > 1 ? ` ×${e.hits}` : '';
      const heal = e.leech ? '. Heal by what gets through' : '';
      const doubled = `${e.finish ? FINISH : ''}${e.wounded ? WOUNDED : ''}`;
      return `Deal ${e.amount} damage${times}${more(e)}${doubled}${heal}`;
    }
    case 'block':
      return `Gain ${e.amount} block${more(e)}${e.wounded ? WOUNDED : ''}`;
    case 'ward':
      return `Ignore ${hitsWord(e.amount)}, ${untilText('your')}`;
    case 'expose':
      return `The opponent takes +${e.amount}% damage ${untilText('its')}`;
    case 'burn':
      // Burn is stacks (2026-12-12): the Burn chip says what they do.
      return `Burn ${e.amount}`;
    case 'steal':
      // The owner's wording. It takes no more than the other side has; the fight's log says what it got.
      return `Steal ${e.amount} block`;
    case 'echo':
      return 'Your next piece fires twice';
    case 'heal':
      return `Heal ${e.amount}`;
    case 'weaken':
      return `The opponent deals ${e.amount}% less damage ${untilText('its')}`;
    case 'charge':
      return `+${e.amount} Charge for the pieces after it`;
    case 'thorns':
      // The owner chose "each time it hits you".
      return `The opponent takes ${e.amount} damage each time it hits you, ${untilText('your')}`;
    case 'strip':
      return `The opponent loses ${e.amount} block`;
    case 'stagger':
      return "The opponent's next piece does not fire";
    case 'clear':
      return "Clear the opponent's jams and cuts from your board";
    case 'backlash':
      return `You take ${e.amount} damage`;
    case 'bash':
      return e.amount === 100 ? 'Deal damage equal to your block' : `Deal damage equal to ${e.amount}% of your block`;
    case 'jam':
      return `The opponent's pieces in the same ${e.line} do not fire, ${untilText('its')}`;
    case 'cut':
      return `The opponent's pieces in the same ${e.line} lose their Charge, ${untilText('its')}`;
    // Block softens it as any hit (2026-12-12); a guard in its lines stops it.
    case 'smash':
      return `Deal ${e.amount} damage, unless the opponent has fired a block piece in the same ${e.line}`;
    // A sever drains the rest of a branch, where a cut drains the pieces in its lines (2026-12-12).
    case 'sever':
      return `The opponent's pieces after its first piece in the same ${e.line} lose their Charge, ${untilText('its')}`;
    // Set-ups are keywords (chips): the line names it and its amount, the chip says what it does.
    case 'ignite':
      return `Ignite ${e.amount}`;
    case 'prime':
      return 'Prime';
    case 'barb':
      return `Barb ${e.amount}%`;
  }
}

/** When a countdown piece fires, from the sparks of its side it waits each time: "Fires in every second spark.", "Fires in every third spark." */
export function countdownText(wait: number): string {
  const nth = (n: number) => (n === 2 ? 'second' : n === 3 ? 'third' : `${n}th`);
  return wait <= 0 ? 'Fires in every spark.' : `Fires in every ${nth(wait + 1)} spark.`;
}

/** "4", "4 and 5", "4, 5 and 6" */
export function list(items: (string | number)[]): string {
  const parts = items.map(String);
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/**
 * What one effect comes to, in a few words. With `fired` false it is the Charge line on a piece's facts, in the
 * same voice as the description above it ("you", "the opponent"). With `fired` true it is the fight's log, which
 * is third person ("its side") and has no chips, so it says when damage ignores block. Lines on a board are
 * counted from 1, as the board numbers them.
 */
export function resultText(r: EffectResult, fired = false): string {
  // Once a piece has fired, say whether it was doubled. Before that, say when it would be.
  const doubling = (x: EffectResult) =>
    fired ? (x.doubled ? ', ×2' : '') : `${x.finish ? FINISH : ''}${x.wounded ? WOUNDED : ''}`;
  const at = (r.at ?? []).map((n) => n + 1);
  const lines = `${r.line === 'rows' ? 'row' : 'column'}${at.length > 1 ? 's' : ''} ${list(at)}`;
  switch (r.kind) {
    case 'damage':
      return `${r.value} damage${r.hits > 1 ? ` ×${r.hits}` : ''}${fired && r.pierce ? ', ignoring block' : ''}${r.leech ? ', and heals by what gets through' : ''}${doubling(r)}${fired && r.primed ? ', primed' : ''}${fired && r.alone ? ', alone' : ''}`;
    case 'block':
      // A Barb before it turns some of the block into a hit; the log says how much.
      return `+${r.value} block${doubling(r)}${fired && r.barb ? `, and ${Math.floor((r.value * r.barb) / 100)} damage from Barb` : ''}`;
    case 'ward':
      return fired ? (r.value === 1 ? 'wards off the next hit' : `wards off the next ${r.value} hits`) : `ignore ${hitsWord(r.value)}`;
    case 'expose':
      return `the opponent takes +${r.value}% damage`;
    case 'burn':
      return fired ? `${r.ignited ? 'ignited: ' : ''}${r.value} burn on the opponent` : `Burn ${r.value}`;
    case 'steal':
      return fired && r.value === 0 ? 'finds no block to steal' : `steals ${r.value} block`;
    case 'echo':
      return fired ? 'the next piece on its side fires twice' : 'your next piece fires twice';
    case 'heal':
      return `heals ${r.value}`;
    case 'weaken':
      return `the opponent deals ${r.value}% less damage`;
    case 'strip':
      return fired ? `takes ${r.value} block off the opponent` : `the opponent loses ${r.value} block`;
    case 'stagger':
      return "staggers the opponent's next piece";
    case 'clear':
      return fired ? "clears the opponent's effects from its board" : "clears the opponent's effects from your board";
    case 'backlash':
      return fired ? `its own side takes ${r.value} damage` : `you take ${r.value} damage`;
    case 'bash':
      // Before it fires the value is a percent of its block; once it has, it is the damage that came to.
      return fired ? `${r.value} damage from its block` : r.value === 100 ? 'damage equal to your block' : `damage equal to ${r.value}% of your block`;
    case 'charge':
      return `+${r.value} Charge`;
    case 'thorns':
      // The log keeps the word "thorns", which its "takes N damage from thorns" lines use.
      return fired ? `raises thorns of ${r.value}` : `the opponent takes ${r.value} damage each time it hits you`;
    case 'jam':
      return `the opponent's pieces in ${lines} do not fire`;
    case 'cut':
      return `the opponent's pieces in ${lines} lose their Charge`;
    case 'smash':
      return `${r.value} damage`;
    case 'sever':
      return `the opponent's pieces after its first piece in ${lines} lose their Charge`;
    case 'ignite':
      return fired ? `ignites the attacks after it for ${r.value} burn` : `Ignite ${r.value}`;
    case 'prime':
      return fired ? 'primes the next attack after it' : 'Prime';
    case 'barb':
      return fired ? `barbs the block pieces after it, ${r.value}%` : `Barb ${r.value}%`;
  }
}

/**
 * The Charge line on a piece's facts: "Charge 2 (+40%): +18 block." It lists only what Charge raises, so a
 * bash is left out (the owner's rule), and a piece with nothing that Charge raises has no line (null).
 */
export function chargeLine(charge: number, bonus: number, results: EffectResult[]): string | null {
  const raised = results.filter((r) => raisedByCharge(r.kind));
  return raised.length === 0 ? null : `Charge ${charge} (+${bonus}%): ${raised.map((r) => resultText(r)).join(', ')}.`;
}

/**
 * Where a run stands, in the players' words: "Floor 2 of 3", and "Stop 5 of 6",
 * or "Boss" at the top of a floor. The stop is null before the floor's first.
 */
export function whereText(run: Run, floors: number): { floor: string; stop: string | null } {
  const stops = run.map.stops.length - 1;
  const at = run.path.length;
  return { floor: `Floor ${run.floor} of ${floors}`, stop: at === 0 ? null : at > stops ? 'Boss' : `Stop ${at} of ${stops}` };
}

/** Where a run ended or is waiting, in one phrase: "floor 2, stop 5", "floor 3, the boss". */
export function whereShort(run: Run): string {
  const stops = run.map.stops.length - 1;
  const at = run.path.length;
  return `floor ${run.floor}${at === 0 ? '' : at > stops ? ', the boss' : `, stop ${at}`}`;
}

/**
 * One line of a fight, for the ticker and the Combat log, in the log's third person ("its side"). `pieceName`
 * names the piece of an event (the enemy's with the enemy's name before it). A spark that starts again says only
 * what its burn took, and nothing (an empty line) when there was none.
 */
export function fightLine(
  ev: FightEvent,
  pieceName: (ev: Extract<FightEvent, { type: 'piece' }>) => string,
  /** The name of a piece of a side's, for the guard that stopped a smash. */
  nameOn: (side: 'party' | 'foe', uid: string) => string = (_side, uid) => uid,
): string {
  if (ev.type === 'piece') {
    const ours = ev.side === 'party';
    const name = pieceName(ev);
    const stops = ev.step.severed ? ' The pieces after it lose their Charge.' : '';
    if (ev.step.skipped === 'fuse') return `${name} counts down.${stops}`;
    if (!ev.step.fired) return `${name} is ${ev.step.skipped === 'stagger' ? 'staggered' : 'jammed'} and does not fire.${stops}`;
    // A smash that a guard stopped says so, and nothing else about the smash.
    const guarded = ev.step.results.find((r) => r.kind === 'smash' && r.guard);
    const rest = ev.step.results.filter((r) => r !== guarded);
    const stopped = guarded ? ` ${name} is stopped by ${nameOn(ours ? 'foe' : 'party', guarded.guard!)}.` : '';
    if (guarded && rest.length === 0) return `${stopped.trim()}${stops}`;
    // A Charge that raised nothing it did (a bash's) is not named.
    const charge = ev.step.charge > 0 && ev.step.results.some((r) => raisedByCharge(r.kind)) ? ` (Charge ${ev.step.charge})` : '';
    const thorns = ev.thornsTaken > 0 ? ` ${ours ? 'You take' : 'It takes'} ${ev.thornsTaken} damage from thorns.` : '';
    const wards = ev.warded === 1 ? ' A ward stops one hit.' : ev.warded > 1 ? ` Wards stop ${ev.warded} hits.` : '';
    return `${name}${charge}${ev.step.twice ? ', twice' : ''}: ${rest.map((r) => resultText(r, true)).join(', ')}.${stopped}${wards}${thorns}${stops}`;
  }
  if (ev.type === 'spark') {
    if (ev.burn <= 0) return '';
    const who = ev.side === 'party' ? 'You take' : 'It takes';
    // Block stops burn (2026-12-13): say what it stopped.
    if (ev.burnTaken <= 0) return `${ev.side === 'party' ? 'Your' : 'Its'} block stops ${ev.burn} burn.`;
    return ev.burnTaken < ev.burn ? `${who} ${ev.burnTaken} damage from burn; block stops ${ev.burn - ev.burnTaken}.` : `${who} ${ev.burnTaken} damage from burn.`;
  }
  // In the log's third person, as thorns and burn are.
  if (ev.type === 'fatigue') return `${ev.side === 'party' ? 'You take' : 'It takes'} ${ev.amount} damage from fatigue.`;
  if (ev.type === 'result') return ev.result === 'won' ? 'The enemy is defeated.' : 'The party is defeated.';
  return '';
}

/** What a fight came to, said after it: what the party dealt and took in hits and burn (not fatigue). Never said before. */
export function fightSummary(dealt: number, took: number): string {
  return `You dealt ${dealt}, took ${took}.`;
}
