import { describe, expect, it } from 'vitest';
import {
  arrange,
  baseOf,
  beginFight,
  buy,
  buyHeal,
  cannotPay,
  shopHeals,
  stillToBuy,
  chooseEvent,
  createRun,
  encounterEnemy,
  encounterStrength,
  fatigueFor,
  fightAdjust,
  fightRound,
  finishFight,
  freeCost,
  freePiece,
  generateMap,
  leave,
  locate,
  makeRng,
  pickReward,
  reachable,
  bossPrize,
  reroll,
  rerollCost,
  RUN_VERSION,
  runDefs,
  sellPrice,
  sizeWeights,
  makeBoard,
  mainEffect,
  sell,
  startFight,
  travel,
} from '../src/rules';
import type { ClassDef, Content, EnemyDef, EventDef, EventEffect, MapRules, Mode, NodeKind, OpResult, PieceDef, Run, RunMap, RunRules } from '../src/rules';
import { board, runPieces, testDefs, testRules, noFatigue } from './helpers';

const mapRules: MapRules = {
  stops: 8,
  nodesMin: 2,
  nodesMax: 3,
  fixed: { '1': ['fight'], '8': ['rest', 'shop'] },
  weights: { fight: 45, elite: 14, event: 24, shop: 11, rest: 6 },
  minStop: { elite: 4, rest: 4, shop: 2, event: 2 },
  noRepeat: ['elite', 'shop', 'rest'],
  laterFloors: { fixed: { '8': ['rest', 'shop'] }, minStop: {} },
};

const flat = { healthPercent: 100, healthPercentPerStop: 0, healthPercentPerFloor: 0, strengthPercent: 100, strengthPercentPerStop: 0, strengthPercentPerFloor: 0, rarePercent: 0 };
const runRules: RunRules = {
  startingCoinsPerPlayer: 20,
  startShop: { stock: 4, classPercent: 50 },
  maxPlayers: 4,
  // One floor, unless a test asks for more.
  floors: [{ boss: 'boss' }],
  afterBoss: { rows: 1, mostRows: 2, healPercent: 100 },
  map: mapRules,
  tiers: { normal: { ...flat, coinsPerPlayer: 10 }, elite: { ...flat, coinsPerPlayer: 20, rarePercent: 100 }, boss: { ...flat, coinsPerPlayer: 0 } },
  modes: { free: { healthPercent: 100, strengthPercent: 100 }, fixed: { healthPercent: 100, strengthPercent: 100 } },
  rewards: { offers: 3, sizeWeights: [{ floor: 1, stop: 1, weights: { '1': 1, '2': 1, '3': 1 } }], skipCoins: 0 },
  shop: { stock: 3, rareStock: 1, prices: { '1': 10, '2': 20, '3': 30 }, rarePrice: 80, sellPercent: 50, heal: { coinsPerPlayer: 10, percent: 25 }, free: { start: 15, step: 10 }, reroll: { start: 5, step: 5 } },
  restEvent: 'rest',
  // No early fights unless a test asks: an enemy's own piece is on its board from the first fight.
  earlyFights: { fights: 0, simple: { kinds: ['damage', 'block'], flagged: false } },
  // Draws as before 2026-12-11, so the older tests mean what they meant. Tests of fewer repeats turn it on.
  fewerRepeats: false,
  fatigue: noFatigue,
};

/** An enemy with one piece on its board: its own, which hits for `attack`. It builds from a few plain pieces besides. */
const foe = (id: string, tier: EnemyDef['tier'], healthPerPlayer: number, attack: number): EnemyDef => ({
  id,
  name: id,
  tier,
  healthPerPlayer,
  pieces: 1,
  unique: [{ ...testDefs.ee, id: `own-${id}`, name: `own-${id}`, effects: [{ kind: 'damage', amount: attack }], enemy: id }],
  pool: ['ee', 'blk', 'bar', 'bend'],
});

const event = (id: string, ...choices: EventEffect[][]): EventDef => ({
  id,
  name: id,
  text: '',
  choices: choices.map((effects, i) => ({ label: `choice ${i}`, effects, outcome: '' })),
});

/** Weak enemies that fall to one hit from "ee", unless a test swaps them. */
/** Two classes. Seats take them in turn. Everything in neither set is generic. */
const classes: ClassDef[] = [{ id: 'a', name: 'A', blurb: '', pool: ['fork', 'ell'] }, { id: 'b', name: 'B', blurb: '', pool: ['heal', 'weak'] }];

/** What each class's players own in these tests. A run starts with nothing, so a test that needs pieces is given these. */
const kits: Record<string, string[]> = { a: ['ee', 'blk', 'bar'], b: ['tt', 'et'] };

/** A run past its starting shop, on the map, with each player owning their class's kit and the starting coins. */
function begin(c: Content, players: number, seed: number, mode: Mode, picked?: string[]): Run {
  const start = createRun(c, players, seed, mode, picked);
  let count = 0;
  const hands = start.classes.map((cls, owner) => kits[cls].map((def) => ({ uid: `p${owner + 1}-${++count}`, def, owner })));
  // Owning pieces, the party may set out from the starting shop.
  return must(leave({ ...start, board: makeBoard(c.rules, hands), pieceCount: count }, c));
}

function contentWith(events: EventDef[], enemies?: EnemyDef[]): Content {
  const all = enemies ?? [foe('weak', 'normal', 1, 1), foe('tough', 'elite', 1, 1), foe('boss', 'boss', 1, 1)];
  return {
    rules: testRules,
    run: runRules,
    classes,
    // The pieces that are dealt, sold and found. The enemies' own are not among them.
    pieces: runPieces,
    defs: { ...testDefs, ...Object.fromEntries(all.flatMap((e) => e.unique).map((p) => [p.id, p])) },
    enemies: all,
    events: [event('rest', [{ op: 'healPercent', amount: 30 }]), ...events],
  };
}
const content = contentWith([event('nothing', [])]);

const must = <T>(r: OpResult<T>): T => {
  if (!r.ok) throw new Error(r.reason);
  return r.value;
};

/** The run with each player holding these coins, or the coins given by seat. */
const holding = (run: Run, coins: number | number[]): Run => ({ ...run, purses: run.purses.map((_, p) => (typeof coins === 'number' ? coins : coins[p])) });

/** A map with one place at each stop, of these kinds, then the boss. */
function line(...kinds: NodeKind[]): RunMap {
  const all: NodeKind[] = [...kinds, 'boss'];
  return { stops: all.map((kind, stop) => [{ stop, index: 0, kind, next: stop === all.length - 1 ? [] : [0] }]) };
}

function runOn(kinds: NodeKind[], c: Content = content, players = 1, mode: Mode = 'free'): Run {
  return { ...begin(c, players, 7, mode), map: line(...kinds) };
}

/** Put "ee" at the spark's entry, start the fight and play one round. */
function winFight(run: Run, c: Content = content): Run {
  const uid = Object.values(run.board.pieces).find((p) => p.def === 'ee')!.uid;
  let r = locate(run.board, uid) ? run : must(arrange(run, c, { kind: 'place', uid, x: 0, y: run.board.sources[0].y, rot: 0 }));
  r = must(beginFight(r, c));
  r = fightRound(r, c).run;
  expect(r.fight!.result).toBe('won');
  return must(finishFight(r, c));
}

describe('the map', () => {
  const maps = Array.from({ length: 200 }, (_, seed) => generateMap(mapRules, makeRng(seed)));

  it('is the same for the same seed', () => {
    expect(generateMap(mapRules, makeRng(5))).toEqual(generateMap(mapRules, makeRng(5)));
    expect(maps.some((m) => JSON.stringify(m) !== JSON.stringify(maps[0]))).toBe(true);
  });

  it('has the stops asked for, then the boss alone', () => {
    for (const m of maps) {
      expect(m.stops.length).toBe(9);
      expect(m.stops[8].map((n) => n.kind)).toEqual(['boss']);
      for (const floor of m.stops.slice(0, 8)) {
        expect(floor.length).toBeGreaterThanOrEqual(2);
        expect(floor.length).toBeLessThanOrEqual(3);
        expect(floor.some((n) => n.kind === 'boss')).toBe(false);
      }
    }
  });

  it('gives every place a way on and a way in, and no paths cross', () => {
    for (const m of maps) {
      for (let f = 0; f < m.stops.length - 1; f++) {
        const next = m.stops[f + 1];
        const reached = new Set<number>();
        let furthest = 0;
        for (const node of m.stops[f]) {
          expect(node.next.length).toBeGreaterThan(0);
          for (const j of node.next) {
            expect(j).toBeGreaterThanOrEqual(furthest);
            expect(j).toBeLessThan(next.length);
            reached.add(j);
          }
          furthest = Math.max(...node.next);
        }
        expect(reached.size).toBe(next.length);
      }
    }
  });

  it('gives a place a third way on or a third way in only where the stops leave no choice', () => {
    for (const m of maps) {
      for (let f = 0; f < m.stops.length - 2; f++) {
        const [a, b] = [m.stops[f].length, m.stops[f + 1].length];
        for (const node of m.stops[f]) expect(node.next.length).toBeLessThanOrEqual(Math.max(2, b - a + 2));
        for (const node of m.stops[f + 1]) {
          expect(m.stops[f].filter((p) => p.next.includes(node.index)).length).toBeLessThanOrEqual(Math.max(2, a - b + 2));
        }
      }
    }
  });

  it('sets the stops the rules fix on the first floor, and keeps kinds off stops that are too early', () => {
    for (const m of maps) {
      expect(m.stops[0].every((n) => n.kind === 'fight')).toBe(true);
      expect(m.stops[7].map((n) => n.kind)).toEqual(['rest', 'shop', 'rest'].slice(0, m.stops[7].length));
      for (const floor of m.stops.slice(0, 3)) expect(floor.some((n) => n.kind === 'elite' || n.kind === 'rest')).toBe(false);
    }
  });

  it('never puts two hard fights, shops or rests in a row on a path, nor two at one stop', () => {
    for (const m of maps) {
      for (let f = 0; f < 8; f++) {
        for (const kind of ['elite', 'shop', 'rest'] as NodeKind[]) {
          if (f < 7) expect(m.stops[f].filter((n) => n.kind === kind).length).toBeLessThanOrEqual(1);
          for (const node of m.stops[f]) {
            if (node.kind === kind && f < 7) expect(node.next.some((j) => m.stops[f + 1][j].kind === kind)).toBe(false);
          }
        }
      }
    }
  });

  it('lets the party start anywhere at the first stop, then only follow paths', () => {
    const m = maps.find((x) => x.stops[0].length === 3 && x.stops[0][0].next.length < x.stops[1].length)!;
    expect(reachable(m, [])).toEqual([0, 1, 2]);
    expect(reachable(m, [0])).toEqual(m.stops[0][0].next);
    expect(reachable(line('fight'), [0, 0])).toEqual([]);
  });
});

