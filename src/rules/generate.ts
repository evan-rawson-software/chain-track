// Rare pieces are generated, not written by hand: a random continuous shape of
// 5 to 8 cells, random tabs and sockets, and a strength worked out from what
// came up. The more complex the outline and the harder the piece is to use, the
// harder it hits.

import { STEP } from './board';
import { drawRainbows } from './copies';
import { speedPercent } from './strength';
import type { Rng } from './rng';
import { CONNECTORS, RAINBOW, SIDES } from './types';
import type { Effect, PieceDef, Port, Rules, Side } from './types';

const key = (x: number, y: number) => `${x},${y}`;

/** The number of corners in a shape's outline. A single cell, a bar and a square have 4; an L has 6; a T and a zigzag have 8. */
export function cornersOf(cells: [number, number][]): number {
  const has = (x: number, y: number) => cells.some(([cx, cy]) => cx === x && cy === y);
  const points = new Set(cells.flatMap(([x, y]) => [key(x, y), key(x + 1, y), key(x, y + 1), key(x + 1, y + 1)]));
  let corners = 0;
  for (const [vx, vy] of [...points].map((v) => v.split(',').map(Number))) {
    // The four cells that meet at this point.
    const around = [has(vx - 1, vy - 1), has(vx, vy - 1), has(vx - 1, vy), has(vx, vy)];
    const n = around.filter(Boolean).length;
    if (n === 1 || n === 3) corners += 1;
    else if (n === 2 && around[0] === around[3]) corners += 2;
  }
  return corners;
}

/** True when the shape encloses an empty cell. */
function hasHole(cells: [number, number][]): boolean {
  const full = new Set(cells.map(([x, y]) => key(x, y)));
  const xs = cells.map((c) => c[0]);
  const ys = cells.map((c) => c[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs) - 1, Math.max(...xs) + 1, Math.min(...ys) - 1, Math.max(...ys) + 1];
  const seen = new Set([key(x0, y0)]);
  for (const queue: [number, number][] = [[x0, y0]]; queue.length > 0; ) {
    const [x, y] = queue.pop()!;
    for (const s of SIDES) {
      const [nx, ny] = [x + STEP[s].dx, y + STEP[s].dy];
      if (nx < x0 || nx > x1 || ny < y0 || ny > y1 || full.has(key(nx, ny)) || seen.has(key(nx, ny))) continue;
      seen.add(key(nx, ny));
      queue.push([nx, ny]);
    }
  }
  return seen.size + full.size !== (x1 - x0 + 1) * (y1 - y0 + 1);
}

/**
 * How strong a generated piece is. It starts from its size, then one percentage
 * is built by adding: more for each corner in a complex outline, more for each
 * extra socket (harder to feed), and more or less by the number of tabs (none
 * is the strongest; each tab passes the spark on). The bonuses add, they do not
 * multiply, and the result is capped. Whole numbers, rounded down.
 */
export function rareStrength(size: number, corners: number, sockets: number, tabs: number, rules: Rules): number {
  const r = rules.rare;
  const most = Math.max(...Object.keys(r.tabBonusPercent).map(Number));
  const percent =
    100 + r.cornerPercent * Math.max(0, corners - 4) + r.socketPercent * Math.max(0, sockets - 1) + r.tabBonusPercent[String(Math.min(tabs, most))];
  return Math.max(1, Math.min(r.cap, Math.floor((size * r.perCell * percent) / 100)));
}

const FIRST = ['Grim', 'Storm', 'Ash', 'Deep', 'Wild', 'Iron', 'Star', 'Void', 'Sun', 'Frost'];
const SECOND = ['maw', 'coil', 'spire', 'root', 'crest', 'fang', 'loom', 'gate', 'wake', 'knot'];

/** Grow a random continuous shape with no holes, at most 4 by 4, with nothing west of [0, 0]. */
function randomShape(rng: Rng, size: number): [number, number][] {
  for (let attempt = 0; attempt < 60; attempt++) {
    const cells: [number, number][] = [[0, 0]];
    for (let guard = 0; guard < 200 && cells.length < size; guard++) {
      const [x, y] = cells[rng.int(cells.length)];
      const side = SIDES[rng.int(4)];
      const [nx, ny] = [x + STEP[side].dx, y + STEP[side].dy];
      // Stay east of the handle and within one row above and two below it, so the
      // piece can always sit at a spark entry, even on the smallest board.
      if (nx < 0 || nx > 3 || ny < -1 || ny > 2 || cells.some(([cx, cy]) => cx === nx && cy === ny)) continue;
      cells.push([nx, ny]);
    }
    if (cells.length === size && !hasHole(cells)) return cells;
  }
  return [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]].slice(0, Math.max(5, Math.min(size, 5))) as [number, number][];
}

