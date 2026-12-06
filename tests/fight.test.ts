import { describe, expect, it } from 'vitest';
import { adjust, chainTotals, intentFor, playRound, resolveChain, scaled, startFight } from '../src/rules';
import type { EnemyDef, Intent, ResolvedIntent } from '../src/rules';
import { board, testDefs as defs, testRules as rules } from './helpers';

const calm: ResolvedIntent = { name: 'Wait', attack: 0, guard: 0, jammed: [], cuts: [], thorns: 0, exposed: false };
const enemy = (intents: Intent[], healthPerPlayer = 1000, ramp = 0): EnemyDef => ({
  id: 'dummy',
  name: 'Dummy',
  blurb: '',
  healthPerPlayer,
  ramp,
  intents,
});
const charges = (b: ReturnType<typeof board>, intent = calm) => resolveChain(b, defs, rules, intent).map((s) => s.charge);
const damage = (b: ReturnType<typeof board>, intent = calm) =>
  chainTotals(resolveChain(b, defs, rules, intent), intent).damage;

describe('Charge', () => {
  it('adds 20% per point, rounded down', () => {
    expect(scaled(10, 0, rules)).toBe(10);
    expect(scaled(10, 3, rules)).toBe(16);
    expect(scaled(4, 1, rules)).toBe(4);
    expect(scaled(4, 2, rules)).toBe(5);
  });

  it('grows by one for each piece in an unbroken run', () => {
    expect(charges(board([['ee@0', 'ee#2@1', 'ee#3@2', 'ee#4@3']]))).toEqual([0, 1, 2, 3]);
  });

  it('counts pieces, not slots', () => {
    expect(charges(board([['ee3@0', 'ee@3', 'ee2@4']]))).toEqual([0, 1, 2]);
  });

  it('resets at a gap', () => {
    expect(charges(board([['ee@0', 'ee#2@1', 'ee#3@3', 'ee#4@4']]))).toEqual([0, 1, 0, 1]);
  });

  it('scales the amounts of the pieces after it', () => {
    // 10, then 12, then 14.
    expect(damage(board([['ee@0', 'ee#2@1', 'ee#3@2']]))).toBe(36);
  });

  it('gets extra from an amplifier, which has no scaled amount of its own', () => {
    const steps = resolveChain(board([['amp@0', 'ee@1']]), defs, rules, calm);
    // The amplifier adds its own 1 plus 2 extra.
    expect(steps[1].charge).toBe(3);
    expect(steps[1].results[0].value).toBe(16);
  });

  it('carries across the seam when the sections join', () => {
    expect(charges(board([['ee@6', 'ee#2@7'], ['ee@0']]))).toEqual([0, 1, 2]);
  });

  it('resets across the seam when a player leaves a gap there', () => {
    expect(charges(board([['ee@6', 'ee#2@7'], ['ee@1']]))).toEqual([0, 1, 0]);
  });

  it('applies to each hit of a piece that hits several times', () => {
    const steps = resolveChain(board([['ee@0', 'ee3@1']]), defs, rules, calm);
    expect(steps[1].results[0]).toEqual({ kind: 'damage', value: 6, hits: 3 });
  });
});

describe('intents', () => {
  it('scales attack and guard with the number of players', () => {
    const e = enemy([{ name: 'Hit', attack: 5, guard: 3 }]);
    expect(intentFor(e, 1, board([[]])).attack).toBe(5);
    const two = intentFor(e, 1, board([[], []]));
    expect(two.attack).toBe(10);
    expect(two.guard).toBe(6);
  });

  it('repeats the list and ramps attacks each time round', () => {
    const e = enemy([{ name: 'A', attack: 5 }, { name: 'B', guard: 4 }], 1000, 2);
    const b = board([[]]);
    expect(intentFor(e, 2, b).name).toBe('B');
    expect(intentFor(e, 3, b)).toMatchObject({ name: 'A', attack: 7 });
    // A move with no attack does not gain one from the ramp.
    expect(intentFor(e, 4, b).attack).toBe(0);
  });

  it('jams the same local slots in every section', () => {
    const e = enemy([{ name: 'Jam', jam: { slots: [2, 3], sections: 'all' } }]);
    expect(intentFor(e, 1, board([[], []])).jammed).toEqual([2, 3, 10, 11]);
  });

  it('rotates a jam from one section to the next', () => {
    const e = enemy([{ name: 'Jam', jam: { slots: [0], sections: 'rotate' } }]);
    const b = board([[], []]);
    expect(intentFor(e, 1, b).jammed).toEqual([0]);
    expect(intentFor(e, 2, b).jammed).toEqual([8]);
    expect(intentFor(e, 3, b).jammed).toEqual([0]);
  });

  it('places a cut at the seam, but not after the last slot of the track', () => {
    const e = enemy([{ name: 'Cut', sever: { after: [7], sections: 'all' } }]);
    expect(intentFor(e, 1, board([[], []])).cuts).toEqual([7]);
    expect(intentFor(e, 1, board([[]])).cuts).toEqual([]);
  });
});

