// Loads the content files and checks them, so a typo in the data fails loudly
// in tests instead of quietly in a fight.

import enemiesJson from '../../content/enemies.json';
import piecesJson from '../../content/pieces.json';
import rulesJson from '../../content/rules.json';
import { CONNECTORS } from './types';
import type { Defs, EnemyDef, PieceDef, Rules } from './types';

export const rules: Rules = rulesJson as Rules;
export const pieceList: PieceDef[] = piecesJson as PieceDef[];
export const enemyList: EnemyDef[] = enemiesJson as EnemyDef[];

export const defs: Defs = Object.fromEntries(pieceList.map((p) => [p.id, p]));
export const enemies: Record<string, EnemyDef> = Object.fromEntries(enemyList.map((e) => [e.id, e]));

/** Every problem found in the content. Empty when it is sound. */
export function contentProblems(): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  for (const p of pieceList) {
    if (ids.has(p.id)) out.push(`Piece id ${p.id} is used twice.`);
    ids.add(p.id);
    if (!Number.isInteger(p.length) || p.length < 1 || p.length > rules.sectionLength) {
      out.push(`${p.id}: length ${p.length} is not between 1 and the section length.`);
    }
    if (!CONNECTORS.includes(p.left) || !CONNECTORS.includes(p.right)) {
      out.push(`${p.id}: unknown connector.`);
    }
    if (p.effects.length === 0) out.push(`${p.id}: no effect.`);
    for (const e of p.effects) {
      if (!Number.isInteger(e.amount) || e.amount <= 0) out.push(`${p.id}: effect amount must be a whole number above 0.`);
    }
  }
  for (const [length, count] of Object.entries(rules.deal)) {
    const have = pieceList.filter((p) => p.length === Number(length)).length;
    if (have < count) out.push(`The deal wants ${count} pieces of length ${length} but the pool has ${have}.`);
  }
  for (const e of enemyList) {
    if (e.intents.length === 0) out.push(`${e.id}: no intents.`);
    for (const i of e.intents) {
      for (const slot of i.jam?.slots ?? []) {
        if (slot < 0 || slot >= rules.sectionLength) out.push(`${e.id}: "${i.name}" jams a slot outside the section.`);
      }
      for (const after of i.sever?.after ?? []) {
        if (after < 0 || after >= rules.sectionLength) out.push(`${e.id}: "${i.name}" cuts outside the section.`);
      }
    }
  }
  return out;
}
