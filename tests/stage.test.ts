import { describe, expect, it } from 'vitest';
import { playRound, startFight } from '../src/rules';
import type { Fight, FightEvent } from '../src/rules';
import { direct, endState, HOP, LINGER, PIECE_BEAT, pointAt } from '../src/ui/stage/director';
import type { Cue, DirectorInput } from '../src/ui/stage/director';
import { DEPTH } from '../src/ui/draw';
import { board, testDefs as defs, testEnemy, testRules as rules } from './helpers';

/** A fight between two boards written out in full, and its first round. */
function round(party: string[], foe: string[], extra: Partial<Fight> = {}): { fight: Fight; events: FightEvent[] } {
  const fight = { ...startFight(board(1, party), testEnemy(1000), rules, defs, { foe: board(1, foe) }), ...extra };
  return { fight, events: playRound(fight, defs, rules).events };
}
const cuesOf = (r: { fight: Fight; events: FightEvent[] }, more: Partial<DirectorInput> = {}) => direct({ ...r, defs, line: (ev) => ev.type, ...more });
const of = <K extends Cue['kind']>(cues: Cue[], kind: K) => cues.filter((c): c is Extract<Cue, { kind: K }> => c.kind === kind);
const B = PIECE_BEAT;
// One player: the spark enters from the west at 0,1.
const ROW = ['ee@0,1', 'ee#2@1,1', 'ee#3@2,1'];

