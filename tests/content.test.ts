import { describe, expect, it } from 'vitest';
import { dealHands, findProblem, legalSpots, makeBoard, placePiece, resolveChain } from '../src/rules';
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

describe('loops in the real pieces', () => {
  it('lets each hook turn the spark back into the powerful piece of its shape', () => {
    for (const [big, hook] of [['monsoon', 'riptide'], ['meteor', 'backdraft'], ['cyclone', 'recoil'], ['forge', 'backdraft'], ['whirlpool', 'riptide']]) {
      const hands = [[{ uid: 'big', def: big, owner: 0 }, { uid: 'hook', def: hook, owner: 0 }]];
      let b = makeBoard(rules, hands);
      const width = Math.max(...defs[big].cells.map(([x]) => x)) + 1;
      for (const [uid, x] of [['big', 0], ['hook', width]] as const) {
        const r = placePiece(b, defs, uid, x, 1, 0);
        if (!r.ok) throw new Error(`${big}: ${r.reason}`);
        b = r.value;
      }
      const calm = { name: '', attack: 0, guard: 0, jammed: [], jamColumns: [], jamRows: [], cuts: [], thorns: 0, exposed: false };
      expect(resolveChain(b, defs, rules, calm).map((s) => s.uid)).toEqual(['big', 'hook', 'big']);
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

  it('has pieces with more than one tab, and powerful pieces with more than one socket', () => {
    const count = (kind: string, n: number) => pieceList.filter((p) => p.ports.filter((port) => port.kind === kind).length >= n);
    expect(count('tab', 2).length).toBeGreaterThan(0);
    const twoSockets = count('socket', 2);
    expect(twoSockets.length).toBeGreaterThan(0);
    // Powerful means big: no two-socket piece is smaller than three cells.
    for (const p of twoSockets) expect(p.cells.length).toBeGreaterThanOrEqual(3);
    // Some pieces have no tab at all and end a branch.
    expect(pieceList.filter((p) => p.ports.every((port) => port.kind === 'socket')).length).toBeGreaterThanOrEqual(5);
    // A good share of the pool splits or merges the spark.
    const either = pieceList.filter((p) => count('tab', 2).includes(p) || twoSockets.includes(p));
    expect(either.length * 3).toBeGreaterThanOrEqual(pieceList.length);
  });

  it('makes a legal empty board with room for every piece', () => {
    const b = makeBoard(rules, dealHands(pieceList, rules, 2, 99));
    expect(findProblem(b, defs)).toBeNull();
    for (const uid of Object.keys(b.pieces)) expect(legalSpots(b, defs, uid, 0).length).toBeGreaterThan(0);
  });
});