describe('jams', () => {
  const jam = (slots: number[]): ResolvedIntent => ({ ...calm, jammed: slots });

  it('stops a piece on a jammed slot from firing', () => {
    const steps = resolveChain(board([['ee@0', 'ee#2@1']]), defs, rules, jam([1]));
    expect(steps[1]).toMatchObject({ fired: false, skipped: 'jam', results: [] });
  });

  it('stops a long piece when any one of its slots is jammed', () => {
    const steps = resolveChain(board([['ee3@0']]), defs, rules, jam([2]));
    expect(steps[0].fired).toBe(false);
  });

  it('breaks the run: the piece after a jammed one starts from nothing', () => {
    expect(charges(board([['ee@0', 'ee#2@1', 'ee#3@2', 'ee#4@3']]), jam([1]))).toEqual([0, 0, 0, 1]);
  });

  it('does nothing to an empty slot', () => {
    expect(damage(board([['ee@0', 'ee#2@2']]), jam([1]))).toBe(20);
  });

  it('does not stop an anchored piece', () => {
    const steps = resolveChain(board([['ee@0', 'anchor@1', 'ee#2@3']]), defs, rules, jam([1, 2]));
    expect(steps.map((s) => s.fired)).toEqual([true, true, true]);
    expect(steps.map((s) => s.charge)).toEqual([0, 1, 2]);
  });
});

describe('cuts', () => {
  const cut = (after: number[]): ResolvedIntent => ({ ...calm, cuts: after });

  it('resets Charge where two pieces meet at the cut', () => {
    const b = board([['ee@0', 'ee#2@1', 'ee#3@2', 'ee#4@3']]);
    const steps = resolveChain(b, defs, rules, cut([1]));
    expect(steps.map((s) => s.charge)).toEqual([0, 1, 0, 1]);
    expect(steps[2].broke).toBe('cut');
  });

  it('does nothing to a single piece lying across it', () => {
    // The 3-slot piece covers slots 1 to 3, so a cut after slot 1 or 2 is inside it.
    const b = board([['ee@0', 'ee3@1', 'ee#2@4']]);
    expect(charges(b, cut([1, 2]))).toEqual([0, 1, 2]);
  });

  it('cuts the seam between two players', () => {
    expect(charges(board([['ee@7'], ['ee@0']]), cut([7]))).toEqual([0, 0]);
  });
});

