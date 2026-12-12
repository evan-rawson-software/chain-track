import { describe, expect, it } from 'vitest';
import { chargeBonus, resolveChain } from '../src/rules';
import type { Marks, Run } from '../src/rules';
import { loadLog, storeLog } from '../src/ui/appstate';
import { chargeLine } from '../src/ui/text';
import { board, testDefs as defs, testRules as rules } from './helpers';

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
