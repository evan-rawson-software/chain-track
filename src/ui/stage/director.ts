// The director: it turns a round that the rules have played into cues, plain
// data with a time in milliseconds, which the player (player.ts) then plays
// against the stage (stage.ts). It holds no DOM and no rules of its own: what
// happens and when comes from the round's events (`time` and `takes`, in
// beats), and where the spark goes comes from the rules' path (`pathOf`). So
// the cues keep the rules' time exactly, and another front end (a Godot port,
// a sound layer) could replay them.
//
// To show something new in a round, add a kind of cue here, make it in
// `direct`, and give it a case in the player's `startCue`. A kind of event the
// director does not know is passed over.
//
// The show (2026-12-12, the owner's "Full show"): the spark grows with its
// Charge; what a piece does flies from it to where it lands (`bolt`) and lands
// a moment later (`FLIGHT`), where the number appears, sized by the share of
// health it took; big hits shake their side (`shake`) and hold the show for a
// moment (`hold`); each piece punches as it fires, a little harder than the
// last (`punch`); what each side has lost this round counts up (`tally`) and is
// summed when the round ends (`summary`). Nothing is shown before the round.
// The arranging trace (`traceOf`) is the same spark run through a board on its
// own, with no amounts and nothing about the enemy.

import { carriedOf, linksOf, onBoard, pathOf, STEP } from '../../rules';
import type { Board, ChainStep, Connector, Defs, EffectResult, Fight, FightEvent, FightResult, Line, Marks, Port, SideName } from '../../rules';
import { DEPTH } from '../draw';

/** How long the spark takes to cross one cell of a piece at normal speed, in milliseconds. */
export const PIECE_BEAT = 480;

/** How long the spark takes to run along a link from one piece into the next, as a share of a beat. */
export const HOP = 0.3;

/** How long the words for fatigue and for the end of the fight stay up, in milliseconds at normal speed. */
export const LINGER = 1100;

/** How much of the spark's way the trail behind it covers, in milliseconds at normal speed. */
export const TRAIL = 140;

/** How long what a piece does takes to fly from it to where it lands, as a share of a beat. It lands this long after the piece fires. */
export const FLIGHT = 0.35;

/** A hit that takes this share of its side's full health or more is drawn as big as a hit gets: its number, its shake. */
export const FULL = 0.3;

/** A hit that takes this share of full health or more shakes the side it lands on. */
export const SHAKES = 0.06;

/** A hit that takes this share of full health or more holds the show for a moment as it lands (a hit-stop). */
export const BIG = 0.12;

/** How long a hit-stop lasts at normal speed, in milliseconds: from the least for a big hit to the most for a hit of `FULL`. */
export const HOLD = { least: 40, most: 80 };

/** At most this many hit-stops in a round, so that a round is never much longer than the rules' time. */
export const HOLDS = 3;

/** The Charge at which a spark is as big and bright as it gets. */
export const BRIGHTEST = 8;

/** How bright and big a spark is for its Charge, from 0 (none) to 1. No number is shown: only the spark. */
export const powerOf = (charge: number): number => Math.max(0, Math.min(1, charge / BRIGHTEST));

/** The arranging trace: milliseconds a beat, and the pause before it starts again from the entries. */
export const TRACE_BEAT = 300;
export const TRACE_REST = 1100;

/** A point on a board, in cells from its top-left corner (a cell's centre is at x + 0.5, y + 0.5), and when the spark is there. */
export interface TrackPoint {
  t: number;
  x: number;
  y: number;
}

export type PieceEvent = Extract<FightEvent, { type: 'piece' }>;

