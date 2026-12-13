import { describe, expect, it } from 'vitest';
import { chargeBonus, playFight, resolveChain, startFight } from '../src/rules';
import type { FightEvent, Marks } from '../src/rules';
import { totalsOf } from '../src/ui/stage/director';
import { chargeLine, countdownText, effectText, fightLine, fightSummary, KEYWORDS, keywordsOf, resultText, untilText } from '../src/ui/text';
import { board, testDefs as defs, firstSparks, testEnemy, testRules as rules } from './helpers';

const calm: Marks = { jamColumns: [], jamRows: [], cutColumns: [], cutRows: [] };

describe('the Charge line on a piece', () => {
  /** The Charge line of the second piece on a board, at the strength given. */
  const lineOf = (entries: string[], percent = 100) => {
    const step = resolveChain(board(1, entries), defs, rules, calm, percent)[1];
    return chargeLine(step.charge, chargeBonus(step.charge, rules), step.results);
  };

  it('says what Charge raises', () => {
    expect(lineOf(['blk@0,1', 'ee@2,1'])).toBe(`Charge 1 (+${chargeBonus(1, rules)}%): 12 damage.`);
  });

  it('is left out for a piece whose only effect is a bash, which Charge does not raise', () => {
    expect(lineOf(['blk@0,1', 'bash@2,1'])).toBeNull();
  });

  it('gives only the block of a piece that gains block and bashes', () => {
    expect(lineOf(['blk@0,1', 'blkbash@2,1'])).toBe(`Charge 1 (+${chargeBonus(1, rules)}%): +12 block.`);
    // An enemy's at 50% strength: its block as it really is, and still no bash.
    expect(lineOf(['blk@0,1', 'blkbash@2,1'], 50)).toBe(`Charge 1 (+${chargeBonus(1, rules)}%): +6 block.`);
    expect(lineOf(['blk@0,1', 'bash@2,1'], 50)).toBeNull();
  });
});

describe('the words for a fight with no rounds (2026-12-12)', () => {
  it('say how long what a side holds lasts, in its sparks', () => {
    expect(untilText('its', 1)).toBe('until its spark starts again');
    // Two (the owner's answer of 2026-12-13): the rest of this spark and the whole of the next.
    expect(untilText('your', 2)).toBe('through your next spark');
    expect(untilText('its', 3)).toBe('through its next 2 sparks');
    expect(untilText('its')).toBe('through its next spark');
  });

  it('name burn as stacks, with a Burn chip that says what they do', () => {
    expect(effectText({ kind: 'burn', amount: 10 })).toBe('Burn 10');
    expect(keywordsOf(defs.burn).map((k) => k.name)).toEqual(['Burn']);
    expect(KEYWORDS.burn.about).toBe("Each time the opponent's spark starts again, it takes damage equal to its Burn, which then halves. Block stops it.");
    expect(resultText({ kind: 'burn', value: 6, hits: 1 })).toBe('Burn 6');
    expect(resultText({ kind: 'burn', value: 6, hits: 1, ignited: true }, true)).toBe('ignited: 6 burn on the opponent');
  });

  it('say in the log what burn took as a side\'s spark starts again, and nothing when it took nothing', () => {
    const f = startFight(board(1, ['burn@0,1']), testEnemy(1000), rules, defs, { foe: board(1, []) });
    const lines = playFight(f, defs, rules, 9).events.map((ev) => fightLine(ev, (p) => p.step.uid)).filter((l) => l !== '');
    expect(lines).toEqual(['burn: 2 burn on the opponent.', 'It takes 2 damage from burn.', 'burn: 2 burn on the opponent.']);
    // Block stops burn (2026-12-13): the log says so.
    const blocked = startFight(board(1, ['burn@0,1']), testEnemy(1000), rules, defs, { foe: board(1, ['blk@0,1']) });
    expect(playFight(blocked, defs, rules, 9).events.map((ev) => fightLine(ev, (p) => p.step.uid))).toContain('Its block stops 2 burn.');
  });

  it('sum up the fight after the fact: what the party dealt and took in hits and burn, not fatigue', () => {
    const f = { ...startFight(board(1, ['ee@0,1']), testEnemy(1000), rules, defs, { foe: board(1, ['ee@0,1']), party: { health: 1000, maxHealth: 1000 } }), fatigue: { from: 12, every: 100, percent: 10, percentPerTick: 0 } };
    const { events } = playFight(f, defs, rules, 17);
    // Three sparks each (beats 0, 8 and 16) of 10, and fatigue of 100 each at beat 12.
    expect(events.filter((ev): ev is Extract<FightEvent, { type: 'fatigue' }> => ev.type === 'fatigue').map((ev) => ev.amount)).toEqual([100, 100]);
    expect(totalsOf(f, events)).toEqual({ dealt: 30, took: 30 });
    expect(fightSummary(30, 30)).toBe('You dealt 30, took 30.');
  });
});

describe('the words for a weaken', () => {
  it('say how much less damage the opponent deals, with no minus sign (as on Lull)', () => {
    expect(effectText({ kind: 'weaken', amount: 20 })).toBe('The opponent deals 20% less damage through its next spark');
    expect(resultText({ kind: 'weaken', value: 20, hits: 1 })).toBe('the opponent deals 20% less damage');
  });
});

