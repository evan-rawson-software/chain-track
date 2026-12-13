// The director: it turns a fight that the rules have played into cues, plain
// data with a time in milliseconds, which the player (player.ts) then plays
// against the stage (stage.ts). It holds no DOM and no rules of its own: what
// happens and when comes from the fight's events (`time` and `takes`, in
// beats), and where the spark goes comes from the rules' path (`pathOf`). So
// the cues keep the rules' time exactly, and another front end (a Godot port,
// a sound layer) could replay them.
//
// To show something new in a fight, add a kind of cue here, make it in
// `direct`, and give it a case in the player's `startCue`. A kind of event the
// director does not know is passed over.
//
// The show (2026-12-12, the owner's "Full show"): the spark grows with its
// Charge; what a piece does flies from it to where it lands (`bolt`) and lands
// a moment later (`FLIGHT`), where the number appears, sized by the share of
// health it took; big hits shake their side (`shake`) and hold the show for a
// moment (`hold`); each piece punches as it fires, a little harder than the
// last (`punch`); what each side has lost in the fight counts up (`tally`) and is
// summed when the fight ends (`summary`). Nothing is shown before the fight.
// Since 2026-12-12 a fight has no rounds: each side's spark starts again on its own
// timer, and the cues of every spark of both sides are made at once (a fight ends,
// by fatigue at the latest, so they are a few thousand plain objects at most).
// The arranging trace (`traceOf`) is the same spark run through a board on its
// own, with no amounts and nothing about the enemy.

import { crossing, onBoard, OPPOSITE, pathOf, RAINBOW, spreadFrom, spreadOf, STEP } from '../../rules';
import type { Board, ChainStep, Defs, EffectResult, Fight, FightEvent, FightResult, Line, Marks, OnBoard, PortType, SideName, Visit } from '../../rules';

/** How long the spark takes to cross one cell of a piece at normal speed, in milliseconds. */
export const PIECE_BEAT = 480;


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

/** At most this many hit-stops in each of the party's sparks, so that a fight is never much longer than the rules' time. */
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
export type SparkEvent = Extract<FightEvent, { type: 'spark' }>;

/** One moment of the show. `at` is milliseconds from the start of the fight, at the speed the fight is played. */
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
      glow: PortType | null;
      /** How big and bright it is for the Charge it brings into the piece, 0 to 1 (`powerOf`). */
      power: number;
    }
  /** A short fading trail behind spark `spark`, `length` milliseconds of its way long. Left out under reduced motion. */
  | { kind: 'trail'; at: number; end: number; side: SideName; spark: number; length: number }
  /**
   * A piece fires: its fill spreads out from where the spark came in (`from`, in cells from the piece's own top-left
   * corner) until `end`, the time the spark takes to reach its farthest cell (the owner's decision of 2026-12-12).
   */
  | { kind: 'light'; at: number; end: number; side: SideName; uid: string; from: { x: number; y: number } }
  /** A piece punches as it fires (squash and stretch), each a little harder than the last on its board: `power`, 0 to 1. Left out under reduced motion. */
  | { kind: 'punch'; at: number; side: SideName; uid: string; power: number }
  /**
   * What a piece does flies from it (`from`, in cells of its own board) to where it lands: the other side's health bar, its
   * own side's block bar or health bar, or the lines it aims at on the other board (`lanes`, with `to` their middle in cells).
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
  /** A side's block changes (the blue bar on its health bar). `gain` when it goes up: the bar pops. */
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
  /** What a side has lost to hits and burn so far in the fight (not to fatigue), counting up beside its bar. */
  | { kind: 'tally'; at: number; side: SideName; value: number }
  /** The fight is over: what the party dealt and took in it, said once, after the fact. Just before the end. */
  | { kind: 'summary'; at: number; dealt: number; took: number }
  /** What the ticker says from now on: one line for each thing that happened at this moment. */
  | { kind: 'ticker'; at: number; lines: { side: SideName | null; text: string }[] }
  /** Fatigue takes its share from a side. Its bar, number and words come as cues of their own. */
  | { kind: 'fatigue'; at: number; side: SideName; amount: number }
  /** The fight is over. */
  | { kind: 'result'; at: number; result: FightResult }
  // ---- the endings (2026-12-12, screen feel: `endingOf`), played after the fight and before the result ----
  /** A side's board flashes white as the last hit lands (`power`, 0 to 1). */
  | { kind: 'flash'; at: number; side: SideName; power: number }
  /**
   * A piece leaves its board: it falls off (an ordinary or elite fight) or is thrown out (a boss's board shatters), moving
   * `dx`, `dy` cells and turning `spin` degrees until `end`, fading as it goes.
   */
  | { kind: 'drop'; at: number; end: number; side: SideName; uid: string; dx: number; dy: number; spin: number }
  /** Every piece has left a side's board: it stays empty until the boards are looked at again ("See the board"). */
  | { kind: 'gone'; at: number; side: SideName }
  /** Words over the stage until `end`, such as "Floor cleared". */
  | { kind: 'banner'; at: number; end: number; text: string }
  /** New rows slide onto the bottom of a side's board, which is `width` by `height` cells, until `end`. */
  | { kind: 'row'; at: number; end: number; side: SideName; width: number; height: number; rows: number }
  /** A piece's spark goes out: the piece dims, quietly. */
  | { kind: 'fade'; at: number; side: SideName; uid: string }
  /** A side's board greys, once its last spark has gone out. */
  | { kind: 'grey'; at: number; side: SideName }
  /** The fight is over: everything stops. Always the last cue. */
  | { kind: 'end'; at: number };

