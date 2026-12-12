// The director: it turns a round that the rules have played into cues, plain
// data with a time in milliseconds, which the player (player.ts) then plays
// against the stage (stage.ts). It holds no DOM and no rules of its own: what
// happens and when comes from the round's events (`time` and `takes`, in
// beats), and where the spark goes comes from the rules' path (`pathOf`). So
// the cues keep the rules' time exactly, and another front end (a Godot port,
// a sound layer) could replay them.
//
// To show something new in a round, add a kind of cue here, make it in
// `direct`, and give it a case in the player's `apply`. A kind of event the
// director does not know is passed over.

import { linksOf, onBoard, pathOf, STEP } from '../../rules';
import type { Board, Connector, Defs, Fight, FightEvent, FightResult, Marks, Port, SideName } from '../../rules';
import { DEPTH } from '../draw';

/** How long the spark takes to cross one cell of a piece at normal speed, in milliseconds. */
export const PIECE_BEAT = 480;

/** How long the spark takes to run along a link from one piece into the next, as a share of a beat. */
export const HOP = 0.3;

/** How long the words for fatigue and for the end of the fight stay up, in milliseconds at normal speed. */
export const LINGER = 1100;

/** How much of the spark's way the trail behind it covers, in milliseconds at normal speed. */
export const TRAIL = 140;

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
  | { kind: 'spark'; at: number; end: number; side: SideName; id: number; uid: string; track: TrackPoint[]; dim: boolean; glow: Connector | null }
  /** A short fading trail behind spark `spark`, `length` milliseconds of its way long. Left out under reduced motion. */
  | { kind: 'trail'; at: number; end: number; side: SideName; spark: number; length: number }
  /** A piece fires: its fill runs from left to right until `end`, the time the spark takes to cross it. */
  | { kind: 'light'; at: number; end: number; side: SideName; uid: string }
  /** A piece the spark reaches that does not fire. It gets no fill. */
  | { kind: 'fizzle'; at: number; side: SideName; uid: string; why: 'jam' | 'stagger' }
  /**
   * A threat lands on a board (2026-12-12): a smash that hits or that a guard stops, or a sever. The lines it aims at
   * flash on the board it lands on (`side`), which is `width` by `height` cells. Its amount shows where it hits, on the bar.
   */
  | { kind: 'threat'; at: number; side: SideName; line: 'columns' | 'rows'; lines: number[]; outcome: 'hit' | 'stopped' | 'sever'; width: number; height: number }
  /** The jams and cuts on a board change: draw them. */
  | { kind: 'marks'; at: number; side: SideName; marks: Marks }
  /** A health bar moves. */
  | { kind: 'bar'; at: number; side: SideName; health: number; max: number }
  /** A block counter changes. */
  | { kind: 'block'; at: number; side: SideName; value: number }
  /** A number rises off a health bar: what that side lost or gained at this moment. */
  | { kind: 'float'; at: number; side: SideName; text: string; tone: 'hurt' | 'mend' }
  /** What the ticker says from now on: one line for each thing that happened at this moment. */
  | { kind: 'ticker'; at: number; lines: { side: SideName | null; text: string }[] }
  /** Fatigue takes its share from a side. Its bar, number and words come as cues of their own. */
  | { kind: 'fatigue'; at: number; side: SideName; amount: number }
  /** The fight is over. */
  | { kind: 'result'; at: number; result: FightResult }
  /** The round is over: everything stops. Always the last cue. */
  | { kind: 'end'; at: number };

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
  /** Someone has asked for less motion: no trails. */
  reducedMotion?: boolean;
  /** Only the end state: the cues that leave the stage as the round left it, all at once. */
  skip?: boolean;
  /** The words for an event, for the ticker. Without it the ticker cues carry no lines. */
  line?: (ev: FightEvent) => string;
}