describe('a run', () => {
  it('starts in the starting shop with full health, each player\'s starting coins and no pieces', () => {
    const run = createRun(content, 3, 1, 'free');
    expect([run.phase, run.shop!.start, run.path]).toEqual(['shop', true, []]);
    expect([run.health, run.maxHealth, run.purses, run.version]).toEqual([90, 90, [20, 20, 20], RUN_VERSION]);
    expect(createRun(content, 1, 1, 'free').purses).toEqual([20]);
    expect(Object.keys(run.board.pieces)).toEqual([]);
    expect(run.board.benches).toEqual([[], [], []]);
    expect(run.board.placed).toEqual([]);
  });

  it('gives a seat the class chosen for it, and the classes in turn to seats with none', () => {
    expect(createRun(content, 3, 1, 'free', ['b', 'b', 'a']).classes).toEqual(['b', 'b', 'a']);
    // No class, or one that does not exist: the seat takes the class that falls to it in turn.
    expect(createRun(content, 3, 1, 'free').classes).toEqual(['a', 'b', 'a']);
    expect(createRun(content, 2, 1, 'free', ['b', 'nobody']).classes).toEqual(['b', 'b']);
  });

  it('is the same for the same seed and choices, and does not change the run it was given', () => {
    const play = () => {
      let r = begin(content, 2, 42, 'free');
      r = must(travel(r, content, 0));
      r = winFight(r);
      r = must(pickReward(r, content, 0, 1));
      return must(pickReward(r, content, 1, null));
    };
    expect(play()).toEqual(play());
    const run = begin(content, 2, 42, 'free');
    const before = JSON.stringify(run);
    must(travel(run, content, 0));
    expect(JSON.stringify(run)).toBe(before);
  });

  it('only travels along the map, and only from the map', () => {
    const run = begin(content, 1, 3, 'free');
    expect(travel(run, content, 9).ok).toBe(false);
    const there = must(travel(run, content, 0));
    expect(there.path).toEqual([0]);
    expect(there.phase).toBe('arrange');
    expect(travel(there, content, 0).ok).toBe(false);
  });
});

describe('fights in a run', () => {
  it('meets an enemy of the place\'s tier', () => {
    expect(must(travel(runOn(['fight']), content, 0)).encounter).toMatchObject({ enemyId: 'weak', tier: 'normal' });
    expect(must(travel(runOn(['elite']), content, 0)).encounter).toMatchObject({ enemyId: 'tough', tier: 'elite' });
  });

  it('does not meet the same enemy twice running when there is another', () => {
    const c = contentWith([], [foe('a', 'normal', 1, 1), foe('b', 'normal', 1, 1), foe('boss', 'boss', 1, 1)]);
    let run = runOn(['fight', 'fight', 'fight', 'fight'], c);
    const met: string[] = [];
    for (let i = 0; i < 4; i++) {
      run = must(travel(run, c, 0));
      met.push(run.encounter!.enemyId);
      run = must(pickReward(winFight(run, c), c, 0, null));
    }
    for (let i = 1; i < met.length; i++) expect(met[i]).not.toBe(met[i - 1]);
  });

  it('shows the enemy\'s opening board before the fight, and then fights that board', () => {
    const run = must(travel(runOn(['fight']), content, 0));
    const shown = run.encounter!.foe;
    expect(shown.placed.map((p) => baseOf(shown.pieces[p.uid].def))).toEqual(['own-weak']);
    expect([shown.width, shown.height]).toEqual([run.board.width, run.board.height]);
    const fight = must(beginFight(run, content)).fight!;
    expect(fight.foe).toEqual(shown);
    expect(fight.seed).toBe(run.encounter!.seed);
    expect(fight.foePool).toEqual(['own-weak', 'ee', 'blk', 'bar', 'bend']);
  });

  it('makes an enemy\'s health and the strength of its pieces follow its tier, the stop and the mode, rounding down', () => {
    const tiers = { ...runRules.tiers, normal: { ...runRules.tiers.normal, healthPercent: 30, healthPercentPerStop: 10, strengthPercent: 50, strengthPercentPerStop: 7 } };
    const modes = { free: { healthPercent: 100, strengthPercent: 100 }, fixed: { healthPercent: 70, strengthPercent: 85 } };
    const c: Content = { ...contentWith([event('nothing', [])], [foe('weak', 'normal', 300, 20), foe('boss', 'boss', 1, 1)]), run: { ...runRules, tiers, modes } };
    const atStop3 = (mode: Mode) => {
      let run = runOn(['event', 'event', 'fight'], c, 1, mode);
      for (let i = 0; i < 2; i++) run = must(leave(must(chooseEvent(must(travel(run, c, 0)), c, 0)), c));
      run = must(travel(run, c, 0));
      const after = fightRound(must(beginFight(run, c)), c).run;
      return [encounterEnemy(run, c)!.healthPerPlayer, encounterStrength(run, c), 30 - after.fight!.party.health];
    };
    // Stop 3: health 30 + 2 x 10 = 50%, strength 50 + 2 x 7 = 64%. Its piece hits for 20: 12 at 64%.
    expect(atStop3('free')).toEqual([150, 64, 12]);
    // Fixed mode: 70% of 50 is 35% health, 85% of 64 is 54% strength.
    expect(atStop3('fixed')).toEqual([105, 54, 10]);
  });

  it('lets the party arrange freely on the map, and keeps what it arranged', () => {
    let run = begin(content, 1, 3, 'free');
    const uid = run.board.benches[0][0];
    run = must(arrange(run, content, { kind: 'place', uid, x: 0, y: 1, rot: 0 }));
    run = must(arrange(run, content, { kind: 'place', uid, x: 2, y: 2, rot: 1 }));
    expect([run.phase, locate(run.board, uid)]).toEqual(['map', { uid, x: 2, y: 2, rot: 1 }]);
    expect(locate(must(travel(run, content, 0)).board, uid)).toMatchObject({ x: 2, y: 2, rot: 1 });
    expect(locate(must(arrange(run, content, { kind: 'bench', uid })).board, uid)).toBeNull();
  });

  it('does not let the party arrange at an event, in a shop or while choosing a reward', () => {
    const op = (run: Run) => arrange(run, content, { kind: 'place', uid: run.board.benches[0][0], x: 0, y: 1, rot: 0 });
    expect(op(must(travel(runOn(['event']), content, 0))).ok).toBe(false);
    expect(op(must(travel(runOn(['shop']), content, 0))).ok).toBe(false);
    expect(op(winFight(must(travel(runOn(['fight']), content, 0)))).ok).toBe(false);
  });

  it('holds fixed pieces on the map as well', () => {
    let run = must(pickReward(winFight(must(travel(runOn(['fight', 'fight'], content, 1, 'fixed'), content, 0))), content, 0, null));
    const [fixed] = run.locked;
    expect(run.phase).toBe('map');
    expect(arrange(run, content, { kind: 'bench', uid: fixed }).ok).toBe(false);
    // A spare piece put down on the map is not fixed until a fight begins with it on the board.
    const spare = run.board.benches[0][0];
    run = must(arrange(run, content, { kind: 'place', uid: spare, x: 5, y: 3, rot: 0 }));
    expect(arrange(run, content, { kind: 'bench', uid: spare }).ok).toBe(true);
  });

  it('lets the party arrange freely before the fight', () => {
    const run = begin(content, 1, 3, 'free');
    const uid = run.board.benches[0][0];
    let there = must(travel(run, content, 0));
    there = must(arrange(there, content, { kind: 'place', uid, x: 0, y: 1, rot: 0 }));
    there = must(arrange(there, content, { kind: 'place', uid, x: 3, y: 2, rot: 1 }));
    expect(locate(there.board, uid)).toMatchObject({ x: 3, y: 2, rot: 1 });
    expect(locate(must(arrange(there, content, { kind: 'bench', uid })).board, uid)).toBeNull();
  });

  it('carries health into the fight and out of it, and keeps the arrangement', () => {
    const c = contentWith([], [foe('weak', 'normal', 15, 8), foe('boss', 'boss', 1, 1)]);
    let run = { ...runOn(['fight', 'fight'], c), health: 21 };
    run = must(travel(run, c, 0));
    const uid = run.board.benches[0][0];
    run = must(beginFight(must(arrange(run, c, { kind: 'place', uid, x: 0, y: 1, rot: 0 })), c));
    expect(run.fight!.party).toEqual({ health: 21, maxHealth: 30 });
    run = fightRound(run, c).run;
    expect(run.fight!.party.health).toBe(13);
    expect(finishFight(run, c).ok).toBe(false);
    run = must(finishFight(fightRound(run, c).run, c));
    expect(run.health).toBe(13);
    expect(locate(run.board, uid)).toMatchObject({ x: 0, y: 1 });
  });

  it('pays coins for a win, the same to each player, and offers each player a choice of different pieces', () => {
    let run = holding(must(travel(runOn(['fight'], content, 2), content, 0)), [20, 3]);
    run = winFight(run);
    expect(run.phase).toBe('reward');
    expect(run.purses).toEqual([20 + 10, 3 + 10]);
    expect(run.offers!.length).toBe(2);
    for (const list of run.offers!) expect(new Set(list).size).toBe(3);
  });

  it('offers each player one of the pieces only the beaten enemy has, then one from their class\'s pool, then one generic piece', () => {
    const generic = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      let run: Run = { ...begin(content, 2, seed, 'free'), map: line('fight') };
      run = winFight(must(travel(run, content, 0)));
      run.offers!.forEach((list, player) => {
        expect(list!.length).toBe(3);
        // From the enemy's pool it is always a piece of its own, never one of the ordinary pieces it builds from.
        // Each is a new copy, the enemy's own piece too.
        const [theirs, own, other] = list!.map(baseOf);
        expect(list!.every((def) => def !== baseOf(def) && run.generated[def].base === baseOf(def))).toBe(true);
        expect(theirs).toBe('own-weak');
        expect(classes[player].pool).toContain(own);
        expect(classes.some((c) => c.pool.includes(other))).toBe(false);
        expect(content.pieces.map((p) => p.id)).toContain(other);
        generic.add(other);
      });
    }
    // The generic piece need not be one the enemy builds from.
    expect([...generic].some((def) => !['ee', 'blk', 'bar', 'bend'].includes(def))).toBe(true);
  });

  it('offers any of an enemy\'s own pieces when it has several, and never another class\'s piece', () => {
    // This enemy has two pieces of its own, a small one and a big one, and builds from pieces of both classes.
    const base = foe('weak', 'normal', 1, 1);
    const big = { ...testDefs.bar, id: 'own-big', name: 'own-big', enemy: 'weak' };
    const c = contentWith([], [{ ...base, unique: [...base.unique, big], pool: ['fork', 'ell', 'heal', 'weak'] }, foe('boss', 'boss', 1, 1)]);
    const first = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      let run: Run = { ...begin(c, 2, seed, 'free', ['a', 'a']), map: line('fight') };
      run = winFight(must(travel(run, c, 0)), c);
      for (const list of run.offers!) {
        expect(['fork', 'ell']).toContain(baseOf(list![1]));
        for (const def of list!) expect(['heal', 'weak']).not.toContain(baseOf(def));
        first.add(baseOf(list![0]));
      }
    }
    expect([...first].sort()).toEqual(['own-big', 'own-weak']);
  });

  it('still fills the offers when the enemy has no piece of the sizes that suit the floor', () => {
    const c: Content = { ...content, run: { ...runRules, rewards: { offers: 3, sizeWeights: [{ floor: 1, stop: 1, weights: { '3': 1 } }], skipCoins: 0 } } };
    const run = winFight(must(travel(runOn(['fight'], c), c, 0)), c);
    expect(run.offers![0]).toHaveLength(3);
  });

  it('gives a chosen piece to that player as a spare, lets a player pass, and moves on when all have chosen', () => {
    let run = winFight(must(travel(runOn(['fight'], content, 2), content, 0)));
    const wanted = run.offers![1]![2];
    const owned = Object.keys(run.board.pieces).length;
    run = must(pickReward(run, content, 1, 2));
    expect(run.phase).toBe('reward');
    expect(run.board.benches[1].map((uid) => run.board.pieces[uid].def)).toContain(wanted);
    expect(pickReward(run, content, 1, 0).ok).toBe(false);
    run = must(pickReward(run, content, 0, null));
    expect(Object.keys(run.board.pieces).length).toBe(owned + 1);
    expect([run.phase, run.offers]).toEqual(['map', null]);
  });

  it('pays the skip coins to the player who skips, each time, and nothing for a piece taken', () => {
    const c: Content = { ...content, run: { ...runRules, rewards: { ...runRules.rewards, skipCoins: 7 } } };
    let run = winFight(must(travel(runOn(['fight'], c, 2), c, 0)), c);
    const [a, b] = run.purses;
    // Taking a piece pays nothing.
    expect(must(pickReward(run, c, 0, 0)).purses).toEqual([a, b]);
    // A skip pays the player who skipped, and nobody else.
    run = must(pickReward(run, c, 1, null));
    expect(run.purses).toEqual([a, b + 7]);
    run = must(pickReward(run, c, 0, null));
    expect([run.purses, run.phase]).toEqual([[a + 7, b + 7], 'map']);
  });

  it('pays nothing for a skip when the skip coins are 0', () => {
    let run = winFight(must(travel(runOn(['fight'], content, 2), content, 0)));
    const coins = run.purses;
    run = must(pickReward(must(pickReward(run, content, 0, null)), content, 1, null));
    expect(run.purses).toEqual(coins);
  });

  it('offers a rare piece after a hard fight, and forgets it if nobody takes it', () => {
    let run = must(travel(runOn(['elite']), content, 0));
    // The enemy has the rare piece for this fight: it is one of the pieces it builds from.
    expect(runDefs(run, content)[run.encounter!.rare!].rare).toBe(true);
    expect(must(beginFight(run, content)).fight!.foePool).toContain(run.encounter!.rare);
    run = winFight(run);
    // The rare piece is offered as well as the usual three, last.
    const [theirs, own, generic, rare] = run.offers![0]!;
    expect(run.offers![0]).toHaveLength(4);
    expect(baseOf(theirs)).toBe('own-tough');
    expect(classes[0].pool).toContain(baseOf(own));
    expect(classes.some((c) => c.pool.includes(baseOf(generic)))).toBe(false);
    expect(runDefs(run, content)[rare].rare).toBe(true);
    expect(runDefs(must(pickReward(run, content, 0, 3)), content)[rare].rare).toBe(true);
    expect(must(pickReward(run, content, 0, null)).generated).toEqual({});
  });

  it('ends the run when the party falls', () => {
    const c = contentWith([], [foe('weak', 'normal', 1000, 1000), foe('boss', 'boss', 1, 1)]);
    let run = must(beginFight(must(travel(runOn(['fight'], c), c, 0)), c));
    run = fightRound(run, c).run;
    expect(run.fight!.result).toBe('lost');
    run = must(finishFight(run, c));
    expect([run.phase, run.health]).toEqual(['lost', 0]);
    expect(travel(run, c, 0).ok).toBe(false);
  });

  it('keeps the fight that ended a lost run, so the end of the run can say what won', () => {
    const c = contentWith([], [foe('weak', 'normal', 1000, 1000), foe('boss', 'boss', 1, 1)]);
    let run = must(beginFight(must(travel(runOn(['fight'], c), c, 0)), c));
    run = must(finishFight(fightRound(run, c).run, c));
    expect(run.encounter).toMatchObject({ enemyId: 'weak', tier: 'normal' });
    expect(run.fight!.result).toBe('lost');
  });

  it('is won when the boss falls', () => {
    let run = runOn(['fight']);
    run = must(pickReward(winFight(must(travel(run, content, 0))), content, 0, null));
    run = must(travel(run, content, 0));
    expect(run.encounter).toMatchObject({ enemyId: 'boss', tier: 'boss' });
    expect(winFight(run).phase).toBe('won');
  });
});

