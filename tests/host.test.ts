import { describe, expect, it } from 'vitest';
import { HostCore } from '../src/net/host';
import { tidyCode } from '../src/net/protocol';
import { leave, makeBoard } from '../src/rules';
import type { Action, Content, Run } from '../src/rules';
import { runPieces, testDefs, testEnemy, testRules, noFatigue } from './helpers';

const tier = { healthPercent: 100, healthPercentPerStop: 0, healthPercentPerFloor: 0, strengthPercent: 100, strengthPercentPerStop: 0, strengthPercentPerFloor: 0, coinsPerPlayer: 10, rarePercent: 0 };
const content: Content = {
  rules: testRules,
  run: {
    startingCoinsPerPlayer: 20,
    startShop: { stock: 4, classPercent: 50 },
    maxPlayers: 4,
    floors: [{ boss: 'dummy' }],
    afterBoss: { rows: 1, mostRows: 2, healPercent: 100 },
    map: { stops: 2, nodesMin: 2, nodesMax: 2, fixed: { '1': ['fight'], '2': ['shop'] }, weights: { fight: 1 }, minStop: {}, noRepeat: [] },
    tiers: { normal: tier, elite: tier, boss: tier },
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
  pieces: runPieces,
  defs: testDefs,
  enemies: [testEnemy(1000, 1, 'dummy', 'normal'), testEnemy(1000, 1, 'dummy', 'elite'), testEnemy(1000, 1, 'dummy', 'boss')],
  events: [
    { id: 'rest', name: 'rest', text: '', choices: [{ label: 'rest', effects: [], outcome: '' }] },
    { id: 'other', name: 'other', text: '', choices: [{ label: 'go', effects: [], outcome: '' }] },
  ],
};

const game = (guests = 1) => {
  const core = new HostCore(content, 'ABCD', 'host', 'Ann', 'free');
  for (let i = 0; i < guests; i++) core.join(`g${i + 1}`, `Guest ${i + 1}`);
  return core;
};
const go: Action = { kind: 'travel', index: 0 };

/** What each class's players own in these tests. A run starts with nothing, so a test that needs pieces is given these. */
const kits: Record<string, string[]> = { a: ['ee', 'blk'], b: ['tt', 'et'] };

/** Start the run and put the party past the starting shop, on the map, each player owning their class's kit. */
const begin = (core: HostCore, seed = 5): Run => {
  const start = core.start(seed);
  let count = 0;
  const hands = start.classes.map((cls, owner) => kits[cls].map((def) => ({ uid: `p${owner + 1}-${++count}`, def, owner })));
  // Owning pieces, the party may set out from the starting shop.
  const left = leave({ ...start, board: makeBoard(content.rules, hands), pieceCount: count }, content);
  if (!left.ok) throw new Error(left.reason);
  core.run = left.value;
  return core.run;
};

describe('the lobby', () => {
  it('seats the host first and guests in the order they arrive', () => {
    const core = game(0);
    expect(core.join('g1', 'Bo')).toEqual({ ok: true, seat: 1 });
    expect(core.join('g2', '')).toEqual({ ok: true, seat: 2 });
    expect(core.lobby.seats.map((s) => s.name)).toEqual(['Ann', 'Bo', 'Player 3']);
  });

  it('lets nobody in once every seat is taken', () => {
    const core = game(3);
    expect(core.join('g4', 'Late')).toEqual({ ok: false, reason: 'That game is full.' });
  });

  it('gives up the seat of a guest who leaves before the game starts', () => {
    const core = game(2);
    core.leave('g1');
    expect(core.lobby.seats.map((s) => s.id)).toEqual(['host', 'g2']);
    expect(core.seatOf('g2')).toBe(1);
  });

  it('starts a run for the players who are there, in the mode the host chose', () => {
    const core = game(2);
    core.setMode('fixed');
    const run = core.start(5);
    expect([run.players, run.mode, core.lobby.started]).toEqual([3, 'fixed', true]);
    // Starting again changes nothing, and the mode is settled.
    core.setMode('free');
    expect(core.start(99)).toBe(run);
    expect(core.lobby.mode).toBe('fixed');
  });

  it('lets nobody new in once the game has started, but keeps a seat for a player who drops out', () => {
    const core = game(1);
    core.start(5);
    expect(core.join('new', 'New')).toEqual({ ok: false, reason: 'That game has already started.' });
    core.leave('g1');
    expect(core.lobby.seats[1]).toMatchObject({ id: 'g1', here: false });
    expect(core.join('g1', 'Guest 1')).toEqual({ ok: true, seat: 1 });
    expect(core.lobby.seats[1].here).toBe(true);
  });

  it('can be saved and carried on, with the guests taking their seats back as they return', () => {
    const core = game(1);
    core.start(5);
    core.act(0, go);
    const again = HostCore.restore(content, JSON.parse(JSON.stringify(core.save())));
    expect(again.run).toEqual(core.run);
    expect(again.lobby.seats.map((s) => s.here)).toEqual([true, false]);
    expect(again.join('g1', 'Guest 1')).toEqual({ ok: true, seat: 1 });
  });

  it('lets a player change their name, and ignores an empty one', () => {
    const core = game(1);
    core.rename('g1', '  Bobbie  ');
    core.rename('host', '');
    core.rename('nobody', 'Ghost');
    expect(core.lobby.seats.map((seat) => seat.name)).toEqual(['Ann', 'Bobbie']);
    // Joining again under the same number keeps the seat and takes the new name.
    expect(core.join('g1', 'Bo')).toEqual({ ok: true, seat: 1 });
    expect(core.lobby.seats[1].name).toBe('Bo');
  });

  it('is full at four players', () => {
    expect(game(3).lobby.seats.length).toBe(content.run.maxPlayers);
  });

  it('lets each player choose a class, two the same if they like, and starts the run with those', () => {
    const core = new HostCore(content, 'ABCD', 'host', 'Ann', 'free', 'b');
    core.join('g1', 'Bo', 'a');
    core.join('g2', 'Cy');
    core.join('g3', 'Di', 'nobody');
    // A player who names no class, or one that does not exist, has the first until they choose.
    expect(core.lobby.seats.map((s) => s.classId)).toEqual(['b', 'a', 'a', 'a']);
    core.setClass('g1', 'b');
    core.setClass('g2', 'nobody');
    core.setClass('stranger', 'b');
    expect(core.lobby.seats.map((s) => s.classId)).toEqual(['b', 'b', 'a', 'a']);
    const run = core.start(5);
    expect(run.classes).toEqual(['b', 'b', 'a', 'a']);
    // Each starts in the shop with a shelf of their own, and nothing of another class's on it.
    expect(run.phase).toBe('shop');
    for (const item of run.shop!.stock) expect(content.classes.find((c) => c.id !== run.classes[item!.player!])!.pool).not.toContain(item!.def);
    // Once the game has started, the class is settled.
    core.setClass('g2', 'b');
    expect(core.lobby.seats[2].classId).toBe('a');
  });

  it('tidies a typed code', () => {
    expect(tidyCode(' kx-rp ')).toBe('KXRP');
    expect(tidyCode('k0xi1rpzz')).toBe('KXRP');
  });
});

describe('who may do what', () => {
  it('refuses anything before the game starts', () => {
    expect(game().act(0, go)).toEqual({ kind: 'refused', reason: 'The game has not started.' });
  });

  it('lets a player move only their own pieces', () => {
    const core = game();
    const run = begin(core);
    const mine = Object.values(run.board.pieces).find((p) => p.owner === 0 && p.def === 'ee')!.uid;
    const place: Action = { kind: 'arrange', op: { kind: 'place', uid: mine, x: 0, y: run.board.sources[0].y, rot: 0 } };
    expect(core.act(1, place)).toEqual({ kind: 'refused', reason: 'That belongs to another player.' });
    expect(core.act(0, place).kind).toBe('done');
    expect(core.run!.board.placed).toHaveLength(1);
  });

  it('lets a player buy and reroll only on their own shelf in the starting shop', () => {
    const core = game();
    const run = core.start(5);
    const theirs = run.shop!.stock.findIndex((item) => item!.player === 1);
    expect(core.act(0, { kind: 'buy', index: theirs, player: 0 })).toEqual({ kind: 'refused', reason: 'That is on another player\'s shelf.' });
    expect(core.act(0, { kind: 'reroll', player: 1 })).toEqual({ kind: 'refused', reason: 'That belongs to another player.' });
    expect(core.act(1, { kind: 'reroll', player: 1 }).kind).toBe('done');
    expect(core.act(1, { kind: 'buy', index: theirs, player: 1 }).kind).toBe('done');
    // Nobody may ask to set out while a player has bought nothing.
    expect(core.act(1, { kind: 'leave' })).toEqual({ kind: 'refused', reason: 'Player 1 has not bought a piece.' });
    expect(core.votes).toEqual({});
    const mine = core.run!.shop!.stock.findIndex((item) => item !== null && item.player === 0);
    expect(core.act(0, { kind: 'buy', index: mine, player: 0 }).kind).toBe('done');
    // Setting out waits for everyone, as leaving any shop does.
    expect(core.act(0, { kind: 'leave' }).kind).toBe('waiting');
    expect(core.act(1, { kind: 'leave' }).kind).toBe('done');
    expect(core.run!.phase).toBe('map');
  });

  it('lets a player choose and buy only for themselves', () => {
    const core = game();
    begin(core);
    expect(core.act(0, { kind: 'pickReward', player: 1, choice: 0 })).toMatchObject({ kind: 'refused' });
    expect(core.act(0, { kind: 'buy', index: 0, player: 1 })).toMatchObject({ kind: 'refused' });
  });

  it('lets a player spend only their own coins, never another player\'s', () => {
    const core = game();
    const run = core.start(5);
    const theirs = run.shop!.stock.findIndex((item) => item!.player === 1);
    const price = run.shop!.stock[theirs]!.price;
    // The guest buys with their own coins; the host's are untouched.
    expect(core.act(1, { kind: 'buy', index: theirs, player: 1 }).kind).toBe('done');
    expect(core.run!.purses).toEqual([20, 20 - price]);
    // Nothing the guest asks for is paid from the host's coins.
    expect(core.act(1, { kind: 'reroll', player: 0 })).toEqual({ kind: 'refused', reason: 'That belongs to another player.' });
    expect(core.act(1, { kind: 'buyHeal', player: 0 })).toEqual({ kind: 'refused', reason: 'That belongs to another player.' });
    // A guest short of coins is refused, however many the host has.
    core.run = { ...core.run!, purses: [500, 4] };
    expect(core.act(1, { kind: 'reroll', player: 1 })).toEqual({ kind: 'refused', reason: 'A reroll costs 5 coins and Player 2 has 4.' });
    expect(core.run.purses).toEqual([500, 4]);
  });

  it('passes on the rules\' own refusal', () => {
    const core = game();
    begin(core);
    expect(core.act(0, { kind: 'beginFight' })).toEqual({ kind: 'refused', reason: 'There is no fight to start.' });
    expect(core.votes).toEqual({});
  });
});

describe('steps that move the whole party on', () => {
  it('wait until every player has asked for the same one', () => {
    const core = game(2);
    begin(core);
    expect(core.act(0, go)).toEqual({ kind: 'waiting', votes: { 'travel:0': [0] } });
    expect(core.act(2, go)).toEqual({ kind: 'waiting', votes: { 'travel:0': [0, 2] } });
    expect(core.run!.phase).toBe('map');
    expect(core.act(1, go).kind).toBe('done');
    expect(core.run!.phase).toBe('arrange');
    expect(core.votes).toEqual({});
  });

  it('take a request back when the player asks again', () => {
    const core = game();
    begin(core);
    core.act(0, go);
    expect(core.act(0, go)).toEqual({ kind: 'waiting', votes: {} });
  });

  it('give each player one request: asking for something else replaces it', () => {
    const core = game();
    begin(core);
    core.act(0, go);
    expect(core.act(0, { kind: 'travel', index: 1 })).toEqual({ kind: 'waiting', votes: { 'travel:1': [0] } });
    // The other player agrees with the first idea, which the first player has dropped.
    expect(core.act(1, go)).toEqual({ kind: 'waiting', votes: { 'travel:1': [0], 'travel:0': [1] } });
    expect(core.act(1, { kind: 'travel', index: 1 }).kind).toBe('done');
  });

  it('happen at once with one player', () => {
    const core = game(0);
    begin(core);
    expect(core.act(0, go).kind).toBe('done');
  });

  it('do not wait for a player who has dropped out, and drop that player\'s requests', () => {
    const core = game(2);
    begin(core);
    core.act(2, go);
    core.leave('g2');
    expect(core.votes).toEqual({});
    core.act(0, go);
    expect(core.act(1, go).kind).toBe('done');
  });

  it('are asked afresh once anything changes the run', () => {
    const core = game();
    const run = begin(core);
    core.act(0, go);
    const mine = Object.values(run.board.pieces).find((p) => p.owner === 1)!.uid;
    const spot = { kind: 'place' as const, uid: mine, x: 5, y: 0, rot: 0 as const };
    expect(core.act(1, { kind: 'arrange', op: spot }).kind).toBe('done');
    expect(core.votes).toEqual({});
  });

  it('do not hold up what a player does alone', () => {
    const core = game();
    begin(core);
    core.act(0, go);
    core.act(1, go);
    // Arranging before the fight needs nobody else.
    const run = core.run!;
    const mine = Object.values(run.board.pieces).find((p) => p.owner === 0 && p.def === 'ee')!.uid;
    expect(core.act(0, { kind: 'arrange', op: { kind: 'place', uid: mine, x: 0, y: run.board.sources[0].y, rot: 0 } }).kind).toBe('done');
    expect(core.act(0, { kind: 'beginFight' }).kind).toBe('waiting');
    // The fight plays to its end as it starts, and the host sends what happened in it (2026-12-12): nothing more waits on everyone until its result.
    const played = core.act(1, { kind: 'beginFight' });
    expect(played.kind === 'done' && played.events.length).toBeGreaterThan(0);
    expect(core.run!.fight!.result).not.toBe('ongoing');
  });
});

describe('moving on from a fight\'s result', () => {
  const finish: Action = { kind: 'finishFight' };
  /** The party in a fight that is over: the run as it is when the result is shown. */
  const ended = (core: HostCore): void => {
    begin(core);
    core.act(0, go);
    for (let seat = 1; seat < core.present().length; seat++) core.act(seat, go);
    for (const seat of core.present()) core.act(seat, { kind: 'beginFight' });
    const run = core.run!;
    expect(run.phase).toBe('fight');
    core.run = { ...run, fight: { ...run.fight!, result: 'won' } };
  };

  it('waits until every player has pressed it', () => {
    const core = game();
    ended(core);
    expect(core.act(0, finish)).toEqual({ kind: 'waiting', votes: { finishFight: [0] } });
    expect(core.run!.phase).toBe('fight');
    expect(core.act(1, finish).kind).toBe('done');
    expect(core.run!.phase).toBe('reward');
  });

  it('takes a press back when the player presses again', () => {
    const core = game();
    ended(core);
    core.act(0, finish);
    expect(core.act(0, finish)).toEqual({ kind: 'waiting', votes: {} });
    expect(core.run!.phase).toBe('fight');
  });

  it('does not wait for a player who has dropped out', () => {
    const core = game(2);
    ended(core);
    core.leave('g2');
    expect(core.act(0, finish).kind).toBe('waiting');
    expect(core.act(1, finish).kind).toBe('done');
    expect(core.run!.phase).toBe('reward');
  });
});