describe('the director', () => {
  it('gives the cues in time order, ending with the end of the round', () => {
    const cues = cuesOf(round(ROW, ['bar@0,1', 'ee@2,1']));
    expect(cues.length).toBeGreaterThan(5);
    cues.forEach((c, i) => {
      if (i > 0) expect(c.at).toBeGreaterThanOrEqual(cues[i - 1].at);
    });
    expect(cues.at(-1)!.kind).toBe('end');
    // The last piece, a one-cell piece reached on the third beat, has been crossed when the round ends.
    expect(cues.at(-1)!.at).toBe(3 * B);
  });

  it('lights a piece from when the spark reaches it for as many beats as it has cells', () => {
    const lights = of(cuesOf(round(['bar@0,1', 'ee@2,1'], [])), 'light');
    expect(lights.map((l) => [l.uid, l.at, l.end])).toEqual([
      ['bar', 0, 2 * B],
      ['ee', 2 * B, 3 * B],
    ]);
  });

  it('halves every time at double speed', () => {
    const r = round(ROW, ['bar@0,1', 'ee@2,1']);
    const one = cuesOf(r);
    const two = cuesOf(r, { speed: 2 });
    expect(two.map((c) => c.kind)).toEqual(one.map((c) => c.kind));
    two.forEach((c, i) => {
      expect(c.at).toBe(one[i].at / 2);
      if ('end' in c) expect(c.end).toBe((one[i] as typeof c).end / 2);
    });
  });

  it('gives pieces reached at the same time cues at the same time, on both boards', () => {
    const lights = of(cuesOf(round(ROW, ROW)), 'light');
    for (const uid of ['ee', 'ee#2', 'ee#3']) {
      const both = lights.filter((l) => l.uid === uid);
      expect(both.map((l) => l.side)).toEqual(['party', 'foe']);
      expect(both[0].at).toBe(both[1].at);
    }
    // One line on the ticker for each side.
    expect(of(cuesOf(round(ROW, ROW)), 'ticker')[0].lines.map((l) => l.side)).toEqual(['party', 'foe']);
  });

  it('runs one spark along each link, from the piece before into the socket, and keeps it on the fill', () => {
    const sparks = of(cuesOf(round(['ee@0,1', 'ee#2@1,1'], [])), 'spark');
    expect(sparks.map((s) => s.uid)).toEqual(['ee', 'ee#2']);
    const [first, second] = sparks;
    // In from the entry, at the left edge of row 2.
    expect(first.track[0]).toEqual({ t: 0, x: 0, y: 1.5 });
    // The first stops a hop short of the end of its piece, and the second carries on from there.
    expect(first.end).toBe(Math.round((1 - HOP) * B));
    expect(second.at).toBe(first.end);
    expect(pointAt(second.track, second.at)).toEqual(pointAt(first.track, first.end));
    // It passes the link, on the edge between the two pieces, just as the second piece is reached.
    expect(pointAt(second.track, B)).toEqual({ x: 1, y: 1.5 });
    // Half way across the second piece it is on the edge of the fill, half way across the piece's outline, whose tab
    // sticks out on the right.
    const p = pointAt(second.track, 1.5 * B);
    expect(p.x).toBeCloseTo(1 + (1 + DEPTH) / 2, 9);
    expect(p.y).toBe(1.5);
    // The last piece's spark rides to the tip of its tab.
    expect(pointAt(second.track, second.end).x).toBeCloseTo(2 + DEPTH, 9);
  });

  it('becomes two sparks at once at a split', () => {
    // The fork sends the spark north and south; both pieces are reached on the second beat.
    const sparks = of(cuesOf(round(['se@0,0', 'fork@0,1', 'ne@0,2'], [])), 'spark');
    const after = sparks.filter((s) => s.uid !== 'fork');
    expect(after.map((s) => s.uid).sort()).toEqual(['ne', 'se']);
    expect(after[0].at).toBe(after[1].at);
    // Both leave the fork from the same point and part on the way to its two tabs.
    expect(pointAt(after[0].track, after[0].at)).toEqual(pointAt(after[1].track, after[1].at));
    expect(pointAt(after[0].track, B)).not.toEqual(pointAt(after[1].track, B));
  });

  it('fizzles a jammed piece: no fill, and the spark crosses it dimmed', () => {
    // The enemy jams column 1 on the first beat; the party's piece there is reached on the second.
    const cues = cuesOf(round(['bend@0,1', 'ne@0,2'], ['jamc@0,1']));
    expect(of(cues, 'fizzle').map((f) => [f.side, f.uid, f.why])).toEqual([['party', 'ne', 'jam']]);
    expect(of(cues, 'light').filter((l) => l.side === 'party').map((l) => l.uid)).toEqual(['bend']);
    expect(of(cues, 'spark').find((s) => s.uid === 'ne')!.dim).toBe(true);
    expect(of(cues, 'spark').find((s) => s.uid === 'bend')!.dim).toBe(false);
    // The jam is drawn on the party's board as it lands.
    expect(of(cues, 'marks').map((m) => [m.side, m.at, m.marks.jamColumns])).toEqual([['party', 0, [0]]]);
  });

  it('brings fatigue once the last piece has been crossed', () => {
    const fatigue = { from: 1, percent: 5, percentPerRound: 5 };
    const cues = cuesOf(round(['bar@0,1', 'ee@2,1'], ['ee@0,1'], { fatigue }));
    const lands = of(cues, 'fatigue');
    expect(lands.map((f) => f.side)).toEqual(['foe', 'party']);
    const lastLight = Math.max(...of(cues, 'light').map((l) => l.end));
    expect(lands[0].at).toBe(lastLight);
    expect(cues.at(-1)!.at).toBe(lastLight + LINGER);
  });

  it('gives only the end state when skipping', () => {
    const r = round(ROW, ['bar@0,1', 'ee@2,1']);
    const full = cuesOf(r);
    const skipped = cuesOf(r, { skip: true });
    expect(skipped.every((c) => c.at === 0)).toBe(true);
    // Only what stays: no sparks, fills or numbers.
    expect(new Set(skipped.map((c) => c.kind))).toEqual(new Set(['bar', 'ticker', 'end']));
    expect(skipped.at(-1)!.kind).toBe('end');
    // The bars end where the round left them.
    const last = (side: string) => of(full, 'bar').filter((b) => b.side === side).at(-1)!.health;
    expect(of(skipped, 'bar').map((b) => [b.side, b.health])).toEqual([
      ['foe', last('foe')],
      ['party', last('party')],
    ]);
    expect(endState(full)).toEqual(skipped);
  });

  it('drops the trails and keeps the rest under reduced motion', () => {
    const r = round(['se@0,0', 'fork@0,1', 'ne@0,2'], ['bar@0,1']);
    const full = cuesOf(r);
    const calm = cuesOf(r, { reducedMotion: true });
    expect(of(full, 'trail').length).toBe(of(full, 'spark').length);
    expect(of(calm, 'trail')).toEqual([]);
    expect(calm).toEqual(full.filter((c) => c.kind !== 'trail'));
  });

  it('passes over an event it does not know', () => {
    const r = round(ROW, []);
    const odd = { type: 'threat', side: 'foe', time: 0 } as unknown as FightEvent;
    expect(cuesOf({ ...r, events: [odd, ...r.events] })).toEqual(cuesOf(r));
  });
});

describe('the director and threats', () => {
  it('flashes the lines a smash lands on, on the board it lands on, as it fires: a hit, or stopped by a guard', () => {
    const hit = of(cuesOf(round(['ee@0,1'], ['blk@0,1', 'smashc@1,1'])), 'threat');
    expect(hit).toEqual([{ kind: 'threat', at: B, side: 'party', line: 'columns', lines: [1], outcome: 'hit', width: 8, height: 4 }]);
    const stopped = of(cuesOf(round(['blk@0,1'], ['blk@0,1', 'smashr@1,1'])), 'threat');
    expect(stopped.map((c) => [c.outcome, c.line, c.lines])).toEqual([['stopped', 'rows', [1]]]);
    // The flash only moves: Skip leaves none behind.
    expect(of(cuesOf(round(['ee@0,1'], ['blk@0,1', 'smashc@1,1']), { skip: true }), 'threat')).toEqual([]);
  });

  it('crosses a countdown piece that waits with a spark that is not dimmed, and neither lights nor fizzles it', () => {
    const cues = cuesOf(round([], ['fuse2@0,1', 'ee@1,1']));
    expect(of(cues, 'fizzle')).toEqual([]);
    expect(of(cues, 'light').map((c) => c.uid)).toEqual(['ee']);
    expect(of(cues, 'spark').find((c) => c.uid === 'fuse2')!.dim).toBe(false);
  });
});