describe("the run's first few fights", () => {
  // An enemy whose set has plain pieces and pieces with tricks, and whose own piece is on its board after the early fights.
  const tricky = (id: string, tier: EnemyDef['tier'], health = 1): EnemyDef => ({ ...foe(id, tier, health, 1), pieces: 3, pool: ['ee', 'blk', 'bar', 'bend', 'thorn', 'jamc', 'pierce', 'wnd'] });
  const early = (fights: number, rules = testRules): Content => {
    const c = contentWith([event('nothing', [])], [tricky('weak', 'normal'), tricky('tough', 'elite'), foe('boss', 'boss', 1, 1)]);
    return { ...c, rules, run: { ...runRules, earlyFights: { fights, simple: { kinds: ['damage', 'block'], flagged: false } } } };
  };
  const simple = (c: Content, board: Run['board'], generated: Run['generated'] = {}) => {
    return board.placed.every((p) => {
      const def = runDefs({ generated: { ...generated, ...(board.defs ?? {}) } } as Run, c)[board.pieces[p.uid].def];
      return !def.enemy && def.effects.every((e) => (e.kind === 'damage' || e.kind === 'block') && Object.keys(e).every((k) => ['kind', 'amount', 'hits'].includes(k))) && !def.anchor;
    });
  };
  const ownOn = (b: Run['board']) => b.placed.filter((p) => baseOf(b.pieces[p.uid].def).startsWith('own-')).length;

  it('gives the enemy only simple pieces and none of its own until the party has won the number of fights in the data', () => {
    for (const fights of [3, 1]) {
      const c = early(fights);
      let run = runOn(['fight', 'fight', 'fight', 'fight'], c);
      for (let won = 0; won < 4; won++) {
        run = must(travel(run, c, 0));
        expect(run.fightsWon).toBe(won);
        const foeBoard = run.encounter!.foe;
        expect(run.encounter!.early).toBe(won < fights);
        if (won < fights) {
          expect(ownOn(foeBoard)).toBe(0);
          expect(simple(c, foeBoard)).toBe(true);
        } else expect(ownOn(foeBoard)).toBe(1);
        expect(foeBoard.placed.length).toBe(3);
        const fight = must(beginFight(run, c)).fight!;
        expect(fight.foe).toEqual(foeBoard);
        expect(fight.foeSimple).toEqual(won < fights ? c.run.earlyFights.simple : undefined);
        run = must(pickReward(winFight(run, c), c, 0, null));
      }
    }
  });

  it('keeps the rule for every round of an early fight, as the enemy changes its board', () => {
    const changing = { ...testRules, partyHealthPerPlayer: 1000, foe: { ...testRules.foe, changesPerRound: 1, movePercent: 35 } };
    const c = { ...early(3, changing), enemies: [tricky('weak', 'normal', 100000), foe('boss', 'boss', 1, 1)] };
    for (const seed of [1, 2, 3, 4, 5]) {
      let run: Run = { ...begin(c, 1, seed, 'free'), map: line('fight') };
      run = must(beginFight(must(travel(run, c, 0)), c));
      for (let round = 1; round <= 6; round++) {
        run = fightRound(run, c).run;
        expect(run.fight!.result).toBe('ongoing');
        expect(run.fight!.foeChanged.length).toBeGreaterThan(0);
        expect(simple(c, run.fight!.foe)).toBe(true);
      }
    }
  });

  it('still offers one of the enemy\'s own pieces after an early fight', () => {
    const c = early(3);
    const run = winFight(must(travel(runOn(['fight'], c), c, 0)), c);
    expect(baseOf(run.offers![0]![0])).toBe('own-weak');
  });

  it('applies to a hard fight met early, and its rare piece, made and offered as before, is put on its board only if simple', () => {
    const c = early(3);
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const run = must(travel({ ...begin(c, 1, seed, 'free'), map: line('elite') }, c, 0));
      expect(run.encounter!.early).toBe(true);
      const foeBoard = run.encounter!.foe;
      expect(simple(c, foeBoard, run.generated)).toBe(true);
      const rare = runDefs(run, c)[run.encounter!.rare!];
      expect(rare.rare).toBe(true);
      const on = foeBoard.placed.some((p) => foeBoard.pieces[p.uid].def === rare.id);
      const plain = rare.effects.every((e) => (e.kind === 'damage' || e.kind === 'block') && !('pierce' in e) && !('finish' in e));
      if (!plain) expect(on).toBe(false);
      const after = winFight(run, c);
      expect(after.offers![0]).toContain(rare.id);
    }
  });

  it('counts a run saved before the rule as not early', () => {
    const c = early(3);
    const run = must(travel(runOn(['fight'], c), c, 0));
    const { early: _, ...old } = run.encounter!;
    expect(must(beginFight({ ...run, encounter: old }, c)).fight!.foeSimple).toBeUndefined();
  });
});