describe('a round', () => {
  it('lets block absorb the attack, and clears it afterwards', () => {
    const e = enemy([{ name: 'Hit', attack: 15 }]);
    const start = startFight(board([['tt@0']]), e, rules);
    const one = playRound(start, defs, e, rules);
    // 10 block against 15.
    expect(one.fight.party.health).toBe(25);
    const two = playRound(one.fight, defs, e, rules);
    expect(two.fight.party.health).toBe(20);
  });

  it('hurts the enemy and moves to the next round', () => {
    const e = enemy([{ name: 'Wait' }], 100);
    const r = playRound(startFight(board([['ee@0', 'ee#2@1']]), e, rules), defs, e, rules);
    expect(r.fight.enemy.health).toBe(78);
    expect(r.fight.round).toBe(2);
    expect(r.fight.result).toBe('ongoing');
  });

  it('makes a guard absorb the next chain only', () => {
    const e = enemy([{ name: 'Guard', guard: 15 }, { name: 'Wait' }, { name: 'Wait' }], 100);
    let f = startFight(board([['ee@0']]), e, rules);
    f = playRound(f, defs, e, rules).fight; // 10 damage, then it guards for 15
    expect(f.enemy).toMatchObject({ health: 90, block: 15 });
    f = playRound(f, defs, e, rules).fight; // 10 into the guard
    expect(f.enemy).toMatchObject({ health: 90, block: 0 });
    f = playRound(f, defs, e, rules).fight;
    expect(f.enemy.health).toBe(80);
  });

  it('doubles damage against an exposed enemy', () => {
    const e = enemy([{ name: 'Open', exposed: true }], 100);
    const r = playRound(startFight(board([['ee@0']]), e, rules), defs, e, rules);
    expect(r.fight.enemy.health).toBe(80);
  });

  it('charges thorns for every hit, and block built earlier absorbs them', () => {
    const e = enemy([{ name: 'Thorns', thorns: 2 }], 1000);
    // Three hits with no block: 6 damage to the party.
    const bare = playRound(startFight(board([['ee3@0']]), e, rules), defs, e, rules);
    expect(bare.fight.party.health).toBe(24);
    // The same hits behind a block piece placed first: its 10 block absorbs all 6.
    const guarded = playRound(startFight(board([['te@0', 'ee3@1']]), e, rules), defs, e, rules);
    expect(guarded.fight.party.health).toBe(30);
  });

  it('lowers the attack with weaken, never below 0', () => {
    const e = enemy([{ name: 'Hit', attack: 6 }]);
    const r = playRound(startFight(board([['weak@0']]), e, rules), defs, e, rules);
    expect(r.fight.party.health).toBe(30);
    expect(r.events.find((ev) => ev.type === 'enemy')).toMatchObject({ attack: 0, damage: 0 });
  });

  it('heals, but not above full health', () => {
    const e = enemy([{ name: 'Hit', attack: 8 }, { name: 'Wait' }]);
    let f = startFight(board([['heal@0']]), e, rules);
    f = playRound(f, defs, e, rules).fight;
    expect(f.party.health).toBe(22);
    f = playRound(f, defs, e, rules).fight;
    expect(f.party.health).toBe(30);
  });

  it('is won the moment the enemy falls, before it can act', () => {
    const e = enemy([{ name: 'Hit', attack: 999 }], 15);
    const r = playRound(startFight(board([['ee@0', 'ee#2@1', 'ee#3@2']]), e, rules), defs, e, rules);
    expect(r.fight.result).toBe('won');
    expect(r.fight.party.health).toBe(30);
    // The third piece never fired.
    expect(r.events.filter((ev) => ev.type === 'piece')).toHaveLength(2);
    expect(r.events.at(-1)).toEqual({ type: 'result', result: 'won' });
  });

  it('is lost when party health reaches 0', () => {
    const e = enemy([{ name: 'Hit', attack: 30 }]);
    const r = playRound(startFight(board([[]]), e, rules), defs, e, rules);
    expect(r.fight.result).toBe('lost');
    expect(r.fight.party.health).toBe(0);
  });

  it('gives the same result every time for the same inputs', () => {
    const e = enemy([{ name: 'Hit', attack: 7, jam: { slots: [1], sections: 'all' } }], 60);
    const run = () => {
      let f = startFight(board([['ee@0', 'ee#2@1', 'ee#3@2'], ['tt@3']]), e, rules);
      const log = [];
      while (f.result === 'ongoing' && f.round < 50) {
        const r = playRound(f, defs, e, rules);
        log.push(r.events);
        f = r.fight;
      }
      return JSON.stringify(log);
    };
    expect(run()).toBe(run());
  });
});

describe('adjustments', () => {
  const e = enemy([{ name: 'Wait' }]);

  it('costs the owner one adjustment and leaves the other player alone', () => {
    const f = startFight(board([['ee@0'], ['ee@0']]), e, rules);
    const r = adjust(f, defs, { kind: 'move', uid: '0:ee', start: 3 });
    expect(r.ok && r.value.movesLeft).toEqual([1, 2]);
  });

  it('refuses once the player has none left', () => {
    let f = startFight(board([['ee@0']]), e, rules);
    for (const start of [1, 2]) {
      const r = adjust(f, defs, { kind: 'move', uid: '0:ee', start });
      if (!r.ok) throw new Error(r.reason);
      f = r.value;
    }
    const r = adjust(f, defs, { kind: 'move', uid: '0:ee', start: 3 });
    expect(r.ok).toBe(false);
  });

  it('does not charge for a move that is refused', () => {
    const f = startFight(board([['ee@0', 'tt']]), e, rules);
    const r = adjust(f, defs, { kind: 'move', uid: '0:tt', start: 1 });
    expect(r.ok).toBe(false);
    expect(f.movesLeft).toEqual([2]);
  });

  it('does not charge for putting a piece where it already is', () => {
    const f = startFight(board([['ee@0']]), e, rules);
    expect(adjust(f, defs, { kind: 'move', uid: '0:ee', start: 0 }).ok).toBe(false);
  });

  it('counts a swap as one adjustment', () => {
    const f = startFight(board([['ee@0', 'heal']]), e, rules);
    const r = adjust(f, defs, { kind: 'swap', a: '0:ee', b: '0:heal' });
    expect(r.ok && r.value.movesLeft).toEqual([1]);
  });

  it('gives everyone their adjustments back each round', () => {
    let f = startFight(board([['ee@0']]), e, rules);
    const r = adjust(f, defs, { kind: 'bench', uid: '0:ee' });
    if (!r.ok) throw new Error(r.reason);
    f = playRound(r.value, defs, e, rules).fight;
    expect(f.movesLeft).toEqual([2]);
  });
});
