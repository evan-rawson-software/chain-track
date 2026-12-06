import { describe, expect, it } from 'vitest';
import { dealHands, emptyBoard, findProblem, legalStarts } from '../src/rules';
import { contentProblems, defs, pieceList, rules } from '../src/rules/content';

describe('content', () => {
  it('has no problems', () => {
    expect(contentProblems()).toEqual([]);
  });

  it('offers every connector on both ends at length 1, so any join can be made', () => {
    for (const end of ['left', 'right'] as const) {
      const seen = new Set(pieceList.filter((p) => p.length === 1).map((p) => p[end]));
      expect([...seen].sort()).toEqual(['ember', 'gale', 'tide']);
    }
  });
});

describe('the deal', () => {
  it('gives each player the counts in the rules, with no repeats in one hand', () => {
    const hands = dealHands(pieceList, rules, 4, 123);
    expect(hands).toHaveLength(4);
    for (const hand of hands) {
      expect(hand).toHaveLength(7);
      expect(new Set(hand.map((p) => p.def)).size).toBe(7);
      const byLength = (n: number) => hand.filter((p) => defs[p.def].length === n).length;
      expect([byLength(1), byLength(2), byLength(3)]).toEqual([4, 2, 1]);
    }
  });

  it('is the same for the same seed and differs between seeds', () => {
    const a = JSON.stringify(dealHands(pieceList, rules, 2, 7));
    expect(JSON.stringify(dealHands(pieceList, rules, 2, 7))).toBe(a);
    expect(JSON.stringify(dealHands(pieceList, rules, 2, 8))).not.toBe(a);
  });

  it('makes a legal starting board where every piece can go somewhere', () => {
    const b = emptyBoard(rules.sectionLength, dealHands(pieceList, rules, 2, 99));
    expect(findProblem(b, defs)).toBeNull();
    for (const uid of Object.keys(b.pieces)) expect(legalStarts(b, defs, uid).length).toBeGreaterThan(0);
  });
});