describe('fatigue in a run', () => {
  const tired: Content = { ...content, run: { ...runRules, fatigue: { fromRound: { normal: 6, elite: 8, boss: 10 }, percent: 5, percentPerRound: 5 } } };

  it('starts in the round the data sets for the enemy\'s tier, decided when the fight begins and kept in the fight', () => {
    let run = must(travel(runOn(['fight', 'elite'], tired), tired, 0));
    expect(must(beginFight(run, tired)).fight!.fatigue).toEqual({ from: 6, percent: 5, percentPerRound: 5 });
    run = must(travel(must(pickReward(winFight(run, tired), tired, 0, null)), tired, 0));
    expect(run.encounter!.tier).toBe('elite');
    expect(must(beginFight(run, tired)).fight!.fatigue!.from).toBe(8);
    run = must(travel(must(pickReward(winFight(run, tired), tired, 0, null)), tired, 0));
    expect(run.encounter!.tier).toBe('boss');
    expect(must(beginFight(run, tired)).fight!.fatigue!.from).toBe(10);
    expect(fatigueFor(tired, 'boss')).toEqual({ from: 10, percent: 5, percentPerRound: 5 });
  });

  it('is left out of a fight whose tier has 0, and a fight saved without it plays on without it', () => {
    const none: Content = { ...tired, run: { ...tired.run, fatigue: { ...tired.run.fatigue, fromRound: { normal: 0, elite: 8, boss: 10 } } } };
    expect(fatigueFor(none, 'normal')).toBeUndefined();
    const run = must(travel(runOn(['fight'], none), none, 0));
    expect(must(beginFight(run, none)).fight!.fatigue).toBeUndefined();
    // A fight begun before fatigue existed, well past round 6: no fatigue in its rounds.
    const started = must(beginFight(must(travel(runOn(['fight'], tired), tired, 0)), tired));
    const { fatigue: _, ...old } = started.fight!;
    const r = fightRound({ ...started, fight: { ...old, round: 20 } }, tired);
    expect(r.events.some((ev) => ev.type === 'fatigue')).toBe(false);
  });
});

describe('three floors', () => {
  /** Three floors with a boss each. The first boss may also be met as a hard fight on the second floor. */
  function floors3(change: Partial<RunRules> = {}, bosses?: EnemyDef[]): Content {
    const all = [foe('weak', 'normal', 1, 1), foe('tough', 'elite', 1, 1), ...(bosses ?? [foe('b1', 'boss', 1, 1), foe('b2', 'boss', 1, 1), foe('b3', 'boss', 1, 1)])];
    const c = contentWith([event('nothing', [])], all);
    return { ...c, run: { ...runRules, floors: [{ boss: 'b1' }, { boss: 'b2', alsoHard: ['b1'] }, { boss: 'b3' }], ...change } };
  }
  const c3 = floors3();

  /** Go straight to this floor's boss, beat it, and take no pieces. */
  function beatBoss(run: Run, c: Content = c3): Run {
    let r = must(travel({ ...run, map: line() }, c, 0));
    expect(r.encounter!.tier).toBe('boss');
    r = winFight(r, c);
    while (r.phase === 'reward') r = must(pickReward(r, c, r.offers!.findIndex((o) => o !== null), null));
    return r;
  }

  it('starts on floor 1 with a map of its own and no rows gained', () => {
    const run = createRun(c3, 1, 5, 'free');
    expect([run.floor, run.rowsGained, run.climb, run.map.stops.length]).toEqual([1, 0, null, 9]);
    expect(run.map.stops[8].map((n) => n.kind)).toEqual(['boss']);
    expect(run.map).toEqual(createRun(c3, 1, 5, 'free').map);
  });

  it('makes each floor\'s map when the party reaches it, the same for the same seed', () => {
    const climb = (seed: number) => {
      const maps: RunMap[] = [];
      let run = begin(c3, 1, seed, 'free');
      for (let i = 0; i < 2; i++) {
        run = beatBoss(run);
        maps.push(run.map);
      }
      return { run, maps };
    };
    const a = climb(11);
    expect(a.run.floor).toBe(3);
    expect(a.run.path).toEqual([]);
    for (const m of a.maps) {
      expect(m.stops.length).toBe(9);
      expect(m.stops[8].map((n) => n.kind)).toEqual(['boss']);
    }
    expect(climb(11)).toEqual(a);
    expect(Array.from({ length: 10 }, (_, i) => JSON.stringify(climb(20 + i).maps[0])).some((m, _, all) => m !== all[0])).toBe(true);
  });

  it('lets later floors use their own fixed stops and earliest stops, keeping a rest or shop before the boss', () => {
    const later = Array.from({ length: 200 }, (_, seed) => generateMap(mapRules, makeRng(seed), 2));
    expect(later.some((m) => m.stops[0].some((n) => n.kind !== 'fight'))).toBe(true);
    expect(later.some((m) => m.stops.slice(0, 3).some((stop) => stop.some((n) => n.kind === 'elite' || n.kind === 'rest')))).toBe(true);
    for (const m of later) expect(m.stops[7].map((n) => n.kind)).toEqual(['rest', 'shop', 'rest'].slice(0, m.stops[7].length));
    // The first floor still keeps to its own.
    for (const m of Array.from({ length: 50 }, (_, seed) => generateMap(mapRules, makeRng(seed), 1))) expect(m.stops[0].every((n) => n.kind === 'fight')).toBe(true);
  });

  it('meets the bosses in order, one at the top of each floor', () => {
    let run = begin(c3, 1, 3, 'free');
    const met: string[] = [];
    for (let i = 0; i < 3; i++) {
      met.push(must(travel({ ...run, map: line() }, c3, 0)).encounter!.enemyId);
      if (i < 2) run = beatBoss(run);
    }
    expect(met).toEqual(['b1', 'b2', 'b3']);
  });

  it('meets an enemy that names its floors only on those, and one that names none on every floor', () => {
    const late = { ...foe('late', 'normal', 1, 1), floors: [2, 3] };
    const hard2 = { ...foe('hard2', 'elite', 1, 1), floors: [2] };
    const c: Content = { ...c3, enemies: [...c3.enemies, late, hard2], defs: { ...c3.defs, ...Object.fromEntries([...late.unique, ...hard2.unique].map((p) => [p.id, p])) } };
    const met = (floor: number, kind: NodeKind) =>
      [...new Set(Array.from({ length: 30 }, (_, seed) => must(travel({ ...begin(c, 1, seed, 'free'), floor, map: line(kind) }, c, 0)).encounter!.enemyId))].sort();
    expect([1, 2, 3].map((floor) => met(floor, 'fight'))).toEqual([['weak'], ['late', 'weak'], ['late', 'weak']]);
    // A floor's returning boss is let in as before, beside the hard enemies kept to that floor.
    expect([1, 2, 3].map((floor) => met(floor, 'elite'))).toEqual([['tough'], ['b1', 'hard2', 'tough'], ['tough']]);
  });

  it('lets a floor bring an earlier boss back as a hard fight', () => {
    const met = (floor: number) =>
      new Set(Array.from({ length: 30 }, (_, seed) => must(travel({ ...begin(c3, 1, seed, 'free'), floor, map: line('elite') }, c3, 0)).encounter!.enemyId));
    expect([...met(1)]).toEqual(['tough']);
    expect([...met(2)].sort()).toEqual(['b1', 'tough']);
    expect([...met(3)]).toEqual(['tough']);
    // Met as a hard fight, it is scaled and rewarded as one.
    const hard = Array.from({ length: 30 }, (_, seed) => must(travel({ ...begin(c3, 1, seed, 'free'), floor: 2, map: line('elite') }, c3, 0))).find((r) => r.encounter!.enemyId === 'b1')!;
    expect(hard.encounter!.tier).toBe('elite');
  });

  it('after the first and second boss: heals to full, adds a row, gives coins and a reward, then opens the next floor', () => {
    let run = { ...begin(c3, 2, 4, 'free'), health: 30 };
    for (const floor of [2, 3]) {
      const before = run;
      let r = must(travel({ ...run, map: line() }, c3, 0));
      expect(bossPrize(r, c3)).toEqual({ healed: before.maxHealth - before.health, rows: 1, floor });
      r = winFight(r, c3);
      expect(r.phase).toBe('reward');
      expect(r.offers!.every((o) => o !== null && o.length === 3)).toBe(true);
      expect([r.floor, r.path, r.health, r.rowsGained, r.board.height]).toEqual([floor, [], r.maxHealth, floor - 1, before.board.height + 1]);
      expect(r.climb).toEqual({ healed: before.maxHealth - before.health, rows: 1 });
      expect(r.purses).toEqual(before.purses.map((coins) => coins + runRules.tiers.boss.coinsPerPlayer));
      r = must(pickReward(must(pickReward(r, c3, 0, null)), c3, 1, null));
      expect(r.phase).toBe('map');
      expect(reachable(r.map, r.path).length).toBeGreaterThan(0);
      // The note goes once the party moves on.
      r = must(travel(r, c3, 0));
      expect(r.climb).toBeNull();
      run = { ...r, phase: 'map', encounter: null, event: null, shop: null, path: [], health: 10 };
    }
  });

  it('heals by the percent in the rules, never past full', () => {
    const c = floors3({ afterBoss: { rows: 1, mostRows: 2, healPercent: 25 } });
    const run = { ...begin(c, 1, 4, 'free'), health: 5 };
    const max = run.maxHealth;
    expect(beatBoss(run, c).health).toBe(5 + Math.floor((max * 25) / 100));
    expect(beatBoss({ ...run, health: max - 1 }, c).health).toBe(max);
  });

  it('wins the run on beating the third boss', () => {
    let run = begin(c3, 1, 8, 'free');
    run = beatBoss(beatBoss(run));
    expect([run.floor, run.rowsGained]).toEqual([3, 2]);
    const r = winFight(must(travel({ ...run, map: line() }, c3, 0)), c3);
    expect([r.phase, r.offers, r.floor, r.rowsGained]).toEqual(['won', null, 3, 2]);
    expect(bossPrize(must(travel({ ...run, map: line() }, c3, 0)), c3)).toBeNull();
  });

  it('never gains more rows than the most allowed', () => {
    const c = floors3({ afterBoss: { rows: 2, mostRows: 3, healPercent: 100 } });
    const start = begin(c, 1, 2, 'free');
    const once = beatBoss(start, c);
    const twice = beatBoss(once, c);
    expect([once.rowsGained, twice.rowsGained]).toEqual([2, 3]);
    expect(twice.board.height).toBe(start.board.height + 3);
    expect(twice.climb).toEqual({ healed: 0, rows: 1 });
    const none = floors3({ afterBoss: { rows: 1, mostRows: 0, healPercent: 100 } });
    expect(beatBoss(begin(none, 1, 2, 'free'), none).board.height).toBe(start.board.height);
  });

  it('adds the row at the bottom: the entries, placed pieces and fixed pieces stay where they were', () => {
    let run = begin(c3, 1, 6, 'fixed');
    const ee = Object.values(run.board.pieces).find((p) => p.def === 'ee')!.uid;
    const blk = Object.values(run.board.pieces).find((p) => p.def === 'blk')!.uid;
    run = must(arrange(run, c3, { kind: 'place', uid: ee, x: 0, y: run.board.sources[0].y, rot: 0 }));
    run = must(arrange(run, c3, { kind: 'place', uid: blk, x: 4, y: 3, rot: 0 }));
    const before = run.board;
    run = beatBoss(run);
    expect(run.board.height).toBe(before.height + 1);
    expect([run.board.width, run.board.sources, run.board.placed]).toEqual([before.width, before.sources, before.placed]);
    expect(run.locked.sort()).toEqual([ee, blk].sort());
    // Fixed pieces stay fixed, and a spare piece can go on the new bottom row.
    expect(arrange(run, c3, { kind: 'bench', uid: ee }).ok).toBe(false);
    const spare = run.board.benches[0][0];
    const low = must(arrange(run, c3, { kind: 'place', uid: spare, x: 3, y: run.board.height - 1, rot: 0 }));
    expect(locate(low.board, spare)).toMatchObject({ y: before.height });
  });

  it('gives the enemy\'s board the same size and entries as the party\'s on every floor', () => {
    for (const players of [1, 2, 4]) {
      let run = begin(c3, players, 9, 'free');
      for (let floor = 1; floor <= 3; floor++) {
        for (const kind of ['fight', 'elite', 'boss'] as NodeKind[]) {
          const at = must(travel({ ...run, map: kind === 'boss' ? line() : line(kind) }, c3, 0));
          const shown = at.encounter!.foe;
          expect([shown.width, shown.height, shown.sources]).toEqual([run.board.width, run.board.height, run.board.sources]);
          expect(must(beginFight(at, c3)).fight!.foe.height).toBe(run.board.height);
        }
        if (floor < 3) run = beatBoss(run);
      }
      expect(run.board.height).toBe(testRules.rowsBase + testRules.rowsPerPlayer * players + 2);
    }
  });

  it('never offers a boss\'s own piece that heals, and fills the place with a generic piece when it has no other', () => {
    const healing: PieceDef = { ...testDefs.ee, id: 'own-b1-mend', name: 'mend', effects: [{ kind: 'heal', amount: 5 }], enemy: 'b1' };
    const mixed = { ...foe('b1', 'boss', 1, 1) };
    mixed.unique = [...mixed.unique, healing];
    const onlyHeals = { ...foe('b1', 'boss', 1, 1), unique: [healing] };
    for (const boss of [mixed, onlyHeals]) {
      const c = floors3({}, [boss, foe('b2', 'boss', 1, 1), foe('b3', 'boss', 1, 1)]);
      for (let seed = 1; seed <= 20; seed++) {
        const at = must(travel({ ...begin(c, 1, seed, 'free'), map: line() }, c, 0));
        // A boss whose only piece heals still needs it to hit: give the party the win.
        const won: Run = { ...must(beginFight(at, c)), fight: { ...must(beginFight(at, c)).fight!, result: 'won' } };
        const offers = must(finishFight(won, c)).offers![0]!;
        expect(offers).toHaveLength(3);
        for (const id of offers) expect(baseOf(id)).not.toBe('own-b1-mend');
        if (boss === mixed) expect(baseOf(offers[0])).toBe('own-b1');
      }
    }
  });

  it('scales enemies by the stop and the floor, as the tier\'s numbers say', () => {
    const tiers = { ...runRules.tiers, normal: { ...runRules.tiers.normal, healthPercent: 30, healthPercentPerStop: 10, healthPercentPerFloor: 50, strengthPercent: 20, strengthPercentPerStop: 5, strengthPercentPerFloor: 40 } };
    const c = { ...floors3({ tiers }, [foe('b1', 'boss', 1, 1), foe('b2', 'boss', 1, 1), foe('b3', 'boss', 1, 1)]) };
    c.enemies = [foe('weak', 'normal', 300, 20), ...c.enemies.filter((e) => e.tier !== 'normal')];
    const at = (floor: number, stop: number) => {
      const kinds: NodeKind[] = [...Array.from({ length: stop - 1 }, () => 'event' as NodeKind), 'fight'];
      let run: Run = { ...begin(c, 1, 3, 'free'), floor, map: line(...kinds) };
      for (let i = 0; i < stop - 1; i++) run = must(leave(must(chooseEvent(must(travel(run, c, 0)), c, 0)), c));
      run = must(travel(run, c, 0));
      return [encounterEnemy(run, c)!.healthPerPlayer, encounterStrength(run, c)];
    };
    // Floor 1, stop 1: 30% and 20%. Floor 1, stop 4: 60% and 35%. Floor 3, stop 2: 30 + 10 + 100 = 140%, 20 + 5 + 80 = 105%.
    expect(at(1, 1)).toEqual([90, 20]);
    expect(at(1, 4)).toEqual([180, 35]);
    expect(at(3, 2)).toEqual([420, 105]);
  });

  it('sizes pieces by the floor and the stop: the last set of sizes that has begun', () => {
    const sets: RunRules['rewards']['sizeWeights'] = [
      { floor: 1, stop: 1, weights: { '1': 1 } },
      { floor: 1, stop: 4, weights: { '2': 1 } },
      { floor: 2, stop: 1, weights: { '3': 1 } },
      { floor: 3, stop: 5, weights: { '4': 1 } },
    ];
    const c: Content = { ...c3, run: { ...c3.run, rewards: { ...c3.run.rewards, sizeWeights: sets } } };
    const at = (floor: number, stop: number) => Object.keys(sizeWeights(c, { floor, path: Array.from({ length: stop }, () => 0) }))[0];
    expect([at(1, 0), at(1, 3), at(1, 4), at(1, 9), at(2, 0), at(3, 4), at(3, 5)]).toEqual(['1', '1', '2', '2', '3', '3', '4']);
  });
});