describe('the words for threats', () => {
  it('describe a smash and a sever in the house style, with the Countdown chip beside them', () => {
    expect(effectText({ kind: 'smash', amount: 60, line: 'columns' })).toBe('Deal 60 damage, unless the opponent has fired a block piece in the same columns');
    expect(effectText({ kind: 'sever', line: 'rows' })).toBe("The opponent's pieces after its first piece in the same rows lose their Charge, through its next spark");
    // Block softens a smash (2026-12-12), so it has no Piercing chip.
    expect(keywordsOf({ ...defs.smashc, fuse: 2 }).map((k) => k.name)).toEqual(['Countdown']);
  });

  it('give block no chip: it lasts the whole fight, as every block does', () => {
    expect(keywordsOf(defs.blk)).toEqual([]);
    expect(effectText(defs.blk.effects[0])).toBe('Gain 10 block');
  });

  it('say how often a countdown piece fires, in its side\'s sparks', () => {
    expect([0, 1, 2, 4].map(countdownText)).toEqual(['Fires in every spark.', 'Fires in every second spark.', 'Fires in every third spark.', 'Fires in every 5th spark.']);
  });

  it('say in the log whether a smash landed or was stopped, and by what', () => {
    const f = startFight(board(1, ['blk@0,1']), testEnemy(1000), rules, defs, { foe: board(1, ['blk@0,1', 'smashr@2,1', 'smashc@4,1']), party: { health: 1000, maxHealth: 1000 } });
    const { events } = firstSparks(f);
    const lines = events.map((ev) => fightLine(ev, (p) => (p.side === 'foe' ? `dummy's ${p.step.uid}` : p.step.uid), (_side, uid) => uid));
    expect(lines).toContain("dummy's smashr is stopped by blk.");
    // Charge does not raise a smash, so the log does not name it.
    expect(lines).toContain("dummy's smashc: 50 damage.");
  });
});

describe('the words for path-reading pieces (2026-12-12)', () => {
  it('name a set-up by its keyword, with the chip saying what it does', () => {
    expect(effectText(defs.ign.effects[0])).toBe('Ignite 5');
    expect(effectText(defs.prm.effects[0])).toBe('Prime');
    expect(effectText(defs.barbp.effects[0])).toBe('Barb 50%');
    expect(keywordsOf(defs.ign).map((k) => k.name)).toEqual(['Ignite']);
    expect(keywordsOf(defs.prm).map((k) => k.name)).toEqual(['Prime']);
    expect(keywordsOf(defs.barbp).map((k) => k.name)).toEqual(['Barb']);
    expect(KEYWORDS.prime.about).toBe('Your next attack after it on its branch deals ×2.');
  });

  it('say what a payoff counts after its amount, as "+N per", and give Alone a chip only', () => {
    expect(effectText(defs.perburn.effects[0])).toBe('Deal 10 damage, +5 per piece that burned before it in this spark');
    expect(effectText(defs.perhit.effects[0])).toBe('Deal 10 damage, +5 per hit you have landed in this spark');
    expect(effectText(defs.pertwice.effects[0])).toBe('Deal 10 damage, +5 per piece that has fired twice in this spark');
    expect(effectText(defs.perwall.effects[0])).toBe('Deal 10 damage, +5 per block piece touching it');
    expect(effectText(defs.peratk.effects[0])).toBe('Gain 10 block, +5 per attack before it in this spark');
    expect(effectText(defs.alone.effects[0])).toBe('Deal 10 damage');
    expect(keywordsOf(defs.alone).map((k) => k.name)).toEqual(['Alone']);
  });

  it('leave a Prime and a Barb out of the Charge line, and keep Ignite in it', () => {
    const lineOf = (entries: string[]) => {
      const step = resolveChain(board(1, entries), defs, rules, calm)[1];
      return chargeLine(step.charge, chargeBonus(step.charge, rules), step.results);
    };
    expect(lineOf(['ee@0,1', 'prm@2,1'])).toBeNull();
    expect(lineOf(['ee@0,1', 'barbp@2,1'])).toBeNull();
    expect(lineOf(['ee@0,1', 'ign@2,1'])).toBe(`Charge 1 (+${chargeBonus(1, rules)}%): Ignite 6.`);
  });

  it('say in the log what a set-up did to the pieces after it', () => {
    const f = startFight(board(1, ['prm@0,1', 'ign@2,1', 'ee@4,1', 'barbp@6,1', 'blk@8,1']), testEnemy(1000), rules, defs, { foe: board(1, []) });
    const lines = firstSparks(f).events.map((ev) => fightLine(ev, (p) => p.step.uid));
    expect(lines).toContain('prm: primes the next attack after it.');
    expect(lines).toContain('ign (Charge 1): ignites the attacks after it for 6 burn.');
    expect(lines).toContain('ee (Charge 2): 28 damage, primed, ignited: 6 burn on the opponent.');
    expect(lines).toContain('blk (Charge 4): +18 block, and 9 damage from Barb.');
  });
});
