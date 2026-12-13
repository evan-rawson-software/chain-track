// How the spark crosses a piece (the owner's decision of 2026-12-12, "Spread from the socket"): inside a piece the
// spark spreads from the cell it came in by towards every cell at once, a beat a cell, and each branch leaves by its
// tab when the spread reaches the tab's cell. So a tab next to the socket sends its branch sooner than one across the
// piece. The way through a piece is the shortest through its own cells, side to side (not corner to corner), counting
// both the cell it starts in and the one it ends in: from a cell to itself is 1 beat, as a one-cell piece always was.

/** A cell of a board. */
export interface Cell {
  x: number;
  y: number;
}

/**
 * How many beats the spark takes to reach each of `cells` from `from`, counting both ends (so `from` itself is 1), by
 * the shortest way through the cells. A cell the spread cannot reach (not one of the piece's) counts as the piece's size.
 */
export function spreadFrom(cells: Cell[], from: Cell): number[] {
  const at = new Map(cells.map((c, i) => [`${c.x},${c.y}`, i]));
  const beats = cells.map(() => 0);
  const start = at.get(`${from.x},${from.y}`);
  if (start === undefined) return cells.map(() => cells.length);
  beats[start] = 1;
  const queue = [start];
  for (let q = 0; q < queue.length; q++) {
    const c = cells[queue[q]];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = at.get(`${c.x + dx},${c.y + dy}`);
      if (n === undefined || beats[n] > 0) continue;
      beats[n] = beats[queue[q]] + 1;
      queue.push(n);
    }
  }
  return beats.map((b) => (b > 0 ? b : cells.length));
}

/** The beats the spark takes inside a piece from the cell it came in by to the cell it leaves by, counting both. */
export function crossing(cells: Cell[], from: Cell, to: Cell): number {
  const i = cells.findIndex((c) => c.x === to.x && c.y === to.y);
  return i < 0 ? cells.length : spreadFrom(cells, from)[i];
}

/** The beats the spark takes to fill a piece from the cell it came in by: to its farthest cell, counting both. */
export function spreadOf(cells: Cell[], from: Cell): number {
  return Math.max(1, ...spreadFrom(cells, from));
}
