// What players' devices say to each other. One device hosts the game: it holds
// the run, applies every action with the rules, and sends the result to the
// others. The others send only what their player asked to do.

import type { Action, FightEvent, Mode, Run } from '../rules';

export interface Seat {
  /** A number the player's device made up, so it can take its seat back after a dropped connection. */
  id: string;
  name: string;
  /** The class this player has chosen. */
  classId: string;
  /** False while that player's device is not connected. */
  here: boolean;
}

export interface Lobby {
  /** The invite code the other players type in. */
  code: string;
  mode: Mode;
  /** The players in seat order. The host is always seat 0. */
  seats: Seat[];
  started: boolean;
}

/** Who has asked for each step that needs everyone, by the action's key. */
export type Votes = Record<string, number[]>;

export type ToHost = { t: 'hello'; id: string; name: string; classId?: string } | { t: 'class'; classId: string } | { t: 'act'; action: Action };

export type ToGuest =
  | { t: 'lobby'; lobby: Lobby; you: number }
  /** The run as it now stands, and what happened in the fight that was just played, if there was one. */
  | { t: 'run'; run: Run; events: FightEvent[]; votes: Votes }
  | { t: 'votes'; votes: Votes }
  | { t: 'refused'; reason: string }
  | { t: 'bye'; reason: string };

/** Invite codes use letters that are hard to mistake for each other when read out. */
export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const CODE_LENGTH = 4;

/** What a player typed, as a code: capitals, and nothing but the letters a code can have. */
export function tidyCode(typed: string): string {
  return [...typed.toUpperCase()].filter((c) => CODE_LETTERS.includes(c)).join('').slice(0, CODE_LENGTH);
}
