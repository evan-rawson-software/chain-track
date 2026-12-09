// The prototype's screens: home, arrange, fight, and the screens of a run. The
// screens hold no rules: they ask src/rules what is legal and what happens, and
// draw the answer.

import {
  applyAction,
  chargeBonus,
  createRun,
  defOf,
  encounterEnemy,
  floorOf,
  handleOf,
  linksOf,
  locate,
  NO_MARKS,
  occupancy,
  resolveChain,
  runDefs,
  shapeOf,
} from '../rules';
import type { Action, Adjustment, Board, ChainStep, Defs, EffectResult, EnemyDef, Fight, FightEvent, Marks, Mode, Rot, Run, SideName } from '../rules';
import { actionKey } from '../rules';
import { forgetHost, hostSession, joinSession, savedGuest, savedHost, savedName, saveName } from '../net/session';
import type { Session, SessionEvents } from '../net/session';
import { CODE_LENGTH, tidyCode } from '../net/protocol';
import type { Votes } from '../net/protocol';
import { content, defs as writtenDefs, rules as baseRules } from '../rules/content';
import { columns, h, sleep } from './dom';
import { connChips, menuButton, pieceNotes } from './parts';
import { boardSvg, CELL, MARGIN, OWNER_COLOR, pieceSvg } from './draw';
import { CONNECTOR_NAME, CONNECTOR_SHAPE, ICONS } from './icons';
import { KIND_NAME, runScreen, statusStrip } from './runscreens';
import { effectText, list } from './text';

/** 'run' covers the screens of a run that are not a fight: map, reward, event, shop and the end. */
/** 'setup' is the main menu; 'solo' and 'lobby' are the single player and multiplayer lobbies. */
type Screen = 'setup' | 'solo' | 'lobby' | 'settings' | 'bye' | 'arrange' | 'fight' | 'run';

interface State {
  screen: Screen;
  /** The run being played, or null on the home screen. Its board and fight are mirrored below. */
  run: Run | null;
  /** Whether pieces on the board can be moved once a fight has begun with them there. */
  mode: Mode;
  /** The class chosen in the lobby. */
  classId: string;
  /** The piece whose facts are shown in the class picker, and whether the class's own pieces are open. */
  kitShown: string | null;
  poolOpen: boolean;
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
  /** The name and invite code typed on the home screen. */
  name: string;
  code: string;
  /** True while a game is being opened or joined. */
  connecting: boolean;
  playing: boolean;
  skip: boolean;
  speed: 1 | 2;
  lastRound: string[];
}

const SETUP_KEY = 'chain-prototype-setup-v3';
const RUN_KEY = 'chain-run-v2';

function loadRun(): Run | null {
  try {
    const raw = localStorage.getItem(RUN_KEY);
    const saved = raw ? (JSON.parse(raw) as Run) : null;
    return saved && saved.version === 4 && saved.map && saved.board && saved.phase !== 'won' && saved.phase !== 'lost' ? saved : null;
  } catch {
    return null;
  }
}

function storeRun(run: Run | null): void {
  try {
    if (run && run.phase !== 'won' && run.phase !== 'lost') localStorage.setItem(RUN_KEY, JSON.stringify(run));
    else localStorage.removeItem(RUN_KEY);
  } catch {
    // Storage can be unavailable; the run just won't be there next time.
  }
}