describe('fixed mode: pieces on the board cannot be moved', () => {
  const fixedFight = (entries: string[]) => startFight(board(1, entries), foe('e', 'normal', 1000, 1), testRules, testDefs, { fixed: true, foe: board(1, []) });
  const there = { enemyId: 'weak', tier: 'normal' as const, foe: board(1, []), seed: 1, rare: null };

  it('leaves everything movable when the mode is off', () => {
    const f = startFight(board(1, ['ee@0,1']), foe('e', 'normal', 1000, 1), testRules, testDefs, { foe: board(1, []) });
    expect(f.locked).toBeUndefined();
  });

  it('refuses to move, turn or take off a piece that was on the board when the round began', () => {
    const run: Run = { ...begin(content, 1, 1, 'fixed'), phase: 'fight', encounter: there, fight: fixedFight(['ee@0,1', 'blk']) };
    expect(fightAdjust(run, content, { kind: 'place', uid: 'ee', x: 3, y: 1, rot: 0 }).ok).toBe(false);
    expect(fightAdjust(run, content, { kind: 'place', uid: 'ee', x: 0, y: 1, rot: 1 }).ok).toBe(false);
    expect(fightAdjust(run, content, { kind: 'bench', uid: 'ee' }).ok).toBe(false);
  });

  it('still lets a spare piece be put down, moved until the round is played, and then holds it', () => {
    const c = contentWith([], [foe('weak', 'normal', 1000, 1), foe('boss', 'boss', 1, 1)]);
    let run: Run = { ...begin(c, 1, 1, 'fixed'), phase: 'fight', encounter: there, fight: fixedFight(['ee@0,1', 'blk']) };
    run = must(fightAdjust(run, c, { kind: 'place', uid: 'blk', x: 1, y: 1, rot: 0 }));
    run = must(fightAdjust(run, c, { kind: 'place', uid: 'blk', x: 4, y: 3, rot: 0 }));
    run = fightRound(run, c).run;
    expect(run.fight!.locked).toEqual(['blk', 'ee']);
    expect(fightAdjust(run, c, { kind: 'place', uid: 'blk', x: 1, y: 1, rot: 0 }).ok).toBe(false);
  });

  it('holds the pieces after the fight, but not ones put down since', () => {
    let run = must(travel(runOn(['fight', 'fight'], content, 1, 'fixed'), content, 0));
    const [ee, blk] = run.board.benches[0];
    run = must(arrange(run, content, { kind: 'place', uid: ee, x: 0, y: 1, rot: 0 }));
    run = must(arrange(run, content, { kind: 'place', uid: ee, x: 0, y: 1, rot: 0 }));
    run = must(pickReward(winFight(run), content, 0, null));
    expect(run.locked).toEqual([ee]);
    run = must(travel(run, content, 0));
    expect(arrange(run, content, { kind: 'place', uid: ee, x: 2, y: 1, rot: 0 }).ok).toBe(false);
    expect(arrange(run, content, { kind: 'bench', uid: ee }).ok).toBe(false);
    run = must(arrange(run, content, { kind: 'place', uid: blk, x: 1, y: 1, rot: 0 }));
    expect(arrange(run, content, { kind: 'bench', uid: blk }).ok).toBe(true);
  });

  it('holds nothing in the mode where pieces can move', () => {
    let run = must(pickReward(winFight(must(travel(runOn(['fight', 'fight']), content, 0))), content, 0, null));
    expect(run.locked).toEqual([]);
    run = must(travel(run, content, 0));
    expect(arrange(run, content, { kind: 'bench', uid: run.board.placed[0].uid }).ok).toBe(true);
  });

  it('lets a shop free a fixed piece for a fee that rises each time, and will not buy a fixed piece', () => {
    let run = must(travel(runOn(['fight', 'shop'], content, 1, 'fixed'), content, 0));
    const [ee, blk] = run.board.benches[0];
    run = must(arrange(run, content, { kind: 'place', uid: blk, x: 1, y: 1, rot: 0 }));
    run = must(travel(must(pickReward(winFight(run), content, 0, null)), content, 0));
    run = holding(run, 100);
    expect(sell(run, content, ee).ok).toBe(false);
    expect(freeCost(run, content)).toBe(15);
    run = must(freePiece(run, content, ee));
    expect([run.purses, run.locked, locate(run.board, ee), run.board.benches[0].includes(ee)]).toEqual([[85], [blk], null, true]);
    expect(freePiece(run, content, ee).ok).toBe(false);
    expect(freeCost(run, content)).toBe(25);
    expect(freePiece(holding(run, 24), content, blk)).toEqual({ ok: false, reason: 'That costs 25 coins and you have 24.' });
    expect(sell(run, content, ee).ok).toBe(true);
  });

  it('frees a fixed piece with its owner\'s coins, whoever else could pay', () => {
    let run = must(travel(runOn(['fight', 'shop'], content, 2, 'fixed'), content, 0));
    run = must(travel(must(pickReward(must(pickReward(winFight(run), content, 0, null)), content, 1, null)), content, 0));
    const ee = Object.values(run.board.pieces).find((p) => p.def === 'ee')!;
    expect([ee.owner, run.locked]).toEqual([0, [ee.uid]]);
    expect(freePiece(holding(run, [14, 500]), content, ee.uid)).toEqual({ ok: false, reason: 'That costs 15 coins and Player 1 has 14.' });
    expect(must(freePiece(holding(run, [15, 7]), content, ee.uid)).purses).toEqual([0, 7]);
  });
});

