// A fight in rounds. Each round: the enemy's intent is known, the players make
// a few adjustments, the spark runs through the board, then the enemy acts.

import { benchPiece, linksOf, locate, onBoard, OPPOSITE, placePiece, STEP } from './board';
import type {
  Board,
  ChainStep,
  Cut,
  Defs,
  EffectResult,
  EnemyDef,
  Fight,
  FightEvent,
  OpResult,
  ResolvedIntent,
  Rot,
  RowRef,
  Rules,
} from './types';

function rowsFor(ref: RowRef, height: number): number[] {
  if (ref === 'top') return [0];
  if (ref === 'bottom') return [height - 1];
  return height % 2 === 0 ? [height / 2 - 1, height / 2] : [(height - 1) / 2];
}

/** The row a cut sits below: the line through the middle, or just inside the top or bottom row. */
function cutRowFor(ref: RowRef, height: number): number {
  if (ref === 'top') return 0;
  if (ref === 'bottom') return height - 2;
  return Math.ceil(height / 2) - 1;
}

const unique = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);

/** The enemy's intent for a round, with numbers scaled to the party and cells worked out. */
export function intentFor(enemy: EnemyDef, round: number, board: Board): ResolvedIntent {
  const players = board.benches.length;
  const index = (round - 1) % enemy.intents.length;
  const cycle = Math.floor((round - 1) / enemy.intents.length);
  const intent = enemy.intents[index];

  const jamColumns = unique((intent.jam?.columns ?? []).filter((c) => c >= 0 && c < board.width));
  const jamRows = unique((intent.jam?.rows ?? []).flatMap((r) => rowsFor(r, board.height)));
  const jammed: number[] = [];
  for (let y = 0; y < board.height; y++) {
    for (let x = 0; x < board.width; x++) {
      if (jamColumns.includes(x) || jamRows.includes(y)) jammed.push(y * board.width + x);
    }
  }
  const cuts: Cut[] = [
    ...unique((intent.sever?.afterColumns ?? []).filter((c) => c >= 0 && c < board.width - 1)).map(
      (after): Cut => ({ axis: 'v', after }),
    ),
    ...unique((intent.sever?.afterRows ?? []).map((r) => cutRowFor(r, board.height)).filter((r) => r >= 0 && r < board.height - 1)).map(
      (after): Cut => ({ axis: 'h', after }),
    ),
  ];
  const attack = intent.attack === undefined ? 0 : (intent.attack + enemy.ramp * cycle) * players;
  return {
    name: intent.name,
    attack,
    guard: (intent.guard ?? 0) * players,
    jammed,
    jamColumns,
    jamRows,
    cuts,
    thorns: intent.thorns ?? 0,
    exposed: intent.exposed ?? false,
  };
}

/** The percent that this much Charge adds. Later points are worth less than earlier ones. */
export function chargeBonus(charge: number, rules: Rules): number {
  let bonus = 0;
  let from = 0;
  for (const step of rules.chargeSteps) {
    const to = step.upTo === null ? charge : Math.min(charge, step.upTo);
    if (to > from) bonus += (to - from) * step.percent;
    from = Math.max(from, to);
    if (step.upTo === null || charge <= step.upTo) break;
  }
  return bonus;
}

/** Amount after Charge, rounded down. */
export function scaled(amount: number, charge: number, rules: Rules): number {
  return Math.floor((amount * (100 + chargeBonus(charge, rules))) / 100);
}

/**
 * The path of the spark. It enters at each source through a socket, fires the
 * piece there, then leaves through that piece's tabs, in the order they are
 * written, following each branch to its end before starting the next.
 *
 * Each socket takes the spark once a round, and a piece fires every time one of
 * its sockets takes it. So a piece with one socket fires once, and a piece with
 * two sockets fires twice if the spark finds its way back round to the second:
 * that is a loop. The loop then ends, because the sockets beyond it are used up.
 *
 * Each firing adds 1 Charge for the pieces after it on its branch. Pieces the
 * spark never reaches do not appear.
 */
