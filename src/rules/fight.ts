// A fight in rounds. Each round: the enemy's intent is known, the players make
// a few adjustments, the chain plays left to right, then the enemy acts.

import { benchPiece, locate, movePiece, placements, sectionOf, swapPieces, totalSlots } from './board';
import type {
  Board,
  ChainStep,
  Defs,
  EffectResult,
  EnemyDef,
  Fight,
  FightEvent,
  OpResult,
  ResolvedIntent,
  Rules,
  SectionTarget,
} from './types';

function targetSections(target: SectionTarget, round: number, players: number): number[] {
  if (target === 'rotate') return [(round - 1) % players];
  return Array.from({ length: players }, (_, i) => i);
}

/** The enemy's intent for a round, with numbers scaled to the party and slots made global. */
export function intentFor(enemy: EnemyDef, round: number, board: Board): ResolvedIntent {
  const players = board.sections.length;
  const len = board.sectionLength;
  const index = (round - 1) % enemy.intents.length;
  const cycle = Math.floor((round - 1) / enemy.intents.length);
  const intent = enemy.intents[index];

  const jammed: number[] = [];
  if (intent.jam) {
    for (const s of targetSections(intent.jam.sections, round, players)) {
      for (const slot of intent.jam.slots) if (slot < len) jammed.push(s * len + slot);
    }
  }
  const cuts: number[] = [];
  if (intent.sever) {
    for (const s of targetSections(intent.sever.sections, round, players)) {
      for (const after of intent.sever.after) {
        const k = s * len + after;
        // A cut after the very last slot of the track would do nothing.
        if (after < len && k < totalSlots(board) - 1) cuts.push(k);
      }
    }
  }
  const attack = intent.attack === undefined ? 0 : (intent.attack + enemy.ramp * cycle) * players;
  return {
    name: intent.name,
    attack,
    guard: (intent.guard ?? 0) * players,
    jammed: jammed.sort((a, b) => a - b),
    cuts: cuts.sort((a, b) => a - b),
    thorns: intent.thorns ?? 0,
    exposed: intent.exposed ?? false,
  };
}

/** Amount after Charge: each point adds chargePercent percent, rounded down. */
export function scaled(amount: number, charge: number, rules: Rules): number {
  return Math.floor((amount * (100 + rules.chargePercent * charge)) / 100);
}

/**
 * What each piece on the track does this round, left to right. This is the
 * chain on its own: enemy block and health are applied in playRound.
 */
export function resolveChain(board: Board, defs: Defs, rules: Rules, intent: ResolvedIntent): ChainStep[] {
  const jammed = new Set(intent.jammed);
  const cuts = new Set(intent.cuts);
  const steps: ChainStep[] = [];
  let charge = 0;
  let prevEnd: number | null = null;
  let prevJammed = false;

  for (const p of placements(board, defs)) {
    let broke: ChainStep['broke'];
    if (prevEnd !== null) {
      if (p.start !== prevEnd + 1) broke = 'gap';
      else if (prevJammed) broke = 'jam';
      else if (cuts.has(prevEnd)) broke = 'cut';
    }
    if (broke) charge = 0;

    let isJammed = false;
    if (!p.def.anchor) {
      for (let s = p.start; s <= p.end; s++) if (jammed.has(s)) isJammed = true;
    }

    if (isJammed) {
      steps.push({ uid: p.uid, slot: p.start, fired: false, skipped: 'jam', charge: 0, broke, results: [] });
      charge = 0;
    } else {
      const results: EffectResult[] = [];
      let extra = 0;
      for (const effect of p.def.effects) {
        if (effect.kind === 'charge') {
          extra += effect.amount;
          results.push({ kind: 'charge', value: effect.amount, hits: 1 });
        } else {
          const hits = effect.kind === 'damage' ? effect.hits ?? 1 : 1;
          results.push({ kind: effect.kind, value: scaled(effect.amount, charge, rules), hits });
        }
      }
      steps.push({ uid: p.uid, slot: p.start, fired: true, charge, broke, results });
      charge += 1 + extra;
    }
    prevEnd = p.end;
    prevJammed = isJammed;
  }
  return steps;
}

export interface ChainTotals {
  /** Damage before the enemy's block, with double damage already counted when it is exposed. */
  damage: number;
  hits: number;
  block: number;
  heal: number;
  weaken: number;
}

export function chainTotals(steps: ChainStep[], intent: ResolvedIntent): ChainTotals {
  const totals: ChainTotals = { damage: 0, hits: 0, block: 0, heal: 0, weaken: 0 };
  for (const step of steps) {
    for (const r of step.results) {
      if (r.kind === 'damage') {
        totals.damage += r.value * r.hits * (intent.exposed ? 2 : 1);
        totals.hits += r.hits;
      } else if (r.kind === 'block') totals.block += r.value;
      else if (r.kind === 'heal') totals.heal += r.value;
      else if (r.kind === 'weaken') totals.weaken += r.value;
    }
  }
  return totals;
}