/** The colour of something flying: a hit, block, healing, what hinders the opponent, burn and thorns. */
export type Tone = 'damage' | 'block' | 'heal' | 'hinder' | 'burn';

export interface DirectorInput {
  /** The fight at its start (`fightAtStart`). */
  fight: Fight;
  /** The fight's events, as the rules gave them (`playFight`). */
  events: FightEvent[];
  defs: Defs;
  /** Milliseconds a beat takes at normal speed. */
  beat?: number;
  /** 1 for normal speed, 2 for double. Every time is divided by it. */
  speed?: number;
  /** Someone has asked for less motion: no trails, nothing flies, shakes, holds or punches; everything lands as its piece fires. */
  reducedMotion?: boolean;
  /** Only the end state: the cues that leave the stage as the fight left it, all at once. */
  skip?: boolean;
  /** The words for an event, for the ticker. Without it the ticker cues carry no lines. */
  line?: (ev: FightEvent) => string;
}

/** The cues for a fight, in time order. */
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

  // ---- the sparks: where each piece event sits on its board's path, spark by spark ----
  /** Where each piece's fill spreads from: the edge the spark came in across, in cells from the piece's top-left corner. */
  const fillFrom = new Map<PieceEvent, { x: number; y: number }>();
  for (const side of ['party', 'foe'] as SideName[]) {
    const board = side === 'party' ? fight.board : fight.foe;
    const visits = visitsOf(board, input.defs);
    const { path, times, entries, pieces } = visits;
    /** When each of this side's sparks began (2026-12-12: each side's spark starts again on its own timer). */
    const began = new Map<number, number>();
    for (const ev of events) if (ev.type === 'spark' && ev.side === side) began.set(ev.spark, ev.time);
    const bySpark = new Map<number, PieceEvent[]>();
    for (const ev of events) if (ev.type === 'piece' && ev.side === side) bySpark.set(ev.spark, [...(bySpark.get(ev.spark) ?? []), ev]);
    for (const [n, mine] of bySpark) {
      const offset = began.get(n) ?? 0;
      cues.push(...sparksFor(visits, mine, side, ms, cues.filter((c) => c.kind === 'spark').length, calm ? 0 : Math.round(TRAIL / speed), !calm, offset));
      claim(mine, path, times, offset).forEach((k, e) => {
        const piece = pieces.get(mine[e].step.uid);
        if (k < 0 || !piece) return;
        const at = entries[k].point ?? { x: path[k].entry.x + 0.5, y: path[k].entry.y + 0.5 };
        fillFrom.set(mine[e], { x: at.x - piece.placed.x, y: at.y - piece.placed.y });
      });
    }
  }

  // ---- the moments: what is shown together, at the times the rules gave ----
  const before = {
    health: { party: fight.party.health, foe: fight.enemy.health } as Record<SideName, number>,
    // Block lasts the whole fight; it starts at nothing.
    block: { party: 0, foe: 0 } as Record<SideName, number>,
    marks: { party: JSON.stringify(EMPTY), foe: JSON.stringify(EMPTY) } as Record<SideName, string>,
  };
  const max: Record<SideName, number> = { party: fight.party.maxHealth, foe: fight.enemy.maxHealth };
  const boards: Record<SideName, Board> = { party: fight.board, foe: fight.foe };
  const middles: Record<SideName, Map<string, { x: number; y: number }>> = { party: middlesOf(fight.board, input.defs), foe: middlesOf(fight.foe, input.defs) };
  /** What each side has lost to hits and burn in the fight so far, and how many pieces have fired on each board in its spark. */
  const lost: Record<SideName, number> = { party: 0, foe: 0 };
  const fired: Record<SideName, number> = { party: 0, foe: 0 };
  /** Hit-stops in the party's spark so far: a few a spark at most, so the fight is never much longer than the rules' time. */
  let holds = 0;
  let t = 0;
  let i = 0;
  let ends = 0;
  /** The latest moment anything lands: the fight does not end before it. */
  let latest = 0;
  /** The bars, the block on them, numbers and their weight for a moment. `hit`: it came from pieces or burn, not fatigue. */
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
          // One hit-stop a moment, for the biggest hits only, and a few a spark of the party's at most.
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
  /** The jams and cuts on each board, drawn from the moment they land or end. */
  const marksAt = (at: number, ev: { partyMarks: Marks; foeMarks: Marks }) => {
    for (const side of ['party', 'foe'] as SideName[]) {
      const marks = side === 'party' ? ev.partyMarks : ev.foeMarks;
      const key = JSON.stringify(marks);
      if (key !== before.marks[side]) cues.push({ kind: 'marks', at, side, marks });
      before.marks[side] = key;
    }
  };
  // A spark starting again says nothing unless burn ticked on it.
  const words = (moment: FightEvent[]) =>
    moment.filter((ev) => ev.type !== 'spark' || ev.burn > 0).map((ev) => ({ side: ev.type === 'result' ? null : ev.side, text: line ? line(ev) : '' }));

  while (i < events.length) {
    const first = events[i];
    if (first.type === 'fatigue') {
      // Both sides' fatigue lands at once.
      const moment: Extract<FightEvent, { type: 'fatigue' }>[] = [];
      for (let ev = events[i]; ev && ev.type === 'fatigue' && ev.time === first.time; ev = events[i]) {
        moment.push(ev);
        i += 1;
      }
      t = Math.max(t, ms(first.time));
      cues.push({ kind: 'ticker', at: t, lines: words(moment) });
      for (const ev of moment) cues.push({ kind: 'fatigue', at: t, side: ev.side, amount: ev.amount });
      const last = moment[moment.length - 1];
      state(t, { party: last.partyHealth, foe: last.enemyHealth }, null, false);
      const next = events[i];
      t = next && next.type !== 'result' ? ms(next.time) : Math.max(t + Math.round(LINGER / speed), latest);
      continue;
    }
    if (first.type !== 'piece' && first.type !== 'spark') {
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
    // A moment: the sparks that start again and the pieces reached at one time, on both boards.
    const moment: (PieceEvent | SparkEvent)[] = [];
    for (let ev = events[i]; ev && (ev.type === 'piece' || ev.type === 'spark') && ev.time === first.time; ev = events[i]) {
      moment.push(ev);
      i += 1;
    }
    t = ms(first.time);
    /** When what the moment's pieces do lands. */
    const lands = t + flight;
    const said = words(moment);
    if (said.length > 0 || moment.some((ev) => ev.type === 'piece')) cues.push({ kind: 'ticker', at: t, lines: said });
    for (const ev of moment) {
      if (ev.type === 'spark') {
        // A side's spark starts again: its pieces punch from the start again, and the party's spark allows a few more hit-stops.
        fired[ev.side] = 0;
        if (ev.side === 'party') holds = 0;
        // Burn ticks on the side whose spark starts again: its bar flickers.
        if (ev.burnTaken > 0) cues.push({ kind: 'sting', at: t, side: ev.side, what: 'burn' });
        continue;
      }
      const target: SideName = ev.side === 'party' ? 'foe' : 'party';
      // Each piece fills as its spark crosses it. One that does not fire gets no fill.
      if (ev.step.fired) {
        cues.push({ kind: 'light', at: t, end: ms(ev.time + ev.takes), side: ev.side, uid: ev.step.uid, from: fillFrom.get(ev) ?? { x: 0, y: 0.5 } });
        // Each piece punches a little harder than the one before it on its board, in its spark.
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
      // Thorns cost the side of the piece that fired: its bar flickers.
      if (ev.thornsTaken > 0) cues.push({ kind: 'sting', at: lands, side: ev.side, what: 'thorns' });
      ends = Math.max(ends, ev.time + ev.takes);
    }
    const last = moment[moment.length - 1];
    const pieces = moment.some((ev) => ev.type === 'piece');
    // A jam or a cut shows on the board it lands on from the moment it lands, and goes when the spark it lasts for is over.
    marksAt(pieces ? lands : t, last);
    // What burn takes shows at once as the spark starts; what pieces do, as it lands.
    // Block stops burn (2026-12-13), so the block counter can go down as it ticks.
    const burned = moment.filter((ev): ev is SparkEvent => ev.type === 'spark' && ev.burn > 0);
    if (burned.length > 0 && pieces) {
      const spark = burned[burned.length - 1];
      state(t, { party: spark.partyHealth, foe: spark.enemyHealth }, { party: spark.partyBlock, foe: spark.enemyBlock }, true);
    }
    state(pieces ? lands : t, { party: last.partyHealth, foe: last.enemyHealth }, { party: last.partyBlock, foe: last.enemyBlock }, true);
    // Wait for the next moment; after the last one, for the sparks to finish crossing their pieces.
    const next = events[i];
    t = next && next.type !== 'result' ? ms(next.time) : next ? Math.max(ms(first.time + 1), latest) : ms(ends);
  }
  t = Math.max(t, latest);
  // What the fight came to, after the fact: what the party dealt and took.
  cues.push({ kind: 'summary', at: t, dealt: lost.foe, took: lost.party });
  cues.push({ kind: 'end', at: t });

  // Nothing runs past the end of the fight.
  for (const cue of cues) if ('end' in cue) cue.end = Math.min(cue.end, t);
  const sorted = cues.map((cue, n) => ({ cue, n })).sort((a, b) => a.cue.at - b.cue.at || a.n - b.n).map((x) => x.cue);
  return input.skip ? endState(sorted) : sorted;
}

/**
 * What the party dealt and took in a fight, after the fact: the health each side lost to hits and burn, not to
 * fatigue (the tallies by the bars and "You dealt 87, took 12."). `fight` is the fight at its start.
 */
export function totalsOf(fight: Fight, events: FightEvent[]): { dealt: number; took: number } {
  const was: Record<SideName, number> = { party: fight.party.health, foe: fight.enemy.health };
  const lost: Record<SideName, number> = { party: 0, foe: 0 };
  for (const ev of events) {
    if (ev.type === 'result') continue;
    for (const side of ['party', 'foe'] as SideName[]) {
      const now = side === 'party' ? ev.partyHealth : ev.enemyHealth;
      if (ev.type !== 'fatigue' && now < was[side]) lost[side] += was[side] - now;
      was[side] = now;
    }
  }
  return { dealt: lost.foe, took: lost.party };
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

/** What flies from a piece that fires, one bolt for each place it lands: the opponent's bar, its own bar or block bar, or lines on the opponent's board. */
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
 * The arranging trace: the spark run through one board on its own, as it would go in a spark, over and over. It shows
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
  // When the spark reaches each stop, in beats, as the rules count it: it spreads through a piece from its socket.
  const { path, times: at, entries, pieces } = visitsOf(board, defs);
  const events: PieceEvent[] = path.map((visit, n) => {
    const step = steps[n]?.uid === visit.uid ? steps[n] : undefined;
    return {
      type: 'piece',
      side: 'party',
      spark: 1,
      step: { uid: visit.uid, fired: true, charge: step?.charge ?? 0, results: [] },
      time: at[n],
      takes: spreadOf(pieces.get(visit.uid)!.cells, visit.entry),
      dealt: 0,
      thornsTaken: 0,
      warded: 0,
      enemyHealth: 0,
      enemyBlock: 0,
      partyHealth: 0,
      partyBlock: 0,
      partyMarks: EMPTY,
      foeMarks: EMPTY,
    };
  });
  const sparks = sparksFor(visitsOf(board, defs), events, 'party', (beats) => Math.round(beats * beat), 0, 0, false, 0).filter((c): c is Extract<Cue, { kind: 'spark' }> => c.kind === 'spark');
  const last = Math.max(0, ...sparks.map((s) => s.end));
  // The still path: for each stop, from the middle of the piece before, across the link, to its own middle.
  const middles = middlesOf(board, defs);
  const lines = path.map((visit, n) => {
    const from = visit.parent >= 0 ? middles.get(path[visit.parent].uid) : undefined;
    const points = [from, entries[n].point ?? undefined, middles.get(visit.uid)].filter((p): p is { x: number; y: number } => p !== undefined);
    return { points, power: powerOf(steps[n]?.uid === visit.uid ? steps[n].charge : 0) };
  });
  return { sparks, period: sparks.length > 0 ? last + TRACE_REST : 0, lines };
}

// ---- the endings ----

/**
 * How a fight ended, for the short show after it and before its result (2026-12-12, the owner's "tiered
 * endings"; how each looks is proposed): an ordinary fight won, an elite one, a floor's boss, the last boss, or a defeat.
 */
export type Ending = 'win' | 'elite' | 'boss' | 'last' | 'lost';

/** The endings' times, in milliseconds at normal speed. Proposed. */
export const ENDING = {
  /** The hit-stop as the last hit lands. */
  stop: { win: 120, elite: 200, boss: 260, last: 300, lost: 0 } as Record<Ending, number>,
  /** How long a piece takes to fall off its board, and to be thrown out when a boss's board shatters. */
  drop: 560,
  shatter: 700,
  /** At most this long between one piece falling and the next, and all of them start falling within `spread`. */
  gap: 90,
  spread: 720,
  /** A defeat: the same for the party's sparks going out, one piece after another along the path. */
  fadeGap: 120,
  fadeSpread: 960,
  /** After a floor's boss: "Floor cleared" from `banner` for `bannerFor`, the bar refilling at `refill`, the new row at `row` for `rowFor`. */
  banner: 1000,
  bannerFor: 1700,
  refill: 1350,
  row: 1700,
  rowFor: 700,
  /** How long the show lingers once the last thing has happened. */
  rest: 200,
};

export interface EndingInput {
  /** The fight once played. */
  fight: Fight;
  ending: Ending;
  defs: Defs;
  /** 1 for normal speed, 2 for double. Every time is divided by it. */
  speed?: number;
  /** Someone has asked for less motion: no ending is shown at all. */
  reducedMotion?: boolean;
  /** After a floor's boss that is not the last: the party's health once healed, and the rows its board gains. */
  climb?: { health: number; rows: number } | null;
}

/**
 * The cues of an ending, from its start (time 0), in time order and ending with `end`. A win: the last hit holds still
 * and the enemy's pieces fall off its board, last fired first; an elite fight the same, bigger, with a shake; a boss: its
 * board shatters, then, before the last floor, "Floor cleared", the party's bar refills and its new row slides on; a
 * defeat: the party's sparks go out piece by piece along its path, and the board greys. Nothing under reduced motion.
 */
export function endingOf(input: EndingInput): Cue[] {
  const speed = input.speed ?? 1;
  const ms = (t: number) => Math.round(t / speed);
  const { fight, ending, defs } = input;
  if (input.reducedMotion) return [{ kind: 'end', at: 0 }];
  const cues: Cue[] = [];
  const side: SideName = ending === 'lost' ? 'party' : 'foe';
  const board = side === 'party' ? fight.board : fight.foe;
  const middles = middlesOf(board, defs);
  // The pieces in the order of the path, then any the spark does not reach.
  const order = [...new Set([...pathOf(board, defs).map((v) => v.uid), ...board.placed.map((p) => p.uid)])].filter((uid) => middles.has(uid));
  let t = 0;
  if (ending === 'lost') {
    // Quietly: no flash, no shake. Each piece's spark goes out where it stands, then the board greys.
    const gap = order.length > 0 ? Math.min(ENDING.fadeGap, ENDING.fadeSpread / order.length) : 0;
    order.forEach((uid, k) => {
      const at = ms(200 + k * gap);
      cues.push({ kind: 'fade', at, side, uid });
      cues.push({ kind: 'puff', at, side, ...middles.get(uid)!, why: 'cut' });
    });
    t = ms(200 + order.length * gap + 300);
    cues.push({ kind: 'grey', at: t, side });
    t += ms(500);
  } else {
    const big = ending === 'win' ? 0.5 : 1;
    cues.push({ kind: 'flash', at: 0, side, power: big });
    cues.push({ kind: 'hold', at: 0, ms: ms(ENDING.stop[ending]) });
    if (ending !== 'win') cues.push({ kind: 'shake', at: 0, side, power: ending === 'elite' ? 0.8 : 1 });
    const from = ENDING.stop[ending] + 20;
    if (ending === 'boss' || ending === 'last') {
      // The board shatters: every piece is thrown out from the middle of the board at once.
      const mid = { x: board.width / 2, y: board.height / 2 };
      order.forEach((uid, k) => {
        const m = middles.get(uid)!;
        const v = { x: m.x - mid.x, y: m.y - mid.y };
        const len = Math.hypot(v.x, v.y) || 1;
        const far = 3 + 1.5 * (k % 2);
        const way = len < 0.25 ? { x: k % 2 === 0 ? 1 : -1, y: -1 } : { x: v.x / len, y: v.y / len };
        cues.push({ kind: 'drop', at: ms(from), end: ms(from + ENDING.shatter), side, uid, dx: way.x * far, dy: way.y * far, spin: (k % 2 === 0 ? 1 : -1) * (30 + (k % 4) * 12) });
      });
      t = ms(from + ENDING.shatter);
    } else {
      // The pieces fall off, the last to fire first, as the spark dies back along the path.
      const big = ending === 'elite';
      const fall = [...order].reverse();
      const gap = fall.length > 0 ? Math.min(ENDING.gap, ENDING.spread / fall.length) : 0;
      fall.forEach((uid, k) => {
        const at = from + k * gap;
        cues.push({ kind: 'drop', at: ms(at), end: ms(at + ENDING.drop), side, uid, dx: ((k % 3) - 1) * (big ? 0.6 : 0.35), dy: big ? 3.4 : 2.6, spin: (k % 2 === 0 ? 1 : -1) * (big ? 28 : 14) });
      });
      t = ms(from + Math.max(0, fall.length - 1) * gap + ENDING.drop);
    }
    cues.push({ kind: 'gone', at: t, side });
    const climb = ending === 'boss' ? input.climb : null;
    if (climb) {
      cues.push({ kind: 'banner', at: ms(ENDING.banner), end: ms(ENDING.banner + ENDING.bannerFor), text: 'Floor cleared' });
      const max = fight.party.maxHealth;
      const health = Math.min(max, climb.health);
      if (health > fight.party.health) {
        const gain = health - fight.party.health;
        cues.push({ kind: 'bar', at: ms(ENDING.refill), side: 'party', health, max });
        cues.push({ kind: 'float', at: ms(ENDING.refill), side: 'party', text: `+${gain}`, tone: 'mend', size: Math.min(1, gain / max / FULL), place: health / max });
      }
      if (climb.rows > 0) cues.push({ kind: 'row', at: ms(ENDING.row), end: ms(ENDING.row + ENDING.rowFor), side: 'party', width: fight.board.width, height: fight.board.height, rows: climb.rows });
      t = Math.max(t, ms(ENDING.banner + ENDING.bannerFor));
    }
    t += ms(ENDING.rest);
  }
  cues.push({ kind: 'end', at: t });
  return cues.map((cue, n) => ({ cue, n })).sort((a, b) => a.cue.at - b.cue.at || a.n - b.n).map((x) => x.cue);
}

const EMPTY: Marks = { jamColumns: [], jamRows: [], cutColumns: [], cutRows: [] };

/**
 * The cues that leave the stage as the fight left it, all at time 0: for each side the last bar, block, marks
 * and tally (and, for an ending, an emptied or greyed board and its new rows), the last words, the summary, and the end. What only moves (sparks, fills, numbers, bolts) is left out. For Skip.
 */
export function endState(cues: Cue[]): Cue[] {
  const last = new Map<string, Cue>();
  for (const cue of cues) {
    if (cue.kind === 'bar' || cue.kind === 'block' || cue.kind === 'marks' || cue.kind === 'tally' || cue.kind === 'gone' || cue.kind === 'grey' || cue.kind === 'row') last.set(`${cue.kind} ${cue.side}`, cue);
    else if (cue.kind === 'ticker' || cue.kind === 'result' || cue.kind === 'summary') last.set(cue.kind, cue);
  }
  return [...last.values(), { kind: 'end', at: 0 } as Cue].map((cue) => ({ ...cue, at: 0 }));
}

/** Where the spark comes into each stop on a path: a point on its board, in cells, and the connector it came by. */
interface Entry {
  point: { x: number; y: number } | null;
  glow: PortType | null;
}

/**
 * Each stop on a board's path, when the spark reaches it (in beats, as the rules count it: `reachedAt` in fight.ts) and
 * where it comes in: at an entry's edge, or across the edge between the tab of the piece before and its socket.
 */
export function visitsOf(board: Board, defs: Defs): { path: Visit[]; times: number[]; entries: Entry[]; pieces: Map<string, OnBoard> } {
  const pieces = new Map(onBoard(board, defs).map((p) => [p.uid, p]));
  const path = pathOf(board, defs);
  const times: number[] = [];
  path.forEach((visit, n) => {
    const parent = path[visit.parent];
    times[n] = visit.parent < 0 || !parent ? 0 : times[visit.parent] + crossing(pieces.get(parent.uid)!.cells, parent.entry, visit.exit ?? parent.entry);
  });
  const entries = path.map((visit): Entry => {
    const piece = pieces.get(visit.uid)!;
    const socketAt = (side: keyof typeof STEP) => piece.ports.find((p) => p.kind === 'socket' && p.x === visit.entry.x && p.y === visit.entry.y && p.side === side);
    if (visit.parent < 0 || !visit.exit) {
      // In from an entry: the source the piece's socket faces.
      const source = board.sources.find((s) => s.x === visit.entry.x && s.y === visit.entry.y && socketAt(s.side));
      return { point: source ? edgePoint(source.x, source.y, source.side) : null, glow: source ? socketAt(source.side)!.type : null };
    }
    // Across the edge between the tab's cell and the socket's cell.
    const from = visit.exit;
    const parent = pieces.get(path[visit.parent].uid)!;
    const side = (Object.keys(STEP) as (keyof typeof STEP)[]).find((k) => from.x + STEP[k].dx === visit.entry.x && from.y + STEP[k].dy === visit.entry.y);
    const tab = side ? parent.ports.find((p) => p.kind === 'tab' && p.x === from.x && p.y === from.y && p.side === side) : undefined;
    // A rainbow tab glows with the colour of the socket it links into (white when that is rainbow too, 2026-12-13).
    const glow = tab?.type === RAINBOW && side ? (socketAt(OPPOSITE[side])?.type ?? RAINBOW) : (tab?.type ?? null);
    return { point: side ? edgePoint(from.x, from.y, side) : null, glow };
  });
  return { path, times, entries, pieces };
}

/** Which stop on the path each event of one spark is: the first one not yet claimed of that piece, reached at the event's time. `offset`: when the spark began. */
function claim(events: PieceEvent[], path: Visit[], times: number[], offset: number): number[] {
  const claimed = new Set<number>();
  return events.map((ev) => {
    const n = path.findIndex((visit, k) => visit.uid === ev.step.uid && !claimed.has(k) && times[k] + offset === ev.time);
    if (n >= 0) claimed.add(n);
    return n;
  });
}

/**
 * The spark cues for one spark of one board, whose events are `events` and which began at beat `offset` (the owner's
 * decision of 2026-12-12, "Spread from the socket"). The spark comes into a
 * piece across the edge of the socket that took it and spreads through the piece from that cell: towards each tab that
 * leads on, a spark of its own, all at once, cell by cell by the shortest way (`route`), a beat a cell, leaving across
 * the tab's edge as the next piece is reached, where that piece's sparks carry on. Into a piece that leads nowhere it
 * runs to the piece's farthest cell. So at a split one spark becomes two, and none runs back.
 */
function sparksFor(visits: ReturnType<typeof visitsOf>, events: PieceEvent[], side: SideName, ms: (beats: number) => number, firstId: number, trail: number, puffs: boolean, offset: number): Cue[] {
  if (events.length === 0) return [];
  const { path, times, entries, pieces } = visits;
  const visitOf = claim(events, path, times, offset);
  const reached = new Set(visitOf.filter((n) => n >= 0));
  const cues: Cue[] = [];
  let id = firstId;
  events.forEach((ev, e) => {
    const n = visitOf[e];
    const piece = pieces.get(ev.step.uid);
    if (n < 0 || !piece) return;
    const visit = path[n];
    const at = ev.time;
    const entry = entries[n];
    const spread = spreadFrom(piece.cells, visit.entry);
    const farthest = piece.cells[spread.indexOf(Math.max(...spread))];
    // One way for each piece this one leads on to (that is reached in this spark), or to its farthest cell.
    const kids = path.map((v, m) => ({ v, m })).filter(({ v, m }) => v.parent === n && reached.has(m) && v.exit);
    const ways = kids.length > 0 ? kids.map(({ v, m }) => ({ to: v.exit!, out: entries[m].point, end: times[m] + offset })) : [{ to: farthest, out: null, end: at + ev.takes }];
    for (const way of ways) {
      const cells = route(piece.cells, visit.entry, way.to);
      const track: TrackPoint[] = [];
      if (entry.point) track.push({ t: ms(at), ...entry.point });
      cells.forEach((c, i) => track.push({ t: ms(at + i + 0.5), x: c.x + 0.5, y: c.y + 0.5 }));
      const last = cells[cells.length - 1];
      track.push({ t: ms(way.end), ...(way.out ?? { x: last.x + 0.5, y: last.y + 0.5 }) });
      const sparkId = id++;
      const end = ms(way.end);
      // The trail comes first, so that the spark is drawn with it.
      if (trail > 0) cues.push({ kind: 'trail', at: ms(at), end, side, spark: sparkId, length: trail });
      cues.push({ kind: 'spark', at: ms(at), end, side, id: sparkId, uid: piece.uid, track: tidy(track), dim: !ev.step.fired && ev.step.skipped !== 'fuse', glow: entry.glow, power: powerOf(ev.step.charge) });
    }
    // Where the spark loses its Charge: going into a cut piece, and at the far end of a severed one.
    if (puffs && ev.step.broke === 'cut' && entry.point) cues.push({ kind: 'puff', at: ms(at), side, ...entry.point, why: 'cut' });
    if (puffs && ev.step.severed) cues.push({ kind: 'puff', at: ms(at + ev.takes), side, x: farthest.x + 0.5, y: farthest.y + 0.5, why: 'sever' });
  });
  return cues;
}

/** The middle of a cell's edge. */
function edgePoint(x: number, y: number, side: keyof typeof STEP): { x: number; y: number } {
  return { x: x + 0.5 + STEP[side].dx / 2, y: y + 0.5 + STEP[side].dy / 2 };
}

/**
 * The cells the spark crosses inside a piece from `from` to `to`, both counted, by the shortest way through the
 * piece's own cells, side to side (the rules' `crossing` counts the same cells). Where there are several shortest
 * ways, it keeps straight on first.
 */
export function route(cells: { x: number; y: number }[], from: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number }[] {
  const key = (c: { x: number; y: number }) => `${c.x},${c.y}`;
  const inside = new Set(cells.map(key));
  if (!inside.has(key(from)) || !inside.has(key(to))) return [from];
  const back = new Map<string, { x: number; y: number } | null>([[key(from), null]]);
  const queue = [from];
  for (let q = 0; q < queue.length && !back.has(key(to)); q++) {
    const c = queue[q];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = { x: c.x + dx, y: c.y + dy };
      if (!inside.has(key(n)) || back.has(key(n))) continue;
      back.set(key(n), c);
      queue.push(n);
    }
  }
  const out: { x: number; y: number }[] = [];
  for (let c: { x: number; y: number } | null | undefined = to; c; c = back.get(key(c))) out.unshift(c);
  return out;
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