export function resolveChain(board: Board, defs: Defs, rules: Rules, intent: ResolvedIntent): ChainStep[] {
  const pieces = new Map(onBoard(board, defs).map((p) => [p.uid, p]));
  const links = linksOf(board, defs);
  const jammed = new Set(intent.jammed);
  const steps: ChainStep[] = [];
  /** Sockets that have taken the spark this round, as "uid|x,y,side". */
  const used = new Set<string>();

  const crossesCut = (x: number, y: number, dx: number, dy: number): boolean =>
    intent.cuts.some((cut) =>
      cut.axis === 'v' ? dx !== 0 && Math.min(x, x + dx) === cut.after : dy !== 0 && Math.min(y, y + dy) === cut.after,
    );

  const enter = (uid: string, socket: string, from: string | null, charge: number, broke: ChainStep['broke']): void => {
    const key = `${uid}|${socket}`;
    if (used.has(key)) return;
    used.add(key);
    const p = pieces.get(uid)!;
    const isJammed = !p.def.anchor && p.cells.some((c) => jammed.has(c.y * board.width + c.x));
    let next: number;
    if (isJammed) {
      steps.push({ uid, from, fired: false, skipped: 'jam', charge: 0, broke, results: [] });
      next = 0;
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
      steps.push({ uid, from, fired: true, charge, broke, results });
      next = charge + 1 + extra;
    }
    // Leave through the tabs, in the order the piece lists them.
    for (const port of p.ports) {
      if (port.kind !== 'tab') continue;
      const link = links.find((l) => l.from === uid && l.x === port.x && l.y === port.y && l.side === port.side);
      if (!link) continue;
      const { dx, dy } = STEP[port.side];
      const cut = crossesCut(port.x, port.y, dx, dy);
      enter(link.to, `${port.x + dx},${port.y + dy},${OPPOSITE[port.side]}`, uid, cut ? 0 : next, cut ? 'cut' : isJammed ? 'jam' : undefined);
    }
  };

  for (const source of board.sources) {
    for (const p of pieces.values()) {
      if (p.ports.some((port) => port.kind === 'socket' && port.x === source.x && port.y === source.y && port.side === source.side)) {
        enter(p.uid, `${source.x},${source.y},${source.side}`, null, 0, undefined);
      }
    }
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

export interface FightOptions {
  /** In a run the party brings the health it has left. Without this it starts at full health. */
  party?: { health: number; maxHealth: number };
  /** Pieces on the board cannot be moved once a round begins with them there. */
  fixed?: boolean;
}

export function startFight(board: Board, enemy: EnemyDef, rules: Rules, options: FightOptions = {}): Fight {
  const players = board.benches.length;
  const partyHealth = rules.partyHealthPerPlayer * players;
  const enemyHealth = Math.floor((enemy.healthPerPlayer * players * (100 + rules.enemyHealthPerExtraPlayerPercent * (players - 1))) / 100);
  const fight: Fight = {
    board,
    enemyId: enemy.id,
    round: 1,
    party: options.party ? { health: options.party.health, maxHealth: options.party.maxHealth } : { health: partyHealth, maxHealth: partyHealth },
    enemy: { health: enemyHealth, maxHealth: enemyHealth, block: 0 },
    movesLeft: board.benches.map(() => rules.adjustmentsPerRound),
    result: 'ongoing',
  };
  if (options.fixed) fight.locked = board.placed.map((p) => p.uid);
  return fight;
}

export type Adjustment =
  | { kind: 'place'; uid: string; x: number; y: number; rot: Rot }
  | { kind: 'bench'; uid: string };

/** One adjustment between rounds. It costs the piece's owner one of their adjustments. */
export function adjust(fight: Fight, defs: Defs, op: Adjustment): OpResult<Fight> {
  if (fight.result !== 'ongoing') return { ok: false, reason: 'The fight is over.' };
  const owner = fight.board.pieces[op.uid].owner;
  if (fight.movesLeft[owner] <= 0) {
    return { ok: false, reason: `Player ${owner + 1} has no adjustments left this round.` };
  }
  if (fight.locked?.includes(op.uid)) {
    return { ok: false, reason: 'Pieces on the board cannot be moved in this mode. You can still put a spare piece down.' };
  }
  const result =
    op.kind === 'place' ? placePiece(fight.board, defs, op.uid, op.x, op.y, op.rot) : benchPiece(fight.board, defs, op.uid);
  if (!result.ok) return result;
  if (op.kind === 'place') {
    const before = locate(fight.board, op.uid);
    const after = locate(result.value, op.uid)!;
    if (before && before.x === after.x && before.y === after.y && before.rot === after.rot) {
      return { ok: false, reason: 'That piece is already there.' };
    }
  }
  const movesLeft = [...fight.movesLeft];
  movesLeft[owner] -= 1;
  return { ok: true, value: { ...fight, board: result.value, movesLeft } };
}

/** Run the spark, then the enemy's move. Returns the fight after the round and what happened. */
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
    events.push({ type: 'enemy', intent, attack, blocked, damage: attack - blocked, partyHealth, enemyBlock });
    if (partyHealth <= 0) result = 'lost';
  }
  if (result !== 'ongoing') events.push({ type: 'result', result });

  const next: Fight = {
    board: fight.board,
    enemyId: fight.enemyId,
    round: result === 'ongoing' ? fight.round + 1 : fight.round,
    party: { health: partyHealth, maxHealth: fight.party.maxHealth },
    enemy: { health: enemyHealth, maxHealth: fight.enemy.maxHealth, block: enemyBlock },
    movesLeft: fight.board.benches.map(() => rules.adjustmentsPerRound),
    result,
  };
  if (fight.locked) next.locked = fight.board.placed.map((p) => p.uid);
  return { fight: next, events };
}