/** One rare piece. The same generator state always gives the same piece. */
export function generateRare(rng: Rng, id: string, rules: Rules): PieceDef {
  const size = 5 + rng.int(4);
  const cells = randomShape(rng, size);
  const has = (x: number, y: number) => cells.some(([cx, cy]) => cx === x && cy === y);

  // Every outer edge except the west side of the handle, which is always a socket.
  const edges: { x: number; y: number; side: Side }[] = [];
  for (const [x, y] of cells) {
    for (const side of SIDES) {
      if (has(x + STEP[side].dx, y + STEP[side].dy) || (x === 0 && y === 0 && side === 'W')) continue;
      edges.push({ x, y, side });
    }
  }
  for (let i = edges.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [edges[i], edges[j]] = [edges[j], edges[i]];
  }
  const roll = rng.int(100);
  // Sockets sit side by side (the owner's decision, 2026-12-12): the extra ones go on the west sides of the cells
  // next to the handle in its column, below it first, then above it. A shape with no room there has fewer.
  const room = [[0, 1], [0, -1], [0, 2]].filter(([x, y]) => has(x, y) && (y !== 2 || has(0, 1)));
  const extraSockets = Math.min(roll < 60 ? 0 : roll < 90 ? 1 : 2, room.length);
  const roll2 = rng.int(100);
  const tabs = roll2 < 25 ? 0 : roll2 < 65 ? 1 : roll2 < 90 ? 2 : 3;
  const type = () => CONNECTORS[rng.int(CONNECTORS.length)];
  const ports: Port[] = [{ x: 0, y: 0, side: 'W', type: type(), kind: 'socket' }];
  room.slice(0, extraSockets).forEach(([x, y]) => ports.push({ x, y, side: 'W', type: type(), kind: 'socket' }));
  // A tab on the west face of the handle's column would hit the wall whenever the piece sits at an entry.
  const tabEdges = edges.filter((e) => !(e.x === 0 && e.side === 'W'));
  tabEdges.slice(0, tabs).forEach((e) => ports.push({ ...e, type: type(), kind: 'tab' }));

  const strength = rareStrength(cells.length, cornersOf(cells), 1 + extraSockets, ports.filter((p) => p.kind === 'tab').length, rules);
  const form = rng.int(6);
  const hits = 3 + rng.int(3);
  const part = (percent: number) => Math.max(1, Math.floor((strength * percent) / 100));
  // The plain forms spend the whole strength. Damage that ignores block, or that doubles against a hurt enemy, gets less of it.
  // Block lasts the whole fight (2026-12-12) and a point of it counts as 5/3 (strength.ts), so it gets 3/5 of its share.
  // And big pieces hit harder (2026-12-13): every amount is raised for the beats the shape holds the spark up.
  const fast = (n: number) => Math.max(1, Math.floor((n * speedPercent({ cells })) / 100));
  const asBlock = (n: number) => fast(Math.max(1, Math.floor((n * 3) / 5)));
  const effects: Effect[] =
    form === 0
      ? [{ kind: 'damage', amount: fast(strength) }]
      : form === 1
        ? [{ kind: 'block', amount: asBlock(strength) }]
        : form === 2
          ? [{ kind: 'damage', amount: fast(part(50)) }, { kind: 'block', amount: asBlock(part(50)) }]
          : form === 3
            ? [{ kind: 'damage', amount: fast(Math.max(1, Math.floor(strength / hits))), hits }]
            : form === 4
              ? [{ kind: 'damage', amount: fast(part(75)), pierce: true }]
              : [{ kind: 'damage', amount: fast(part(66)), finish: true }];
  const name = `${FIRST[rng.int(FIRST.length)]}${SECOND[rng.int(SECOND.length)]}`;
  // Some of its connectors are rainbow, at the rates of any copy (2026-12-13), drawn last so the rest of the piece is as before.
  const rainbow = drawRainbows(rng, ports, rules);
  return { id, name, cells, ports: ports.map((p, i) => (rainbow[i] ? { ...p, type: RAINBOW } : p)), effects, rare: true };
}
