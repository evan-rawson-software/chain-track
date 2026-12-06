import { describe, expect, it } from 'vitest';
import { benchPiece, findProblem, legalStarts, locate, movePiece, occupancy, swapPieces } from '../src/rules';
import { board, testDefs as defs } from './helpers';

describe('placing pieces', () => {
  it('places a piece from the bench on an empty track', () => {
    const b = board([['ee']]);
    const r = movePiece(b, defs, '0:ee', 3);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(locate(r.value, '0:ee').start).toBe(3);
      expect(r.value.sections[0].bench).toEqual([]);
    }
  });

  it('covers as many slots as the piece is long', () => {
    const b = board([['ee3@2']]);
    expect(occupancy(b, defs).slice(0, 8)).toEqual([null, null, '0:ee3', '0:ee3', '0:ee3', null, null, null]);
  });

  it('refuses a piece that runs off the end of the section', () => {
    const b = board([['ee3']]);
    expect(movePiece(b, defs, '0:ee3', 6).ok).toBe(false);
    expect(movePiece(b, defs, '0:ee3', 5).ok).toBe(true);
  });

  it('refuses a piece that overlaps another', () => {
    const b = board([['ee2@2', 'ee']]);
    const r = movePiece(b, defs, '0:ee', 3);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/overlaps/);
  });

  it('never changes the board it was given', () => {
    const b = board([['ee@0', 'tt']]);
    const before = JSON.stringify(b);
    movePiece(b, defs, '0:ee', 4);
    movePiece(b, defs, '0:tt', 1);
    benchPiece(b, defs, '0:ee');
    expect(JSON.stringify(b)).toBe(before);
  });
});

describe('connectors', () => {
  it('lets matching ends touch', () => {
    // ember|tide then tide|tide
    const b = board([['et@0', 'tt']]);
    expect(movePiece(b, defs, '0:tt', 1).ok).toBe(true);
  });

  it('refuses a mismatch on the left', () => {
    // ember|ember then tide|tide
    const b = board([['ee@0', 'tt']]);
    const r = movePiece(b, defs, '0:tt', 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/ends in ember.*starts with tide/);
  });

  it('refuses a mismatch on the right', () => {
    const b = board([['ee@1', 'tt']]);
    expect(movePiece(b, defs, '0:tt', 0).ok).toBe(false);
  });

  it('needs no match next to an empty slot', () => {
    const b = board([['ee@0', 'tt']]);
    expect(movePiece(b, defs, '0:tt', 2).ok).toBe(true);
  });

  it('checks both neighbours when a piece goes between two others', () => {
    // ember|tide, gap, ember|ember: tide|ember fits the gap, tide|tide does not.
    const b = board([['et@0', 'ee@2', 'te', 'tt']]);
    expect(movePiece(b, defs, '0:te', 1).ok).toBe(true);
    expect(movePiece(b, defs, '0:tt', 1).ok).toBe(false);
  });

  it('lists the legal start slots', () => {
    const b = board([['ee@3', 'tt']]);
    // Slots 2 and 4 touch the ember piece; slot 3 is taken.
    expect(legalStarts(b, defs, '0:tt')).toEqual([0, 1, 5, 6, 7]);
  });
});

describe('the seam between two players', () => {
  it('applies the fit rule across the seam', () => {
    // Player 1 ends on ember in their last slot; player 2 wants to start with tide.
    const b = board([['ee@7'], ['tt']]);
    const r = movePiece(b, defs, '1:tt', 0);
    expect(r.ok).toBe(false);
    expect(movePiece(b, defs, '1:tt', 1).ok).toBe(true);
  });

  it('lets a matching piece start the next section', () => {
    const b = board([['et@7'], ['tt']]);
    expect(movePiece(b, defs, '1:tt', 0).ok).toBe(true);
  });

  it('keeps a piece inside its owner\'s section', () => {
    const b = board([['ee2'], []]);
    // Slot 7 would put its second half in player 2's section.
    expect(movePiece(b, defs, '0:ee2', 7).ok).toBe(false);
  });
});

describe('bench and swaps', () => {
  it('benches a piece', () => {
    const b = board([['ee@0']]);
    const r = benchPiece(b, defs, '0:ee');
    expect(r.ok && r.value.sections[0].bench).toEqual(['0:ee']);
  });

  it('swaps two track pieces of the same length', () => {
    const b = board([['ee@0', 'heal@1']]);
    const r = swapPieces(b, defs, '0:ee', '0:heal');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(locate(r.value, '0:ee').start).toBe(1);
      expect(locate(r.value, '0:heal').start).toBe(0);
    }
  });

  it('swaps a track piece with a bench piece', () => {
    const b = board([['ee@4', 'heal']]);
    const r = swapPieces(b, defs, '0:heal', '0:ee');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(locate(r.value, '0:heal').start).toBe(4);
      expect(r.value.sections[0].bench).toEqual(['0:ee']);
    }
  });

  it('refuses a swap that breaks a join', () => {
    const b = board([['ee@0', 'ee#2@1', 'tt']]);
    expect(swapPieces(b, defs, '0:ee', '0:tt').ok).toBe(false);
  });

  it('refuses a swap that makes a longer piece overlap', () => {
    const b = board([['ee@0', 'ee#2@1', 'ee2']]);
    expect(swapPieces(b, defs, '0:ee', '0:ee2').ok).toBe(false);
  });

  it('refuses to swap pieces of two different players', () => {
    const b = board([['ee@0'], ['ee@0']]);
    expect(swapPieces(b, defs, '0:ee', '1:ee').ok).toBe(false);
  });
});

describe('findProblem', () => {
  it('accepts a legal board and an empty one', () => {
    expect(findProblem(board([['et@0', 'tt@1', 'te@2', 'ee@3']]), defs)).toBeNull();
    expect(findProblem(board([[], []]), defs)).toBeNull();
  });
});