function loadSetup(): Partial<State> {
  try {
    const raw = localStorage.getItem(SETUP_KEY);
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

const newSeed = () => 1 + Math.floor(Math.random() * 9999);

export function startApp(root: HTMLElement): void {
  const state: State = {
    screen: 'setup',
    run: null,
    mode: 'free',
    classId: content.classes[0].id,
    kitShown: null,
    poolOpen: false,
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
    lastRound: [],
    ...loadSetup(),
  };

  /** The written pieces, plus any rare pieces generated for the current deal. */
  let defs: Defs = writtenDefs;

  const rules = () => baseRules;
  const enemy = (): EnemyDef => encounterEnemy(state.run!, content)!;
  /** A run left unfinished last time, offered on the home screen. */
  let saved: Run | null = loadRun();

  /** Pieces that cannot be moved just now. */
  function lockedNow(): string[] {
    if (state.screen === 'fight') return state.fight?.locked ?? [];
    return state.run && arranging() ? state.run.locked : [];
  }
  /** True when the board can be arranged freely: before a fight, and on the map. */
  function arranging(): boolean {
    return state.screen === 'arrange' || (state.screen === 'run' && state.run?.phase === 'map');
  }
  const board = (): Board => (state.screen === 'fight' ? state.fight!.board : state.board!);

  function saveSetup(): void {
    try {
      const { speed, mode, classId } = state;
      localStorage.setItem(SETUP_KEY, JSON.stringify({ speed, mode, classId }));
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
  /** Runs that arrived while a round was still being shown. */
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
      const node = run.map.floors[run.path.length]?.[Number(n)];
      return node ? `go to the ${KIND_NAME[node.kind].toLowerCase()}${run.map.floors[run.path.length].length > 1 ? ` (${Number(n) + 1} from the left)` : ''}` : 'move on';
    }
    if (kind === 'chooseEvent' && run?.event) {
      const choice = content.events.find((e) => e.id === run.event!.id)?.choices[Number(n)];
      return choice ? `choose "${choice.label}"` : 'choose';
    }
    return kind === 'beginFight' ? 'start the fight' : kind === 'round' ? 'play the round' : 'move on';
  }

  /** Who has asked for what, and who is still to agree. Null when nothing is waiting. */
  function waitingLine(): HTMLElement | null {
    if (!session) return null;
    const here = session.lobby().seats.map((s, i) => (s.here ? i : -1)).filter((i) => i >= 0);
    const lines = Object.entries(votes).map(([key, seats]) => {
      const who = seats.map(nameOf);
      const rest = here.filter((i) => !seats.includes(i)).map(nameOf);
      return h('li', {}, `${list2(who)} ${who.length > 1 ? 'want' : 'wants'} to ${stepName(key)}. Waiting for ${list2(rest)}.`);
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
      if (!state.playing) render();
    },
    ended: (reason) => {
      session = null;
      votes = {};
      queued.length = 0;
      state.playing = false;
      toSetup();
      state.message = reason;
      render();
    },
  };

  /** Take a run from the host: show the round first if one was played. */
  function receive(run: Run, events: FightEvent[]): void {
    if (state.playing) {
      queued.push({ run, events });
      return;
    }
    if (events.length > 0 && state.run?.fight) void playBack(state.run, run, events);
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

  function openSolo(): void {
    state.screen = 'solo';
    state.message = null;
    render();
  }

  /**
   * Multiplayer opens a lobby straight away, with an invite code of its own.
   * A game this device was hosting is not thrown away for that: the lobby
   * offers to carry it on first.
   */
  function openMultiplayer(): void {
    state.screen = 'lobby';
    state.message = null;
    render();
    if (!savedHost()?.run) void createGame();
  }

  /** A page cannot close its own tab in most browsers. Try, and say goodbye if it is still here. */
  function exitGame(): void {
    window.close();
    window.setTimeout(() => {
      state.screen = 'bye';
      state.message = null;
      render();
    }, 150);
  }

  // ---- a run -------------------------------------------------------------

  /** Take a new state of the run: mirror its board and fight, pick the screen, and save it. */
  function setRun(run: Run): void {
    const before = state.run ? `${state.run.phase}:${state.run.path.length}` : '';
    state.run = run;
    defs = runDefs(run, content);
    state.board = run.board;
    state.fight = run.fight;
    state.screen = run.phase === 'arrange' ? 'arrange' : run.phase === 'fight' ? 'fight' : 'run';
    state.selected = null;
    state.foeSelected = null;
    // A game played together is kept by its host, not as this device's own run.
    if (!session) {
      storeRun(run);
      saved = null;
    }
    const moved = before !== `${run.phase}:${run.path.length}`;
    if (moved) {
      state.lastRound = [];
    }
    render();
    if (!moved) return;
    // The map is climbed from the bottom, so open it where the party's next choices are.
    const next = run.phase === 'map' ? root.querySelector('.node.open') : null;
    if (next) next.scrollIntoView({ block: 'center' });
    else window.scrollTo(0, 0);
  }

  /** Do something to the run. A refusal is shown as a message. A round that was played is shown piece by piece first. */
  function dispatch(action: Action): void {
    if (!state.run || state.playing) return;
    if (session) {
      state.message = null;
      session.act(action);
      return;
    }
    const done = applyAction(state.run, content, action);
    if (!done.ok) {
      state.message = done.reason;
      render();
      return;
    }
    state.message = null;
    if (done.value.events.length > 0) void playBack(state.run, done.value.run, done.value.events);
    else setRun(done.value.run);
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
    saveSetup();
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

  // ---- actions -----------------------------------------------------------

  /** Apply a change to the board: free while arranging, one adjustment in a fight. */
  function change(op: Adjustment): void {
    dispatch({ kind: state.screen === 'fight' ? 'adjust' : 'arrange', op });
  }

  // ---- dragging a piece ---------------------------------------------------
  //
  // A piece can be dragged from the spare pieces onto the board, from one cell
  // to another, or back to its owner's spare pieces. Tapping still works too:
  // tap a piece, then a green dot. Nothing here decides what is legal; a drop
  // goes through `change`, like a tap.

  interface Drag {
    uid: string;
    rot: Rot;
    pointerId: number;
    touch: boolean;
    startX: number;
    startY: number;
    /** The latest position of the finger or mouse. */
    x: number;
    y: number;
    /** False until the pointer has moved far enough to be a drag and not a tap. */
    active: boolean;
    /** The piece in hand. It follows the pointer exactly and never snaps, so it moves smoothly. */
    ghost: HTMLElement | null;
    /** A faint copy on the grid, showing the cell the piece will land on if it is dropped now. */
    landing: HTMLElement | null;
    /** The size of a board cell on screen when the drag began, which the ghost is drawn at. */
    cellPx: number;
    /** The board cell the piece's handle is over, if any. */
    cell: { x: number; y: number } | null;
    frame: number;
  }
  let drag: Drag | null = null;
  let dragEndedAt = 0;

  function mayDrag(uid: string): boolean {
    const piece = board().pieces[uid];
    if (!piece || state.playing || lockedNow().includes(uid) || !mine(piece.owner)) return false;
    if (arranging()) return true;
    return state.screen === 'fight' && state.fight!.result === 'ongoing' && canAct(piece.owner);
  }

  /** Call from a pointerdown on a piece. The drag begins only if the pointer then moves. */
  function watchForDrag(e: PointerEvent, uid: string): void {
    if (drag || !mayDrag(uid) || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const placed = locate(board(), uid);
    drag = {
      uid,
      rot: placed ? placed.rot : state.selected === uid ? state.rot : 0,
      pointerId: e.pointerId,
      touch: e.pointerType !== 'mouse',
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      active: false,
      ghost: null,
      landing: null,
      cellPx: 40,
      cell: null,
      frame: 0,
    };
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragEnd);
    window.addEventListener('pointercancel', onDragCancel);
    window.addEventListener('touchmove', holdThePage, { passive: false });
    window.addEventListener('mousedown', onDragOtherButton, true);
  }

  /** While a piece is held, a moving finger moves the piece and not the page. */
  function holdThePage(e: TouchEvent): void {
    if (drag && e.cancelable) e.preventDefault();
  }

  function stopWatching(): void {
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', onDragEnd);
    window.removeEventListener('pointercancel', onDragCancel);
    window.removeEventListener('touchmove', holdThePage);
    window.removeEventListener('mousedown', onDragOtherButton, true);
    if (drag) {
      cancelAnimationFrame(drag.frame);
      drag.ghost?.remove();
      drag.landing?.remove();
    }
    drag = null;
  }

  /** Where the board is on screen, and how big one of its units is. Null when there is no board. */
  function boardOnScreen(): { box: DOMRect; unit: number } | null {
    const svg = root.querySelector('.board-panel:not(.peek) .board-svg');
    if (!svg) return null;
    const box = svg.getBoundingClientRect();
    return { box, unit: box.width / (board().width * CELL + MARGIN.left + MARGIN.right) };
  }

  /**
   * Put the piece in hand where the pointer is. It is never pulled towards the
   * grid, which made dragging feel sticky. Instead a faint copy sits on the
   * cell it would land on. The copy does not say whether the piece may go
   * there: the owner wants players to work that out, so nothing marks the
   * cells a piece fits. A drop the rules refuse says why.
   */
  function placeGhost(): void {
    const d = drag;
    const at = boardOnScreen();
    if (!d || !d.ghost || !d.landing || !at) return;
    const b = board();
    const shape = shapeOf(defOf(b, defs, d.uid), d.rot);
    // Under a finger the piece would be hidden, so it rides a little above it.
    const aimX = d.x;
    const aimY = d.y - (d.touch ? d.cellPx * 1.2 : 0);
    const cx = Math.floor(((aimX - at.box.left) / at.unit - MARGIN.left) / CELL);
    const cy = Math.floor(((aimY - at.box.top) / at.unit - MARGIN.top) / CELL);
    const inside = cx >= 0 && cy >= 0 && cx < b.width && cy < b.height;
    d.cell = inside ? { x: cx, y: cy } : null;
    const pad = d.cellPx * 0.4;
    const offX = pad + (shape.handle.x + 0.5) * d.cellPx;
    const offY = pad + (shape.handle.y + 0.5) * d.cellPx;
    d.ghost.style.transform = `translate(${aimX - offX}px, ${aimY - offY}px)`;
    d.landing.hidden = !inside;
    if (inside) {
      const cellX = at.box.left + (MARGIN.left + (cx + 0.5) * CELL) * at.unit;
      const cellY = at.box.top + (MARGIN.top + (cy + 0.5) * CELL) * at.unit;
      d.landing.style.transform = `translate(${cellX - offX}px, ${cellY - offY}px)`;
    }
  }

  /** Near the top or bottom of the screen, scroll, so a piece can be carried to a board that is out of view. */
  function scrollWhileDragging(): void {
    const d = drag;
    if (!d || !d.active) return;
    const edge = 90;
    const speed = d.y < edge ? -Math.ceil((edge - d.y) / 6) : d.y > window.innerHeight - edge ? Math.ceil((d.y - (window.innerHeight - edge)) / 6) : 0;
    if (speed !== 0) {
      window.scrollBy(0, speed);
      placeGhost();
    }
    d.frame = requestAnimationFrame(scrollWhileDragging);
  }

  /** Pick the piece up: mark it on the screen and make the copy in hand and the copy on the grid. */
  function beginDrag(d: Drag): void {
    const b = board();
    d.active = true;
    // The screen is not drawn again until the piece is dropped: replacing the element under the
    // finger would cut the drag off. The marks of a drag are added to what is already there.
    root.classList.add('dragging');
    root.querySelectorAll(`[data-uid="${d.uid}"]`).forEach((el) => el.classList.add('dragged'));
    const at = boardOnScreen();
    d.cellPx = at ? CELL * at.unit : 40;
    const picture = pieceSvg(defOf(b, defs, d.uid), d.rot, d.cellPx);
    d.landing = h('div', { class: 'drag-landing', html: picture, hidden: true });
    d.ghost = h('div', { class: 'drag-ghost', html: picture });
    document.body.append(d.landing, d.ghost);
    d.frame = requestAnimationFrame(scrollWhileDragging);
  }

  /** The pictures of the piece, in hand and on the grid, at the way it is turned now. */
  function drawDragged(d: Drag): void {
    const b = board();
    const picture = pieceSvg(defOf(b, defs, d.uid), d.rot, d.cellPx);
    if (d.landing) d.landing.innerHTML = picture;
    if (d.ghost) d.ghost.innerHTML = picture;
  }

  /** With a mouse, the right button turns the piece in hand a quarter turn clockwise. */
  function onDragOtherButton(e: MouseEvent): void {
    const d = drag;
    if (!d || e.button !== 2) return;
    e.preventDefault();
    if (!d.active) beginDrag(d);
    d.rot = ((d.rot + 1) % 4) as Rot;
    drawDragged(d);
    placeGhost();
  }

  function onDragMove(e: PointerEvent): void {
    const d = drag;
    if (!d || e.pointerId !== d.pointerId) return;
    d.x = e.clientX;
    d.y = e.clientY;
    if (!d.active) {
      if (Math.hypot(d.x - d.startX, d.y - d.startY) < 7) return;
      beginDrag(d);
    }
    placeGhost();
  }

  function onDragEnd(e: PointerEvent): void {
    const d = drag;
    if (!d || e.pointerId !== d.pointerId) return;
    if (!d.active) {
      // It never moved: a tap, which the click that follows will handle.
      stopWatching();
      return;
    }
    d.x = e.clientX;
    d.y = e.clientY;
    placeGhost();
    const b = board();
    const { uid, rot, cell } = d;
    const owner = b.pieces[uid].owner;
    const under = document.elementFromPoint(d.x, d.y)?.closest('.bench-block');
    const onOwnBench = under?.getAttribute('data-owner') === String(owner);
    stopWatching();
    dragEndedAt = Date.now();
    const handle = handleOf(b, defs, uid);
    if (cell) {
      const unmoved = handle !== null && handle.x === cell.x && handle.y === cell.y && locate(b, uid)!.rot === rot;
      if (unmoved) render();
      else change({ kind: 'place', uid, x: cell.x, y: cell.y, rot });
    } else if (onOwnBench && handle !== null) change({ kind: 'bench', uid });
    else render();
  }

  function onDragCancel(e: PointerEvent): void {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const was = drag.active;
    stopWatching();
    if (was) render();
  }

  // Right-clicking a piece takes it off the board, but only with a mouse: on a phone a long press
  // also asks for the browser's menu, and that must not remove a piece.
  let lastPointer = 'mouse';
  window.addEventListener('pointerdown', (e) => (lastPointer = e.pointerType), true);

  // The right button turns a piece in hand, so it must not also open the browser's menu.
  window.addEventListener(
    'contextmenu',
    (e) => {
      if (drag || Date.now() - dragEndedAt < 400) e.preventDefault();
    },
    true,
  );

  // The click that a browser sends after a drag would otherwise count as a tap where the piece was dropped.
  window.addEventListener(
    'click',
    (e) => {
      if (Date.now() - dragEndedAt < 60) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true,
  );

  // ---- a tooltip for pieces ------------------------------------------------
  //
  // With a mouse, resting the pointer on a piece shows what it does: on the
  // board, among the spare pieces, and in the small pictures of pieces owned.
  // A finger has no hover; there, tapping a piece shows the same facts.

  /** The spark's steps for the board on screen, kept so the tooltip can say when a piece fires. */
  let shownSteps: ChainStep[] = [];
  let tip: HTMLElement | null = null;
  let tipFor: Element | null = null;
  let tipTimer = 0;
  let tipHiddenAt = 0;

  function hideTip(): void {
    window.clearTimeout(tipTimer);
    if (tip) tipHiddenAt = Date.now();
    tip?.remove();
    tip = null;
    tipFor = null;
  }

  function tipContent(el: Element): HTMLElement | null {
    const uid = el.getAttribute('data-uid');
    if (uid && el.closest('.foe-board')) return foeTip(uid);
    const b = state.board;
    const piece = uid && b ? b.pieces[uid] : undefined;
    const def = piece ? defs[piece.def] : defs[el.getAttribute('data-def') ?? ''];
    if (!def) return null;
    const facts = piece && b ? pieceFacts(b, shownSteps, piece.uid) : pieceNotes(def).map((n) => h('li', {}, n));
    // A fixed piece is fixed on every screen of a run, not only where the board can be worked on.
    const fixed = state.screen === 'fight' ? state.fight?.locked ?? [] : state.run?.locked ?? [];
    if (piece && fixed.includes(piece.uid)) facts.push(h('li', {}, 'Fixed: it stays where it is.'));
    const size = `${def.cells.length} cell${def.cells.length > 1 ? 's' : ''}${def.rare ? ' · rare' : ''}`;
    return h(
      'div',
      { class: 'tooltip', role: 'tooltip' },
      h('div', { class: 'detail-head' }, h('h3', {}, def.rare ? `★ ${def.name}` : def.name), h('span', { class: 'fine' }, piece ? `${nameOf(piece.owner)} · ${size}` : size)),
      connChips(def),
      h('ul', { class: 'effects' }, def.effects.map((e) => h('li', {}, effectText(e) + '.')), facts),
    );
  }

  /** The enemy's board on screen, with its spark's steps, kept for the tooltip and for playback. */
  let shownFoe: { board: Board; steps: ChainStep[]; percent: number } | null = null;

  /** What one of the enemy's pieces does, and when it fires on the enemy's board. */
  function foeFacts(uid: string): { name: string; body: HTMLElement } | null {
    const foe = shownFoe;
    const piece = foe?.board.pieces[uid];
    const def = piece ? defs[piece.def] : undefined;
    if (!foe || !def) return null;
    // An enemy's pieces are weaker than written, so this line has the real amounts. Its place in the order is not said: the owner wants that left to the players.
    const firings = foe.steps
      .filter((step) => step.uid === uid && step.results.length > 0)
      .map((step) => h('li', {}, `${step.charge > 0 ? `Here, at Charge ${step.charge}: ` : 'Here: '}${step.results.map((r) => resultText(r)).join(', ')}.`));
    return {
      name: def.rare ? `★ ${def.name}` : def.name,
      body: h('ul', { class: 'effects' }, def.effects.map((e) => h('li', {}, effectText(e) + '.')), firings),
    };
  }

  function foeTip(uid: string): HTMLElement | null {
    const facts = foeFacts(uid);
    if (!facts) return null;
    return h('div', { class: 'tooltip', role: 'tooltip' }, h('div', { class: 'detail-head' }, h('h3', {}, facts.name), h('span', { class: 'fine' }, `${enemy().name}'s piece`)), facts.body);
  }

  /** Beside the pointer, and turned back inside the window where it would run off the edge. */
  function placeTip(x: number, y: number): void {
    if (!tip) return;
    const w = tip.offsetWidth;
    const hgt = tip.offsetHeight;
    const left = x + 16 + w > window.innerWidth - 8 ? x - w - 12 : x + 16;
    const top = y + 18 + hgt > window.innerHeight - 8 ? y - hgt - 12 : y + 18;
    tip.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, top)}px)`;
  }

  const TIP_ON = '.pc[data-uid], .bench-piece[data-uid], [data-def]';

  root.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || drag || state.playing) return;
    const el = (e.target as Element).closest(TIP_ON);
    if (!el || el === tipFor) return;
    hideTip();
    tipFor = el;
    const show = () => {
      const made = tipFor === el && el.isConnected ? tipContent(el) : null;
      if (!made) return;
      tip = made;
      document.body.append(tip);
      placeTip(e.clientX, e.clientY);
    };
    // The first tooltip waits a moment, so sweeping across the board does not flash them. After that they follow at once.
    if (Date.now() - tipHiddenAt < 400) show();
    else tipTimer = window.setTimeout(show, 350);
  });
  root.addEventListener('pointermove', (e) => {
    if (tip && e.pointerType === 'mouse') placeTip(e.clientX, e.clientY);
  });
  root.addEventListener('pointerout', (e) => {
    if (tipFor && !tipFor.contains(e.relatedTarget as Node | null)) hideTip();
  });
  root.addEventListener('pointerdown', hideTip);
  window.addEventListener('scroll', hideTip, { passive: true });

  function select(uid: string | null): void {
    state.selected = uid;
    state.rot = uid ? locate(board(), uid)?.rot ?? 0 : 0;
    state.message = null;
    render();
  }

  function tapCell(x: number, y: number): void {
    if (state.playing) return;
    const b = board();
    if (x < 0 || y < 0 || x >= b.width || y >= b.height) return;
    const here = occupancy(b, defs)[y * b.width + x];
    const sel = state.selected;
    if (sel && (here === null || here === sel)) {
      const handle = handleOf(b, defs, sel);
      const same = handle && handle.x === x && handle.y === y && locate(b, sel)!.rot === state.rot;
      if (same) select(null);
      else change({ kind: 'place', uid: sel, x, y, rot: state.rot });
      return;
    }
    if (here) select(here);
    else {
      state.message = 'Drag a piece to where it should go. Or tap the piece, then tap the cell.';
      render();
    }
  }

  function beginFight(): void {
    dispatch({ kind: 'beginFight' });
  }

  function toSetup(): void {
    if (session) {
      session.leave();
      session = null;
      votes = {};
      queued.length = 0;
    }
    state.screen = 'setup';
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

  // ---- playback ----------------------------------------------------------

  /** What one effect came to, in a few words. Lines on a board are counted from 1, as the board numbers them. */
  function resultText(r: EffectResult, fired = false): string {
    // Once a piece has fired, say whether it was doubled. Before that, say when it would be.
    const doubling = (x: EffectResult) =>
      fired
        ? x.doubled
          ? ', doubled'
          : ''
        : `${x.finish ? ', doubled while the other side is at or below half health' : ''}${x.wounded ? ', doubled while its side is at or below half health' : ''}`;
    const lines = (word: string) => `${word}${(r.at ?? []).length > 1 ? 's' : ''} ${list((r.at ?? []).map((n) => n + 1))}`;
    switch (r.kind) {
      case 'damage':
        return `hits ${r.hits > 1 ? `${r.hits} times ` : ''}for ${r.value}${r.pierce ? ', ignoring block' : ''}${r.leech ? ', and heals by what gets through' : ''}${doubling(r)}`;
      case 'block':
        return `+${r.value} block${doubling(r)}`;
      case 'ward':
        return r.value === 1 ? 'wards off the next hit' : `wards off the next ${r.value} hits`;
      case 'expose':
        return `every hit on the other side does ${r.value}% more`;
      case 'burn':
        return `the other side takes ${r.value} each time one of its pieces fires`;
      case 'steal':
        return fired ? `takes ${r.value} block from the other side` : `takes up to ${r.value} block from the other side`;
      case 'echo':
        return 'the next piece on its side fires twice';
      case 'heal':
        return `heals ${r.value}`;
      case 'weaken':
        return `the other side's hits do ${r.value}% less`;
      case 'strip':
        return `takes ${r.value} block off the other side`;
      case 'stagger':
        return "staggers the other side's next piece";
      case 'clear':
        return 'undoes what the other side has done to its board';
      case 'backlash':
        return `costs its own side ${r.value}`;
      case 'bash':
        return fired ? `bashes with its block for ${r.value}` : `bashes with ${r.value}% of its block`;
      case 'charge':
        return `+${r.value} extra Charge`;
      case 'thorns':
        return `raises thorns of ${r.value}`;
      case 'jam':
        return `stops ${lines(r.line === 'rows' ? 'row' : 'column')} of the other board firing`;
      case 'cut':
        return `takes the Charge from ${lines(r.line === 'rows' ? 'row' : 'column')} of the other board`;
    }
  }

  function describe(ev: FightEvent, f: Fight): string {
    if (ev.type === 'piece') {
      const ours = ev.side === 'party';
      const name = `${ours ? '' : `${enemy().name}'s `}${defOf(ours ? f.board : f.foe, defs, ev.step.uid).name}`;
      if (!ev.step.fired) return `${name} is ${ev.step.skipped === 'stagger' ? 'staggered' : 'jammed'} and does not fire.`;
      const charge = ev.step.charge > 0 ? ` (Charge ${ev.step.charge})` : '';
      const thorns = ev.thornsTaken > 0 ? ` Thorns cost ${ours ? 'you' : 'it'} ${ev.thornsTaken}.` : '';
      const burn = ev.burnTaken > 0 ? ` Burn costs ${ours ? 'you' : 'it'} ${ev.burnTaken}.` : '';
      const wards = ev.warded === 1 ? ' A ward stops one hit.' : ev.warded > 1 ? ` Wards stop ${ev.warded} hits.` : '';
      return `${name}${charge}${ev.step.twice ? ', twice' : ''}: ${ev.step.results.map((r) => resultText(r, true)).join(', ')}.${wards}${thorns}${burn}`;
    }
    return ev.result === 'won' ? 'The enemy is defeated.' : 'The party is defeated.';
  }

  function setBar(id: string, value: number, max: number): void {
    const fill = root.querySelector<HTMLElement>(`#${id} .fill`);
    const text = root.querySelector<HTMLElement>(`#${id} .bar-text`);
    if (fill) fill.style.width = `${Math.max(0, Math.min(100, (value / max) * 100))}%`;
    if (text) text.textContent = `${value} / ${max}`;
  }

  function setChip(id: string, value: number): void {
    const chip = root.querySelector<HTMLElement>(`#${id}`);
    if (!chip) return;
    chip.querySelector('.n')!.textContent = String(value);
    chip.classList.toggle('zero', value === 0);
  }

  function float(targetId: string, text: string, kind: string): void {
    const target = root.querySelector<HTMLElement>(`#${targetId}`);
    if (!target) return;
    const el = h('span', { class: `float ${kind}` }, text);
    target.append(el);
    setTimeout(() => el.remove(), 900);
  }

  /** Draws a board again with new jams and cuts on it, during playback. Set when the board is drawn. */
  const redraw: { party: ((marks: Marks) => void) | null; foe: ((marks: Marks) => void) | null } = { party: null, foe: null };

  type PieceEvent = Extract<FightEvent, { type: 'piece' }>;

  /**
   * The pieces lit during playback. Several are lit at once now that both sparks run by distance, and a board
   * is drawn again when a jam or a cut lands on it, so each is remembered here and lit again where it had got to.
   */
  const lit = new Map<string, { side: SideName; uid: string; fired: boolean; from: number; lasts: number }>();
  const dimming = new Set<ReturnType<typeof setTimeout>>();

  function pieceOn(side: SideName, uid: string): SVGElement | null {
    return root.querySelector<SVGElement>(`${side === 'party' ? '.board-panel' : '.foe-board'} [data-uid="${uid}"]`);
  }

  function light(key: string): void {
    const entry = lit.get(key);
    if (!entry) return;
    const piece = pieceOn(entry.side, entry.uid);
    if (!piece) return;
    if (!entry.fired) {
      piece.classList.add('fizzled');
      return;
    }
    const gone = performance.now() - entry.from;
    if (gone >= entry.lasts) return;
    // The bar across a piece fills in the time the spark takes to cross it: what follows it fires as the bar ends.
    piece.style.setProperty('--beat', `${Math.round(entry.lasts)}ms`);
    piece.style.setProperty('--since', `${-Math.round(gone)}ms`);
    piece.classList.remove('firing');
    void piece.getBoundingClientRect();
    piece.classList.add('firing');
  }

  function unlight(): void {
    dimming.forEach((t) => clearTimeout(t));
    dimming.clear();
    lit.clear();
  }

  /** Show everything that fires at one moment of a round: the pieces the two sparks reach at the same time. */
  function show(moment: PieceEvent[], before: { enemy: number; party: number; partyMarks: string; foeMarks: string }, f: Fight): void {
    const ticker = root.querySelector<HTMLElement>('#ticker');
    ticker?.replaceChildren(...moment.map((ev) => h('div', { class: ev.side }, describe(ev, f))));
    const last = moment[moment.length - 1];
    // A jam or a cut shows on the board it lands on from the moment its piece fires.
    if (JSON.stringify(last.partyMarks) !== before.partyMarks) {
      redraw.party?.(last.partyMarks);
      for (const [key, entry] of lit) if (entry.side === 'party') light(key);
    }
    if (JSON.stringify(last.foeMarks) !== before.foeMarks) {
      redraw.foe?.(last.foeMarks);
      for (const [key, entry] of lit) if (entry.side === 'foe') light(key);
    }
    for (const ev of moment) {
      const key = `${ev.side} ${ev.step.uid}`;
      const entry = { side: ev.side, uid: ev.step.uid, fired: ev.step.fired, from: performance.now(), lasts: (ev.takes * PIECE_BEAT) / state.speed };
      lit.set(key, entry);
      light(key);
      if (!ev.step.fired) continue;
      const timer = setTimeout(() => {
        dimming.delete(timer);
        if (lit.get(key) !== entry) return;
        lit.delete(key);
        pieceOn(entry.side, entry.uid)?.classList.remove('firing');
      }, entry.lasts);
      dimming.add(timer);
    }
    setBar('enemy-health', last.enemyHealth, f.enemy.maxHealth);
    setChip('enemy-block', last.enemyBlock);
    setBar('party-health', last.partyHealth, f.party.maxHealth);
    setChip('party-block', last.partyBlock);
    // One number for each side for the moment, so that two hits at once do not print over each other.
    if (last.enemyHealth < before.enemy) float('enemy-health', `-${before.enemy - last.enemyHealth}`, 'hurt');
    if (last.enemyHealth > before.enemy) float('enemy-health', `+${last.enemyHealth - before.enemy}`, 'mend');
    if (last.partyHealth < before.party) float('party-health', `-${before.party - last.partyHealth}`, 'hurt');
    if (last.partyHealth > before.party) float('party-health', `+${last.partyHealth - before.party}`, 'mend');
    before.enemy = last.enemyHealth;
    before.party = last.partyHealth;
    before.partyMarks = JSON.stringify(last.partyMarks);
    before.foeMarks = JSON.stringify(last.foeMarks);
  }

  function play(): void {
    if (state.playing || !state.fight || state.fight.result !== 'ongoing') return;
    dispatch({ kind: 'round' });
  }

  /** How long the spark takes to cross one cell of a piece in a round played back at normal speed, in milliseconds. */
  const PIECE_BEAT = 480;

  /**
   * Show a round that has been played, then move on to the run as it now stands. Both sparks run at once and
   * the playback keeps their time: pieces reached at the same moment fire together, and the wait before the
   * next ones is the time a spark takes to reach them.
   */
  async function playBack(from: Run, to: Run, events: FightEvent[]): Promise<void> {
    const fight = from.fight!;
    state.playing = true;
    state.skip = false;
    state.selected = null;
    state.foeSelected = null;
    state.message = null;
    render();
    root.querySelector('.enemy')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

    const before = { enemy: fight.enemy.health, party: fight.party.health, partyMarks: JSON.stringify(NO_MARKS), foeMarks: JSON.stringify(NO_MARKS) };
    let i = 0;
    let ends = 0;
    while (i < events.length && !state.skip) {
      const first = events[i];
      if (first.type !== 'piece') {
        root.querySelector<HTMLElement>('#ticker')?.replaceChildren(describe(first, fight));
        i += 1;
        await sleep(1100 / state.speed);
        continue;
      }
      const moment: PieceEvent[] = [];
      for (let ev = events[i]; ev && ev.type === 'piece' && ev.time === first.time; ev = events[i]) {
        moment.push(ev);
        i += 1;
      }
      show(moment, before, fight);
      ends = Math.max(ends, ...moment.map((ev) => ev.time + ev.takes));
      // Wait for the next pieces to be reached; after the last ones, for the sparks to finish crossing them.
      const next = events[i];
      const beats = next?.type === 'piece' ? next.time - first.time : next ? 1 : ends - first.time;
      await sleep((beats * PIECE_BEAT) / state.speed);
    }
    unlight();

    state.lastRound = events.map((ev) => describe(ev, fight));
    state.playing = false;
    setRun(to);
    const next = queued.shift();
    if (next) receive(next.run, next.events);
  }

  // ---- views -------------------------------------------------------------

  const icon = (name: keyof typeof ICONS, cls = '') => h('span', { class: `icon ${cls}`, html: ICONS[name] });

  function barView(id: string, value: number, max: number, cls: string): HTMLElement {
    return h(
      'div',
      { class: `bar ${cls}`, id },
      h('div', { class: 'fill', style: `width:${Math.max(0, (value / max) * 100)}%` }),
      h('span', { class: 'bar-text' }, `${value} / ${max}`),
    );
  }

  const chip = (id: string, value: number, label: string) =>
    h('span', { class: `chip block-chip${value === 0 ? ' zero' : ''}`, id, title: label }, icon('block'), h('span', { class: 'n' }, String(value)));

  /** The enemy: its health, and its board, which the players read to see what is coming. */
  function enemyView(f: Fight, steps: ChainStep[]): HTMLElement {
    const e = enemy();
    const foe = f.foe;
    const inFight = state.screen === 'fight';
    // The pieces that are new or have moved are ringed on the board. The owner had the sentence naming them removed.
    const note = inFight ? 'It adds or moves a piece before every round.' : 'This is its board for the first round. It adds or moves a piece before every round after that.';
    const draw = (marks: Marks) =>
      boardSvg(foe, defs, { marks, steps, links: linksOf(foe, defs), selected: state.foeSelected, legal: [], foe: true, fresh: f.foeChanged });
    const wrap = h('div', {
      class: 'board-wrap foe-board',
      style: `--ratio:${((foe.width * CELL + MARGIN.left + MARGIN.right) / (foe.height * CELL + MARGIN.top + MARGIN.bottom)).toFixed(3)}`,
      html: draw(NO_MARKS),
      // A finger has no hover: tapping one of its pieces shows what the piece does.
      onclick: (ev: Event) => {
        if (state.playing) return;
        const uid = (ev.target as Element).closest('.pc')?.getAttribute('data-uid') ?? null;
        state.foeSelected = uid === state.foeSelected ? null : uid;
        render();
      },
    });
    redraw.foe = (marks) => {
      wrap.innerHTML = draw(marks);
    };
    const picked = state.foeSelected ? foeFacts(state.foeSelected) : null;
    return h(
      'section',
      { class: 'enemy panel' },
      h('div', { class: 'who' }, h('h2', {}, e.name), chip('enemy-block', 0, 'Enemy block')),
      barView('enemy-health', f.enemy.health, f.enemy.maxHealth, 'enemy-bar'),
      h('div', { class: 'intent' }, h('div', { class: 'intent-name' }, inFight ? `Round ${f.round}: its board` : 'Its board'), h('p', { class: 'fine' }, note)),
      wrap,
      picked ? h('div', { class: 'foe-detail' }, h('h3', {}, picked.name), picked.body) : null,
    );
  }

  /** "a", "a and b", "a, b and c" */
  const list2 = (words: string[]): string => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

  /** The party's health and block. Nothing here says what the round will do: the owner wants players to work that out. */
  function partyView(f: Fight): HTMLElement {
    return h(
      'section',
      { class: 'forecast panel' },
      h('div', { class: 'who' }, h('h2', {}, 'Party'), chip('party-block', 0, 'Party block')),
      barView('party-health', f.party.health, f.party.maxHealth, 'party-bar'),
    );
  }

  function canAct(owner: number): boolean {
    return mine(owner) && (state.screen !== 'fight' || state.fight!.movesLeft[owner] > 0);
  }

  function boardView(b: Board, steps: ChainStep[]): HTMLElement {
    const sel = state.selected;
    const locked = lockedNow();
    const draw = (marks: Marks) =>
      boardSvg(b, defs, { marks, steps, links: linksOf(b, defs), selected: sel, legal: [], locked });
    const wrap = h('div', {
      class: 'board-wrap',
      // The board's shape, so that a wide screen can size it to fit the height of the window.
      style: `--ratio:${((b.width * CELL + MARGIN.left + MARGIN.right) / (b.height * CELL + MARGIN.top + MARGIN.bottom)).toFixed(3)}`,
      html: draw(NO_MARKS),
      onpointerdown: (e: Event) => {
        const uid = (e.target as Element).closest('.pc')?.getAttribute('data-uid');
        if (uid) watchForDrag(e as PointerEvent, uid);
      },
      oncontextmenu: (e: Event) => {
        const uid = (e.target as Element).closest('.pc')?.getAttribute('data-uid');
        if (!uid) return;
        e.preventDefault();
        // While a piece is in hand the right button turns it instead.
        if (drag || Date.now() - dragEndedAt < 400 || lastPointer !== 'mouse' || state.playing) return;
        change({ kind: 'bench', uid });
      },
      onclick: (e: Event) => {
        const svg = wrap.querySelector('svg')!;
        const box = svg.getBoundingClientRect();
        const total = b.width * CELL + MARGIN.left + MARGIN.right;
        const scale = total / box.width;
        const me = e as MouseEvent;
        const x = Math.floor(((me.clientX - box.left) * scale - MARGIN.left) / CELL);
        const y = Math.floor(((me.clientY - box.top) * scale - MARGIN.top) / CELL);
        tapCell(x, y);
      },
    });
    redraw.party = (marks) => {
      wrap.innerHTML = draw(marks);
    };
    const onBoardCount = b.placed.length;
    const reached = new Set(steps.map((s) => s.uid)).size;
    const loops = steps.length - reached;
    const status =
      onBoardCount === 0
        ? 'The board is empty. Drag a piece to the gold arrow, with its socket facing the arrow.'
        : reached === onBoardCount
          ? onBoardCount === 1
            ? 'The spark reaches the one piece on the board.'
            : `The spark reaches all ${onBoardCount} pieces on the board.${loops > 0 ? ` ${loops === 1 ? 'One piece takes the spark twice, so it fires twice.' : `${loops} pieces take the spark twice, so they fire twice.`}` : ''}`
          : `The spark reaches ${reached} of ${onBoardCount} pieces. Faded pieces are not connected, so they will not fire.${loops > 0 ? ` ${loops === 1 ? 'One piece takes the spark twice, so it fires twice.' : `${loops} pieces take the spark twice, so they fire twice.`}` : ''}`;
    return h(
      'section',
      { class: 'board-panel panel' },
      // In a fight the board speaks for itself: the owner had its heading and the line about what the spark reaches removed there.
      state.screen === 'fight' ? null : h('div', { class: 'chain-head' }, h('h2', {}, b.benches.length > 1 ? 'The party\'s board' : 'Your board'), h('span', { class: 'fine' }, `Run ${state.run!.seed}`)),
      state.screen === 'fight' ? null : h('p', { class: `fine status${reached < onBoardCount ? ' warn' : ''}` }, status),
      locked.length > 0 ? h('p', { class: 'fine status' }, 'A piece with a pin cannot be moved. You can still put spare pieces down.') : null,
      wrap,
    );
  }

  function benchesView(b: Board): HTMLElement {
    const inFight = state.screen === 'fight' && state.fight!.result === 'ongoing';
    return h(
      'section',
      { class: 'benches' },
      b.benches.map((bench, owner) => {
        const left = inFight ? state.fight!.movesLeft[owner] : null;
        const sel = state.selected;
        const droppable = sel !== null && b.pieces[sel].owner === owner && locate(b, sel) !== null && canAct(owner);
        return h(
          'div',
          { class: `bench-block p${owner + 1}`, style: `--pc:${OWNER_COLOR[owner]}`, 'data-owner': owner },
          h(
            'div',
            { class: 'bench-head' },
            h('span', {}, session && mine(owner) ? 'Your spare pieces' : `${nameOf(owner)}'s spare pieces`),
            left !== null ? h('span', { class: `moves${left === 0 ? ' none' : ''}` }, `${left} adjustment${left === 1 ? '' : 's'} left`) : null,
          ),
          h(
            'div',
            {
              class: `bench${droppable ? ' droppable' : ''}`,
              onclick: () => {
                if (droppable) change({ kind: 'bench', uid: sel! });
              },
            },
            bench.length === 0 ? h('span', { class: 'bench-empty' }, droppable ? 'Drop the piece here, or tap, to take it off the board' : 'None') : null,
            bench.map((uid) => {
              const def = defOf(b, defs, uid);
              return h(
                'button',
                {
                  type: 'button',
                  class: `bench-piece${sel === uid ? ' selected' : ''}`,
                  'data-uid': uid,
                  'aria-label': def.name,
                  onpointerdown: (e: Event) => watchForDrag(e as PointerEvent, uid),
                  onclick: (e: Event) => {
                    e.stopPropagation();
                    select(sel === uid ? null : uid);
                  },
                },
                h('span', { html: pieceSvg(def, sel === uid ? state.rot : 0, 24) }),
                h('span', { class: `bench-name${def.rare ? ' rare' : ''}` }, def.rare ? `★ ${def.name}` : def.name),
              );
            }),
          ),
        );
      }),
    );
  }

  /** What is worth knowing about one piece where it is now: its connectors' quirks, and when and how it fires. */
  function pieceFacts(b: Board, steps: ChainStep[], uid: string): HTMLElement[] {
    const def = defOf(b, defs, uid);
    const placed = locate(b, uid);
    const firings = steps.map((s, i) => ({ s, i })).filter((x) => x.s.uid === uid);
    const step = firings[0]?.s;
    const notes: HTMLElement[] = [];
    const sockets = def.ports.filter((port) => port.kind === 'socket').length;
    if (sockets > 1) notes.push(h('li', {}, 'Two sockets: it fires once for each socket the spark enters. Feed the second one from another branch, or lead the spark back round to it in a loop.'));
    if (def.anchor) notes.push(h('li', {}, 'Anchored: it cannot be jammed or staggered.'));
    if (step) {
      // The numbers are not drawn on the piece, so this is where they are: what it comes to where it stands now.
      // Its place in the order is not said, and with no Charge a plain piece does just what is written above.
      const moves = def.effects.some((e) => (e.kind === 'damage' || e.kind === 'block') && ((e.grow ?? 0) > 0 || (e.near ?? 0) > 0));
      for (const { s } of firings) {
        if (!s.fired || s.results.length === 0 || (s.charge === 0 && !moves)) continue;
        const lead = s.charge > 0 ? `At Charge ${s.charge}, up ${chargeBonus(s.charge, rules())}%: ` : 'Here: ';
        notes.push(h('li', {}, `${lead}${s.results.map((r) => resultText(r)).join(', ')}.`));
      }
      if (firings.length > 1) notes.push(h('li', { class: 'good' }, 'The spark reaches both of its sockets, so it fires twice.'));
    } else if (placed) notes.push(h('li', { class: 'bad' }, 'Not connected to the spark: it will not fire.'));
    return notes;
  }

  function detailView(b: Board, steps: ChainStep[]): HTMLElement | null {
    const uid = state.selected;
    if (!uid) return null;
    const def = defOf(b, defs, uid);
    const owner = b.pieces[uid].owner;
    const placed = locate(b, uid);
    const inFight = state.screen === 'fight';
    const pinned = lockedNow().includes(uid);
    const able = canAct(owner) && !pinned;

    const notes = pieceFacts(b, steps, uid);

    const hint = pinned
      ? !inFight
        ? 'Fixed: it has been through a fight on the board, so it stays where it is. A shop can free it.'
        : 'Fixed: it was on the board when the round began, so it stays where it is.'
      : !able
      ? !mine(owner)
        ? `This is ${nameOf(owner)}'s piece.`
        : `${session ? 'You have' : `Player ${owner + 1} has`} no adjustments left this round.`
      : `Drag it to where it should go, or tap a cell. The white dot on the piece lands on that cell.${inFight ? ' Moving or turning it costs 1 adjustment.' : ''}`;

    return h(
      'section',
      { class: 'detail panel' },
      h(
        'div',
        { class: 'detail-top' },
        h('span', { class: 'detail-shape', html: pieceSvg(def, state.rot, 26, true) }),
        h(
          'div',
          { class: 'detail-text' },
          h('div', { class: 'detail-head' }, h('h3', {}, def.name), h('span', { class: 'fine' }, `${nameOf(owner)} · ${def.cells.length} cell${def.cells.length > 1 ? 's' : ''}${def.rare ? ' · rare' : ''}`)),
          h(
            'p',
            { class: 'conns' },
            def.ports.map((port) =>
              h(
                'span',
                { class: `conn ${port.type}${port.kind === 'socket' ? ' in' : ''}` },
                h('span', { class: 'icon', html: CONNECTOR_SHAPE[port.type] }),
                `${CONNECTOR_NAME[port.type]} ${port.kind}`,
              ),
            ),
          ),
          h('ul', { class: 'effects' }, def.effects.map((e) => h('li', {}, effectText(e) + '.')), notes),
        ),
      ),
      h('p', { class: 'fine hint' }, hint),
      h(
        'div',
        { class: 'detail-actions' },
        h(
          'button',
          {
            type: 'button',
            disabled: !able,
            onclick: () => {
              state.rot = ((state.rot + 1) % 4) as Rot;
              state.message = null;
              render();
            },
          },
          'Turn ⟳',
        ),
        placed ? h('button', { type: 'button', disabled: !able, onclick: () => change({ kind: 'bench', uid }) }, 'Take off') : null,
        h('button', { type: 'button', onclick: () => select(null) }, 'Close'),
      ),
    );
  }

  function resultView(f: Fight): HTMLElement {
    const won = f.result === 'won';
    const boss = state.run!.encounter?.tier === 'boss';
    return h(
      'section',
      { class: `result panel ${won ? 'won' : 'lost'}` },
      h('h2', {}, won ? 'Victory' : 'Defeat'),
      h(
        'p',
        {},
        won
          ? `${enemy().name} fell in round ${f.round} with the party on ${f.party.health} of ${f.party.maxHealth} health.`
          : `The party fell in round ${f.round}. ${enemy().name} had ${f.enemy.health} of ${f.enemy.maxHealth} health left.`,
      ),
      h(
        'div',
        { class: 'row' },
        h('button', { type: 'button', class: 'primary', onclick: () => dispatch({ kind: 'finishFight' }) }, won ? (boss ? 'Finish the run' : 'Take the winnings') : 'See how the run went'),
      ),
    );
  }

  function playScreen(): HTMLElement[] {
    const b = board();
    const inFight = state.screen === 'fight';
    const run = state.run!;
    // Before the fight starts, show the fight as it would begin: the enemy's opening board and its health.
    const opening = inFight ? null : applyAction(run, content, { kind: 'beginFight' });
    const f = inFight ? state.fight! : opening && opening.ok ? opening.value.run.fight! : null;
    if (!f) return [h('section', { class: 'panel' }, h('p', {}, 'There is no fight here.'), h('button', { type: 'button', onclick: toSetup }, 'Home'))];
    const over = f.result !== 'ongoing';
    // Nothing is jammed or cut until a piece does it in the round, so the board is drawn clear.
    // Some pieces grow as a fight goes on, so the numbers on both boards are for this round.
    const steps = resolveChain(b, defs, rules(), NO_MARKS, 100, f.round);
    const foeSteps = resolveChain(f.foe, defs, rules(), NO_MARKS, f.foePercent, f.round);
    shownSteps = steps;
    shownFoe = { board: f.foe, steps: foeSteps, percent: f.foePercent };

    const actions = state.playing
      ? [h('button', { type: 'button', onclick: () => (state.skip = true) }, 'Skip')]
      : inFight
        ? over
          ? []
          : [
              h(
                'button',
                {
                  type: 'button',
                  title: 'Playback speed',
                  onclick: () => {
                    state.speed = state.speed === 1 ? 2 : 1;
                    saveSetup();
                    render();
                  },
                },
                `Speed ${state.speed}×`,
              ),
              h('button', { type: 'button', class: `primary${asked({ kind: 'round' }) ? ' asked' : ''}`, onclick: play }, 'Play round'),
            ]
        : [h('button', { type: 'button', class: `primary${asked({ kind: 'beginFight' }) ? ' asked' : ''}`, disabled: b.placed.length === 0, onclick: beginFight }, 'Start fight')];

    return [
      h(
        'header',
        { class: 'top' },
        // Not while a round is playing back: leaving then would cut the playback short.
        menuButton(toSetup, session !== null, state.playing),
        h('h1', {}, inFight ? 'Fight' : 'Arrange the board'),
        h('span', { class: 'fine' }, KIND_NAME[run.encounter?.tier === 'boss' ? 'boss' : run.encounter?.tier === 'elite' ? 'elite' : 'fight']),
      ),
      seatStrip(),
      statusStrip(run, false),
      inFight && over ? resultView(f) : null,
      enemyView(f, foeSteps),
      over ? null : partyView(f),
      h('div', { class: 'ticker', id: 'ticker', 'aria-live': 'polite' }, state.playing ? 'The sparks run…' : ''),
      boardView(b, steps),
      benchesView(b),
      state.lastRound.length > 0 && !state.playing
        ? h('details', { class: 'last-round panel' }, h('summary', {}, 'What happened last round'), h('ol', {}, state.lastRound.map((l) => h('li', {}, l))))
        : null,
      h(
        'div',
        { class: 'dock' },
        state.message ? h('div', { class: 'message', role: 'status' }, state.message) : null,
        state.playing ? null : waitingLine(),
        state.playing ? null : detailView(b, steps),
        actions.length > 0 ? h('div', { class: 'actions' }, actions) : null,
      ),
    ].filter((x): x is HTMLElement => x !== null);
  }

  const MODES: { value: Mode; name: string; about: string }[] = [
    { value: 'free', name: 'Pieces can move', about: 'Rearrange the board before every fight, and spend adjustments in a fight to move, turn or take off pieces.' },
    { value: 'fixed', name: 'Pieces stay put', about: 'Once a fight begins with a piece on the board, it stays where it is. You can only add spare pieces. Enemies are weaker to make up for it.' },
  ];

  function modePick(current: Mode, set: ((mode: Mode) => void) | null): HTMLElement {
    return h(
      'div',
      { class: 'enemy-pick' },
      MODES.map((m) =>
        h(
          'button',
          { type: 'button', class: m.value === current ? 'on' : '', 'aria-pressed': String(m.value === current), disabled: set === null && m.value !== current, onclick: () => set?.(m.value) },
          h('strong', {}, m.name),
          h('span', {}, m.about),
        ),
      ),
    );
  }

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
      away.length > 0 ? h('span', { class: 'away' }, `Not connected: ${list2(away)}.`) : null,
    );
  }

  const message = (): HTMLElement | null => (state.message ? h('div', { class: 'message', role: 'status' }, state.message) : null);

  /** Choosing the mode is the same in both lobbies. `set` is null for a player who is not the host. */
  function runSettings(current: Mode, set: ((mode: Mode) => void) | null): HTMLElement {
    return h('section', { class: 'panel settings' }, h('h2', {}, 'Run settings'), modePick(current, set), set ? null : h('p', { class: 'fine' }, 'The host chooses.'));
  }

  /** A small picture of a piece in the class picker. Resting the pointer on it, or tapping it, shows what it does. */
  function kitPiece(id: string, owner: number): HTMLElement {
    const on = state.kitShown === id;
    return h(
      'button',
      {
        type: 'button',
        class: `bench-piece kit-piece${on ? ' selected' : ''}`,
        'data-def': id,
        'aria-pressed': String(on),
        style: `--pc:${OWNER_COLOR[owner]}`,
        onclick: () => {
          state.kitShown = on ? null : id;
          render();
        },
      },
      h('span', { html: pieceSvg(writtenDefs[id], 0, 18) }),
      h('span', { class: 'bench-name' }, writtenDefs[id].name),
    );
  }

  /** What the piece tapped in the class picker does. */
  function kitDetail(ids: string[]): HTMLElement | null {
    const def = state.kitShown && ids.includes(state.kitShown) ? writtenDefs[state.kitShown] : null;
    if (!def) return null;
    return h(
      'div',
      { class: 'kit-detail' },
      h('div', { class: 'detail-head' }, h('h3', {}, def.name), h('span', { class: 'fine' }, `${def.cells.length} cell${def.cells.length > 1 ? 's' : ''}`)),
      connChips(def),
      h('ul', { class: 'effects' }, def.effects.map((e) => h('li', {}, effectText(e) + '.')), pieceNotes(def).map((n) => h('li', {}, n))),
    );
  }

  /** Choose a class: its name, what it is like, the pieces it starts with and the pieces only it is offered. */
  function classPick(current: string, set: (classId: string) => void): HTMLElement {
    const chosen = content.classes.find((c) => c.id === current) ?? content.classes[0];
    const own = me();
    return h(
      'section',
      { class: 'panel settings classes' },
      h('h2', {}, 'Class'),
      h(
        'div',
        { class: 'enemy-pick class-pick' },
        content.classes.map((c) =>
          h('button', { type: 'button', class: c.id === chosen.id ? 'on' : '', 'aria-pressed': String(c.id === chosen.id), 'data-class': c.id, onclick: () => set(c.id) }, h('strong', {}, c.name), h('span', {}, c.blurb)),
        ),
      ),
      h('h3', {}, `A ${chosen.name} starts with`),
      h('div', { class: 'kit' }, chosen.starters.map((id) => kitPiece(id, own))),
      kitDetail(chosen.starters),
      h(
        'details',
        {
          class: 'own-pieces',
          open: state.poolOpen ? '' : null,
          ontoggle: (e: Event) => {
            state.poolOpen = (e.currentTarget as HTMLDetailsElement).open;
          },
        },
        h('summary', {}, `${chosen.pool.length} pieces only a ${chosen.name} is offered`),
        h('p', { class: 'fine' }, 'After a fight you are offered one of these, one of the enemy\'s own pieces and one piece everyone is offered.'),
        h('div', { class: 'kit' }, chosen.pool.map((id) => kitPiece(id, own))),
        kitDetail(chosen.pool.filter((id) => !chosen.starters.includes(id))),
      ),
    );
  }

  /** The seat this device plays, for colouring its pieces before a run has started. */
  const me = (): number => (session ? Math.max(0, session.seat()) : 0);

  const pickClass = (classId: string): void => {
    state.classId = classId;
    state.kitShown = null;
    saveSetup();
    session?.setClass(classId);
    render();
  };

  const pickMode = (mode: Mode): void => {
    state.mode = mode;
    saveSetup();
    session?.setMode(mode);
    render();
  };

  /** The main menu: four options and nothing else. */
  function setupScreen(): HTMLElement[] {
    return [
      h('header', { class: 'top title' }, h('h1', {}, 'Chain game'), h('span', { class: 'fine' }, 'Prototype')),
      message(),
      h(
        'nav',
        { class: 'menu', 'aria-label': 'Main menu' },
        h('button', { type: 'button', class: 'primary', onclick: openSolo }, 'Single player'),
        h('button', { type: 'button', onclick: openMultiplayer }, 'Multiplayer'),
        h(
          'button',
          {
            type: 'button',
            onclick: () => {
              state.screen = 'settings';
              state.message = null;
              render();
            },
          },
          'Settings',
        ),
        h('button', { type: 'button', onclick: exitGame }, 'Exit'),
      ),
    ].filter((x): x is HTMLElement => x !== null);
  }

  /** The single player lobby: choose the run's settings, then start. */
  function soloScreen(): HTMLElement[] {
    return [
      h('header', { class: 'top' }, h('h1', {}, 'Single player'), h('span', { class: 'fine' }, 'Lobby')),
      saved
        ? h(
            'section',
            { class: 'panel resume' },
            h('div', { class: 'chain-head' }, h('h2', {}, 'A run is waiting'), h('span', { class: 'fine' }, `Run ${saved.seed}`)),
            h(
              'p',
              { class: 'fine' },
              `${saved.players > 1 ? `${saved.players} players, ` : ''}${saved.mode === 'fixed' ? 'Pieces stay put' : 'Pieces can move'}. ${floorOf(saved) === 0 ? 'Not yet set out' : `Floor ${floorOf(saved)} of ${saved.map.floors.length}`}, ${saved.health} of ${saved.maxHealth} health, ${saved.coins} coins.`,
            ),
            h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: resumeRun }, 'Carry on')),
          )
        : null,
      classPick(state.classId, pickClass),
      runSettings(state.mode, pickMode),
      state.players > 1 ? h('p', { class: 'fine' }, `Testing: ${state.players} seats are played on this screen.`) : null,
      saved ? h('p', { class: 'fine' }, 'Starting a new run replaces the one that is waiting.') : null,
      h(
        'div',
        { class: 'dock' },
        message(),
        h(
          'div',
          { class: 'actions' },
          h('button', { type: 'button', onclick: toSetup }, 'Back'),
          h('button', { type: 'button', class: 'primary', onclick: startRun }, saved ? 'Start a new run' : 'Start the run'),
        ),
      ),
    ].filter((x): x is HTMLElement => x !== null);
  }

  /** The multiplayer lobby: four slots, the invite code, the run's settings, and a way into someone else's lobby. */
  function lobbyScreen(): HTMLElement[] {
    const lobby = session?.lobby() ?? null;
    const host = !session || session.role === 'host';
    const slots = content.run.maxPlayers;
    const hosted = savedHost();
    const waiting = !lobby && hosted?.run ? hosted : null;
    const code = tidyCode(state.code);

    const invite = lobby
      ? h(
          'section',
          { class: 'panel invite' },
          h('h2', {}, 'Invite code'),
          h('div', { class: 'code', 'aria-label': `Invite code ${lobby.code.split('').join(' ')}` }, lobby.code),
          h(
            'p',
            { class: 'fine' },
            host
              ? 'Give this code to the other players. They choose Multiplayer on their own device and type it in under "Join a game". Keep this page open: the game runs on your device.'
              : 'You are in. The host starts the run when everyone has joined.',
          ),
        )
      : state.connecting
        ? h('section', { class: 'panel invite' }, h('h2', {}, 'Invite code'), h('p', { class: 'fine', role: 'status' }, 'Connecting…'))
        : waiting
          ? h(
              'section',
              { class: 'panel resume' },
              h('h2', {}, `Game ${waiting.lobby.code} is waiting`),
              h('p', { class: 'fine' }, `You were hosting it: ${waiting.lobby.seats.length} player${waiting.lobby.seats.length > 1 ? 's' : ''}, ${floorOf(waiting.run!) === 0 ? 'not yet set out' : `floor ${floorOf(waiting.run!)}`}. The others join again with the same code. Opening a new lobby replaces it.`),
              h(
                'div',
                { class: 'row' },
                h('button', { type: 'button', class: 'primary', onclick: () => void resumeGame() }, 'Carry it on'),
                h(
                  'button',
                  {
                    type: 'button',
                    onclick: () => {
                      forgetHost();
                      void createGame();
                    },
                  },
                  'New lobby',
                ),
              ),
            )
          : h(
              'section',
              { class: 'panel invite' },
              h('h2', {}, 'Invite code'),
              h('p', { class: 'fine' }, 'This lobby has no code, so nobody can join it yet.'),
              h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => void createGame() }, 'Try again')),
            );

    const seats = lobby?.seats ?? [{ id: '', name: state.name.trim() || 'Player 1', classId: state.classId, here: true }];
    const mine = me();
    const className = (id: string) => content.classes.find((c) => c.id === id)?.name ?? '';
    return [
      h('header', { class: 'top' }, h('h1', {}, 'Multiplayer'), h('span', { class: 'fine' }, !lobby ? 'Lobby' : host ? 'You are the host' : 'Waiting for the host')),
      invite,
      h(
        'section',
        { class: 'panel' },
        h('h2', {}, `Players (${seats.length} of ${slots})`),
        h(
          'ul',
          { class: 'seats' },
          Array.from({ length: slots }, (_, i) => {
            const s = seats[i];
            if (!s) return h('li', { class: 'open' }, h('span', { class: 'swatch' }), h('span', {}, 'Open'));
            const tags = [className(s.classId), i === 0 ? 'host' : '', i === mine ? 'you' : '', s.here ? '' : 'not connected'].filter(Boolean).join(', ');
            return h('li', {}, h('span', { class: 'swatch', style: `background:${OWNER_COLOR[i]}` }), h('strong', {}, s.name), h('span', { class: 'fine' }, tags));
          }),
        ),
        h(
          'label',
          { class: 'field' },
          h('span', {}, 'Your name'),
          h('input', {
            type: 'text',
            class: 'name-input',
            maxlength: 16,
            autocomplete: 'nickname',
            placeholder: `Player ${mine + 1}`,
            value: state.name,
            oninput: (e: Event) => (state.name = (e.target as HTMLInputElement).value),
            // Told to the others when the field is left, not on every letter.
            onchange: () => {
              saveName(state.name.trim());
              session?.rename(state.name);
            },
          }),
        ),
      ),
      classPick(lobby?.seats[mine]?.classId ?? state.classId, pickClass),
      runSettings(lobby?.mode ?? state.mode, host ? pickMode : null),
      host
        ? h(
            'section',
            { class: 'panel together' },
            h('h2', {}, 'Join a game'),
            h('p', { class: 'fine' }, 'To join someone else\'s lobby instead, type their invite code. That closes this one.'),
            h(
              'div',
              { class: 'join' },
              h(
                'label',
                { class: 'field' },
                h('span', {}, 'Invite code'),
                h('input', {
                  type: 'text',
                  class: 'code-input',
                  maxlength: CODE_LENGTH,
                  autocomplete: 'off',
                  autocapitalize: 'characters',
                  spellcheck: 'false',
                  placeholder: 'ABCD',
                  value: state.code,
                  oninput: (e: Event) => {
                    const input = e.target as HTMLInputElement;
                    state.code = input.value = tidyCode(input.value);
                    const join = root.querySelector<HTMLButtonElement>('#join');
                    if (join) join.disabled = state.code.length < CODE_LENGTH || state.connecting;
                  },
                  onkeydown: (e: Event) => {
                    if ((e as KeyboardEvent).key === 'Enter' && tidyCode(state.code).length === CODE_LENGTH) void joinGame();
                  },
                }),
              ),
              h('button', { type: 'button', id: 'join', disabled: code.length < CODE_LENGTH || state.connecting, onclick: () => void joinGame() }, 'Join'),
            ),
          )
        : null,
      h(
        'div',
        { class: 'dock' },
        message(),
        h(
          'div',
          { class: 'actions' },
          h('button', { type: 'button', onclick: toSetup }, host ? 'Back' : 'Leave'),
          host
            ? h('button', { type: 'button', class: 'primary', disabled: !lobby, onclick: () => session?.start() }, seats.length > 1 ? `Start the run with ${seats.length} players` : 'Start the run')
            : null,
        ),
      ),
    ].filter((x): x is HTMLElement => x !== null);
  }

  /** Settings, in the three sections the owner asked for. Only the first has anything in it yet. */
  function settingsScreen(): HTMLElement[] {
    const speed = (value: 1 | 2, name: string) =>
      h(
        'button',
        {
          type: 'button',
          class: state.speed === value ? 'on' : '',
          'aria-pressed': String(state.speed === value),
          onclick: () => {
            state.speed = value;
            saveSetup();
            render();
          },
        },
        name,
      );
    return [
      h('header', { class: 'top' }, h('h1', {}, 'Settings'), h('span', { class: 'fine' }, 'Prototype')),
      h('section', { class: 'panel settings' }, h('h2', {}, 'Gameplay'), h('p', { class: 'fine' }, 'How fast a round plays back.'), h('div', { class: 'row pick' }, speed(1, 'Normal'), speed(2, 'Fast'))),
      h('section', { class: 'panel settings' }, h('h2', {}, 'Audio'), h('p', { class: 'fine' }, 'The game has no sound yet. Volume settings will go here.')),
      h('section', { class: 'panel settings' }, h('h2', {}, 'Video'), h('p', { class: 'fine' }, 'Nothing to set yet. Display settings will go here.')),
      h('div', { class: 'dock' }, h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: toSetup }, 'Back'))),
    ];
  }

  function byeScreen(): HTMLElement[] {
    return [
      h('header', { class: 'top title' }, h('h1', {}, 'Thanks for playing'), h('span', { class: 'fine' }, 'Prototype')),
      h('section', { class: 'panel' }, h('p', {}, 'You can close this tab now. A single player run is kept for next time.')),
      h('nav', { class: 'menu' }, h('button', { type: 'button', onclick: toSetup }, 'Back to the menu')),
    ];
  }

  function render(): void {
    const scroll = window.scrollY;
    const run = state.screen === 'run' ? state.run : null;
    // On the map the party can arrange its board, so the map screen gets the real board, not a picture of it.
    const onMap = run?.phase === 'map';
    const mapSteps = run ? resolveChain(run.board, defs, rules()) : [];
    if (run) shownSteps = mapSteps;
    hideTip();
    // Typing in a field must survive a redraw: put the cursor back where it was.
    const active = document.activeElement instanceof HTMLInputElement && root.contains(document.activeElement) ? document.activeElement : null;
    const focus = active ? { selector: active.className ? `input.${active.className}` : 'input[type="text"]', at: active.selectionStart } : null;
    const screen =
      state.screen === 'setup'
        ? setupScreen()
        : state.screen === 'solo'
          ? soloScreen()
          : state.screen === 'lobby'
            ? lobbyScreen()
            : state.screen === 'settings'
              ? settingsScreen()
              : state.screen === 'bye'
                ? byeScreen()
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
                    home: toSetup,
                    newRun: startRun,
                    workbench: onMap
                      ? {
                          board: [boardView(run.board, mapSteps), benchesView(run.board)],
                          detail: detailView(run.board, mapSteps),
                        }
                      : undefined,
                  }),
                ],
                run.phase === 'won' || run.phase === 'lost' ? ['map-panel'] : onMap ? ['legend', 'board-panel', 'benches'] : ['legend', 'peek', 'owned', 'patch', 'sell'],
              )
            : columns(playScreen(), ['result', 'enemy', 'forecast', 'ticker'], true);
    root.replaceChildren(...screen);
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
  }

  render();
}