/** One moment of the show. `at` is milliseconds from the start of the round, at the speed the round is played. */
export type Cue =
  /**
   * A spark head runs along `track`: from the piece before, along the link, into this piece's socket, then on the
   * leading edge of the piece's fill. `dim` when the piece does not fire (jammed or staggered): it is crossed all the same.
   * `glow` is the connector it came in by (null at an entry with no socket known).
   */
  | {
      kind: 'spark';
      at: number;
      end: number;
      side: SideName;
      id: number;
      uid: string;
      track: TrackPoint[];
      dim: boolean;
      glow: Connector | null;
      /** How big and bright it is for the Charge it brings into the piece, 0 to 1 (`powerOf`). */
      power: number;
    }
  /** A short fading trail behind spark `spark`, `length` milliseconds of its way long. Left out under reduced motion. */
  | { kind: 'trail'; at: number; end: number; side: SideName; spark: number; length: number }
  /** A piece fires: its fill runs from left to right until `end`, the time the spark takes to cross it. */
  | { kind: 'light'; at: number; end: number; side: SideName; uid: string }
  /** A piece punches as it fires (squash and stretch), each a little harder than the last on its board: `power`, 0 to 1. Left out under reduced motion. */
  | { kind: 'punch'; at: number; side: SideName; uid: string; power: number }
  /**
   * What a piece does flies from it (`from`, in cells of its own board) to where it lands: the other side's health bar, its
   * own side's block counter or bar, or the lines it aims at on the other board (`lanes`, with `to` their middle in cells).
   * It lands at `end`, when its number, counter or marks show. `size` is its share of the target's full health, 0 to 1.
   * Left out under reduced motion, where everything lands as the piece fires.
   */
  | {
      kind: 'bolt';
      at: number;
      end: number;
      side: SideName;
      uid: string;
      from: { x: number; y: number };
      target: SideName;
      onto: 'bar' | 'block' | 'lanes';
      to?: { x: number; y: number };
      tone: Tone;
      size: number;
    }
  /** The spark loses its Charge going into a cut piece (`cut`), or loses it at the end of a severed one (`sever`, the pieces after it fire with none): a puff where it happens. */
  | { kind: 'puff'; at: number; side: SideName; x: number; y: number; why: 'cut' | 'sever' }
  /** A jam or a cut lands: a beam sweeps the lines it lands on, on the board it lands on (`side`), as its hatching is drawn. */
  | { kind: 'sweep'; at: number; side: SideName; line: Line; lines: number[]; what: 'jam' | 'cut'; width: number; height: number }
  /** A piece the spark reaches that does not fire. It gets no fill. */
  | { kind: 'fizzle'; at: number; side: SideName; uid: string; why: 'jam' | 'stagger' }
  /**
   * A threat lands on a board (2026-12-12): a smash that hits or that a guard stops, or a sever. The lines it aims at
   * flash on the board it lands on (`side`), which is `width` by `height` cells. Its amount shows where it hits, on the bar.
   */
  | { kind: 'threat'; at: number; side: SideName; line: 'columns' | 'rows'; lines: number[]; outcome: 'hit' | 'stopped' | 'sever'; width: number; height: number; guard?: string }
  /** The jams and cuts on a board change: draw them. */
  | { kind: 'marks'; at: number; side: SideName; marks: Marks }
  /** A health bar moves. */
  | { kind: 'bar'; at: number; side: SideName; health: number; max: number }
  /** A block counter changes. `gain` when it goes up: the counter pops. */
  | { kind: 'block'; at: number; side: SideName; value: number; gain?: boolean }
  /**
   * A number shows on a health bar where the hit lands: what that side lost or gained at this moment. `size`, 0 to 1, is
   * its share of full health (`FULL` and more is as big as it gets); `place` is where on the bar, the side's health after it
   * as a share of its full health.
   */
  | { kind: 'float'; at: number; side: SideName; text: string; tone: 'hurt' | 'mend'; size: number; place: number }
  /** A big hit shakes the side it lands on: its board and its bar. `power`, 0 to 1. Left out under reduced motion. */
  | { kind: 'shake'; at: number; side: SideName; power: number }
  /** A hit-stop: the show holds still for `ms` milliseconds as a big hit lands, then carries on. Left out under reduced motion. */
  | { kind: 'hold'; at: number; ms: number }
  /** Burn or thorns cost a side: its bar flickers. */
  | { kind: 'sting'; at: number; side: SideName; what: 'burn' | 'thorns' }
  /** What a side has lost to hits so far this round (not to fatigue), counting up beside its bar. */
  | { kind: 'tally'; at: number; side: SideName; value: number }
  /** The round is over: what the party dealt and took in it, said once, after the fact. Just before the end. */
  | { kind: 'summary'; at: number; dealt: number; took: number }
  /** What the ticker says from now on: one line for each thing that happened at this moment. */
  | { kind: 'ticker'; at: number; lines: { side: SideName | null; text: string }[] }
  /** Fatigue takes its share from a side. Its bar, number and words come as cues of their own. */
  | { kind: 'fatigue'; at: number; side: SideName; amount: number }
  /** The fight is over. */
  | { kind: 'result'; at: number; result: FightResult }
  /** The round is over: everything stops. Always the last cue. */
  | { kind: 'end'; at: number };

/** The colour of something flying: a hit, block, healing, what hinders the opponent, burn and thorns. */
export type Tone = 'damage' | 'block' | 'heal' | 'hinder' | 'burn';