export function startFight(board: Board, enemy: EnemyDef, rules: Rules): Fight {
  const players = board.sections.length;
  const partyHealth = rules.partyHealthPerPlayer * players;
  const enemyHealth = enemy.healthPerPlayer * players;
  return {
    board,
    enemyId: enemy.id,
    round: 1,
    party: { health: partyHealth, maxHealth: partyHealth },
    enemy: { health: enemyHealth, maxHealth: enemyHealth, block: 0 },
    movesLeft: board.sections.map(() => rules.adjustmentsPerRound),
    result: 'ongoing',
  };
}

export type Adjustment =
  | { kind: 'move'; uid: string; start: number }
  | { kind: 'bench'; uid: string }
  | { kind: 'swap'; a: string; b: string };

/** One adjustment between rounds. It costs the piece's owner one of their adjustments. */
export function adjust(fight: Fight, defs: Defs, op: Adjustment): OpResult<Fight> {
  if (fight.result !== 'ongoing') return { ok: false, reason: 'The fight is over.' };
  const uid = op.kind === 'swap' ? op.a : op.uid;
  const owner = locate(fight.board, uid).owner;
  if (fight.movesLeft[owner] <= 0) {
    return { ok: false, reason: 'No adjustments left this round.' };
  }
  if (op.kind === 'move' && locate(fight.board, uid).start === op.start) {
    return { ok: false, reason: 'That piece is already there.' };
  }
  const result =
    op.kind === 'move'
      ? movePiece(fight.board, defs, op.uid, op.start)
      : op.kind === 'bench'
        ? benchPiece(fight.board, defs, op.uid)
        : swapPieces(fight.board, defs, op.a, op.b);
  if (!result.ok) return result;
  const movesLeft = [...fight.movesLeft];
  movesLeft[owner] -= 1;
  return { ok: true, value: { ...fight, board: result.value, movesLeft } };
}

/** Play the chain, then the enemy's move. Returns the fight after the round and what happened. */
export function playRound(
  fight: Fight,
  defs: Defs,
  enemy: EnemyDef,
  rules: Rules,
): { fight: Fight; events: FightEvent[] } {
  if (fight.result !== 'ongoing') return { fight, events: [] };
  const intent = intentFor(enemy, fight.round, fight.board);
  const steps = resolveChain(fight.board, defs, rules, intent);
  const events: FightEvent[] = [];

  let enemyHealth = fight.enemy.health;
  let enemyBlock = fight.enemy.block;
  let partyHealth = fight.party.health;
  let partyBlock = 0;
  let weaken = 0;

  const hurtParty = (amount: number): number => {
    const blocked = Math.min(partyBlock, amount);
    partyBlock -= blocked;
    partyHealth -= amount - blocked;
    return blocked;
  };

  for (const step of steps) {
    let dealt = 0;
    let thornsTaken = 0;
    for (const r of step.results) {
      if (r.kind === 'damage') {
        for (let h = 0; h < r.hits && enemyHealth > 0; h++) {
          const amount = r.value * (intent.exposed ? 2 : 1);
          const blocked = Math.min(enemyBlock, amount);
          enemyBlock -= blocked;
          enemyHealth = Math.max(0, enemyHealth - (amount - blocked));
          dealt += amount;
          if (intent.thorns > 0) {
            hurtParty(intent.thorns);
            thornsTaken += intent.thorns;
          }
        }
      } else if (r.kind === 'block') partyBlock += r.value;
      else if (r.kind === 'heal') partyHealth = Math.min(fight.party.maxHealth, partyHealth + r.value);
      else if (r.kind === 'weaken') weaken += r.value;
    }
    partyHealth = Math.max(0, partyHealth);
    events.push({ type: 'piece', step, dealt, thornsTaken, enemyHealth, enemyBlock, partyHealth, partyBlock });
    if (enemyHealth <= 0 || partyHealth <= 0) break;
  }

  let result: Fight['result'] = 'ongoing';
  if (enemyHealth <= 0) result = 'won';
  else if (partyHealth <= 0) result = 'lost';

  if (result === 'ongoing') {
    const attack = Math.max(0, intent.attack - weaken);
    const blocked = hurtParty(attack);
    partyHealth = Math.max(0, partyHealth);
    // The enemy's old block is gone; a guard lasts through the next chain.
    enemyBlock = intent.guard;
    events.push({
      type: 'enemy',
      intent,
      attack,
      blocked,
      damage: attack - blocked,
      partyHealth,
      enemyBlock,
    });
    if (partyHealth <= 0) result = 'lost';
  }
  if (result !== 'ongoing') events.push({ type: 'result', result });

  const next: Fight = {
    board: fight.board,
    enemyId: fight.enemyId,
    round: result === 'ongoing' ? fight.round + 1 : fight.round,
    party: { health: partyHealth, maxHealth: fight.party.maxHealth },
    enemy: { health: enemyHealth, maxHealth: fight.enemy.maxHealth, block: enemyBlock },
    movesLeft: fight.board.sections.map(() => rules.adjustmentsPerRound),
    result,
  };
  return { fight: next, events };
}

/** Which section a global slot belongs to, for screens that show jams per player. */
export function jammedBySection(board: Board, intent: ResolvedIntent): number[][] {
  const out: number[][] = board.sections.map(() => []);
  for (const slot of intent.jammed) out[sectionOf(board, slot)].push(slot % board.sectionLength);
  return out;
}