describe('events', () => {
  const at = (e: EventDef, players = 1, change: Partial<Run> = {}): { run: Run; c: Content } => {
    const c = contentWith([e]);
    return { run: { ...must(travel(runOn(['event', 'fight'], c, players), c, 0)), ...change }, c };
  };
  const choose = (e: EventDef, players = 1, change: Partial<Run> = {}, index = 0): Run => {
    const { run, c } = at(e, players, change);
    return must(chooseEvent(run, c, index));
  };

  it('changes coins and health by the amount for each player, coins in each player\'s own', () => {
    expect(choose(event('e', [{ op: 'gainCoins', amount: 5 }]), 2, { purses: [20, 3] }).purses).toEqual([25, 8]);
    expect(choose(event('e', [{ op: 'loseCoins', amount: 5 }]), 2, { purses: [20, 7] }).purses).toEqual([15, 2]);
    expect(choose(event('e', [{ op: 'gainCoins', amount: 5 }]), 1).purses).toEqual([25]);
    expect(choose(event('e', [{ op: 'heal', amount: 4 }]), 2, { health: 10 }).health).toBe(18);
    expect(choose(event('e', [{ op: 'heal', amount: 40 }]), 2, { health: 10 }).health).toBe(60);
    expect(choose(event('e', [{ op: 'healPercent', amount: 30 }]), 2, { health: 10 }).health).toBe(28);
    expect(choose(event('e', [{ op: 'loseHealth', amount: 4 }]), 2).health).toBe(52);
    const tougher = choose(event('e', [{ op: 'gainMaxHealth', amount: 3 }]), 2, { health: 10 });
    expect([tougher.health, tougher.maxHealth]).toEqual([16, 66]);
  });

  it('never ends the run: health stops at 1', () => {
    expect(choose(event('e', [{ op: 'loseHealth', amount: 50 }]), 1, { health: 6 }).health).toBe(1);
  });

  it('refuses a choice that any player cannot pay their share of, and says who', () => {
    // Player 2 is short, however much Player 1 has.
    const { run, c } = at(event('e', [{ op: 'loseCoins', amount: 15 }], []), 3, { purses: [100, 14, 15] });
    expect(cannotPay(run, c.events[1].choices[0])).toEqual([1]);
    expect(chooseEvent(run, c, 0)).toEqual({ ok: false, reason: 'Player 2 does not have 15 coins.' });
    expect(chooseEvent(holding(run, [14, 14, 15]), c, 0)).toEqual({ ok: false, reason: 'Player 1 and Player 2 do not have 15 coins.' });
    expect(must(chooseEvent(holding(run, [100, 15, 15]), c, 0)).purses).toEqual([85, 0, 0]);
    expect(chooseEvent(run, c, 1).ok).toBe(true);
    const alone = at(event('e', [{ op: 'loseCoins', amount: 15 }], []), 1, { purses: [14] });
    expect(chooseEvent(alone.run, alone.c, 0)).toEqual({ ok: false, reason: 'You do not have 15 coins.' });
  });

  it('allows one choice, then the party moves on to the map', () => {
    const { run, c } = at(event('e', [], []));
    expect(leave(run, c).ok).toBe(false);
    const chosen = must(chooseEvent(run, c, 1));
    expect(chosen.event).toEqual({ id: 'e', chosen: 1, changes: [] });
    expect(chooseEvent(chosen, c, 0).ok).toBe(false);
    const on = must(leave(chosen, c));
    expect([on.phase, on.event]).toEqual(['map', null]);
  });

  it('gives each player a piece of the size named, and says which', () => {
    const run = choose(event('e', [{ op: 'gainPiece', size: 3 }]), 2);
    expect(run.event!.changes.map((x) => [x.player, x.change, run.generated[x.def].cells.length])).toEqual([[0, 'gained', 3], [1, 'gained', 3]]);
    for (const owner of [0, 1]) expect(run.board.benches[owner].length).toBe(kits[classes[owner].id].length + 1);
  });

  it('gives and offers a player generic pieces and pieces of their own class, and no other class\'s', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      for (const e of [event('e', [{ op: 'gainPiece', size: 1 }]), event('e', [{ op: 'pick', sizes: [1, 3] }])]) {
        const c = contentWith([e]);
        let run: Run = { ...begin(c, 2, seed, 'free'), map: line('event', 'fight') };
        run = must(chooseEvent(must(travel(run, c, 0)), c, 0));
        const got: [number, string][] = run.event!.changes.map((x) => [x.player, baseOf(x.def)]);
        if (e.choices[0].effects[0].op === 'pick') must(leave(run, c)).offers!.forEach((list, player) => list!.forEach((def) => got.push([player, baseOf(def)])));
        for (const [player, def] of got) {
          expect(classes[1 - player].pool).not.toContain(def);
          seen.add(classes[player].pool.includes(def) ? `class ${player}` : 'generic');
        }
      }
    }
    expect([...seen].sort()).toEqual(['class 0', 'class 1', 'generic']);
  });

  it('gives each player a rare piece made for the run', () => {
    const run = choose(event('e', [{ op: 'gainRare' }]), 2);
    const made = run.event!.changes.map((x) => x.def);
    expect(new Set(made).size).toBe(2);
    for (const def of made) expect(run.generated[def].rare).toBe(true);
  });

  it('takes a piece of the size named from each player who has one, a spare one first', () => {
    const { run, c } = at(event('e', [{ op: 'losePiece', size: 1 }]), 1);
    const [ee, blk] = run.board.benches[0];
    const placed = must(arrange({ ...run, phase: 'arrange' }, c, { kind: 'place', uid: ee, x: 0, y: 1, rot: 0 }));
    const after = must(chooseEvent({ ...placed, phase: 'event' }, c, 0));
    expect(after.board.pieces[blk]).toBeUndefined();
    expect(after.board.pieces[ee]).toBeDefined();
    expect(after.event!.changes).toEqual([{ player: 0, def: 'blk', change: 'lost' }]);
    // Nobody has a piece of four cells, so nothing is lost.
    expect(choose(event('e', [{ op: 'losePiece', size: 4 }]), 2).event!.changes).toEqual([]);
  });

  it('copies one of each player\'s own pieces', () => {
    const run = choose(event('e', [{ op: 'copyPiece' }]), 2);
    expect(run.event!.changes.length).toBe(2);
    for (const x of run.event!.changes) {
      // A new copy of a piece the player has, with connectors of its own.
      expect(kits[classes[x.player].id]).toContain(baseOf(x.def));
      expect(x.def).not.toBe(baseOf(x.def));
      expect(run.generated[x.def].base).toBe(baseOf(x.def));
    }
  });

  it('offers a choice of pieces of the sizes named, then returns to the map', () => {
    const { run, c } = at(event('e', [{ op: 'pick', sizes: [2, 3] }]), 2);
    let r = must(leave(must(chooseEvent(run, c, 0)), c));
    expect(r.phase).toBe('reward');
    for (const list of r.offers!) for (const def of list!) expect([2, 3]).toContain(r.generated[def].cells.length);
    r = must(pickReward(must(pickReward(r, c, 0, 0)), c, 1, null));
    expect(r.phase).toBe('map');
  });

  it('pays the skip coins for skipping an event\'s offer of pieces, as after a fight', () => {
    const { run, c } = at(event('e', [{ op: 'pick', sizes: [2, 3] }]), 2);
    const paid: Content = { ...c, run: { ...c.run, rewards: { ...c.run.rewards, skipCoins: 5 } } };
    let r = must(leave(must(chooseEvent(run, paid, 0)), paid));
    const [a, b] = r.purses;
    r = must(pickReward(r, paid, 0, 0));
    expect(r.purses).toEqual([a, b]);
    r = must(pickReward(r, paid, 1, null));
    expect([r.purses, r.phase]).toEqual([[a, b + 5], 'map']);
  });

  it('can lead to a fight, which pays as that tier does', () => {
    const { run, c } = at(event('e', [{ op: 'fight', tier: 'elite' }]));
    let r = must(leave(must(chooseEvent(run, c, 0)), c));
    expect([r.phase, r.encounter]).toMatchObject(['arrange', { enemyId: 'tough', tier: 'elite' }]);
    r = winFight(r, c);
    expect([r.phase, r.purses]).toEqual(['reward', [40]]);
    expect(must(pickReward(r, c, 0, null)).phase).toBe('map');
  });

  it('does not repeat an event until every event has been seen', () => {
    const c = contentWith([event('a', []), event('b', []), event('c', [])]);
    let run = runOn(['event', 'event', 'event', 'event'], c);
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      run = must(travel(run, c, 0));
      seen.push(run.event!.id);
      run = must(leave(must(chooseEvent(run, c, 0)), c));
    }
    expect(new Set(seen.slice(0, 3)).size).toBe(3);
    expect(seen).not.toContain('rest');
  });

  it('uses the rest event at a rest', () => {
    const run = { ...must(travel(runOn(['rest']), content, 0)), health: 10 };
    expect(run.event!.id).toBe('rest');
    expect(must(chooseEvent(run, content, 0)).health).toBe(19);
  });
});

