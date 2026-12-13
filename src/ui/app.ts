// The app: one page that shows the menu and lobbies, the board being arranged,
// a fight, and the screens of a run. This file holds what they share: the
// state, the run and the one way to change it (`dispatch`), playing together,
// and `render`, which picks the screen. The screens themselves are in
// lobbies.ts, fightscreen.ts and runscreens.ts. A fight is a stage that stays
// on screen (stage/stage.ts), and a fight is shown on it by the player
// (stage/player.ts) from the director's cues (stage/director.ts); drag.ts and
// tooltip.ts handle the pointer. The screens hold no rules: they
// ask src/rules what is legal and what happens, and draw the answer.

import { actionKey, applyAction, canArrange, createRun, encounterEnemy, fightAtStart, resolveChain, runDefs } from '../rules';
import type { Action, Adjustment, Board, Defs, EnemyDef, Fight, FightEvent, Run } from '../rules';
import { hostSession, joinSession, savedGuest, savedHost, savedName, saveName } from '../net/session';
import type { Session, SessionEvents } from '../net/session';
import { tidyCode } from '../net/protocol';
import type { Votes } from '../net/protocol';
import { content, defs as writtenDefs, rules } from '../rules/content';
import { CHOICES_KEY, loadChoices, loadRun, newSeed, storeRun } from './appstate';
import type { App, Outcome, State } from './appstate';
import { columns, h, place } from './dom';
import { celebrate, deal, flip, nudge, pop, snap, tickCoins, transition } from './feel';
import { makeDrag } from './drag';
import { OWNER_COLOR } from './draw';
import { makeFightScreen } from './fightscreen';
import { makeLobbies } from './lobbies';
import { messageLine } from './parts';
import { KIND_NAME, runScreen } from './runscreens';
import { makePlayer } from './stage/player';
import { list } from './text';
import { makeTooltip } from './tooltip';

