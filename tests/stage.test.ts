import { describe, expect, it } from 'vitest';
import { pathOf, playFight, resolveChain, startFight } from '../src/rules';
import type { Fight, FightEvent } from '../src/rules';
import { BIG, direct, endingOf, ENDING, endState, FLIGHT, FULL, HOLD, HOLDS, LINGER, PIECE_BEAT, pointAt, powerOf, route, SHAKES, TRACE_BEAT, TRACE_REST, traceOf } from '../src/ui/stage/director';
import type { Cue, DirectorInput } from '../src/ui/stage/director';
import { board, testDefs as defs, firstSparks, testEnemy, testRules as rules } from './helpers';
const playRound = (f: Fight, _defs = defs, _rules = rules) => firstSparks(f);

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
const ROW = ['ee@0,1', 'ee#2@2,1', 'ee#3@4,1'];

describe('the director', () => {
  it('gives the cues in time order, ending with the end of the round', () => {
    const cues = cuesOf(round(ROW, ['bar@0,1', 'ee@3,1']));
    expect(cues.length).toBeGreaterThan(5);
    cues.forEach((c, i) => {
      if (i > 0) expect(c.at).toBeGreaterThanOrEqual(cues[i - 1].at);
    });
    expect(cues.at(-1)!.kind).toBe('end');
    // The last piece, a two-cell piece reached at beat 4, has been crossed when the round ends.
    expect(cues.at(-1)!.at).toBe(6 * B);
  });

  it('lights a piece from when the spark reaches it for as many beats as it has cells', () => {
    const lights = of(cuesOf(round(['bar@0,1', 'ee@3,1'], [])), 'light');
    expect(lights.map((l) => [l.uid, l.at, l.end])).toEqual([
      ['bar', 0, 3 * B],
      ['ee', 3 * B, 5 * B],
    ]);
  });

  it('halves every time at double speed', () => {
    const r = round(ROW, ['bar@0,1', 'ee@3,1']);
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

  it('runs the spark across each piece from the socket it came in by, and on across the link into the next', () => {
    const sparks = of(cuesOf(round(['ee@0,1', 'ee#2@2,1'], [])), 'spark');
    expect(sparks.map((s) => s.uid)).toEqual(['ee', 'ee#2']);
    const [first, second] = sparks;
    // In from the entry, at the left edge of row 2, through the middle of its socket square and its tab square, out
    // across the link as the next is reached.
    expect(first.track[0]).toEqual({ t: 0, x: 0, y: 1.5 });
    expect(pointAt(first.track, B / 2)).toEqual({ x: 0.5, y: 1.5 });
    expect(pointAt(first.track, 1.5 * B)).toEqual({ x: 1.5, y: 1.5 });
    expect(first.end).toBe(2 * B);
    expect(pointAt(first.track, 2 * B)).toEqual({ x: 2, y: 1.5 });
    // The second carries on from there; it leads nowhere, so it runs to its farthest cell and stops there.
    expect(second.at).toBe(2 * B);
    expect(second.track[0]).toEqual({ t: 2 * B, x: 2, y: 1.5 });
    expect(pointAt(second.track, second.end)).toEqual({ x: 3.5, y: 1.5 });
  });

  it('splits inside the piece: a spark towards each tab at once, from the socket, with no run back', () => {
    // The fork sends the spark up and down from its middle cell; both pieces are reached two beats on.
    const sparks = of(cuesOf(round(['fork@0,1', 'ee#2@1,0', 'ee#3@1,2'], [])), 'spark');
    const fork = sparks.filter((s) => s.uid === 'fork');
    expect(fork).toHaveLength(2);
    expect(fork.map((s) => [s.at, s.end])).toEqual([[0, 2 * B], [0, 2 * B]]);
    expect(pointAt(fork[0].track, 0)).toEqual(pointAt(fork[1].track, 0));
    // One leaves its top tab square, the other its bottom one, each across the east edge, at the same moment.
    expect(fork.map((s) => pointAt(s.track, 2 * B)).sort((p, q) => p.y - q.y)).toEqual([{ x: 1, y: 0.5 }, { x: 1, y: 2.5 }]);
    const after = sparks.filter((s) => s.uid !== 'fork');
    expect(after.map((s) => [s.uid, s.at]).sort()).toEqual([['ee#2', 2 * B], ['ee#3', 2 * B]]);
  });

  it('sends a branch whose tab is beside the socket sooner than one across the piece', () => {
    // The tee, three cells in row 1 and one above its socket square, lists its far east tab square first; its other
    // tab square is the cell above the socket square.
    const r = round(['tee@0,1', 'ee#2@1,0', 'ee@3,1'], []);
    const ev = r.events.filter((e): e is Extract<FightEvent, { type: 'piece' }> => e.type === 'piece').map((e) => [e.step.uid, e.time, e.takes]);
    expect(ev).toEqual([['tee', 0, 3], ['ee#2', 2, 2], ['ee', 3, 2]]);
    const tee = of(cuesOf(r), 'spark').filter((s) => s.uid === 'tee');
    expect(tee.map((s) => s.end).sort((p, q) => p - q)).toEqual([2 * B, 3 * B]);
    // The near branch goes straight up out of the socket's cell and leaves east: it never runs back.
    const near = tee.find((s) => s.end === 2 * B)!;
    expect(Math.max(...near.track.map((p) => p.x))).toBeLessThanOrEqual(1);
    expect(pointAt(near.track, 2 * B)).toEqual({ x: 1, y: 0.5 });
    // The far one crosses all three cells, one a beat, and leaves across the east edge.
    const far = tee.find((s) => s.end === 3 * B)!;
    expect(pointAt(far.track, 1.5 * B)).toEqual({ x: 1.5, y: 1.5 });
    expect(pointAt(far.track, 3 * B)).toEqual({ x: 3, y: 1.5 });
    // Each x along the way only grows: no run back.
    far.track.forEach((p, k) => k > 0 && expect(p.x).toBeGreaterThanOrEqual(far.track[k - 1].x));
  });

  it('spreads from the middle of a piece towards tabs on opposite ends at once', () => {
    // The cross stands in rows 1 to 3 of column 1, in at its middle; its tabs at the top and the bottom are two beats away.
    const r = round(['cross@0,1', 'ee@1,0', 'ee#2@1,2'], []);
    const ev = r.events.filter((e): e is Extract<FightEvent, { type: 'piece' }> => e.type === 'piece').map((e) => [e.step.uid, e.time, e.takes]);
    expect(ev).toEqual([['cross', 0, 2], ['ee', 2, 2], ['ee#2', 2, 2]]);
    const cross = of(cuesOf(r), 'spark').filter((s) => s.uid === 'cross');
    expect(cross.map((s) => pointAt(s.track, 1.5 * B)).sort((p, q) => p.y - q.y)).toEqual([{ x: 0.5, y: 0.5 }, { x: 0.5, y: 2.5 }]);
  });

  it('takes the shortest way through the piece\'s own cells, round a corner', () => {
    expect(route([{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 2 }], { x: 0, y: 1 }, { x: 1, y: 2 })).toEqual([{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 2 }]);
    // The L: in at the west of its first cell, round the corner, out of the south of its last, three beats on.
    const r = round(['ell@0,1', 'ee@1,3'], []);
    const ell = of(cuesOf(r), 'spark').filter((s) => s.uid === 'ell');
    expect(ell).toHaveLength(1);
    expect([0.5, 1.5, 2.5, 3].map((b) => pointAt(ell[0].track, b * B))).toEqual([
      { x: 0.5, y: 1.5 },
      { x: 1.5, y: 1.5 },
      { x: 1.5, y: 2.5 },
      { x: 1.5, y: 3 },
    ]);
  });

  it('fills a piece out from the edge the spark came in across, for as long as it takes to reach its farthest cell', () => {
    const lights = of(cuesOf(round(['tee@0,1', 'ee#2@1,0', 'cross@3,1'], [])), 'light');
    // In from the west: the middle of the west edge of the tee's socket square, in the tee's own cells (its top row is
    // the cell above it); then from the west into ee#2 and into the cross's middle.
    expect(lights.map((l) => [l.uid, l.from, l.at, l.end])).toEqual([
      ['tee', { x: 0, y: 1.5 }, 0, 3 * B],
      ['ee#2', { x: 0, y: 0.5 }, 2 * B, 4 * B],
      ['cross', { x: 0, y: 1.5 }, 3 * B, 5 * B],
    ]);
  });

  it('fizzles a jammed piece: no fill, and the spark crosses it dimmed', () => {
    // The enemy jams columns 1 and 2 at once; the party's piece below its first is reached two beats later.
    const cues = cuesOf(round(['bend@0,1', 'ee@0,3'], ['jamc@0,1']));
    expect(of(cues, 'fizzle').map((f) => [f.side, f.uid, f.why])).toEqual([['party', 'ee', 'jam']]);
    expect(of(cues, 'light').filter((l) => l.side === 'party').map((l) => l.uid)).toEqual(['bend']);
    expect(of(cues, 'spark').find((s) => s.uid === 'ee')!.dim).toBe(true);
    expect(of(cues, 'spark').find((s) => s.uid === 'bend')!.dim).toBe(false);
    // The jam is drawn on the party's board as it lands, a flight after its piece fires, as a beam sweeps its columns.
    expect(of(cues, 'marks').map((m) => [m.side, m.at, m.marks.jamColumns])).toEqual([['party', F, [0, 1]]]);
    expect(of(cues, 'sweep').map((m) => [m.side, m.at, m.what, m.line, m.lines])).toEqual([['party', F, 'jam', 'columns', [0, 1]]]);
  });

  it('brings fatigue at its beat, both sides at once, the enemy first', () => {
    const fatigue = { from: 3, every: 100, percent: 5, percentPerTick: 5 };
    const r = round(['bar@0,1', 'ee@3,1'], ['ee@0,1'], { fatigue });
    const cues = cuesOf(r);
    const lands = of(cues, 'fatigue');
    expect(lands.map((f) => f.side)).toEqual(['foe', 'party']);
    expect(lands.map((f) => f.at)).toEqual([3 * B, 3 * B]);
    // It is not drawn as a hit, and the fight is not held up for it: the last piece still fires at its beat.
    expect(of(cues, 'light').at(-1)!.at).toBe(3 * B);
    // A fight that ends gives its words time: the end comes a while after the result.
    const ended = cuesOf({ fight: r.fight, events: playFight({ ...r.fight, enemy: { health: 10, maxHealth: 1000 } }, defs, rules).events });
    expect(ended.at(-1)!.at - of(ended, 'result')[0].at).toBe(LINGER);
  });

  it('gives only the end state when skipping', () => {
    const r = round(ROW, ['bar@0,1', 'ee@3,1']);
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
    const r = round(['fork@0,1', 'ee#2@1,0', 'ee#3@1,2'], ['bar@0,1', 'blk@3,1', 'jamc@5,1']);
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
    const hit = of(cuesOf(round(['ee@0,1'], ['blk@0,1', 'smashc@2,1'])), 'threat');
    expect(hit).toEqual([{ kind: 'threat', at: 2 * B + F, side: 'party', line: 'columns', lines: [2, 3], outcome: 'hit', width: 12, height: 4 }]);
    const stopped = of(cuesOf(round(['blk@0,1'], ['blk@0,1', 'smashr@2,1'])), 'threat');
    expect(stopped.map((c) => [c.outcome, c.line, c.lines, c.guard])).toEqual([['stopped', 'rows', [1], 'blk']]);
    // It flies from the smash down to the middle of its lines on the party's board.
    const bolt = of(cuesOf(round(['ee@0,1'], ['blk@0,1', 'smashc@2,1'])), 'bolt').find((b) => b.uid === 'smashc')!;
    expect([bolt.onto, bolt.target, bolt.tone, bolt.to, bolt.at, bolt.end]).toEqual(['lanes', 'party', 'damage', { x: 3, y: 2 }, 2 * B, 2 * B + F]);
    // The flash only moves: Skip leaves none behind.
    expect(of(cuesOf(round(['ee@0,1'], ['blk@0,1', 'smashc@2,1']), { skip: true }), 'threat')).toEqual([]);
  });

  it('crosses a countdown piece that waits with a spark that is not dimmed, and neither lights nor fizzles it', () => {
    const cues = cuesOf(round([], ['fuse2@0,1', 'ee@2,1']));
    expect(of(cues, 'fizzle')).toEqual([]);
    expect(of(cues, 'light').map((c) => c.uid)).toEqual(['ee']);
    expect(of(cues, 'spark').find((c) => c.uid === 'fuse2')!.dim).toBe(false);
  });
});

describe('the spark show', () => {
  it('flies what a piece does from it to where it lands, and lands it a flight later', () => {
    const cues = cuesOf(round(['ee@0,1', 'blk@2,1'], []));
    const bolts = of(cues, 'bolt');
    expect(bolts.map((b) => [b.uid, b.side, b.onto, b.target, b.tone, b.at, b.end])).toEqual([
      ['ee', 'party', 'bar', 'foe', 'damage', 0, F],
      ['blk', 'party', 'block', 'party', 'block', 2 * B, 2 * B + F],
    ]);
    // From the middle of the piece, in cells of its own board.
    expect(bolts[0].from).toEqual({ x: 1, y: 1.5 });
    // The hit shows on the enemy's bar as it lands, and the block counter pops as it goes up.
    expect(of(cues, 'bar').map((c) => [c.side, c.at])).toEqual([['foe', F]]);
    expect(of(cues, 'float').map((c) => [c.side, c.at, c.tone])).toEqual([['foe', F, 'hurt']]);
    expect(of(cues, 'block').map((c) => [c.side, c.at, c.value > 0, c.gain])).toEqual([['party', 2 * B + F, true, true]]);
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
    const many = Array.from({ length: 6 }, (_, k) => `ee${k ? `#${k + 1}` : ''}@${2 * k},1`);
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
    const r = round(ROW, ['bar@0,1', 'ee@3,1']);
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
    const fatigue = { from: 1, every: 100, percent: 5, percentPerTick: 5 };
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
      ['party', 'cut', 2 * B, 2, 1.5],
      ['party', 'cut', 4 * B, 4, 1.5],
    ]);
    // The enemy severs row 2 at once: the party's next piece there fires, and the spark goes on with no Charge (2026-12-12: a sever only slows).
    const sever = cuesOf(round(ROW, ['sevr@0,1']));
    expect(of(sever, 'spark').filter((s) => s.side === 'party').map((s) => s.uid)).toEqual(['ee', 'ee#2', 'ee#3']);
    expect(of(sever, 'puff').map((p) => [p.side, p.why, p.at])).toEqual([['party', 'sever', 4 * B]]);
    // Not under reduced motion.
    expect(of(cuesOf(round(ROW, ['sevr@0,1']), { reducedMotion: true }), 'puff')).toEqual([]);
  });

  it('flickers the bar of a side that pays for burn or thorns', () => {
    // The enemy burns the party at once; it ticks as the party's spark starts again, at beat 8.
    const r = round(ROW, ['burn@0,1']);
    const more = { fight: r.fight, events: playFight(r.fight, defs, rules, 9).events };
    const stings = of(cuesOf(more), 'sting');
    expect(stings.map((s) => [s.side, s.what, s.at])).toEqual([['party', 'burn', 8 * B]]);
    // Burn counts in the tally: it came from the opponent's pieces.
    expect(of(cuesOf(more), 'tally').filter((c) => c.side === 'party').at(-1)!.value).toBe(2);
  });
});

describe('the arranging trace', () => {
  const traceFor = (entries: string[]) => {
    const b = board(1, entries);
    return { b, ...traceOf(b, defs, resolveChain(b, defs, rules)) };
  };

  it('runs a spark through the board in the order of its path, by distance, branch by branch', () => {
    const { b, sparks, period } = traceFor(['bar@0,1', 'fork@3,1', 'ee#2@4,0', 'ee#3@4,2', 'ee@6,0']);
    const path = pathOf(b, defs);
    // In the order of the path; the fork has a spark for each branch.
    expect([...new Set(sparks.map((s) => s.uid))]).toEqual(path.map((v) => v.uid));
    expect(sparks.filter((s) => s.uid === 'fork')).toHaveLength(2);
    // Reached a beat for each cell crossed: the fork after the three-cell bar, both its branches at once.
    const reached = (uid: string) => sparks.find((s) => s.uid === uid)!;
    expect(reached('bar').at).toBe(0);
    expect(pointAt(reached('fork').track, 3 * TRACE_BEAT)).toEqual({ x: 3, y: 1.5 });
    expect(reached('ee#2').at).toBe(reached('ee#3').at);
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
      [{ x: 0, y: 1.5 }, { x: 1, y: 1.5 }],
      [{ x: 1, y: 1.5 }, { x: 2, y: 1.5 }, { x: 3, y: 1.5 }],
      [{ x: 3, y: 1.5 }, { x: 4, y: 1.5 }, { x: 5, y: 1.5 }],
    ]);
    expect(lines.map((l) => l.power)).toEqual([powerOf(0), powerOf(1), powerOf(2)]);
  });

  it('is empty for a board the spark does not reach', () => {
    expect(traceFor(['ee@3,3']).sparks).toEqual([]);
    expect(traceFor([]).period).toBe(0);
  });
});