describe('the starting shop', () => {
  const start = (players = 2, seed = 7, picked?: string[]) => createRun(content, players, seed, 'free', picked);
  const shelf = (run: Run, player: number) => run.shop!.stock.filter((item) => item && item.player === player).map((item) => item!.def);
  /** The pieces a shelf holds, whatever their copies are called. */
  const bases = (run: Run, player: number) => shelf(run, player).map(baseOf);
  const tabs = (def: PieceDef) => def.ports.filter((port) => port.kind === 'tab').length;

  it('gives each player a shelf of their own, of pieces of their class and generic ones, never another class\'s or a rare one', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const run = start(2, seed);
      expect(run.shop!.stock.length).toBe(8);
      for (const player of [0, 1]) {
        const mine = bases(run, player);
        expect(mine.length).toBe(4);
        expect(new Set(mine).size).toBe(4);
        for (const def of mine) {
          expect(classes[1 - player].pool).not.toContain(def);
          expect(testDefs[def].rare).toBeFalsy();
          seen.add(classes[player].pool.includes(def) ? `class ${player}` : 'generic');
        }
      }
      for (const item of run.shop!.stock) expect(item!.price).toBe(testDefs[baseOf(item!.def)].cells.length * 10);
    }
    expect([...seen].sort()).toEqual(['class 0', 'class 1', 'generic']);
  });

  it('puts an attack, a block piece and a piece with two tabs on every shelf', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const run = start(2, seed, ['a', 'b']);
      for (const player of [0, 1]) {
        const mine = shelf(run, player).map((def) => run.generated[def]);
        expect(mine.some((p) => mainEffect(p) === 'damage' || mainEffect(p) === 'bash')).toBe(true);
        expect(mine.some((p) => mainEffect(p) === 'block')).toBe(true);
        expect(mine.some((p) => tabs(p) >= 2)).toBe(true);
      }
    }
  });

  it('is the same for the same seed', () => {
    expect(start(2, 11)).toEqual(start(2, 11));
    expect(Array.from({ length: 10 }, (_, seed) => JSON.stringify(shelf(start(1, seed), 0))).some((x, _, all) => x !== all[0])).toBe(true);
  });

  it('sells a player what is on their own shelf, and refuses what is on another player\'s', () => {
    const run = start();
    const theirs = run.shop!.stock.findIndex((item) => item!.player === 1);
    const refused = buy(run, content, theirs, 0);
    expect(refused).toEqual({ ok: false, reason: 'That is on another player\'s shelf.' });
    const after = must(buy(run, content, theirs, 1));
    // Paid from that player's own coins.
    expect(after.purses).toEqual([20, 20 - run.shop!.stock[theirs]!.price]);
    expect(after.board.benches[1].map((uid) => after.board.pieces[uid].def)).toEqual([run.shop!.stock[theirs]!.def]);
  });

  it('lets the pieces just bought be arranged, unlike any other shop', () => {
    const run = must(buy(start(1), content, 0, 0));
    const uid = run.board.benches[0][0];
    const placed = arrange(run, content, { kind: 'place', uid, x: 0, y: run.board.sources[0].y, rot: 0 });
    expect(placed.ok).toBe(true);
  });

  it('rerolls a player\'s unsold pieces for their own coins, 5 then 10 then 15, and leaves the sold places and the other shelves alone', () => {
    const run = must(buy(holding(start(), 200), content, 0, 0));
    expect(rerollCost(run, content, 0)).toBe(5);
    const once = must(reroll(run, content, 0));
    expect(once.purses).toEqual([run.purses[0] - 5, 200]);
    expect(once.shop!.stock[0]).toBeNull();
    // Player 2's shelf is as it was.
    expect(shelf(once, 1)).toEqual(shelf(run, 1));
    expect(shelf(once, 0).length).toBe(3);
    expect(shelf(once, 0)).not.toEqual(shelf(run, 0));
    for (const def of bases(once, 0)) expect(classes[1].pool).not.toContain(def);
    expect(rerollCost(once, content, 0)).toBe(10);
    expect(rerollCost(once, content, 1)).toBe(5);
    const twice = must(reroll(once, content, 0));
    expect([twice.purses[0], rerollCost(twice, content, 0)]).toEqual([once.purses[0] - 10, 15]);
    // The same seed and the same steps give the same shelf.
    expect(must(reroll(run, content, 0))).toEqual(once);
  });

  it('keeps an attack, a block piece and a piece with two tabs on a full shelf after a reroll', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const after = must(reroll(holding(start(1, seed), 100), content, 0));
      const run = after.shop!.stock.map((item) => after.generated[item!.def]);
      expect(run.some((p) => mainEffect(p) === 'damage' || mainEffect(p) === 'bash')).toBe(true);
      expect(run.some((p) => mainEffect(p) === 'block')).toBe(true);
      expect(run.some((p) => tabs(p) >= 2)).toBe(true);
    }
  });

  it('refuses a reroll the player cannot pay for, even when another could, or of an empty shelf', () => {
    expect(reroll(holding(start(1), 4), content, 0)).toEqual({ ok: false, reason: 'A reroll costs 5 coins and you have 4.' });
    expect(reroll(holding(start(), [500, 4]), content, 1)).toEqual({ ok: false, reason: 'A reroll costs 5 coins and Player 2 has 4.' });
    const empty = holding(start(1), 500);
    const bare = [0, 1, 2, 3].reduce((run, i) => must(buy(run, content, i, 0)), empty);
    expect(reroll(bare, content, 0).ok).toBe(false);
    expect(reroll(start(), content, 5).ok).toBe(false);
  });

  it('is left for the map, with floor 1 ahead and the coins not spent', () => {
    const run = must(buy(start(1), content, 0, 0));
    const on = must(leave(run, content));
    expect([on.phase, on.shop, on.path, on.purses]).toEqual(['map', null, [], run.purses]);
    expect(on.board.benches[0].length).toBe(1);
    expect(reachable(on.map, on.path).length).toBeGreaterThan(0);
  });

  it('is not left until the player has bought a piece', () => {
    const run = start(1);
    expect(stillToBuy(run, content)).toEqual([0]);
    expect(leave(run, content)).toEqual({ ok: false, reason: 'Buy a piece first.' });
    const bought = must(buy(run, content, 0, 0));
    expect(stillToBuy(bought, content)).toEqual([]);
    expect(leave(bought, content).ok).toBe(true);
    // Selling it again puts the player back where they started.
    const sold = must(sell(bought, content, bought.board.benches[0][0]));
    expect(leave(sold, content)).toEqual({ ok: false, reason: 'Buy a piece first.' });
  });

  it('with several players, is not left while any of them has no piece, and says who', () => {
    const run = holding(start(3), 500);
    const on = (r: Run, player: number) => r.shop!.stock.findIndex((item) => item !== null && item.player === player);
    expect(leave(run, content)).toEqual({ ok: false, reason: 'Player 1, Player 2 and Player 3 have not bought a piece.' });
    const one = must(buy(run, content, on(run, 1), 1));
    expect(leave(one, content)).toEqual({ ok: false, reason: 'Player 1 and Player 3 have not bought a piece.' });
    const two = must(buy(one, content, on(one, 0), 0));
    expect(leave(two, content)).toEqual({ ok: false, reason: 'Player 3 has not bought a piece.' });
    expect(leave(must(buy(two, content, on(two, 2), 2)), content).ok).toBe(true);
  });

  it('lets off a player who cannot afford any piece left on their shelf with their own coins', () => {
    const run = start(2);
    const theirs = run.shop!.stock.findIndex((item) => item !== null && item.player === 1);
    const bought = must(buy(run, content, theirs, 1));
    const cheapest = Math.min(...bought.shop!.stock.filter((item) => item !== null && item.player === 0).map((item) => item!.price));
    expect(leave(holding(bought, [cheapest, 0]), content)).toEqual({ ok: false, reason: 'Player 1 has not bought a piece.' });
    // Another player's coins do not count: Player 1 alone is short.
    const broke = holding(bought, [cheapest - 1, 500]);
    expect(stillToBuy(broke, content)).toEqual([]);
    expect(leave(broke, content).ok).toBe(true);
  });

  it('asks each player with their own coins: with two players owning nothing, only the one who can afford a piece must buy', () => {
    const run = start(2);
    const cheapest = (player: number) => Math.min(...run.shop!.stock.filter((item) => item !== null && item.player === player).map((item) => item!.price));
    // Only Player 2 can afford something on their shelf.
    const second = holding(run, [cheapest(0) - 1, cheapest(1)]);
    expect(stillToBuy(second, content)).toEqual([1]);
    expect(leave(second, content)).toEqual({ ok: false, reason: 'Player 2 has not bought a piece.' });
    // And the other way round.
    expect(stillToBuy(holding(run, [cheapest(0), cheapest(1) - 1]), content)).toEqual([0]);
  });
});

describe('the shop', () => {
  /** A shop, with each player holding `coins`. */
  const shop = (players = 1, coins = 100, c: Content = content): Run => holding(must(travel(runOn(['shop', 'fight'], c, players), c, 0)), coins);

  it('stocks different ordinary pieces at the price for their size, and a rare one', () => {
    const run = shop();
    const stock = run.shop!.stock.map((item) => item!);
    expect(stock.length).toBe(4);
    expect(new Set(stock.map((s) => s.def)).size).toBe(4);
    expect(new Set(stock.map((s) => baseOf(s.def))).size).toBe(4);
    for (const item of stock.slice(0, 3)) expect(item.price).toBe(testDefs[baseOf(item.def)].cells.length * 10);
    expect([runDefs(run, content)[stock[3].def].rare, stock[3].price]).toEqual([true, 80]);
  });

  it('sells a piece to the player named, once, for that player\'s own coins', () => {
    const run = shop(2);
    // A generic piece, which either player may take.
    const at = run.shop!.stock.findIndex((item) => !classes.some((c) => c.pool.includes(baseOf(item!.def))) && !runDefs(run, content)[item!.def].rare);
    const item = run.shop!.stock[at]!;
    const after = must(buy(run, content, at, 1));
    expect(after.purses).toEqual([100, 100 - item.price]);
    // The player gets the very copy that was on the shelf.
    expect(after.board.benches[1].map((uid) => after.board.pieces[uid].def)).toContain(item.def);
    expect(after.shop!.stock[at]).toBeNull();
    expect(buy(after, content, at, 1).ok).toBe(false);
    // Refused when the buyer is short, though the other player could pay.
    expect(buy(holding(run, [500, item.price - 1]), content, at, 1)).toEqual({ ok: false, reason: `That costs ${item.price} coins and Player 2 has ${item.price - 1}.` });
    expect(buy(run, content, at, 5).ok).toBe(false);
  });

  it('stocks generic pieces and pieces of the classes in the party, and sells a class\'s piece only to that class', () => {
    const stockOf = (players: number, seed: number, picked?: string[]) => must(travel(holding({ ...begin(content, players, seed, 'free', picked), map: line('shop', 'fight') }, 500), content, 0));
    // Alone as class "a", no shop has a piece of class "b".
    const alone = Array.from({ length: 40 }, (_, seed) => stockOf(1, seed + 1)).flatMap((run) => run.shop!.stock.map((item) => baseOf(item!.def)));
    expect(alone.some((def) => classes[0].pool.includes(def))).toBe(true);
    expect(alone.some((def) => classes[1].pool.includes(def))).toBe(false);
    // With both classes in the party, either may be stocked; a piece goes to its own class and nobody else.
    let sold = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const run = stockOf(2, seed);
      run.shop!.stock.forEach((item, index) => {
        const owner = classes.findIndex((c) => c.pool.includes(baseOf(item!.def)));
        if (owner < 0) return;
        sold++;
        const refused = buy(run, content, index, 1 - owner);
        expect(refused.ok).toBe(false);
        if (!refused.ok) expect(refused.reason).toContain(classes[owner].name);
        expect(buy(run, content, index, owner).ok).toBe(true);
      });
    }
    expect(sold).toBeGreaterThan(0);
    // Two players of one class can each buy it.
    const pair = Array.from({ length: 40 }, (_, seed) => stockOf(2, seed + 1, ['a', 'a'])).find((run) => run.shop!.stock.some((item) => classes[0].pool.includes(baseOf(item!.def))))!;
    const index = pair.shop!.stock.findIndex((item) => classes[0].pool.includes(baseOf(item!.def)));
    for (const player of [0, 1]) expect(buy(pair, content, index, player).ok).toBe(true);
  });

  it('buys a piece back for half its price, on the board or spare', () => {
    const run = shop();
    const bar = run.board.benches[0][2];
    const after = must(sell(run, content, bar));
    expect(after.purses).toEqual([110]);
    expect(after.board.pieces[bar]).toBeUndefined();
    expect(after.board.benches[0]).not.toContain(bar);
    expect(sell(after, content, bar).ok).toBe(false);
  });

  it('pays for a piece sold into its owner\'s coins', () => {
    const run = shop(2);
    const theirs = run.board.benches[1][0];
    const price = sellPrice(runDefs(run, content)[run.board.pieces[theirs].def], content);
    expect(must(sell(run, content, theirs)).purses).toEqual([100, 100 + price]);
  });

  it('heals a quarter of full health once a visit, for a price for each player, paid by the player who buys it', () => {
    const run = { ...shop(2), health: 20 };
    const after = must(buyHeal(run, content, 1));
    expect([after.health, after.purses]).toEqual([35, [100, 80]]);
    expect(buyHeal(after, content, 0).ok).toBe(false);
    expect(buyHeal(holding(run, [500, 19]), content, 1)).toEqual({ ok: false, reason: 'That costs 20 coins and Player 2 has 19.' });
    expect(buyHeal({ ...run, health: 60 }, content, 0).ok).toBe(false);
    expect(buyHeal(run, content, 2).ok).toBe(false);
  });

  it('sells no healing when the rules set what a heal restores to nothing', () => {
    const none: Content = { ...content, run: { ...runRules, shop: { ...runRules.shop, heal: { coinsPerPlayer: 10, percent: 0 } } } };
    expect(shopHeals(content)).toBe(true);
    expect(shopHeals(none)).toBe(false);
    const r = buyHeal({ ...shop(2), health: 20 }, none, 0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('Shops do not sell healing.');
  });

  it('rerolls its shared stock, a rare piece for a rare one, for a price that rises in that shop, paid by the player who rerolls', () => {
    const run = must(buy(shop(2), content, 0, 0));
    expect([run.shop!.start, rerollCost(run, content, 0), rerollCost(run, content, 1)]).toEqual([false, 5, 5]);
    const once = must(reroll(run, content, 1));
    expect(once.purses).toEqual([run.purses[0], run.purses[1] - 5]);
    expect(once.shop!.stock[0]).toBeNull();
    const stock = once.shop!.stock.slice(1).map((item) => item!);
    expect(stock.map((item) => item.def)).not.toEqual(run.shop!.stock.slice(1).map((item) => item!.def));
    expect(stock.map((item) => runDefs(once, content)[item.def].rare === true)).toEqual([false, false, true]);
    expect(stock[2].price).toBe(80);
    // The rare piece that was replaced is forgotten.
    expect(once.generated[run.shop!.stock[3]!.def]).toBeUndefined();
    // One shelf for the party: either player's reroll raises the price for both.
    expect([rerollCost(once, content, 0), rerollCost(once, content, 1)]).toEqual([10, 10]);
    expect(reroll(holding(once, [9, 500]), content, 0)).toEqual({ ok: false, reason: 'A reroll costs 10 coins and Player 1 has 9.' });
  });

  it('is left for the map', () => {
    const on = must(leave(shop(), content));
    expect([on.phase, on.shop]).toEqual(['map', null]);
  });

  it('can be left by a party that owns no piece and buys none', () => {
    const run = shop(2);
    const bare = { ...run, board: makeBoard(content.rules, [[], []]) };
    expect(stillToBuy(bare, content)).toEqual([]);
    expect(leave(bare, content).ok).toBe(true);
  });
});

