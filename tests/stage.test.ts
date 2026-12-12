import { describe, expect, it } from 'vitest';
import { pathOf, playRound, resolveChain, startFight } from '../src/rules';
import type { Fight, FightEvent } from '../src/rules';
import { BIG, direct, endState, FLIGHT, FULL, HOLD, HOLDS, HOP, LINGER, PIECE_BEAT, pointAt, powerOf, SHAKES, TRACE_BEAT, TRACE_REST, traceOf } from '../src/ui/stage/director';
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
/** How long after a piece fires what it does lands, at normal speed. */
const F = Math.round(FLIGHT * B);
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
    // The jam is drawn on the party's board as it lands, a flight after its piece fires, as a beam sweeps its column.
    expect(of(cues, 'marks').map((m) => [m.side, m.at, m.marks.jamColumns])).toEqual([['party', F, [0]]]);
    expect(of(cues, 'sweep').map((m) => [m.side, m.at, m.what, m.line, m.lines])).toEqual([['party', F, 'jam', 'columns', [0]]]);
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
    // Only what stays: no sparks, fills, bolts or numbers; the tally and what the round came to stay.
    expect(new Set(skipped.map((c) => c.kind))).toEqual(new Set(['bar', 'ticker', 'tally', 'summary', 'end']));
    expect(skipped.at(-1)!.kind).toBe('end');
    // The bars end where the round left them.
    const last = (side: string) => of(full, 'bar').filter((b) => b.side === side).at(-1)!.health;
    expect(of(skipped, 'bar').map((b) => [b.side, b.health])).toEqual([
      ['foe', last('foe')],
      ['party', last('party')],
    ]);
    expect(endState(full)).toEqual(skipped);
  });

  it('drops what only moves under reduced motion, keeps the rest, and lands everything as its piece fires', () => {
    const r = round(['se@0,0', 'fork@0,1', 'ne@0,2'], ['bar@0,1', 'blk@2,1', 'jamc@3,1']);
    const full = cuesOf(r);
    const calm = cuesOf(r, { reducedMotion: true });
    const moving = ['trail', 'bolt', 'punch', 'shake', 'hold', 'puff'];
    expect(of(full, 'trail').length).toBe(of(full, 'spark').length);
    expect(of(full, 'bolt').length).toBeGreaterThan(0);
    expect(of(full, 'punch').length).toBe(of(full, 'light').length);
    for (const kind of moving) expect(calm.filter((c) => c.kind === kind)).toEqual([]);
    // The rest is the same, in the same order: the sparks (heads), fills, bars, numbers, marks, tallies and words.
    const kinds = (cues: Cue[]) => cues.filter((c) => !moving.includes(c.kind)).map((c) => c.kind).sort();
    expect(kinds(calm)).toEqual(kinds(full));
    expect(of(calm, 'spark')).toEqual(of(full, 'spark'));
    // Nothing flies, so each bar moves as its piece fires.
    expect(of(calm, 'bar').map((c) => c.at)).toEqual(of(full, 'bar').map((c) => c.at - F));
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
    expect(hit).toEqual([{ kind: 'threat', at: B + F, side: 'party', line: 'columns', lines: [1], outcome: 'hit', width: 8, height: 4 }]);
    const stopped = of(cuesOf(round(['blk@0,1'], ['blk@0,1', 'smashr@1,1'])), 'threat');
    expect(stopped.map((c) => [c.outcome, c.line, c.lines, c.guard])).toEqual([['stopped', 'rows', [1], 'blk']]);
    // It flies from the smash down to the middle of its lines on the party's board.
    const bolt = of(cuesOf(round(['ee@0,1'], ['blk@0,1', 'smashc@1,1'])), 'bolt').find((b) => b.uid === 'smashc')!;
    expect([bolt.onto, bolt.target, bolt.tone, bolt.to, bolt.at, bolt.end]).toEqual(['lanes', 'party', 'damage', { x: 1.5, y: 2 }, B, B + F]);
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

describe('the spark show', () => {
  it('flies what a piece does from it to where it lands, and lands it a flight later', () => {
    const cues = cuesOf(round(['ee@0,1', 'blk@1,1'], []));
    const bolts = of(cues, 'bolt');
    expect(bolts.map((b) => [b.uid, b.side, b.onto, b.target, b.tone, b.at, b.end])).toEqual([
      ['ee', 'party', 'bar', 'foe', 'damage', 0, F],
      ['blk', 'party', 'block', 'party', 'block', B, B + F],
    ]);
    // From the middle of the piece, in cells of its own board.
    expect(bolts[0].from).toEqual({ x: 0.5, y: 1.5 });
    // The hit shows on the enemy's bar as it lands, and the block counter pops as it goes up.
    expect(of(cues, 'bar').map((c) => [c.side, c.at])).toEqual([['foe', F]]);
    expect(of(cues, 'float').map((c) => [c.side, c.at, c.tone])).toEqual([['foe', F, 'hurt']]);
    expect(of(cues, 'block').map((c) => [c.side, c.at, c.value > 0, c.gain])).toEqual([['party', B + F, true, true]]);
  });

  it('sizes a hit by its share of the full health of the side it lands on, and shakes and holds only for big ones', () => {
    // The same hit on a strong enemy, a weaker one and a weak one.
    const at = (health: number) => {
      const fight = startFight(board(1, ['ee@0,1']), testEnemy(health), rules, defs, { foe: board(1, []) });
      const cues = direct({ fight, events: playRound(fight, defs, rules).events, defs });
      const lost = fight.enemy.health - of(cues, 'bar')[0].health;
      return { share: lost / fight.enemy.maxHealth, float: of(cues, 'float')[0], shake: of(cues, 'shake'), hold: of(cues, 'hold') };
    };
    const strong = at(100000);
    const middling = at(Math.round(1000 * 0.1));
    const weak = at(1);
    expect(strong.share).toBeLessThan(SHAKES);
    expect(strong.float.size).toBeCloseTo(strong.share / FULL, 9);
    expect(strong.shake).toEqual([]);
    expect(strong.hold).toEqual([]);
    expect(middling.float.size).toBeGreaterThan(strong.float.size);
    expect(weak.float.size).toBe(1);
    expect(weak.shake.map((s) => [s.side, s.power])).toEqual([['foe', 1]]);
    expect(weak.share).toBeGreaterThanOrEqual(BIG);
    expect(weak.hold.map((h) => h.ms)).toEqual([HOLD.most]);
    // The number sits where what is left of the bar ends.
    expect(weak.float.place).toBe(0);
  });

  it('holds the show only a few times a round, and for less time at double speed', () => {
    const many = Array.from({ length: 6 }, (_, k) => `ee${k ? `#${k + 1}` : ''}@${k},1`);
    const fight = startFight(board(1, many), testEnemy(40), rules, defs, { foe: board(1, []) });
    const events = playRound(fight, defs, rules).events;
    const one = of(direct({ fight, events, defs }), 'hold');
    expect(one.length).toBeGreaterThan(0);
    expect(one.length).toBeLessThanOrEqual(HOLDS);
    const two = of(direct({ fight, events, defs, speed: 2 }), 'hold');
    expect(two.length).toBe(one.length);
    two.forEach((h, k) => expect(Math.abs(h.ms - one[k].ms / 2)).toBeLessThanOrEqual(1));
  });

  it('counts up what each side loses to hits this round, and sums it once the round is over', () => {
    const r = round(ROW, ['bar@0,1', 'ee@2,1']);
    const cues = cuesOf(r);
    const bars = of(cues, 'bar');
    const lostBy = (side: 'party' | 'foe') => (side === 'foe' ? r.fight.enemy.health : r.fight.party.health) - bars.filter((b) => b.side === side).at(-1)!.health;
    const tallies = (side: 'party' | 'foe') => of(cues, 'tally').filter((c) => c.side === side).map((c) => c.value);
    // It only goes up, and ends at what the side lost in the round.
    for (const side of ['party', 'foe'] as const) {
      const t = tallies(side);
      t.forEach((v, k) => k > 0 && expect(v).toBeGreaterThan(t[k - 1]));
      expect(t.at(-1)).toBe(lostBy(side));
    }
    const summary = of(cues, 'summary');
    expect(summary).toEqual([{ kind: 'summary', at: cues.at(-1)!.at, dealt: lostBy('foe'), took: lostBy('party') }]);
    // Said after the round, never before: it is the cue before the end.
    expect(cues.at(-2)!.kind).toBe('summary');
  });

  it('does not count fatigue in the tally', () => {
    const fatigue = { from: 1, percent: 5, percentPerRound: 5 };
    const cues = cuesOf(round(['ee@0,1'], [], { fatigue }));
    const tally = of(cues, 'tally').filter((c) => c.side === 'foe');
    const pieceHit = of(cues, 'bar').filter((b) => b.side === 'foe')[0];
    expect(of(cues, 'fatigue').length).toBe(2);
    expect(tally.map((c) => c.value)).toEqual([round(['ee@0,1'], [], { fatigue }).fight.enemy.health - pieceHit.health]);
  });

  it('punches each piece a little harder than the one before it on its board', () => {
    const punches = of(cuesOf(round(ROW, ROW)), 'punch');
    for (const side of ['party', 'foe'] as const) {
      const p = punches.filter((c) => c.side === side);
      expect(p.map((c) => c.uid)).toEqual(['ee', 'ee#2', 'ee#3']);
      p.forEach((c, k) => k > 0 && expect(c.power).toBeGreaterThan(p[k - 1].power));
    }
  });

  it('grows the spark with the Charge it brings into each piece', () => {
    const sparks = of(cuesOf(round(ROW, [])), 'spark');
    expect(sparks.map((s) => s.power)).toEqual([powerOf(0), powerOf(1), powerOf(2)]);
    expect(powerOf(0)).toBe(0);
    expect(powerOf(100)).toBe(1);
  });

  it('puffs where a cut takes the spark\'s Charge and where a sever drains it', () => {
    // The enemy cuts row 2 at once: the party's pieces reached after that there lose their Charge, where the spark comes in.
    const cut = of(cuesOf(round(ROW, ['cutr@0,1'])), 'puff');
    expect(cut.map((p) => [p.side, p.why, p.at, p.x, p.y])).toEqual([
      ['party', 'cut', B, 1, 1.5],
      ['party', 'cut', 2 * B, 2, 1.5],
    ]);
    // The enemy severs row 2 at once: the party's next piece there fires, and the spark goes on with no Charge (2026-12-12: a sever only slows).
    const sever = cuesOf(round(ROW, ['sevr@0,1']));
    expect(of(sever, 'spark').filter((s) => s.side === 'party').map((s) => s.uid)).toEqual(['ee', 'ee#2', 'ee#3']);
    expect(of(sever, 'puff').map((p) => [p.side, p.why, p.at])).toEqual([['party', 'sever', 2 * B]]);
    // Not under reduced motion.
    expect(of(cuesOf(round(ROW, ['sevr@0,1']), { reducedMotion: true }), 'puff')).toEqual([]);
  });

  it('flickers the bar of a side that pays for burn or thorns', () => {
    // The enemy burns the party at once; each party piece that fires after that costs the party.
    const stings = of(cuesOf(round(ROW, ['burn@0,1'])), 'sting');
    expect(stings.length).toBeGreaterThan(0);
    expect(stings.every((s) => s.side === 'party' && s.what === 'burn')).toBe(true);
  });
});

describe('the arranging trace', () => {
  const traceFor = (entries: string[]) => {
    const b = board(1, entries);
    return { b, ...traceOf(b, defs, resolveChain(b, defs, rules)) };
  };

  it('runs a spark through the board in the order of its path, by distance, branch by branch', () => {
    const { b, sparks, period } = traceFor(['bar@0,1', 'fork@2,1', 'se@2,0', 'ne@2,2', 'ee@3,0']);
    const path = pathOf(b, defs);
    expect(sparks.map((s) => s.uid)).toEqual(path.map((v) => v.uid));
    // Reached a beat for each cell crossed: the fork after the two-cell bar, both its branches at once.
    const reached = (uid: string) => sparks.find((s) => s.uid === uid)!;
    expect(reached('bar').at).toBe(0);
    expect(pointAt(reached('fork').track, 2 * TRACE_BEAT)).toEqual({ x: 2, y: 1.5 });
    expect(reached('se').at).toBe(reached('ne').at);
    // It starts again after a pause once the last spark has run.
    expect(period).toBe(Math.max(...sparks.map((s) => s.end)) + TRACE_REST);
  });

  it('glows brighter as Charge grows along a branch, and says nothing more', () => {
    const { b, sparks } = traceFor(ROW);
    const steps = resolveChain(b, defs, rules);
    expect(sparks.map((s) => s.power)).toEqual(steps.map((s) => powerOf(s.charge)));
    expect(sparks[2].power).toBeGreaterThan(sparks[0].power);
    // Nothing is dimmed and nothing about amounts or the enemy is in it: only where the spark goes and how bright it is.
    for (const s of sparks) {
      expect(s.dim).toBe(false);
      expect(Object.keys(s).sort()).toEqual(['at', 'dim', 'end', 'glow', 'id', 'kind', 'power', 'side', 'track', 'uid']);
    }
  });

  it('gives the path still, for less motion: from the piece before, through the link, to the middle of each piece', () => {
    const { lines } = traceFor(ROW);
    expect(lines.map((l) => l.points)).toEqual([
      [{ x: 0, y: 1.5 }, { x: 0.5, y: 1.5 }],
      [{ x: 0.5, y: 1.5 }, { x: 1, y: 1.5 }, { x: 1.5, y: 1.5 }],
      [{ x: 1.5, y: 1.5 }, { x: 2, y: 1.5 }, { x: 2.5, y: 1.5 }],
    ]);
    expect(lines.map((l) => l.power)).toEqual([powerOf(0), powerOf(1), powerOf(2)]);
  });

  it('is empty for a board the spark does not reach', () => {
    expect(traceFor(['ee@3,3']).sparks).toEqual([]);
    expect(traceFor([]).period).toBe(0);
  });
});
