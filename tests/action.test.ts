import { describe, expect, it } from 'vitest';
import { actionKey, applyAction, createRun, makeBoard, needsEveryone, seatOf } from '../src/rules';
import type { Action, Content, Run } from '../src/rules';
import { testDefs, testEnemy, testRules, noFatigue } from './helpers';

const content: Content = {
  rules: testRules,
  run: {
    startingCoinsPerPlayer: 20,
    startShop: { stock: 4, classPercent: 50 },
    maxPlayers: 4,
    floors: [{ boss: 'dummy' }],
    afterBoss: { rows: 1, mostRows: 2, healPercent: 100 },
    map: { stops: 2, nodesMin: 1, nodesMax: 1, fixed: { '1': ['fight'], '2': ['shop'] }, weights: { fight: 1 }, minStop: {}, noRepeat: [] },
    tiers: {
      normal: { healthPercent: 100, healthPercentPerStop: 0, healthPercentPerFloor: 0, strengthPercent: 100, strengthPercentPerStop: 0, strengthPercentPerFloor: 0, coinsPerPlayer: 10, rarePercent: 0 },
      elite: { healthPercent: 100, healthPercentPerStop: 0, healthPercentPerFloor: 0, strengthPercent: 100, strengthPercentPerStop: 0, strengthPercentPerFloor: 0, coinsPerPlayer: 10, rarePercent: 0 },
      boss: { healthPercent: 100, healthPercentPerStop: 0, healthPercentPerFloor: 0, strengthPercent: 100, strengthPercentPerStop: 0, strengthPercentPerFloor: 0, coinsPerPlayer: 0, rarePercent: 0 },
    },
    modes: { free: { healthPercent: 100, strengthPercent: 100 }, fixed: { healthPercent: 100, strengthPercent: 100 } },
    rewards: { offers: 2, sizeWeights: [{ floor: 1, stop: 1, weights: { '1': 1, '2': 1 } }], skipCoins: 0 },
    shop: { stock: 2, rareStock: 0, prices: { '1': 5, '2': 10, '3': 15 }, rarePrice: 50, sellPercent: 50, heal: { coinsPerPlayer: 5, percent: 25 }, free: { start: 5, step: 5 }, reroll: { start: 5, step: 5 } },
    restEvent: 'rest',
    // No early fights unless a test asks: an enemy's own piece is on its board from the first fight.
    earlyFights: { fights: 0, simple: { kinds: ['damage', 'block'], flagged: false } },
    fewerRepeats: false,
    fatigue: noFatigue,
  },
  classes: [{ id: 'a', name: 'A', blurb: '', pool: ['fork'] }, { id: 'b', name: 'B', blurb: '', pool: ['heal'] }],
  pieces: Object.values(testDefs).filter((p) => !p.enemy),
  defs: testDefs,
  enemies: [testEnemy(15, 1, 'dummy', 'normal'), testEnemy(15, 1, 'dummy', 'elite'), testEnemy(15, 1, 'dummy', 'boss')],
  events: [
    { id: 'rest', name: 'rest', text: '', choices: [{ label: 'rest', effects: [], outcome: '' }] },
    { id: 'other', name: 'other', text: '', choices: [{ label: 'go', effects: [], outcome: '' }] },
  ],
};

const go = (run: Run, ...actions: Action[]): Run =>
  actions.reduce((r, action) => {
    const done = applyAction(r, content, action);
    if (!done.ok) throw new Error(`${action.kind}: ${done.reason}`);
    return done.value.run;
  }, run);

/**
 * Past the starting shop, with player 1 owning "ee" and "blk" and player 2 "tt" and "et". The seed is one
 * whose first enemy does not stand its jamming piece in the first column, where "ee" goes.
 */
const begun = (): Run => {
  const start = createRun(content, 2, 3, 'free');
  const hands = [['ee', 'blk'], ['tt', 'et']].map((defs, owner) => defs.map((def, i) => ({ uid: `p${owner + 1}-${owner * 2 + i + 1}`, def, owner })));
  return go({ ...start, board: makeBoard(content.rules, hands), pieceCount: 4 }, { kind: 'leave' });
};

