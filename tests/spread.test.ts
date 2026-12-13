import { describe, expect, it } from 'vitest';
import { crossing, pathOf, playRound, spreadFrom, spreadOf, startFight } from '../src/rules';
import type { FightEvent } from '../src/rules';
import { board, testDefs as defs, testEnemy, testRules as rules } from './helpers';

// The spark spreads through a piece from the socket that took it (the owner's decision of 2026-12-12, "Spread from the
// socket"): a beat a cell, by the shortest way through the piece's own cells, counting the cell it starts in and the one
// it ends in, and each branch leaves as the spread reaches its tab.

const ROW3 = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }];
const ELL = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }];

describe('the spread through a piece', () => {
  it('counts the cells crossed from the entry, both ends counted, side to side only', () => {
    expect(spreadFrom(ROW3, { x: 0, y: 0 })).toEqual([1, 2, 3]);
    expect(spreadFrom(ROW3, { x: 1, y: 0 })).toEqual([2, 1, 2]);
    // Round the corner of an L, not across it.
    expect(spreadFrom(ELL, { x: 0, y: 0 })).toEqual([1, 2, 3]);
    expect(crossing(ELL, { x: 0, y: 0 }, { x: 1, y: 1 })).toBe(3);
    // In and out by the same cell is one beat, as a one-cell piece always was.
    expect(crossing(ROW3, { x: 0, y: 0 }, { x: 0, y: 0 })).toBe(1);
  });

  it('fills a piece by the time it reaches its farthest cell from the entry', () => {
    expect(spreadOf(ROW3, { x: 0, y: 0 })).toBe(3);
    expect(spreadOf(ROW3, { x: 1, y: 0 })).toBe(2);
    expect(spreadOf([{ x: 4, y: 4 }], { x: 4, y: 4 })).toBe(1);
  });

  it('keeps the path and its order, and says which cell each stop is entered by and left from', () => {
    const b = board(1, ['tee@0,1', 'se@0,0', 'ee@3,1']);
    // The tee lists its east tab first, so the east branch is first on the path, as before.
    expect(pathOf(b, defs)).toEqual([
      { uid: 'tee', parent: -1, entry: { x: 0, y: 1 } },
      { uid: 'ee', parent: 0, entry: { x: 3, y: 1 }, exit: { x: 2, y: 1 } },
      { uid: 'se', parent: 0, entry: { x: 0, y: 0 }, exit: { x: 0, y: 1 } },
    ]);
  });
});

describe('when the spark reaches a piece', () => {
  const times = (entries: string[]) => {
    const fight = startFight(board(1, entries), testEnemy(1000), rules, defs, { foe: board(1, []) });
    return playRound(fight, defs, rules)
      .events.filter((e): e is Extract<FightEvent, { type: 'piece' }> => e.type === 'piece')
      .map((e) => `${e.step.uid} at ${e.time}, takes ${e.takes}`);
  };

  it('sends a branch whose tab is near the socket sooner than one whose tab is across the piece', () => {
    expect(times(['tee@0,1', 'se@0,0', 'ee@3,1'])).toEqual(['tee at 0, takes 3', 'se at 1, takes 1', 'ee at 3, takes 1']);
  });

  it('reaches tabs the same distance from the socket at the same time, on opposite ends', () => {
    expect(times(['cross@0,0', 'ee@1,0', 'ee#2@1,2'])).toEqual(['cross at 0, takes 2', 'ee at 2, takes 1', 'ee#2 at 2, takes 1']);
  });

  it('counts the way round the corner of an L', () => {
    expect(times(['ell@0,1', 'ne@1,3'])).toEqual(['ell at 0, takes 3', 'ne at 3, takes 1']);
  });

  it('times a straight run of pieces as before: a beat a cell', () => {
    expect(times(['bar@0,1', 'ee@2,1', 'ee#2@3,1'])).toEqual(['bar at 0, takes 2', 'ee at 2, takes 1', 'ee#2 at 3, takes 1']);
  });
});