describe('the endings', () => {
  const ended = (party: string[], foe: string[]) => round(party, foe).fight;
  const ending = (e: Parameters<typeof endingOf>[0]['ending'], more: Partial<Parameters<typeof endingOf>[0]> = {}) =>
    endingOf({ fight: ended(ROW, ['bar@0,1', 'ee@3,1']), ending: e, defs, ...more });

  it('drops the enemy\'s pieces off its board after a hit-stop on a win, the last to fire first, then leaves it empty', () => {
    const cues = ending('win');
    expect(cues.at(-1)!.kind).toBe('end');
    cues.forEach((c, i) => i > 0 && expect(c.at).toBeGreaterThanOrEqual(cues[i - 1].at));
    expect(of(cues, 'flash').map((f) => f.side)).toEqual(['foe']);
    expect(of(cues, 'hold')[0].ms).toBe(ENDING.stop.win);
    expect(of(cues, 'shake')).toEqual([]);
    const drops = of(cues, 'drop');
    expect(drops.map((d) => [d.side, d.uid])).toEqual([['foe', 'ee'], ['foe', 'bar']]);
    expect(drops[1].at).toBeGreaterThan(drops[0].at);
    const gone = of(cues, 'gone');
    expect(gone.map((g) => g.side)).toEqual(['foe']);
    expect(gone[0].at).toBe(Math.max(...drops.map((d) => d.end)));
  });

  it('does the same bigger for an elite fight: a longer hit-stop, a shake, pieces thrown further', () => {
    const win = ending('win');
    const elite = ending('elite');
    expect(of(elite, 'hold')[0].ms).toBeGreaterThan(of(win, 'hold')[0].ms);
    expect(of(elite, 'shake').map((s) => s.side)).toEqual(['foe']);
    expect(of(elite, 'drop')[0].dy).toBeGreaterThan(of(win, 'drop')[0].dy);
  });

  it('shatters a boss\'s board, then says the floor is cleared, refills the party\'s bar and slides on the new row', () => {
    const f = ended(ROW, ['bar@0,1', 'ee@3,1']);
    const cues = endingOf({ fight: { ...f, party: { health: 20, maxHealth: 60 } }, ending: 'boss', defs, climb: { health: 60, rows: 1 } });
    const drops = of(cues, 'drop');
    // Every piece is thrown out at once.
    expect(new Set(drops.map((d) => d.at)).size).toBe(1);
    expect(of(cues, 'banner').map((b) => b.text)).toEqual(['Floor cleared']);
    expect(of(cues, 'bar').map((b) => [b.side, b.health, b.max])).toEqual([['party', 60, 60]]);
    expect(of(cues, 'float').map((x) => [x.side, x.text, x.tone])).toEqual([['party', '+40', 'mend']]);
    expect(of(cues, 'row').map((r) => [r.side, r.width, r.height, r.rows])).toEqual([['party', f.board.width, f.board.height, 1]]);
    // Skipped, it leaves the bar refilled, the enemy's board empty and the new row on.
    expect(endState(cues).map((c) => c.kind).sort()).toEqual(['bar', 'end', 'gone', 'row']);
    // The last boss shatters too, and the run's end says the rest.
    const last = ending('last');
    expect(of(last, 'drop').length).toBeGreaterThan(0);
    expect(of(last, 'banner')).toEqual([]);
    expect(of(last, 'row')).toEqual([]);
  });

  it('puts the party\'s sparks out quietly piece by piece along its path on a defeat, then greys its board', () => {
    const cues = ending('lost');
    expect(of(cues, 'fade').map((f) => [f.side, f.uid])).toEqual([['party', 'ee'], ['party', 'ee#2'], ['party', 'ee#3']]);
    expect(of(cues, 'puff').map((p) => p.side)).toEqual(['party', 'party', 'party']);
    expect(of(cues, 'grey').map((g) => g.side)).toEqual(['party']);
    for (const kind of ['flash', 'shake', 'hold', 'drop', 'banner'] as const) expect(of(cues, kind)).toEqual([]);
  });

  it('halves its times at double speed, and is nothing at all under reduced motion', () => {
    const one = ending('elite');
    const two = ending('elite', { speed: 2 });
    expect(two.at(-1)!.at).toBeLessThan(one.at(-1)!.at);
    expect(Math.abs(two.at(-1)!.at - one.at(-1)!.at / 2)).toBeLessThanOrEqual(2);
    expect(ending('boss', { reducedMotion: true, climb: { health: 60, rows: 1 } })).toEqual([{ kind: 'end', at: 0 }]);
  });
});