export interface DirectorInput {
  /** The fight as it stood before the round. */
  fight: Fight;
  /** The round's events, as the rules gave them. */
  events: FightEvent[];
  defs: Defs;
  /** Milliseconds a beat takes at normal speed. */
  beat?: number;
  /** 1 for normal speed, 2 for double. Every time is divided by it. */
  speed?: number;
  /** Someone has asked for less motion: no trails, nothing flies, shakes, holds or punches; everything lands as its piece fires. */
  reducedMotion?: boolean;
  /** Only the end state: the cues that leave the stage as the round left it, all at once. */
  skip?: boolean;
  /** The words for an event, for the ticker. Without it the ticker cues carry no lines. */
  line?: (ev: FightEvent) => string;
}

/** The cues for a round, in time order. */
export function direct(input: DirectorInput): Cue[] {
  const speed = input.speed ?? 1;
  const beat = (input.beat ?? PIECE_BEAT) / speed;
  const { fight, events } = input;
  const line = input.line;
  const calm = input.reducedMotion === true;
  const cues: Cue[] = [];
  const ms = (beats: number) => Math.round(beats * beat);
  /** How long after a piece fires what it does lands: the time it flies. Nothing flies under reduced motion. */
  const flight = calm ? 0 : ms(FLIGHT);

  // ---- the sparks: where each piece event sits on its board's path ----
  for (const side of ['party', 'foe'] as SideName[]) {
    const board = side === 'party' ? fight.board : fight.foe;
    const mine = events.filter((ev): ev is PieceEvent => ev.type === 'piece' && ev.side === side);
    cues.push(...sparksFor(board, input.defs, mine, side, ms, cues.filter((c) => c.kind === 'spark').length, calm ? 0 : Math.round(TRAIL / speed), !calm));
  }

  // ---- the moments: what is shown together, at the times the playback has always kept ----
  const before = {
    health: { party: fight.party.health, foe: fight.enemy.health } as Record<SideName, number>,
    // A side starts the round with the block Lasting effects carried into it.
    block: { party: carriedOf(fight, 'party').block, foe: carriedOf(fight, 'foe').block } as Record<SideName, number>,
    marks: { party: JSON.stringify(EMPTY), foe: JSON.stringify(EMPTY) } as Record<SideName, string>,
  };
  const max: Record<SideName, number> = { party: fight.party.maxHealth, foe: fight.enemy.maxHealth };
  const boards: Record<SideName, Board> = { party: fight.board, foe: fight.foe };
  const middles: Record<SideName, Map<string, { x: number; y: number }>> = { party: middlesOf(fight.board, input.defs), foe: middlesOf(fight.foe, input.defs) };
  /** What each side has lost to hits this round, and how many pieces have fired on each board. */
  const lost: Record<SideName, number> = { party: 0, foe: 0 };
  const fired: Record<SideName, number> = { party: 0, foe: 0 };
  let holds = 0;
  let t = 0;
  let i = 0;
  let ends = 0;
  /** The latest moment anything lands: the round does not end before it. */
  let latest = 0;
  /** The bars, block counters, numbers and their weight for a moment. `hit`: it came from pieces, not fatigue. */
  const state = (at: number, health: Record<SideName, number>, block: Record<SideName, number> | null, hit: boolean) => {
    latest = Math.max(latest, at);
    let held = false;
    for (const side of ['foe', 'party'] as SideName[]) {
      if (health[side] !== before.health[side]) {
        cues.push({ kind: 'bar', at, side, health: health[side], max: max[side] });
        const change = health[side] - before.health[side];
        const share = Math.abs(change) / max[side];
        const place = Math.max(0, Math.min(1, health[side] / max[side]));
        cues.push({ kind: 'float', at, side, text: change < 0 ? `-${-change}` : `+${change}`, tone: change < 0 ? 'hurt' : 'mend', size: Math.min(1, share / FULL), place });
        if (hit && change < 0) {
          lost[side] += -change;
          cues.push({ kind: 'tally', at, side, value: lost[side] });
          if (!calm && share >= SHAKES) cues.push({ kind: 'shake', at, side, power: Math.min(1, share / FULL) });
          // One hit-stop a moment, for the biggest hits only, and a few a round at most.
          if (!calm && share >= BIG && !held && holds < HOLDS) {
            const weight = Math.min(1, (share - BIG) / (FULL - BIG));
            cues.push({ kind: 'hold', at, ms: Math.round((HOLD.least + (HOLD.most - HOLD.least) * weight) / speed) });
            held = true;
            holds += 1;
          }
        }
        before.health[side] = health[side];
      }
      if (block && block[side] !== before.block[side]) {
        cues.push({ kind: 'block', at, side, value: block[side], gain: block[side] > before.block[side] });
        before.block[side] = block[side];
      }
    }
  };
  const words = (moment: FightEvent[]) => moment.map((ev) => ({ side: ev.type === 'result' ? null : ev.side, text: line ? line(ev) : '' }));

  while (i < events.length) {
    const first = events[i];
    if (first.type === 'fatigue') {
      // Both sides' fatigue lands at once, once the last piece has been crossed.
      const moment: Extract<FightEvent, { type: 'fatigue' }>[] = [];
      for (let ev = events[i]; ev && ev.type === 'fatigue'; ev = events[i]) {
        moment.push(ev);
        i += 1;
      }
      t = Math.max(t, ms(first.time), latest);
      cues.push({ kind: 'ticker', at: t, lines: words(moment) });
      for (const ev of moment) cues.push({ kind: 'fatigue', at: t, side: ev.side, amount: ev.amount });
      const last = moment[moment.length - 1];
      state(t, { party: last.partyHealth, foe: last.enemyHealth }, null, false);
      t += Math.round(LINGER / speed);
      continue;
    }
    if (first.type !== 'piece') {
      if (first.type === 'result') {
        t = Math.max(t, latest);
        cues.push({ kind: 'ticker', at: t, lines: words([first]) });
        cues.push({ kind: 'result', at: t, result: first.result });
        t += Math.round(LINGER / speed);
      }
      // An event this director does not know (from a later version of the rules) is passed over.
      i += 1;
      continue;
    }
    const moment: PieceEvent[] = [];
    for (let ev = events[i]; ev && ev.type === 'piece' && ev.time === first.time; ev = events[i]) {
      moment.push(ev);
      i += 1;
    }
    t = ms(first.time);
    /** When what the moment's pieces do lands. */
    const lands = t + flight;
    cues.push({ kind: 'ticker', at: t, lines: words(moment) });
    // Each piece fills as its spark crosses it. One that does not fire gets no fill.
    for (const ev of moment) {
      const target: SideName = ev.side === 'party' ? 'foe' : 'party';
      if (ev.step.fired) {
        cues.push({ kind: 'light', at: t, end: ms(ev.time + ev.takes), side: ev.side, uid: ev.step.uid });
        // Each piece punches a little harder than the one before it on its board.
        if (!calm) cues.push({ kind: 'punch', at: t, side: ev.side, uid: ev.step.uid, power: Math.min(1, 0.15 + 0.085 * fired[ev.side]) });
        fired[ev.side] += 1;
        const from = middles[ev.side].get(ev.step.uid);
        if (!calm && from) for (const b of boltsOf(ev, boards[target], max)) cues.push({ kind: 'bolt', at: t, end: lands, side: ev.side, uid: ev.step.uid, from, ...b });
      }
      // A countdown piece that waits is crossed, and neither fills nor fizzles.
      else if (ev.step.skipped !== 'fuse') cues.push({ kind: 'fizzle', at: t, side: ev.side, uid: ev.step.uid, why: ev.step.skipped === 'stagger' ? 'stagger' : 'jam' });
      // Its smash or sever lands on the other board, in the lines it aims at; a jam or a cut sweeps its lines.
      const onto = boards[target];
      for (const r of ev.step.results) {
        if (!r.line) continue;
        if (r.kind === 'smash' || r.kind === 'sever') {
          const outcome = r.kind === 'sever' ? 'sever' : r.guard ? 'stopped' : 'hit';
          cues.push({ kind: 'threat', at: lands, side: target, line: r.line, lines: r.at ?? [], outcome, width: onto.width, height: onto.height, ...(r.guard ? { guard: r.guard } : {}) });
        } else if ((r.kind === 'jam' || r.kind === 'cut') && (r.at ?? []).length > 0) {
          cues.push({ kind: 'sweep', at: lands, side: target, line: r.line, lines: r.at ?? [], what: r.kind, width: onto.width, height: onto.height });
        }
      }
      // Burn and thorns cost the side of the piece that fired: its bar flickers.
      if (ev.burnTaken > 0) cues.push({ kind: 'sting', at: lands, side: ev.side, what: 'burn' });
      if (ev.thornsTaken > 0) cues.push({ kind: 'sting', at: lands, side: ev.side, what: 'thorns' });
    }
    const last = moment[moment.length - 1];
    // A jam or a cut shows on the board it lands on from the moment it lands.
    for (const side of ['party', 'foe'] as SideName[]) {
      const marks = side === 'party' ? last.partyMarks : last.foeMarks;
      const key = JSON.stringify(marks);
      if (key !== before.marks[side]) cues.push({ kind: 'marks', at: lands, side, marks });
      before.marks[side] = key;
    }
    state(lands, { party: last.partyHealth, foe: last.enemyHealth }, { party: last.partyBlock, foe: last.enemyBlock }, true);
    ends = Math.max(ends, ...moment.map((ev) => ev.time + ev.takes));
    // Wait for the next pieces to be reached; after the last ones, for the sparks to finish crossing them.
    const next = events[i];
    t = next?.type === 'piece' || next?.type === 'fatigue' ? ms(next.time) : next ? ms(first.time + 1) : ms(ends);
  }
  t = Math.max(t, latest);
  // What the round came to, after the fact: what the party dealt and took.
  cues.push({ kind: 'summary', at: t, dealt: lost.foe, took: lost.party });
  cues.push({ kind: 'end', at: t });

  // Nothing runs past the end of the round.
  for (const cue of cues) if ('end' in cue) cue.end = Math.min(cue.end, t);
  const sorted = cues.map((cue, n) => ({ cue, n })).sort((a, b) => a.cue.at - b.cue.at || a.n - b.n).map((x) => x.cue);
  return input.skip ? endState(sorted) : sorted;
}