describe('actions', () => {
  const start = begun();
  const ee = Object.values(start.board.pieces).find((p) => p.def === 'ee')!.uid;
  const tt = Object.values(start.board.pieces).find((p) => p.def === 'tt')!.uid;
  const place: Action = { kind: 'arrange', op: { kind: 'place', uid: ee, x: 0, y: start.board.sources[0].y, rot: 0 } };

  it('play a run from the map through a fight, a reward and a shop, each one plain data', () => {
    let run = go(start, { kind: 'travel', index: 0 }, place, { kind: 'beginFight' });
    expect(run.phase).toBe('fight');
    // The enemy has 30 health against two players: "ee" hits for 10 a round.
    const first = applyAction(run, content, { kind: 'round' });
    expect(first.ok && first.value.events.length).toBeGreaterThan(0);
    run = go(run, { kind: 'round' }, { kind: 'round' }, { kind: 'round' });
    expect(run.fight!.result).toBe('won');
    run = go(run, { kind: 'finishFight' }, { kind: 'pickReward', player: 0, choice: 0 }, { kind: 'pickReward', player: 1, choice: null });
    expect(run.phase).toBe('map');
    run = go(run, { kind: 'travel', index: 0 });
    expect(run.phase).toBe('shop');
    const coins = run.purses;
    run = go(run, { kind: 'buy', index: 0, player: 1 });
    // The buyer pays; the other player's coins are untouched.
    expect(run.purses[0]).toBe(coins[0]);
    expect(run.purses[1]).toBeLessThan(coins[1]);
    expect(go(run, { kind: 'leave' }).phase).toBe('map');
  });

  it('start a run in a shop where each player buys and rerolls from their own shelf, then set out', () => {
    let run = createRun(content, 2, 3, 'free');
    expect(run.phase).toBe('shop');
    const mine = run.shop!.stock.findIndex((item) => item!.player === 1);
    const price = run.shop!.stock[mine]!.price;
    run = go(run, { kind: 'buy', index: mine, player: 1 }, { kind: 'reroll', player: 0 });
    expect(run.purses).toEqual([20 - 5, 20 - price]);
    expect(run.board.benches.map((bench) => bench.length)).toEqual([0, 1]);
    const first = run.shop!.stock.findIndex((item) => item !== null && item.player === 0);
    expect(go(run, { kind: 'buy', index: first, player: 0 }, { kind: 'leave' }).phase).toBe('map');
  });

  it('survive being written out and read back, so they can be sent to another player', () => {
    const sent = JSON.parse(JSON.stringify([{ kind: 'travel', index: 0 }, place, { kind: 'beginFight' }, { kind: 'round' }])) as Action[];
    expect(go(JSON.parse(JSON.stringify(start)) as Run, ...sent)).toEqual(go(start, { kind: 'travel', index: 0 }, place, { kind: 'beginFight' }, { kind: 'round' }));
  });

  it('refuse what the run would refuse, with the reason', () => {
    expect(applyAction(start, content, { kind: 'beginFight' })).toMatchObject({ ok: false });
    expect(applyAction(start, content, { kind: 'round' })).toEqual({ ok: false, reason: 'There is no round to play.' });
    expect(applyAction(start, content, { kind: 'travel', index: 9 })).toMatchObject({ ok: false });
  });

  it('belong to the owner of the piece, or to the player choosing or buying', () => {
    expect(seatOf(start, place)).toBe(0);
    expect(seatOf(start, { kind: 'adjust', op: { kind: 'bench', uid: tt } })).toBe(1);
    expect(seatOf(start, { kind: 'sell', uid: tt })).toBe(1);
    expect(seatOf(start, { kind: 'freePiece', uid: ee })).toBe(0);
    expect(seatOf(start, { kind: 'pickReward', player: 1, choice: 0 })).toBe(1);
    expect(seatOf(start, { kind: 'buy', index: 0, player: 1 })).toBe(1);
    expect(seatOf(start, { kind: 'reroll', player: 1 })).toBe(1);
    expect(seatOf(start, { kind: 'buyHeal', player: 1 })).toBe(1);
  });

  it('belong to anyone when they are not about one player\'s pieces', () => {
    for (const action of [{ kind: 'travel', index: 0 }, { kind: 'beginFight' }, { kind: 'round' }, { kind: 'finishFight' }, { kind: 'leave' }, { kind: 'chooseEvent', index: 0 }] as Action[]) {
      expect(seatOf(start, action)).toBeNull();
    }
  });

  it('wait for everyone when they move the whole party on', () => {
    const shared = (['travel', 'beginFight', 'round', 'finishFight', 'chooseEvent', 'leave'] as const).map((kind) => needsEveryone({ kind, index: 0 } as Action));
    expect(shared).toEqual([true, true, true, true, true, true]);
    expect([needsEveryone(place), needsEveryone({ kind: 'buyHeal', player: 0 }), needsEveryone({ kind: 'sell', uid: ee })]).toEqual([false, false, false]);
  });

  it('have the same key when two players ask for the same thing', () => {
    expect(actionKey({ kind: 'travel', index: 1 })).toBe(actionKey({ kind: 'travel', index: 1 }));
    expect(actionKey({ kind: 'travel', index: 1 })).not.toBe(actionKey({ kind: 'travel', index: 2 }));
    expect(actionKey({ kind: 'chooseEvent', index: 0 })).not.toBe(actionKey({ kind: 'chooseEvent', index: 1 }));
    expect(actionKey({ kind: 'round' })).toBe('round');
  });
});