describe('a whole fight (2026-12-12: no rounds; each side\'s spark starts again on its own timer)', () => {
  /** A fight played over its first `beats`. */
  const fought = (party: string[], foe: string[], beats: number) => {
    const fight = startFight(board(1, party), testEnemy(1000), rules, defs, { foe: board(1, foe), party: { health: 1000, maxHealth: 1000 } });
    return { fight, events: playFight(fight, defs, rules, beats).events };
  };

  it('lights each spark\'s pieces at their own time: the second spark from where it starts', () => {
    // The party's spark crosses three bars and a two-cell piece (11 beats); the enemy's one piece takes the least, 8.
    const cues = cuesOf(fought(['bar@0,1', 'bar#2@3,1', 'bar#3@6,1', 'ee@9,1'], ['ee@0,1'], 21));
    const lights = of(cues, 'light');
    expect(lights.filter((l) => l.side === 'party').map((l) => [l.uid, l.at / B])).toEqual([
      ['bar', 0], ['bar#2', 3], ['bar#3', 6], ['ee', 9],
      ['bar', 11], ['bar#2', 14], ['bar#3', 17], ['ee', 20],
    ]);
    expect(lights.filter((l) => l.side === 'foe').map((l) => l.at / B)).toEqual([0, 8, 16]);
    // Each spark of the party's runs through its pieces again, its track starting where that spark starts.
    const sparks = of(cues, 'spark').filter((s) => s.side === 'party' && s.uid === 'bar');
    expect(sparks.map((s) => s.at / B)).toEqual([0, 11]);
  });

  it('keeps counting the tallies over the whole fight, and sums the fight once, at its end', () => {
    const cues = cuesOf(fought(['ee@0,1'], ['ee@0,1'], 17));
    // Both hit for 10 at beats 0, 8 and 16.
    expect(of(cues, 'tally').filter((t) => t.side === 'foe').map((t) => t.value)).toEqual([10, 20, 30]);
    const summary = of(cues, 'summary');
    expect(summary).toHaveLength(1);
    expect([summary[0].dealt, summary[0].took]).toEqual([30, 30]);
  });

  it('punches each spark\'s pieces from softly again', () => {
    const punches = of(cuesOf(fought(ROW, [], 13)), 'punch').filter((p) => p.side === 'party');
    expect(punches.map((p) => p.uid)).toEqual(['ee', 'ee#2', 'ee#3', 'ee', 'ee#2', 'ee#3']);
    expect(punches[3].power).toBe(punches[0].power);
  });
});