/** The middle of each piece on a board, in cells: where what it does flies from. */
function middlesOf(board: Board, defs: Defs): Map<string, { x: number; y: number }> {
  return new Map(
    onBoard(board, defs).map((p) => [
      p.uid,
      { x: p.cells.reduce((n, c) => n + c.x + 0.5, 0) / p.cells.length, y: p.cells.reduce((n, c) => n + c.y + 0.5, 0) / p.cells.length },
    ]),
  );
}

/** What flies from a piece that fires, one bolt for each place it lands: the opponent's bar, its own bar or block counter, or lines on the opponent's board. */
function boltsOf(ev: PieceEvent, onto: Board, max: Record<SideName, number>): Pick<Extract<Cue, { kind: 'bolt' }>, 'target' | 'onto' | 'to' | 'tone' | 'size'>[] {
  const own = ev.side;
  const other: SideName = own === 'party' ? 'foe' : 'party';
  const out = new Map<string, Pick<Extract<Cue, { kind: 'bolt' }>, 'target' | 'onto' | 'to' | 'tone' | 'size'>>();
  const add = (key: string, b: Pick<Extract<Cue, { kind: 'bolt' }>, 'target' | 'onto' | 'to' | 'tone' | 'size'>) => {
    const had = out.get(key);
    if (!had) out.set(key, b);
    else had.size = Math.max(had.size, b.size);
  };
  const share = (amount: number, side: SideName) => Math.max(0, Math.min(1, amount / max[side] / FULL));
  const all = (r: EffectResult) => r.value * Math.max(1, r.hits);
  for (const r of ev.step.results) {
    switch (r.kind) {
      case 'damage':
      case 'bash':
        add(`bar ${other}`, { target: other, onto: 'bar', tone: 'damage', size: share(Math.max(ev.dealt, all(r)), other) });
        break;
      case 'backlash':
        add(`bar ${own}`, { target: own, onto: 'bar', tone: 'damage', size: share(all(r), own) });
        break;
      case 'heal':
        add(`bar ${own}`, { target: own, onto: 'bar', tone: 'heal', size: share(all(r), own) });
        break;
      case 'block':
      case 'ward':
        add(`block ${own}`, { target: own, onto: 'block', tone: 'block', size: r.kind === 'block' ? share(all(r), own) : 0.3 });
        // Block from a piece after a Barb also hits (proposed, 2026-12-12).
        if (r.barb && ev.dealt > 0) add(`bar ${other}`, { target: other, onto: 'bar', tone: 'damage', size: share(ev.dealt, other) });
        break;
      case 'thorns':
        add(`block ${own}`, { target: own, onto: 'block', tone: 'burn', size: 0.2 });
        break;
      case 'burn':
        add(`bar ${other}`, { target: other, onto: 'bar', tone: 'burn', size: 0.2 });
        break;
      case 'weaken':
      case 'expose':
      case 'stagger':
      case 'strip':
      case 'steal':
        add(`bar ${other}`, { target: other, onto: 'bar', tone: 'hinder', size: 0.2 });
        break;
      case 'jam':
      case 'cut':
      case 'sever':
      case 'smash': {
        const at = (r.at ?? []).filter((n) => n < (r.line === 'columns' ? onto.width : onto.height));
        if (!r.line || at.length === 0) break;
        const mid = (Math.min(...at) + Math.max(...at) + 1) / 2;
        const to = r.line === 'columns' ? { x: mid, y: onto.height / 2 } : { x: onto.width / 2, y: mid };
        add(`lanes ${r.line} ${at.join(',')}`, { target: other, onto: 'lanes', to, tone: r.kind === 'smash' ? 'damage' : 'hinder', size: r.kind === 'smash' ? share(r.value, other) : 0.3 });
        break;
      }
      // Charge, echoes and clearing work on the piece's own board: nothing flies.
      default:
        break;
    }
  }
  return [...out.values()];
}

