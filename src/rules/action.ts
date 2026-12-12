// Everything a player can do to a run, as plain data. The screens send these
// and nothing else changes a run, so a run can be played on one device or sent
// between players: the same action on the same run gives the same result.

import type { Adjustment } from './fight';
import {
  arrange,
  beginFight,
  buy,
  buyHeal,
  chooseEvent,
  fightAdjust,
  fightRound,
  finishFight,
  freePiece,
  leave,
  pickReward,
  reroll,
  sell,
  travel,
} from './run';
import type { Content, Run } from './run';
import type { FightEvent, OpResult } from './types';

export type Action =
  | { kind: 'travel'; index: number }
  | { kind: 'arrange'; op: Adjustment }
  | { kind: 'beginFight' }
  | { kind: 'adjust'; op: Adjustment }
  | { kind: 'round' }
  | { kind: 'finishFight' }
  | { kind: 'pickReward'; player: number; choice: number | null }
  | { kind: 'chooseEvent'; index: number }
  | { kind: 'leave' }
  | { kind: 'buy'; index: number; player: number }
  /** Replace what is left on the player's shelf (a shared shop's shared one), paid from the player's coins. */
  | { kind: 'reroll'; player: number }
  | { kind: 'sell'; uid: string }
  /** Buy the shop's heal, from the player's own coins. */
  | { kind: 'buyHeal'; player: number }
  | { kind: 'freePiece'; uid: string };

/** The run after an action, and what happened in the round if it played one. */
export function applyAction(run: Run, content: Content, action: Action): OpResult<{ run: Run; events: FightEvent[] }> {
  const plain = (r: OpResult<Run>): OpResult<{ run: Run; events: FightEvent[] }> => (r.ok ? { ok: true, value: { run: r.value, events: [] } } : r);
  switch (action.kind) {
    case 'travel':
      return plain(travel(run, content, action.index));
    case 'arrange':
      return plain(arrange(run, content, action.op));
    case 'beginFight':
      return plain(beginFight(run, content));
    case 'adjust':
      return plain(fightAdjust(run, content, action.op));
    case 'round': {
      if (run.phase !== 'fight' || !run.fight || run.fight.result !== 'ongoing') return { ok: false, reason: 'There is no round to play.' };
      return { ok: true, value: fightRound(run, content) };
    }
    case 'finishFight':
      return plain(finishFight(run, content));
    case 'pickReward':
      return plain(pickReward(run, content, action.player, action.choice));
    case 'chooseEvent':
      return plain(chooseEvent(run, content, action.index));
    case 'leave':
      return plain(leave(run, content));
    case 'buy':
      return plain(buy(run, content, action.index, action.player));
    case 'reroll':
      return plain(reroll(run, content, action.player));
    case 'sell':
      return plain(sell(run, content, action.uid));
    case 'buyHeal':
      return plain(buyHeal(run, content, action.player));
    case 'freePiece':
      return plain(freePiece(run, content, action.uid));
  }
}

/**
 * Whose action this is, and so whose coins pay for it. A piece is moved, sold or
 * freed by its owner, and a player chooses, buys, rerolls and heals for themselves. Null when anyone in the party may do it.
 */
export function seatOf(run: Run, action: Action): number | null {
  switch (action.kind) {
    case 'arrange':
    case 'adjust':
      return run.board.pieces[action.op.uid]?.owner ?? null;
    case 'sell':
    case 'freePiece':
      return run.board.pieces[action.uid]?.owner ?? null;
    case 'pickReward':
    case 'buy':
    case 'reroll':
    case 'buyHeal':
      return action.player;
    default:
      return null;
  }
}

/**
 * True for the steps that move the whole party on: where to go, when to start
 * the fight, when to play the round, when to move on from a fight's result,
 * what to choose at an event, when to leave.
 * With several players these wait until everyone has asked for the same thing.
 */
export function needsEveryone(action: Action): boolean {
  return action.kind === 'travel' || action.kind === 'beginFight' || action.kind === 'round' || action.kind === 'finishFight' || action.kind === 'chooseEvent' || action.kind === 'leave';
}

/** A short name for an action, the same for two players who ask for the same thing. */
export function actionKey(action: Action): string {
  return action.kind === 'travel' || action.kind === 'chooseEvent' ? `${action.kind}:${action.index}` : action.kind;
}
