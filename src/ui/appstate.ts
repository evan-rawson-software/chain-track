// What the app's screens share: the state of the screen, what is kept between
// visits, and the handful of things every part of the app can ask for or do.
// app.ts makes one `App` and hands it to the parts: lobbies.ts, fightscreen.ts
// (with the fight's stage), stage/player.ts, drag.ts and tooltip.ts.

import type { Action, Adjustment, Board, ChainStep, Defs, EnemyDef, Fight, Mode, Rot, Run } from '../rules';
import type { Session } from '../net/session';
import { RUN_VERSION } from '../rules';
import { content } from '../rules/content';

/**
 * 'menu' is the main menu; 'solo' and 'lobby' are the single player and multiplayer lobbies. 'run' covers
 * the screens of a run that are not a fight: map, reward, event, shop and the end.
 */
export type Screen = 'menu' | 'solo' | 'lobby' | 'settings' | 'bye' | 'arrange' | 'fight' | 'run';

export interface State {
  screen: Screen;
  /** The run being played, or null on the menu and in the lobbies. Its board and fight are mirrored below. */
  run: Run | null;
  /** Whether pieces on the board can be moved once a fight has begun with them there. */
  mode: Mode;
  /** The class chosen in the lobby. */
  classId: string;
  /** The player a shop is selling to. */
  buyer: number;
  /** How many seats are played on this one screen. One, unless the address asks for more (?seats=3), which is for testing. */
  players: number;
  board: Board | null;
  fight: Fight | null;
  selected: string | null;
  /** The piece on the enemy's board that was tapped, to show what it does. */
  foeSelected: string | null;
  /** How the selected piece is turned, before it is put down. */
  rot: Rot;
  message: string | null;
  /** The name and invite code typed in the multiplayer lobby. */
  name: string;
  code: string;
  /** True while a game is being opened or joined. */
  connecting: boolean;
  playing: boolean;
  skip: boolean;
  speed: 1 | 2;
  /** The Combat log of the fight on screen, newest round first. Screen state, rebuilt on each device from the rounds it plays back. */
  log: LogRound[];
  /** True while the player has the Combat log open, so it stays open when the screen is drawn again. */
  logOpen: boolean;
  /** True once "See the board" has closed the dialog with the fight's result. Kept for the screen, not the run: it opens again when the next fight ends. */
  resultClosed: boolean;
}

/** Where the choices that outlast a visit are kept: playback speed, mode and class. */
export const CHOICES_KEY = 'chain-prototype-setup-v3';
const RUN_KEY = 'chain-run-v2';

export function loadRun(): Run | null {
  try {
    const raw = localStorage.getItem(RUN_KEY);
    const saved = raw ? (JSON.parse(raw) as Run) : null;
    return saved && saved.version === RUN_VERSION && saved.map && saved.board && saved.phase !== 'won' && saved.phase !== 'lost' ? saved : null;
  } catch {
    return null;
  }
}

/** One round of the Combat log: its number, and its lines in the order things happened. */
export interface LogRound {
  round: number;
  lines: string[];
  /** What the party dealt and took in hits that round (2026-12-12), for the line between rounds. Unset in a log kept before. */
  dealt?: number;
  took?: number;
}

const LOG_KEY = 'chain-log-v1';

/** Which fight a log belongs to: the run, where the party is in it, and the fight. Null with no fight on. */
function logOwner(run: Run): string | null {
  return run.fight ? `${run.seed}:${run.floor}:${run.path.length}:${run.fight.enemyId}:${run.fight.seed}` : null;
}

/** The log kept for this run's fight on this device, so it outlasts a reload. Empty when it was kept for another fight. */
export function loadLog(run: Run): LogRound[] {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    const kept = raw ? (JSON.parse(raw) as { owner: string; log: LogRound[] }) : null;
    return kept && kept.owner === logOwner(run) && Array.isArray(kept.log) ? kept.log : [];
  } catch {
    return [];
  }
}

