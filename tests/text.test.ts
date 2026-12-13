import { describe, expect, it } from 'vitest';
import { chargeBonus, playRound, resolveChain, startFight } from '../src/rules';
import type { Marks, Run } from '../src/rules';
import { loadLog, storeLog } from '../src/ui/appstate';
import { chargeLine, countdownText, effectText, KEYWORDS, keywordsOf, resultText, roundLine } from '../src/ui/text';
import { board, testDefs as defs, testEnemy, testRules as rules } from './helpers';

const calm: Marks = { jamColumns: [], jamRows: [], cutColumns: [], cutRows: [] };

describe('the Charge line on a piece', () => {
  /** The Charge line of the second piece on a board, at the strength given. */
  const lineOf = (entries: string[], percent = 100) => {
    const step = resolveChain(board(1, entries), defs, rules, calm, percent)[1];
    return chargeLine(step.charge, chargeBonus(step.charge, rules), step.results);
  };

  it('says what Charge raises', () => {
    expect(lineOf(['blk@0,1', 'ee@1,1'])).toBe(`Charge 1 (+${chargeBonus(1, rules)}%): 12 damage.`);
  });

  it('is left out for a piece whose only effect is a bash, which Charge does not raise', () => {
    expect(lineOf(['blk@0,1', 'bash@1,1'])).toBeNull();
  });

  it('gives only the block of a piece that gains block and bashes', () => {
    expect(lineOf(['blk@0,1', 'blkbash@1,1'])).toBe(`Charge 1 (+${chargeBonus(1, rules)}%): +12 block.`);
    // An enemy's at 50% strength: its block as it really is, and still no bash.
    expect(lineOf(['blk@0,1', 'blkbash@1,1'], 50)).toBe(`Charge 1 (+${chargeBonus(1, rules)}%): +6 block.`);
    expect(lineOf(['blk@0,1', 'bash@1,1'], 50)).toBeNull();
  });
});

describe('the Combat log kept on this device', () => {
  // A stand-in for the browser's storage, and runs with only what says which fight a log belongs to.
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  const at = (path: number[], fightSeed: number | null) =>
    ({ seed: 5, floor: 1, path, fight: fightSeed === null ? null : { enemyId: 'dummy', seed: fightSeed } }) as unknown as Run;
  const log = [
    { round: 2, lines: ['b'] },
    { round: 1, lines: ['a'] },
  ];

  it('gives back the log for the same fight after a reload, and none for another fight', () => {
    storeLog(at([0, 1], 7), log);
    expect(loadLog(at([0, 1], 7))).toEqual(log);
    expect(loadLog(at([0, 1, 2], 7))).toEqual([]);
    expect(loadLog(at([0, 1], 8))).toEqual([]);
    expect(loadLog(at([0, 1], null))).toEqual([]);
  });
});

describe('the words for a weaken', () => {
  it('say how much less damage the opponent deals, with no minus sign (as on Lull)', () => {
    expect(effectText({ kind: 'weaken', amount: 20 })).toBe('This round, the opponent deals 20% less damage');
    expect(resultText({ kind: 'weaken', value: 20, hits: 1 })).toBe('the opponent deals 20% less damage');
  });
});

describe('the words for threats', () => {
  it('describe a smash and a sever in the house style, with the Countdown chip beside them', () => {
    expect(effectText({ kind: 'smash', amount: 60, line: 'columns' })).toBe('Deal 60 damage, unless the opponent has fired a block piece in the same columns');
    expect(effectText({ kind: 'sever', line: 'rows' })).toBe("This round, the opponent's pieces after its first piece in the same rows lose their Charge");
    // Block softens a smash (2026-12-12), so it has no Piercing chip.
    expect(keywordsOf({ ...defs.smashc, fuse: 2 }).map((k) => k.name)).toEqual(['Countdown']);
  });

  it('give a Lasting piece its chip, and say what it means only on the chip', () => {
    for (const id of ['lblk', 'lburn', 'lthorn']) expect(keywordsOf(defs[id]).map((k) => k.name)).toEqual(['Lasting']);
    expect(KEYWORDS.lasting.about).toBe('Half carries into the next round.');
    expect(keywordsOf(defs.blk)).toEqual([]);
    expect(effectText(defs.lblk.effects[0])).toBe('Gain 20 block');
  });

  it('say when a countdown piece fires', () => {
    expect([0, 1, 2].map(countdownText)).toEqual(['Fires this round.', 'Fires next round.', 'Fires in 2 rounds.']);
  });

  it('say in the log whether a smash landed or was stopped, and by what', () => {
    const f = startFight(board(1, ['blk@0,1']), testEnemy(1000), rules, defs, { foe: board(1, ['blk@0,1', 'smashr@1,1', 'smashc@2,1']), party: { health: 1000, maxHealth: 1000 } });
    const { events } = playRound(f, defs, rules);
    const lines = events.map((ev) => roundLine(ev, (p) => (p.side === 'foe' ? `dummy's ${p.step.uid}` : p.step.uid), (_side, uid) => uid));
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
    expect(effectText(defs.perburn.effects[0])).toBe('Deal 10 damage, +5 per piece that burned before it this round');
    expect(effectText(defs.perhit.effects[0])).toBe('Deal 10 damage, +5 per hit you have landed this round');
    expect(effectText(defs.pertwice.effects[0])).toBe('Deal 10 damage, +5 per piece that has fired twice this round');
    expect(effectText(defs.perwall.effects[0])).toBe('Deal 10 damage, +5 per block piece touching it');
    expect(effectText(defs.peratk.effects[0])).toBe('Gain 10 block, +5 per attack before it this round');
    expect(effectText(defs.alone.effects[0])).toBe('Deal 10 damage');
    expect(keywordsOf(defs.alone).map((k) => k.name)).toEqual(['Alone']);
  });

  it('leave a Prime and a Barb out of the Charge line, and keep Ignite in it', () => {
    const lineOf = (entries: string[]) => {
      const step = resolveChain(board(1, entries), defs, rules, calm)[1];
      return chargeLine(step.charge, chargeBonus(step.charge, rules), step.results);
    };
    expect(lineOf(['ee@0,1', 'prm@1,1'])).toBeNull();
    expect(lineOf(['ee@0,1', 'barbp@1,1'])).toBeNull();
    expect(lineOf(['ee@0,1', 'ign@1,1'])).toBe(`Charge 1 (+${chargeBonus(1, rules)}%): Ignite 6.`);
  });

  it('say in the log what a set-up did to the pieces after it', () => {
    const f = startFight(board(1, ['prm@0,1', 'ign@1,1', 'ee@2,1', 'barbp@3,1', 'blk@4,1']), testEnemy(1000), rules, defs, { foe: board(1, []) });
    const lines = playRound(f, defs, rules).events.map((ev) => roundLine(ev, (p) => p.step.uid));
    expect(lines).toContain('prm: primes the next attack after it.');
    expect(lines).toContain('ign (Charge 1): ignites the attacks after it for 6 burn.');
    expect(lines).toContain('ee (Charge 2): 28 damage, primed, ignited: the opponent takes 6 damage whenever one of its pieces fires.');
    expect(lines).toContain('blk (Charge 4): +18 block, and 9 damage from Barb.');
  });
});