export function startApp(root: HTMLElement): void {
  const state: State = {
    screen: 'menu',
    run: null,
    mode: 'free',
    classId: content.classes[0].id,
    buyer: 0,
    players: 1,
    board: null,
    fight: null,
    selected: null,
    foeSelected: null,
    rot: 0,
    message: null,
    name: savedName(),
    code: savedGuest()?.code ?? '',
    connecting: false,
    playing: false,
    skip: false,
    speed: 1,
    log: [],
    logOpen: false,
    resultClosed: false,
    ...loadChoices(),
  };

  /** The written pieces, plus any rare pieces made for the run being played. */
  let defs: Defs = writtenDefs;

  const enemy = (): EnemyDef => encounterEnemy(state.run!, content)!;
  /** A run left unfinished last time, offered in the single player lobby. */
  let saved: Run | null = loadRun();

  /** Pieces that are fixed to the board just now (the fixed mode): while arranging, and shown with their pins in a fight. */
  function lockedNow(): string[] {
    if (state.screen === 'fight') return state.run?.locked ?? [];
    return state.run && arranging() ? state.run.locked : [];
  }
  /** True when the board can be arranged freely: before a fight, on the map and in the starting shop. */
  function arranging(): boolean {
    return state.screen === 'arrange' || (state.screen === 'run' && state.run !== null && canArrange(state.run));
  }
  const board = (): Board => (state.screen === 'fight' ? state.fight!.board : state.board!);

  function saveChoices(): void {
    try {
      const { speed, mode, classId } = state;
      localStorage.setItem(CHOICES_KEY, JSON.stringify({ speed, mode, classId }));
    } catch {
      // Storage can be unavailable; the choices just won't be remembered.
    }
  }

  // ---- playing together ---------------------------------------------------
  //
  // With a session, each player has their own device and their own seat. The
  // host's device runs the rules; this device sends what its player asks for
  // and shows what comes back. Without one, every seat is played here.

  let session: Session | null = null;
  /** The steps that need everyone, and who has asked for each. */
  let votes: Votes = {};
  /** Runs that arrived while a fight was still being shown. */
  const queued: { run: Run; events: FightEvent[] }[] = [];

  const seat = (): number | null => (session ? session.seat() : null);
  /** True when this device plays that seat. */
  const mine = (owner: number): boolean => !session || session.seat() === owner;
  const nameOf = (player: number): string => session?.lobby().seats[player]?.name ?? `Player ${player + 1}`;
  const asked = (action: Action): boolean => session !== null && (votes[actionKey(action)] ?? []).includes(session.seat());

  /** In plain words, the step a key stands for. */
  function stepName(key: string): string {
    const run = state.run;
    const [kind, n] = key.split(':');
    if (kind === 'travel' && run) {
      const node = run.map.stops[run.path.length]?.[Number(n)];
      return node ? `go to the ${node.kind === 'elite' ? 'elite fight' : KIND_NAME[node.kind].toLowerCase()}${run.map.stops[run.path.length].length > 1 ? ` (${Number(n) + 1} from the left)` : ''}` : 'move on';
    }
    if (kind === 'chooseEvent' && run?.event) {
      const choice = content.events.find((e) => e.id === run.event!.id)?.choices[Number(n)];
      return choice ? `choose "${choice.label}"` : 'choose';
    }
    return kind === 'beginFight' ? 'start the fight' : 'move on';
  }

  /** Who has asked for what, and who is still to agree. Null when nothing is waiting. */
  function waitingLine(): HTMLElement | null {
    if (!session) return null;
    const here = session.lobby().seats.map((s, i) => (s.here ? i : -1)).filter((i) => i >= 0);
    const lines = Object.entries(votes).map(([key, seats]) => {
      const who = seats.map(nameOf);
      const rest = here.filter((i) => !seats.includes(i)).map(nameOf);
      return h('li', {}, `${list(who)} ${who.length > 1 ? 'want' : 'wants'} to ${stepName(key)}. Waiting for ${list(rest)}.`);
    });
    return lines.length > 0 ? h('ul', { class: 'waiting', role: 'status' }, lines) : null;
  }

  const netEvents: SessionEvents = {
    lobby: () => {
      if (!state.playing) render();
    },
    run: (run, events, now) => {
      votes = now;
      receive(run, events);
    },
    votes: (now) => {
      votes = now;
      if (!state.playing) render();
    },
    refused: (reason) => {
      state.message = reason;
      if (!state.playing) {
        render();
        nudge(root.querySelector('.message'));
      }
    },
    ended: (reason) => {
      session = null;
      votes = {};
      queued.length = 0;
      state.playing = false;
      toMenu();
      state.message = reason;
      render();
    },
  };

  /** Take a run from the host: show the fight first if one was played. */
  function receive(run: Run, events: FightEvent[]): void {
    if (state.playing) {
      queued.push({ run, events });
      return;
    }
    if (events.length > 0 && run.fight) void playBack(run, events);
    else setRun(run);
  }

  /**
   * Open a game or join one, from the multiplayer lobby. Whatever game this
   * device was in before is left first: a device is in one game at a time.
   */
  async function connect(open: () => Promise<Session>): Promise<void> {
    if (state.connecting) return;
    if (session) {
      session.leave();
      session = null;
      votes = {};
    }
    state.connecting = true;
    state.message = null;
    saveName(state.name.trim());
    render();
    let opened: Session | null = null;
    try {
      opened = await open();
    } catch (err) {
      state.message = (err as Error).message;
    }
    state.connecting = false;
    if (opened && state.screen !== 'lobby') {
      // The player went back to the menu while the game was being opened.
      opened.leave();
      return;
    }
    session = opened;
    votes = {};
    // A game already under way puts the right screen up: the host has the run, and a guest is sent it.
    const run = opened?.run();
    if (run) receive(run, []);
    else render();
  }

  const createGame = () => connect(() => hostSession(content, state.name.trim(), state.mode, state.classId, netEvents));
  const resumeGame = () => connect(() => hostSession(content, state.name.trim(), state.mode, state.classId, netEvents, savedHost() ?? undefined));
  /** Join the lobby with the typed code. If that fails, this device gets a lobby of its own again, and keeps the reason on screen. */
  const joinGame = async (): Promise<void> => {
    await connect(() => joinSession(tidyCode(state.code), state.name.trim(), state.classId, netEvents));
    if (session || state.screen !== 'lobby' || savedHost()?.run) return;
    const why = state.message;
    await createGame();
    state.message = why;
    render();
  };

  // ---- a run -------------------------------------------------------------

  /**
   * Take a new state of the run: mirror its board and fight, pick the screen, and save it. `shown` is the fight the
   * screen draws: the run's own, or, while a fight is about to be shown, that fight at its start.
   */
  function setRun(run: Run, shown: Fight | null = run.fight): void {
    const before = state.run ? `${state.run.phase}:${state.run.path.length}` : '';
    const old = state.run;
    const oldScreen = state.screen;
    state.run = run;
    defs = runDefs(run, content);
    state.board = run.board;
    state.fight = shown;
    state.screen = run.phase === 'arrange' ? 'arrange' : run.phase === 'fight' ? 'fight' : 'run';
    state.selected = null;
    state.foeSelected = null;
    // A game played together is kept by its host, not as this device's own run.
    if (!session) {
      storeRun(run);
      saved = null;
    }
    const moved = before !== `${run.phase}:${run.path.length}`;
    // A new fight starts with an empty log. A fight that is over and was not shown here (after a reload, or for a guest
    // who joined after it) gets its log from the rules, played again from its start.
    if (moved) state.log = [];
    if (shown && shown.result !== 'ongoing' && state.log.length === 0) state.log = player.logFor(shown);
    // The dialog with a fight's result opens when that fight ends, even if the last one's was closed.
    if (shown?.result !== 'won' && shown?.result !== 'lost') state.resultClosed = false;
    const show = (): void => {
      render();
      if (!moved) return;
      // The map is climbed from the bottom, so open it where the party's next choices are.
      const next = run.phase === 'map' ? root.querySelector('.node.open') : null;
      if (next) next.scrollIntoView({ block: 'center' });
      else window.scrollTo(0, 0);
    };
    // Screen feel (feel.ts): a new screen, or a piece bought, sold or taken, moves into place; a reroll flips the cards;
    // a piece put down snaps, and one taken off pops back among the spare pieces.
    const how = feelOf(old, oldScreen, run);
    if (how.transition) {
      transition(root, show, how.same ? 'same' : 'screen');
      return;
    }
    show();
    if (how.flip) flip([...root.querySelectorAll<HTMLElement>('.shelf .piece-card')]);
    snap(root, how.placed);
    for (const uid of how.benched) pop(root.querySelector(`.bench-piece[data-uid="${CSS.escape(uid)}"]`));
  }

  /** What a change of the run looks like on screen: a moving transition, cards flipping, pieces snapping into place. */
  function feelOf(old: Run | null, oldScreen: string, run: Run): { transition: boolean; same?: boolean; flip: boolean; placed: string[]; benched: string[] } {
    const none = { transition: false, flip: false, placed: [], benched: [] };
    if (!old || old.seed !== run.seed) return { ...none, transition: true };
    // Arranging for a fight and the fight are one stage: no transition between them.
    const stageBoth = (oldScreen === 'arrange' || oldScreen === 'fight') && (state.screen === 'arrange' || state.screen === 'fight');
    if (!stageBoth && (oldScreen !== state.screen || old.phase !== run.phase || old.path.length !== run.path.length || old.floor !== run.floor)) return { ...none, transition: true };
    const owned = (r: Run) => Object.keys(r.board.pieces).sort().join(',');
    if (owned(old) !== owned(run)) return { ...none, transition: true, same: true };
    const stock = (r: Run) => JSON.stringify(r.shop?.stock.map((item) => item?.def ?? null) ?? null);
    const boardOf = (r: Run) => (r.phase === 'fight' && r.fight ? r.fight.board : r.board);
    const was = new Map(boardOf(old).placed.map((p) => [p.uid, `${p.x},${p.y},${p.rot}`]));
    const now = boardOf(run).placed;
    const placed = now.filter((p) => was.get(p.uid) !== `${p.x},${p.y},${p.rot}`).map((p) => p.uid);
    const benched = [...was.keys()].filter((uid) => !now.some((p) => p.uid === uid));
    return { transition: false, flip: old.phase === 'shop' && run.phase === 'shop' && stock(old) !== stock(run), placed, benched };
  }

  /** Do something to the run. A refusal is shown as a message. A fight that was played is shown first. */
  function dispatch(action: Action): Outcome {
    if (!state.run || state.playing) return 'busy';
    if (session) {
      state.message = null;
      session.act(action);
      return 'sent';
    }
    const done = applyAction(state.run, content, action);
    if (!done.ok) {
      state.message = done.reason;
      render();
      nudge(root.querySelector('.message'));
      return 'refused';
    }
    state.message = null;
    if (done.value.events.length > 0 && done.value.run.fight) void playBack(done.value.run, done.value.events);
    else setRun(done.value.run);
    return 'done';
  }

  /** A run number in the address (?run=1234) is used for the first run, so a map can be shared. */
  let askedRun = Number(new URLSearchParams(window.location.search).get('run'));
  /** For testing a bigger party on one screen: ?seats=3 in the address. Players are otherwise one to a device. */
  const askedSeats = Number(new URLSearchParams(window.location.search).get('seats'));
  if (Number.isInteger(askedSeats) && askedSeats >= 1 && askedSeats <= 4) state.players = askedSeats;

  function startRun(): void {
    const asked = Number.isInteger(askedRun) && askedRun > 0;
    const seed = asked ? askedRun : newSeed();
    askedRun = 0;
    if (asked) {
      // Use the number once and take it out of the address. Left there, every later "new run" after
      // a reload would be this same run again, which looks as if the old run had been loaded.
      const url = new URL(window.location.href);
      url.searchParams.delete('run');
      window.history.replaceState(null, '', url);
    }
    state.run = null;
    state.message = null;
    saveChoices();
    // With several seats on one screen, for testing, the seats after the first take the classes that follow the chosen one.
    const first = Math.max(0, content.classes.findIndex((c) => c.id === state.classId));
    const classes = Array.from({ length: state.players }, (_, i) => content.classes[(first + i) % content.classes.length].id);
    setRun(createRun(content, state.players, seed, state.mode, classes));
  }

  function resumeRun(): void {
    if (!saved) return;
    state.run = null;
    state.message = null;
    setRun(saved);
  }

  // ---- what the screens ask for ---------------------------------------------

  /** Apply a change to the board while arranging. Once a fight begins nothing on the board changes (the owner's decision of 2026-12-12). */
  function change(op: Adjustment): Outcome {
    return dispatch({ kind: 'arrange', op });
  }

  function toMenu(): void {
    if (session) {
      session.leave();
      session = null;
      votes = {};
      queued.length = 0;
    }
    state.screen = 'menu';
    state.run = null;
    defs = writtenDefs;
    saved = loadRun();
    state.board = null;
    state.fight = null;
    state.selected = null;
    state.foeSelected = null;
    state.message = null;
    render();
  }

  function canAct(owner: number): boolean {
    return mine(owner) && state.screen !== 'fight';
  }

  /** The seat this device plays, for colouring its pieces before a run has started. */
  const me = (): number => (session ? Math.max(0, session.seat()) : 0);

  /** A line on every screen of a game played together: which game this is, and which player you are. */
  function seatStrip(): HTMLElement | null {
    if (!session) return null;
    const lobby = session.lobby();
    const away = lobby.seats.filter((s) => !s.here).map((s) => s.name);
    return h(
      'div',
      { class: 'seat-strip' },
      h('span', { class: 'swatch', style: `background:${OWNER_COLOR[session.seat()]}` }),
      h('span', {}, `Game ${lobby.code}. You are ${nameOf(session.seat())}, ${content.classes.find((c) => c.id === lobby.seats[session!.seat()]?.classId)?.name ?? 'a player'}.`),
      away.length > 0 ? h('span', { class: 'away' }, `Not connected: ${list(away)}.`) : null,
    );
  }

  const message = (): HTMLElement | null => messageLine(state.message);

  /**
   * Show a fight that has been played (2026-12-12: it plays to its end by itself once it starts), then move on to the
   * run as it now stands and to anything that arrived meanwhile. The run is kept as it ended at once, so a reload while
   * the fight is being shown goes straight to its result (proposed).
   */
  async function playBack(to: Run, events: FightEvent[]): Promise<void> {
    const start = fightAtStart(to.fight!);
    setRun(to, start);
    await player.showFight(start, events);
    // A fight that ends has its ending on the stage first (a win, an elite fight, a boss, a defeat), then its result.
    if (to.phase === 'fight' && to.fight && to.fight.result !== 'ongoing') await player.playEnding(to);
    setRun(to);
    const next = queued.shift();
    if (next) receive(next.run, next.events);
  }

  // ---- the parts -----------------------------------------------------------

  const app: App = {
    root,
    state,
    get defs() {
      return defs;
    },
    get session() {
      return session;
    },
    get saved() {
      return saved;
    },
    shown: { steps: [], foe: null },
    render,
    dispatch,
    change,
    toMenu,
    saveChoices,
    startRun,
    resumeRun,
    createGame,
    resumeGame,
    joinGame,
    enemy,
    board,
    arranging,
    lockedNow,
    mine,
    canAct,
    nameOf,
    asked,
    me,
    waitingLine,
    seatStrip,
    message,
  };
  const drag = makeDrag(app);
  const fight = makeFightScreen(app, drag);
  const player = makePlayer(app, fight.stage);
  const tooltip = makeTooltip(app, drag, fight);
  const lobbies = makeLobbies(app);

  function render(): void {
    const scroll = window.scrollY;
    const run = state.screen === 'run' ? state.run : null;
    // On the map and in the starting shop the party can arrange its board, so those screens get the real board, not a picture of it.
    const onMap = run !== null && canArrange(run);
    const mapSteps = run ? resolveChain(run.board, defs, rules) : [];
    if (run) app.shown.steps = mapSteps;
    tooltip.hide();
    // Typing in a field must survive a redraw: put the cursor back where it was.
    const active = document.activeElement instanceof HTMLInputElement && root.contains(document.activeElement) ? document.activeElement : null;
    const focus = active ? { selector: active.className ? `input.${active.className}` : 'input[type="text"]', at: active.selectionStart } : null;
    const screen =
      state.screen === 'menu'
        ? lobbies.menuScreen()
        : state.screen === 'solo'
          ? lobbies.soloScreen()
          : state.screen === 'lobby'
            ? lobbies.lobbyScreen()
            : state.screen === 'settings'
              ? lobbies.settingsScreen()
              : state.screen === 'bye'
                ? lobbies.byeScreen()
          : run
            ? columns(
                [
                  ...runScreen({
                    run,
                    content,
                    defs,
                    buyer: state.buyer,
                    message: state.message,
                    seat: seat(),
                    names: run.board.benches.map((_, player) => nameOf(player)),
                    waiting: waitingLine(),
                    asked,
                    act: dispatch,
                    setBuyer: (player) => {
                      state.buyer = player;
                      render();
                    },
                    home: toMenu,
                    newRun: startRun,
                    workbench: onMap
                      ? {
                          board: [fight.boardView(run.board, mapSteps), fight.benchesView(run.board)],
                          detail: fight.detailView(run.board, mapSteps),
                        }
                      : undefined,
                  }),
                ],
                run.phase === 'won' || run.phase === 'lost' ? ['result'] : onMap ? ['legend', 'board-panel', 'benches', 'sell'] : ['legend', 'peek', 'owned', 'patch', 'sell'],
                // At the end of a run the summary and its buttons come first on a phone, above the board.
                run.phase === 'won' || run.phase === 'lost',
              )
            : fight.playScreen();
    // The fight's stage lasts while the party is arranging for the fight or in it.
    if (state.screen !== 'arrange' && state.screen !== 'fight') fight.stage.close();
    // The result of a fight, over the fight screen, once it has been shown.
    const dialog = state.screen === 'fight' ? fight.resultDialog() : null;
    // The stage's parts stay where they are; everything else is put round them.
    place(root, [...screen, ...(dialog ? [dialog] : [])]);
    if (run) {
      const strip = seatStrip();
      if (strip) root.querySelector('header.top')?.after(strip);
    }
    root.className = `screen-${state.screen}${state.playing ? ' playing' : ''}`;
    if (focus) {
      const input = root.querySelector<HTMLInputElement>(focus.selector);
      input?.focus();
      if (input && focus.at !== null) input.setSelectionRange(focus.at, focus.at);
    }
    window.scrollTo(0, scroll);
    if (dialog) (dialog.querySelector<HTMLElement>('[role="dialog"]'))?.focus({ preventScroll: true });
    // The arranging trace runs on the party's board wherever it can be arranged.
    player.syncTrace();
    // Screen feel: coin counters count to their new amounts; a reward's cards deal in once; a won run celebrates once.
    tickCoins(root);
    if (run?.phase === 'reward') deal(root, `${run.seed}:${run.floor}:${run.path.length}:${run.fightsWon}`);
    if (run?.phase === 'won') celebrate(root, `won:${run.seed}:${run.fightsWon}`, (wrap, delay) => player.replay(wrap, run.board, delay));
  }

  render();
}