/**
 * The arranging trace: the spark run through one board on its own, as it would go in a round, over and over. It shows
 * the path and the order by motion, and each spark's power is the Charge it brings into its piece. No amounts, no jams,
 * nothing about the enemy: every piece is crossed as if it fires. `steps` are the board's steps from the rules
 * (`resolveChain`), one for each stop on its path. The trace lasts `period` milliseconds, then starts again.
 * `lines` are the same path still, for less motion: for each stop, from the middle of the piece before it (or from
 * the entry), through the link, to its own middle, with the spark's power there.
 */
export function traceOf(
  board: Board,
  defs: Defs,
  steps: ChainStep[],
  beat = TRACE_BEAT,
): { sparks: Extract<Cue, { kind: 'spark' }>[]; period: number; lines: { points: { x: number; y: number }[]; power: number }[] } {
  const path = pathOf(board, defs);
  const cells = new Map(onBoard(board, defs).map((p) => [p.uid, p.cells.length]));
  // When the spark reaches each stop, in beats: a beat a cell of the pieces before it (as the rules count it).
  const at: number[] = [];
  path.forEach((visit, n) => {
    at[n] = visit.parent < 0 ? 0 : at[visit.parent] + (cells.get(path[visit.parent].uid) ?? 1);
  });
  const events: PieceEvent[] = path.map((visit, n) => {
    const step = steps[n]?.uid === visit.uid ? steps[n] : undefined;
    return {
      type: 'piece',
      side: 'party',
      step: { uid: visit.uid, fired: true, charge: step?.charge ?? 0, results: [] },
      time: at[n],
      takes: cells.get(visit.uid) ?? 1,
      dealt: 0,
      thornsTaken: 0,
      warded: 0,
      burnTaken: 0,
      enemyHealth: 0,
      enemyBlock: 0,
      partyHealth: 0,
      partyBlock: 0,
      partyMarks: EMPTY,
      foeMarks: EMPTY,
    };
  });
  const sparks = sparksFor(board, defs, events, 'party', (beats) => Math.round(beats * beat), 0, 0, false).filter((c): c is Extract<Cue, { kind: 'spark' }> => c.kind === 'spark');
  const last = Math.max(0, ...sparks.map((s) => s.end));
  // The still path: each spark comes in through its link at the moment its piece is reached.
  const middles = middlesOf(board, defs);
  const lines = sparks.length === path.length
    ? sparks.map((s, n) => {
        const visit = path[n];
        const link = s.track.find((p) => p.t === Math.round(at[n] * beat));
        const from = visit.parent >= 0 ? middles.get(path[visit.parent].uid) : undefined;
        const points = [from, link ? { x: link.x, y: link.y } : undefined, middles.get(visit.uid)].filter((p): p is { x: number; y: number } => p !== undefined);
        return { points, power: s.power };
      })
    : [];
  return { sparks, period: sparks.length > 0 ? last + TRACE_REST : 0, lines };
}

