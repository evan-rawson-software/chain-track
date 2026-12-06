// Loads the content files and checks them, so a typo in the data fails loudly
// in tests instead of quietly in a fight.

import enemiesJson from '../../content/enemies.json';
import piecesJson from '../../content/pieces.json';
import rulesJson from '../../content/rules.json';
import { STEP } from './board';
import { cornersOf } from './generate';
import { CONNECTORS, SIDES } from './types';
import type { Defs, EnemyDef, PieceDef, Rules } from './types';

export const rules: Rules = rulesJson as Rules;
export const pieceList: PieceDef[] = piecesJson as PieceDef[];
export const enemyList: EnemyDef[] = enemiesJson as EnemyDef[];

export const defs: Defs = Object.fromEntries(pieceList.map((p) => [p.id, p]));
export const enemies: Record<string, EnemyDef> = Object.fromEntries(enemyList.map((e) => [e.id, e]));

/**
 * A rough measure of how hard a piece hits, for checking that strength follows
 * the connectors: damage counts every hit, block, heal and weaken count as
 * written, and a point of extra Charge counts as 4.
 */
export function pieceStrength(p: PieceDef): number {
  return p.effects.reduce((n, e) => n + (e.kind === 'damage' ? e.amount * (e.hits ?? 1) : e.kind === 'charge' ? e.amount * 4 : e.amount), 0);
}

/** How complex a piece's outline is: the number of corners in it. */
export function shapeComplexity(p: PieceDef): number {
  return cornersOf(p.cells);
}

/** Every problem with one piece, written or generated. Empty when it is sound. */
export function pieceProblems(p: PieceDef): string[] {
  const out: string[] = [];
  const has = (x: number, y: number) => p.cells.some(([cx, cy]) => cx === x && cy === y);
  if (!has(0, 0)) out.push(`${p.id}: the cells must include [0, 0].`);
  if (new Set(p.cells.map(([x, y]) => `${x},${y}`)).size !== p.cells.length) out.push(`${p.id}: a cell is listed twice.`);
  // Every cell must be reachable from the first, so the piece is one continuous shape.
  const seen = new Set(['0,0']);
  for (const queue: [number, number][] = [[0, 0]]; queue.length > 0; ) {
    const [x, y] = queue.pop()!;
    for (const s of SIDES) {
      const [nx, ny] = [x + STEP[s].dx, y + STEP[s].dy];
      if (has(nx, ny) && !seen.has(`${nx},${ny}`)) {
        seen.add(`${nx},${ny}`);
        queue.push([nx, ny]);
      }
    }
  }
  if (seen.size !== p.cells.length) out.push(`${p.id}: the cells are not joined into one shape.`);
  const [least, most] = p.rare ? [5, 8] : [1, 4];
  if (p.cells.length < least || p.cells.length > most) out.push(`${p.id}: ${p.rare ? 'a rare' : 'an ordinary'} piece has ${least} to ${most} cells.`);
  if (p.ports.length === 0) out.push(`${p.id}: no connectors.`);
  for (const port of p.ports) {
    if (!CONNECTORS.includes(port.type) || !SIDES.includes(port.side) || (port.kind !== 'tab' && port.kind !== 'socket')) {
      out.push(`${p.id}: unknown connector, side or kind.`);
    }
    else if (!has(port.x, port.y)) out.push(`${p.id}: a connector is on a cell the piece does not cover.`);
    else if (has(port.x + STEP[port.side].dx, port.y + STEP[port.side].dy)) {
      out.push(`${p.id}: a connector points into the piece itself.`);
    }
  }
  if (p.effects.length === 0) out.push(`${p.id}: no effect.`);
  for (const e of p.effects) {
    if (!Number.isInteger(e.amount) || e.amount <= 0) out.push(`${p.id}: effect amount must be a whole number above 0.`);
  }
  if (!p.ports.some((port) => port.kind === 'socket' && port.x === 0 && port.y === 0 && port.side === 'W')) {
    out.push(`${p.id}: there must be a socket on the west side of [0, 0].`);
  }
  return out;
}

/** Every problem found in the content. Empty when it is sound. */
export function contentProblems(): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  for (const p of pieceList) {
    if (ids.has(p.id)) out.push(`Piece id ${p.id} is used twice.`);
    ids.add(p.id);
    out.push(...pieceProblems(p));
  }
  for (const [size, count] of Object.entries(rules.deal)) {
    const have = pieceList.filter((p) => !p.rare && p.cells.length === Number(size)).length;
    if (have < count) out.push(`The deal wants ${count} pieces of ${size} cells but the pool has ${have}.`);
  }
  for (const e of enemyList) {
    if (e.intents.length === 0) out.push(`${e.id}: no intents.`);
    for (const i of e.intents) {
      for (const c of [...(i.jam?.columns ?? []), ...(i.sever?.afterColumns ?? [])]) {
        if (c < 0 || c >= rules.boardWidth) out.push(`${e.id}: "${i.name}" names a column off the board.`);
      }
    }
  }
  return out;
}