export function storeLog(run: Run, log: LogRound[]): void {
  try {
    const owner = logOwner(run);
    if (owner && log.length > 0) localStorage.setItem(LOG_KEY, JSON.stringify({ owner, log }));
    else localStorage.removeItem(LOG_KEY);
  } catch {
    // Storage can be unavailable; the log just won't outlast a reload.
  }
}

export function storeRun(run: Run | null): void {
  try {
    if (run && run.phase !== 'won' && run.phase !== 'lost') localStorage.setItem(RUN_KEY, JSON.stringify(run));
    else localStorage.removeItem(RUN_KEY);
  } catch {
    // Storage can be unavailable; the run just won't be there next time.
  }
}

export function loadChoices(): Partial<State> {
  try {
    const raw = localStorage.getItem(CHOICES_KEY);
    if (!raw) return {};
    const saved = JSON.parse(raw) as Partial<State>;
    const out: Partial<State> = {};
    if (saved.speed === 1 || saved.speed === 2) out.speed = saved.speed;
    if (saved.mode === 'free' || saved.mode === 'fixed') out.mode = saved.mode;
    if (typeof saved.classId === 'string' && content.classes.some((c) => c.id === saved.classId)) out.classId = saved.classId;
    return out;
  } catch {
    return {};
  }
}

export const newSeed = () => 1 + Math.floor(Math.random() * 9999);

/** What became of an action: done here, refused by the rules, sent to the host (online), or not taken while a round plays. */
export type Outcome = 'done' | 'refused' | 'sent' | 'busy';

/** What every part of the app is given. The functions are the app's own; the parts hold no state of the run. */
export interface App {
  root: HTMLElement;
  state: State;
  /** The written pieces, plus any rare pieces made for the run being played. */
  readonly defs: Defs;
  /** The game being played together, or null when every seat is played on this device. */
  readonly session: Session | null;
  /** A run left unfinished last time, offered in the single player lobby. */
  readonly saved: Run | null;
  /** The spark's steps for the boards on screen, kept so a tooltip can say what a piece comes to where it stands. `percent` is how strong the enemy's pieces are. */
  shown: { steps: ChainStep[]; foe: { board: Board; steps: ChainStep[]; percent: number; threat?: number; fuses?: Record<string, number> } | null; fuses?: Record<string, number> };

  render(): void;
  /** Do something to the run. This is the only way a screen changes it. */
  dispatch(action: Action): Outcome;
  /** Apply a change to the board while arranging. Nothing on the board changes once a fight begins (2026-12-12). */
  change(op: Adjustment): Outcome;
  toMenu(): void;
  saveChoices(): void;
  startRun(): void;
  resumeRun(): void;
  createGame(): Promise<void>;
  resumeGame(): Promise<void>;
  joinGame(): Promise<void>;

  enemy(): EnemyDef;
  /** The board being worked on: the fight's in a fight, the run's otherwise. */
  board(): Board;
  /** True when the board can be arranged freely: before a fight, and on the map. */
  arranging(): boolean;
  /** Pieces that cannot be moved just now. */
  lockedNow(): string[];
  /** True when this device plays that seat. */
  mine(owner: number): boolean;
  /** True when this device's player may change that seat's pieces now. */
  canAct(owner: number): boolean;
  nameOf(player: number): string;
  /** True when this device's player has asked for this step and is waiting for the others. */
  asked(action: Action): boolean;
  /** The seat this device plays, for colouring its pieces before a run has started. */
  me(): number;
  /** Who has asked for what, and who is still to agree. Null when nothing is waiting. */
  waitingLine(): HTMLElement | null;
  /** A line on every screen of a game played together: which game this is, and which player you are. */
  seatStrip(): HTMLElement | null;
  /** What the screen has to say just now. Null when there is nothing. */
  message(): HTMLElement | null;
}