const EMPTY: Marks = { jamColumns: [], jamRows: [], cutColumns: [], cutRows: [] };

/**
 * The cues that leave the stage as the round left it, all at time 0: for each side the last bar, block counter, marks
 * and tally, the last words, the summary, and the end. What only moves (sparks, fills, numbers, bolts) is left out. For Skip.
 */
export function endState(cues: Cue[]): Cue[] {
  const last = new Map<string, Cue>();
  for (const cue of cues) {
    if (cue.kind === 'bar' || cue.kind === 'block' || cue.kind === 'marks' || cue.kind === 'tally') last.set(`${cue.kind} ${cue.side}`, cue);
    else if (cue.kind === 'ticker' || cue.kind === 'result' || cue.kind === 'summary') last.set(cue.kind, cue);
  }
  return [...last.values(), { kind: 'end', at: 0 } as Cue].map((cue) => ({ ...cue, at: 0 }));
}

/**
 * The spark cues for one board: one for each piece event, placed on the path. A piece's spark starts on the piece
 * before it, a hop before it is reached, runs along the link into its socket, then rides the leading edge of its fill.
 * Where a piece leads on to others, its own spark stops a hop before the end and theirs carry on from there, so at
 * a split one spark becomes two.
 */
function sparksFor(board: Board, defs: Defs, events: PieceEvent[], side: SideName, ms: (beats: number) => number, firstId: number, trail: number, puffs: boolean): Cue[] {
  if (events.length === 0) return [];
  const pieces = new Map(onBoard(board, defs).map((p) => [p.uid, p]));
  const path = pathOf(board, defs);
  const links = linksOf(board, defs);
  // Each event is a visit on the path: the first unclaimed visit of that piece whose parent was crossed just as it was reached.
  const visitOf: number[] = [];
  const eventOf = new Map<number, PieceEvent>();
  for (const ev of events) {
    const found = path.findIndex((visit, n) => {
      if (visit.uid !== ev.step.uid || eventOf.has(n)) return false;
      if (visit.parent < 0) return ev.time === 0;
      const parent = eventOf.get(visit.parent);
      return parent !== undefined && parent.time + parent.takes === ev.time;
    });
    visitOf.push(found);
    if (found >= 0) eventOf.set(found, ev);
  }
  const leadsOn = new Set<number>();
  for (const n of eventOf.keys()) if (path[n].parent >= 0) leadsOn.add(path[n].parent);
  /** Links already taken from each visit, so a piece with two tabs into one piece uses each once. */
  const taken = new Map<number, Set<number>>();

  // Where the spark comes into each piece: an entry's edge or the link from the piece before, and that connector.
  const entries = new Map<number, { point: { x: number; y: number } | null; glow: Connector | null }>();
  events.forEach((ev, e) => {
    const n = visitOf[e];
    const piece = pieces.get(ev.step.uid);
    if (n < 0 || !piece) return;
    const visit = path[n];
    if (visit.parent < 0) {
      // In from an entry: the source the piece's socket faces.
      const source = board.sources.find((s) => piece.ports.some((p) => p.kind === 'socket' && p.x === s.x && p.y === s.y && p.side === s.side));
      const socket = source && piece.ports.find((p) => p.kind === 'socket' && p.x === source.x && p.y === source.y && p.side === source.side);
      entries.set(n, { point: source ? edgePoint(source.x, source.y, source.side) : null, glow: socket?.type ?? null });
      return;
    }
    const parent = pieces.get(eventOf.get(visit.parent)!.step.uid)!;
    const used = taken.get(visit.parent) ?? new Set<number>();
    taken.set(visit.parent, used);
    const link = links.map((l, k) => ({ l, k })).find(({ l, k }) => l.from === parent.uid && l.to === piece.uid && !used.has(k));
    if (link) used.add(link.k);
    entries.set(n, {
      point: link ? edgePoint(link.l.x, link.l.y, link.l.side) : null,
      glow: link ? (parent.ports.find((p) => p.kind === 'tab' && p.x === link.l.x && p.y === link.l.y && p.side === link.l.side)?.type ?? null) : null,
    });
  });
  /** How the spark crosses each piece: in at the height it came in, out at the height of the first link it leaves by. */
  const ride = (n: number, share: number): { x: number; y: number } => {
    const piece = pieces.get(path[n].uid)!;
    const into = entries.get(n)?.point?.y;
    const child = [...entries.keys()].find((m) => path[m].parent === n && entries.get(m)!.point);
    const out = child !== undefined ? entries.get(child)!.point!.y : into;
    return fillEdge(piece.cells, share, into, out, piece.ports);
  };

  const cues: Cue[] = [];
  let id = firstId;
  events.forEach((ev, e) => {
    const n = visitOf[e];
    const piece = pieces.get(ev.step.uid);
    if (n < 0 || !piece) return;
    const visit = path[n];
    const at = ev.time;
    const hop = Math.min(HOP, ev.takes / 2);
    const track: TrackPoint[] = [];
    const entry = entries.get(n)!;
    let start = at;
    if (visit.parent >= 0) {
      // Along the link from the piece before: from its fill's edge, through the tab, into this piece's socket.
      const parentEv = eventOf.get(visit.parent)!;
      const parentHop = Math.min(HOP, parentEv.takes / 2);
      start = at - parentHop;
      track.push({ t: ms(start), ...ride(visit.parent, (parentEv.takes - parentHop) / parentEv.takes) });
    }
    if (entry.point) track.push({ t: ms(at), ...entry.point });
    // Across the piece on the leading edge of its fill, from a hop in; to its right edge, or a hop short where the spark goes on.
    const until = leadsOn.has(n) ? ev.takes - hop : ev.takes;
    const from = Math.min(hop, until);
    // A point every half column, so the spark follows the piece's shape.
    const steps = Array.from({ length: columnsOf(piece.cells).width * 2 }, (_, k) => ((k + 1) / (columnsOf(piece.cells).width * 2)) * ev.takes);
    for (const b of [from, ...steps.filter((b) => b > from && b < until), until]) track.push({ t: ms(at + b), ...ride(n, b / ev.takes) });
    const sparkId = id++;
    const end = ms(at + until);
    // The trail comes first, so that the spark is drawn with it.
    if (trail > 0) cues.push({ kind: 'trail', at: ms(start), end, side, spark: sparkId, length: trail });
    cues.push({ kind: 'spark', at: ms(start), end, side, id: sparkId, uid: piece.uid, track: tidy(track), dim: !ev.step.fired && ev.step.skipped !== 'fuse', glow: entry.glow, power: powerOf(ev.step.charge) });
    // Where the spark loses its Charge: going into a cut piece, and leaving a severed one.
    if (puffs && ev.step.broke === 'cut' && entry.point) cues.push({ kind: 'puff', at: ms(at), side, ...entry.point, why: 'cut' });
    if (puffs && ev.step.severed) cues.push({ kind: 'puff', at: ms(at + ev.takes), side, ...ride(n, 1), why: 'sever' });
  });
  return cues;
}

