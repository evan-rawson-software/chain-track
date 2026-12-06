import { describe, expect, it } from 'vitest';
import { dealHands, findProblem, legalSpots, makeBoard } from '../src/rules';
import { contentProblems, defs, pieceList, rules } from '../src/rules/content';

describe('content', () => {
  it('has no problems', () => {
    expect(contentProblems()).toEqual([]);
  });

  it('gives every piece a west socket on its handle, so any piece can take the spark at the source', () => {
    for (const p of pieceList) {
      expect(p.ports.some((port) => port.kind === 'socket' && port.x === 0 && port.y === 0 && port.side === 'W')).toBe(true);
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
      const ofSize = (n: number) => hand.filter((p) => defs[p.def].cells.length === n).length;
      expect([1, 2, 3, 4].map(ofSize)).toEqual([3, 2, 1, 1]);
    }
  });

  it('is the same for the same seed and differs between seeds', () => {
    const a = JSON.stringify(dealHands(pieceList, rules, 2, 7));
    expect(JSON.stringify(dealHands(pieceList, rules, 2, 7))).toBe(a);
    expect(JSON.stringify(dealHands(pieceList, rules, 2, 8))).not.toBe(a);
  });

  it('makes a legal empty board with room for every piece', () => {
    const b = makeBoard(rules, dealHands(pieceList, rules, 2, 99));
    expect(findProblem(b, defs)).toBeNull();
    for (const uid of Object.keys(b.pieces)) expect(legalSpots(b, defs, uid, 0).length).toBeGreaterThan(0);
  });
});