describe('fewer repeats', () => {
  // The rule is data: on here, off in the rest of these tests.
  const rep: Content = { ...content, run: { ...runRules, fewerRepeats: true } };
  const generic = content.pieces.filter((p) => !classes.some((c) => c.pool.includes(p.id))).map((p) => p.id);
  /** The same run, with each player owning exactly these pieces, as spares. */
  const owning = (run: Run, c: Content, owned: string[][]): Run => {
    let count = 0;
    const hands = owned.map((defs, owner) => defs.map((def) => ({ uid: `p${owner + 1}-${++count}`, def, owner })));
    return { ...run, board: makeBoard(c.rules, hands, run.rowsGained), pieceCount: count };
  };
  const shelf = (run: Run, player?: number) =>
    run.shop!.stock.filter((item) => item && item.player === player && !runDefs(run, content)[item.def].rare).map((item) => baseOf(item!.def));
  const seeds = Array.from({ length: 30 }, (_, i) => i + 1);

  it('is set in the data, and off draws as before', () => {
    expect(content.run.fewerRepeats).toBe(false);
    const fresh = createRun(content, 2, 5, 'free');
    expect(createRun({ ...content, run: { ...runRules, fewerRepeats: false } }, 2, 5, 'free')).toEqual(fresh);
  });

  it('offers after a fight a class piece and a generic piece the player does not own, while there are any', () => {
    const offers = (c: Content, seed: number, owned: string[]) => {
      const run = owning({ ...begin(c, 1, seed, 'free'), map: line('fight') }, c, [owned]);
      return winFight(must(travel(run, c, 0)), c).offers![0]!.map(baseOf);
    };
    // Class "a" has fork and ell; this player owns fork and every generic piece but two.
    const owned = ['fork', ...generic.filter((id) => id !== 'tt' && id !== 'bar')];
    const before = new Set<string>();
    for (const seed of seeds) {
      const [, own, other] = offers(rep, seed, owned);
      expect(own).toBe('ell');
      expect(['tt', 'bar']).toContain(other);
      offers(content, seed, owned).slice(1).forEach((id) => before.add(id));
    }
    // Without the rule, owned pieces were offered.
    expect([...before].some((id) => owned.includes(id))).toBe(true);
    // When the player owns all of them, they are still offered: never fewer offers.
    for (const seed of seeds.slice(0, 10)) {
      const list = offers(rep, seed, ['fork', 'ell', ...generic]);
      expect(list).toHaveLength(3);
      expect(['fork', 'ell']).toContain(list[1]);
      expect(generic).toContain(list[2]);
    }
  });

  it('offers one of the enemy\'s own pieces the player lacks, and one they have when they have them all', () => {
    const base = foe('weak', 'normal', 1, 1);
    const big = { ...testDefs.bar, id: 'own-big', name: 'own-big', enemy: 'weak' };
    const c0 = contentWith([], [{ ...base, unique: [...base.unique, big] }, foe('boss', 'boss', 1, 1)]);
    const c: Content = { ...c0, run: rep.run };
    const first = (owned: string[], seed: number) => {
      const run = owning({ ...begin(c, 1, seed, 'free'), map: line('fight') }, c, [owned]);
      return baseOf(winFight(must(travel(run, c, 0)), c).offers![0]![0]);
    };
    for (const seed of seeds) expect(first(['ee', 'own-weak'], seed)).toBe('own-big');
    const all = new Set(seeds.map((seed) => first(['ee', 'own-weak', 'own-big'], seed)));
    expect([...all].sort()).toEqual(['own-big', 'own-weak']);
  });

  it('rerolls a starting shelf without what the player owns, and with none of what it replaced while others will do', () => {
    const owned = ['fork', 'ee', 'blk', 'bar'];
    for (const seed of seeds) {
      const run = owning(holding(createRun(rep, 1, seed, 'free'), 100), rep, [owned]);
      const after = must(reroll(run, rep, 0));
      const now = shelf(after, 0);
      expect(now).toHaveLength(4);
      for (const id of now) expect(owned).not.toContain(id);
      // Owning nothing: what the reroll replaced does not come back, unless it was every piece that meets
      // a need (fork and split are the only pieces with two tabs).
      const bare = holding(createRun(rep, 1, seed, 'free'), 100);
      const again = shelf(must(reroll(bare, rep, 0)), 0);
      const forced = ['fork', 'split'].every((id) => shelf(bare, 0).includes(id));
      for (const id of again) if (!forced || !['fork', 'split'].includes(id)) expect(shelf(bare, 0)).not.toContain(id);
      // It still has what every shelf needs.
      const defs = after.shop!.stock.map((item) => after.generated[item!.def]);
      expect(defs.some((p) => mainEffect(p) === 'damage' || mainEffect(p) === 'bash')).toBe(true);
      expect(defs.some((p) => mainEffect(p) === 'block')).toBe(true);
    }
  });

  it('stocks a shop with what the party does not own, unless every player who may take a piece owns it', () => {
    const shopFor = (c: Content, seed: number, owned: string[][], picked?: string[]) =>
      must(travel(owning(holding({ ...begin(c, owned.length, seed, 'free', picked), map: line('shop', 'fight') }, 500), c, owned), c, 0));
    // Alone: everything but three pieces owned, so those three are stocked.
    const left = ['tt', 'bar', 'ell'];
    const mine = [...generic, 'fork'].filter((id) => !left.includes(id));
    for (const seed of seeds) expect(shelf(shopFor(rep, seed, [mine]), undefined).sort()).toEqual([...left].sort());
    // Two of class "a": both own every generic piece and ell; only the first owns fork. Fork is still stocked,
    // since the second may take it.
    const both = [...generic, 'ell'];
    let without = 0;
    for (const seed of seeds) {
      expect(shelf(shopFor(rep, seed, [[...both, 'fork'], both], ['a', 'a']), undefined)).toContain('fork');
      if (!shelf(shopFor(content, seed, [[...both, 'fork'], both], ['a', 'a']), undefined).includes('fork')) without++;
    }
    expect(without).toBeGreaterThan(0);
    // Once both own it, it is owned by everyone who may take it, like the rest; all are owned, so the shop is still full.
    expect(shelf(shopFor(rep, 1, [[...both, 'fork'], [...both, 'fork']], ['a', 'a']), undefined)).toHaveLength(3);
  });

  it('rerolls a shop without what it replaced while there are others', () => {
    for (const seed of seeds) {
      const run = holding(must(travel(owning({ ...begin(rep, 1, seed, 'free'), map: line('shop', 'fight') }, rep, [['ee']]), rep, 0)), 100);
      const after = must(reroll(run, rep, 0));
      const now = shelf(after, undefined);
      expect(now).toHaveLength(3);
      for (const id of now) expect([...shelf(run, undefined), 'ee']).not.toContain(id);
    }
  });

  it('offers and gives pieces at an event that the player does not own, of the sizes the event names', () => {
    const one = content.pieces.filter((p) => p.cells.length === 1 && !classes[1].pool.includes(p.id)).map((p) => p.id);
    const left = ['tt', 'stag', 'burn'];
    const c: Content = { ...contentWith([event('e', [{ op: 'pick', sizes: [1] }], [{ op: 'gainPiece', size: 2 }])]), run: rep.run };
    for (const seed of seeds.slice(0, 15)) {
      const run = owning({ ...must(travel({ ...begin(c, 1, seed, 'free'), map: line('event', 'fight') }, c, 0)) }, c, [one.filter((id) => !left.includes(id))]);
      expect(must(chooseEvent(run, c, 0)).offers![0]!.map(baseOf).sort()).toEqual([...left].sort());
      // Two-cell pieces are bar and jamwide: owning bar, the player is given jamwide; owning both, one of them.
      const two = (owned: string[]) => {
        const r = must(chooseEvent(owning(run, c, [owned]), c, 1));
        return baseOf(r.event!.changes[0].def);
      };
      expect(two(['bar'])).toBe('jamwide');
      expect(['bar', 'jamwide']).toContain(two(['bar', 'jamwide']));
    }
  });
});