/** The middle of a cell's edge. */
function edgePoint(x: number, y: number, side: keyof typeof STEP): { x: number; y: number } {
  return { x: x + 0.5 + STEP[side].dx / 2, y: y + 0.5 + STEP[side].dy / 2 };
}

/** The bounds of a piece, and for each of its columns the middles of its top and bottom cells there. */
function columnsOf(cells: { x: number; y: number }[]): { left: number; width: number; top: number[]; bottom: number[] } {
  const left = Math.min(...cells.map((c) => c.x));
  const width = Math.max(...cells.map((c) => c.x)) - left + 1;
  const top: number[] = [];
  const bottom: number[] = [];
  for (let k = 0; k < width; k++) {
    const ys = cells.filter((c) => c.x === left + k).map((c) => c.y + 0.5);
    // A column with no cell (a piece with a gap) takes the one before it.
    top.push(ys.length > 0 ? Math.min(...ys) : top[k - 1] ?? Math.min(...cells.map((c) => c.y + 0.5)));
    bottom.push(ys.length > 0 ? Math.max(...ys) : bottom[k - 1] ?? Math.max(...cells.map((c) => c.y + 0.5)));
  }
  return { left, width, top, bottom };
}

/**
 * Where the spark is on the leading edge of a piece's fill, `share` of the way across. The fill runs across the
 * piece's whole outline, so it starts at the tip of a tab sticking out on the left and ends at the tip of one on the
 * right (`ports`). The spark moves from the height it came in at (`into`) to the height it leaves at (`out`), kept
 * inside the piece's cells in the column it is crossing. With neither, it keeps to the middle of the column.
 */