/** The cues for a round, in time order. */
export function direct(input: DirectorInput): Cue[] {
  const beat = (input.beat ?? PIECE_BEAT) / (input.speed ?? 1);
  const { fight, events } = input;
  const line = input.line;
  const cues: Cue[] = [];
  const ms = (beats: number) => Math.round(beats * beat);

  // ---- the sparks: where each piece event sits on its board's path ----
  for (const side of ['party', 'foe'] as SideName[]) {
    const board = side === 'party' ? fight.board : fight.foe;
    const mine = events.filter((ev): ev is PieceEvent => ev.type === 'piece' && ev.side === side);
    cues.push(...sparksFor(board, input.defs, mine, side, ms, cues.filter((c) => c.kind === 'spark').length, input.reducedMotion === true ? 0 : Math.round(TRAIL / (input.speed ?? 1))));
  }

  // ---- the moments: what is shown together, at the times the playback has always kept ----
  const before = {
    health: { party: fight.party.health, foe: fight.enemy.health } as Record<SideName, number>,
    block: { party: 0, foe: 0 } as Record<SideName, number>,
    marks: { party: JSON.stringify(EMPTY), foe: JSON.stringify(EMPTY) } as Record<SideName, string>,
  };
  const max: Record<SideName, number> = { party: fight.party.maxHealth, foe: fight.enemy.maxHealth };
  let t = 0;
  let i = 0;
  let ends = 0;
  /** The bars, block counters and numbers for a moment. */
  const state = (at: number, health: Record<SideName, number>, block: Record<SideName, number> | null) => {
    for (const side of ['foe', 'party'] as SideName[]) {
      if (health[side] !== before.health[side]) {
        cues.push({ kind: 'bar', at, side, health: health[side], max: max[side] });
        const change = health[side] - before.health[side];
        cues.push({ kind: 'float', at, side, text: change < 0 ? `-${-change}` : `+${change}`, tone: change < 0 ? 'hurt' : 'mend' });
        before.health[side] = health[side];
      }
      if (block && block[side] !== before.block[side]) {
        cues.push({ kind: 'block', at, side, value: block[side] });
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
      t = Math.max(t, ms(first.time));
      cues.push({ kind: 'ticker', at: t, lines: words(moment) });
      for (const ev of moment) cues.push({ kind: 'fatigue', at: t, side: ev.side, amount: ev.amount });
      const last = moment[moment.length - 1];
      state(t, { party: last.partyHealth, foe: last.enemyHealth }, null);
      t += Math.round(LINGER / (input.speed ?? 1));
      continue;
    }
    if (first.type !== 'piece') {
      if (first.type === 'result') {
        cues.push({ kind: 'ticker', at: t, lines: words([first]) });
        cues.push({ kind: 'result', at: t, result: first.result });
        t += Math.round(LINGER / (input.speed ?? 1));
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
    cues.push({ kind: 'ticker', at: t, lines: words(moment) });
    // Each piece fills as its spark crosses it. One that does not fire gets no fill.
    for (const ev of moment) {
      if (ev.step.fired) cues.push({ kind: 'light', at: t, end: ms(ev.time + ev.takes), side: ev.side, uid: ev.step.uid });
      // A countdown piece that waits is crossed, and neither fills nor fizzles.
      else if (ev.step.skipped !== 'fuse') cues.push({ kind: 'fizzle', at: t, side: ev.side, uid: ev.step.uid, why: ev.step.skipped === 'stagger' ? 'stagger' : 'jam' });
      // Its smash or sever lands on the other board, in the lines it aims at.
      const target: SideName = ev.side === 'party' ? 'foe' : 'party';
      const onto = target === 'party' ? fight.board : fight.foe;
      for (const r of ev.step.results) {
        if ((r.kind !== 'smash' && r.kind !== 'sever') || !r.line) continue;
        const outcome = r.kind === 'sever' ? 'sever' : r.guard ? 'stopped' : 'hit';
        cues.push({ kind: 'threat', at: t, side: target, line: r.line, lines: r.at ?? [], outcome, width: onto.width, height: onto.height });
      }
    }
    const last = moment[moment.length - 1];
    // A jam or a cut shows on the board it lands on from the moment its piece fires.
    for (const side of ['party', 'foe'] as SideName[]) {
      const marks = side === 'party' ? last.partyMarks : last.foeMarks;
      const key = JSON.stringify(marks);
      if (key !== before.marks[side]) cues.push({ kind: 'marks', at: t, side, marks });
      before.marks[side] = key;
    }
    state(t, { party: last.partyHealth, foe: last.enemyHealth }, { party: last.partyBlock, foe: last.enemyBlock });
    ends = Math.max(ends, ...moment.map((ev) => ev.time + ev.takes));
    // Wait for the next pieces to be reached; after the last ones, for the sparks to finish crossing them.
    const next = events[i];
    t = next?.type === 'piece' || next?.type === 'fatigue' ? ms(next.time) : next ? ms(first.time + 1) : ms(ends);
  }
  cues.push({ kind: 'end', at: t });

  // Nothing runs past the end of the round.
  for (const cue of cues) if ('end' in cue) cue.end = Math.min(cue.end, t);
  const sorted = cues.map((cue, n) => ({ cue, n })).sort((a, b) => a.cue.at - b.cue.at || a.n - b.n).map((x) => x.cue);
  return input.skip ? endState(sorted) : sorted;
}

const EMPTY: Marks = { jamColumns: [], jamRows: [], cutColumns: [], cutRows: [] };

/**
 * The cues that leave the stage as the round left it, all at time 0: for each side the last bar, block counter and
 * marks, the last words, and the end. What only moves (sparks, fills, numbers) is left out. For Skip.
 */
export function endState(cues: Cue[]): Cue[] {
  const last = new Map<string, Cue>();
  for (const cue of cues) {
    if (cue.kind === 'bar' || cue.kind === 'block' || cue.kind === 'marks') last.set(`${cue.kind} ${cue.side}`, cue);
    else if (cue.kind === 'ticker' || cue.kind === 'result') last.set(cue.kind, cue);
  }
  return [...last.values(), { kind: 'end', at: 0 } as Cue].map((cue) => ({ ...cue, at: 0 }));
}

/**
 * The spark cues for one board: one for each piece event, placed on the path. A piece's spark starts on the piece
 * before it, a hop before it is reached, runs along the link into its socket, then rides the leading edge of its fill.
 * Where a piece leads on to others, its own spark stops a hop before the end and theirs carry on from there, so at
 * a split one spark becomes two.
 */
function sparksFor(board: Board, defs: Defs, events: PieceEvent[], side: SideName, ms: (beats: number) => number, firstId: number, trail: number): Cue[] {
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
    cues.push({ kind: 'spark', at: ms(start), end, side, id: sparkId, uid: piece.uid, track: tidy(track), dim: !ev.step.fired && ev.step.skipped !== 'fuse', glow: entry.glow });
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