export function fillEdge(cells: { x: number; y: number }[], share: number, into?: number, out?: number, ports: Port[] = []): { x: number; y: number } {
  const { left, width, top, bottom } = columnsOf(cells);
  const tabs = ports.filter((p) => p.kind === 'tab');
  const from = Math.min(left, ...tabs.filter((p) => p.side === 'W').map((p) => p.x - DEPTH));
  const to = Math.max(left + width, ...tabs.filter((p) => p.side === 'E').map((p) => p.x + 1 + DEPTH));
  const s = Math.max(0, Math.min(1, share));
  const x = from + s * (to - from);
  const k = Math.max(0, Math.min(width - 1, Math.floor(x - left)));
  const wanted = into === undefined ? (top[k] + bottom[k]) / 2 : into + ((out ?? into) - into) * s;
  return { x, y: Math.max(top[k], Math.min(bottom[k], wanted)) };
}

/** Drop points that come at the same time as the one before. */
function tidy(track: TrackPoint[]): TrackPoint[] {
  return track.filter((p, k) => k === 0 || p.t > track[k - 1].t);
}

/** Where a spark is at time `t` along its track. */
export function pointAt(track: TrackPoint[], t: number): { x: number; y: number } {
  if (t <= track[0].t) return { x: track[0].x, y: track[0].y };
  for (let k = 1; k < track.length; k++) {
    const a = track[k - 1];
    const b = track[k];
    if (t <= b.t) {
      const f = (t - a.t) / (b.t - a.t);
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
  }
  const end = track[track.length - 1];
  return { x: end.x, y: end.y };
}
