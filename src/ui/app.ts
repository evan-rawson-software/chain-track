// The prototype's screens: home, arrange, fight, and the screens of a run. The
// screens hold no rules: they ask src/rules what is legal and what happens, and
// draw the answer.

import {
  adjust,
  arrange,
  beginFight as beginRunFight,
  benchPiece,
  chargeBonus,
  createRun,
  dealAll,
  defOf,
  encounterEnemy,
  fightAdjust,
  fightRound,
  finishFight,
  floorOf,
  handleOf,
  intentFor,
  linksOf,
  locate,
  makeBoard,
  occupancy,
  placePiece,
  playRound,
  resolveChain,
  runDefs,
  shapeOf,
  startFight,
} from '../rules';
import type { Adjustment, Board, ChainStep, Defs, EffectResult, EnemyDef, Fight, FightEvent, Mode, OpResult, ResolvedIntent, Rot, Rules, Run } from '../rules';
import { content, defs as writtenDefs, enemies, enemyList, pieceList, rules as baseRules } from '../rules/content';
import { columns, h, sleep } from './dom';
import { connChips, pieceNotes } from './parts';
import { boardSvg, CELL, MARGIN, OWNER_COLOR, pieceSvg } from './draw';
import { CONNECTOR_NAME, CONNECTOR_SHAPE, ICONS } from './icons';
import { KIND_NAME, NOTHING, runScreen, statusStrip } from './runscreens';
import { effectText, intentLines } from './text';

/** 'run' covers the screens of a run that are not a fight: map, reward, event, shop and the end. */
type Screen = 'setup' | 'arrange' | 'fight' | 'run';

interface State {
  screen: Screen;
  /** The run being played, or null in a practice fight. Its board and fight are mirrored below. */
  run: Run | null;
  /** Whether pieces on the board can be moved once a fight has begun with them there. */
  mode: Mode;
  /** The player a shop is selling to. */
  buyer: number;
  enemyId: string;
  players: number;
  adjustments: number;
  seed: number;
  board: Board | null;
  fight: Fight | null;
  selected: string | null;
  /** How the selected piece is turned, before it is put down. */
  rot: Rot;
  undo: (Board | Fight | Run)[];
  message: string | null;
  playing: boolean;
  skip: boolean;
  speed: 1 | 2;
  lastRound: string[];
}

const SETUP_KEY = 'chain-prototype-setup-v2';
const RUN_KEY = 'chain-run-v1';

function loadRun(): Run | null {
  try {
    const raw = localStorage.getItem(RUN_KEY);
    const saved = raw ? (JSON.parse(raw) as Run) : null;
    return saved && saved.version === 1 && saved.map && saved.board && saved.phase !== 'won' && saved.phase !== 'lost' ? saved : null;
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
    if (typeof saved.enemyId === 'string' && enemies[saved.enemyId]) out.enemyId = saved.enemyId;
    if (typeof saved.players === 'number' && saved.players >= 1 && saved.players <= 4) out.players = saved.players;
    if (typeof saved.adjustments === 'number' && saved.adjustments >= 1 && saved.adjustments <= 4) {
      out.adjustments = saved.adjustments;
    }
    if (saved.speed === 1 || saved.speed === 2) out.speed = saved.speed;
    if (saved.mode === 'free' || saved.mode === 'fixed') out.mode = saved.mode;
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
    buyer: 0,
    enemyId: enemyList[0].id,
    players: 2,
    adjustments: baseRules.adjustmentsPerRound,
    seed: newSeed(),
    board: null,
    fight: null,
    selected: null,
    rot: 0,
    undo: [],
    message: null,
    playing: false,
    skip: false,
    speed: 1,
    lastRound: [],
    ...loadSetup(),
  };

  /** The written pieces, plus any rare pieces generated for the current deal. */
  let defs: Defs = writtenDefs;

  const rules = (): Rules => (state.run ? baseRules : { ...baseRules, adjustmentsPerRound: state.adjustments });
  const enemy = (): EnemyDef => (state.run ? encounterEnemy(state.run, content) : null) ?? enemies[state.enemyId];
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
      const { enemyId, players, adjustments, speed, mode } = state;
      localStorage.setItem(SETUP_KEY, JSON.stringify({ enemyId, players, adjustments, speed, mode }));
    } catch {
      // Storage can be unavailable; the choices just won't be remembered.
    }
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
    storeRun(run);
    saved = null;
    const moved = before !== `${run.phase}:${run.path.length}`;
    if (moved) {
      state.undo = [];
      state.lastRound = [];
    }
    render();
    if (!moved) return;
    // The map is climbed from the bottom, so open it where the party's next choices are.
    const next = run.phase === 'map' ? root.querySelector('.node.open') : null;
    if (next) next.scrollIntoView({ block: 'center' });
    else window.scrollTo(0, 0);
  }

  /** Do something to the run. A refusal is shown as a message. */
  function act(fn: (run: Run) => OpResult<Run>): void {
    if (!state.run || state.playing) return;
    const result = fn(state.run);
    if (!result.ok) {
      state.message = result.reason;
      render();
      return;
    }
    state.message = null;
    setRun(result.value);
  }

  /** A run number in the address (?run=1234) is used for the first run, so a map can be shared. */
  let askedRun = Number(new URLSearchParams(window.location.search).get('run'));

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
    setRun(createRun(content, state.players, seed, state.mode));
  }

  function resumeRun(): void {
    if (!saved) return;
    state.run = null;
    state.message = null;
    setRun(saved);
  }

  // ---- actions -----------------------------------------------------------

  /** A deal number in the address (?deal=1234) is used for the first deal, so a deal can be shared. */
  /** One fight with a full deal against any enemy. Off the menu; ?practice or ?deal=N in the address brings it back, for testing. */
  const practiceShown = new URLSearchParams(window.location.search).has('practice') || new URLSearchParams(window.location.search).has('deal');
  let askedFor = Number(new URLSearchParams(window.location.search).get('deal'));

  function deal(seed = newSeed()): void {
    if (Number.isInteger(askedFor) && askedFor > 0) seed = askedFor;
    askedFor = 0;
    state.seed = seed;
    const dealt = dealAll(pieceList, baseRules, state.players, seed);
    defs = { ...writtenDefs, ...dealt.generated };
    state.board = makeBoard(baseRules, dealt.hands);
    state.fight = null;
    state.screen = 'arrange';
    state.selected = null;
    state.undo = [];
    state.lastRound = [];
    state.message = null;
    saveSetup();
    render();
  }

  /** Apply a change to the board: free while arranging, one adjustment in a fight. */
  function change(op: Adjustment): void {
    if (state.playing) return;
    if (state.run) {
      const run = state.run;
      const done = state.screen === 'fight' ? fightAdjust(run, content, op) : arrange(run, content, op);
      if (!done.ok) {
        state.message = done.reason;
        render();
        return;
      }
      state.undo.push(run);
      state.message = null;
      setRun(done.value);
      return;
    }
    let result: OpResult<Board | Fight>;
    if (state.screen === 'fight') result = adjust(state.fight!, defs, op);
    else if (op.kind === 'place') result = placePiece(state.board!, defs, op.uid, op.x, op.y, op.rot);
    else result = benchPiece(state.board!, defs, op.uid);
    if (!result.ok) {
      state.message = result.reason;
      render();
      return;
    }
    if (state.screen === 'fight') {
      state.undo.push(state.fight!);
      state.fight = result.value as Fight;
    } else {
      state.undo.push(state.board!);
      state.board = result.value as Board;
    }
    state.message = null;
    state.selected = null;
    render();
  }

  function undo(): void {
    const previous = state.undo.pop();
    if (!previous || state.playing) return;
    if (state.run) {
      state.message = null;
      setRun(previous as Run);
      return;
    }
    if (state.screen === 'fight') state.fight = previous as Fight;
    else state.board = previous as Board;
    state.message = null;
    state.selected = null;
    render();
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
    if (!piece || state.playing || lockedNow().includes(uid)) return false;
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
    const picture = pieceSvg(defOf(b, defs, d.uid), d.rot, b.pieces[d.uid].owner, d.cellPx);
    d.landing = h('div', { class: 'drag-landing', html: picture, hidden: true });
    d.ghost = h('div', { class: 'drag-ghost', html: picture });
    document.body.append(d.landing, d.ghost);
    d.frame = requestAnimationFrame(scrollWhileDragging);
  }

  /** The pictures of the piece, in hand and on the grid, at the way it is turned now. */
  function drawDragged(d: Drag): void {
    const b = board();
    const picture = pieceSvg(defOf(b, defs, d.uid), d.rot, b.pieces[d.uid].owner, d.cellPx);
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
    const b = state.board;
    const uid = el.getAttribute('data-uid');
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
      h('div', { class: 'detail-head' }, h('h3', {}, def.rare ? `★ ${def.name}` : def.name), h('span', { class: 'fine' }, piece ? `Player ${piece.owner + 1} · ${size}` : size)),
      connChips(def),
      h('ul', { class: 'effects' }, def.effects.map((e) => h('li', {}, effectText(e) + '.')), facts),
    );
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
    if (state.run) {
      act((run) => beginRunFight(run, content));
      return;
    }
    state.fight = startFight(state.board!, enemy(), rules(), { fixed: state.mode === 'fixed' });
    state.screen = 'fight';
    state.selected = null;
    state.undo = [];
    state.lastRound = [];
    state.message = null;
    window.scrollTo(0, 0);
    render();
  }

  function toSetup(): void {
    state.screen = 'setup';
    state.run = null;
    defs = writtenDefs;
    saved = loadRun();
    state.board = null;
    state.fight = null;
    state.selected = null;
    state.message = null;
    render();
  }

  // ---- playback ----------------------------------------------------------

  function resultText(r: EffectResult): string {
    switch (r.kind) {
      case 'damage':
        return r.hits > 1 ? `hits ${r.hits} times for ${r.value}` : `hits for ${r.value}`;
      case 'block':
        return `+${r.value} block`;
      case 'heal':
        return `heals ${r.value}`;
      case 'weaken':
        return `weakens the attack by ${r.value}`;
      case 'charge':
        return `+${r.value} extra Charge`;
    }
  }

  function describe(ev: FightEvent, b: Board): string {
    if (ev.type === 'piece') {
      const name = defOf(b, defs, ev.step.uid).name;
      if (!ev.step.fired) return `${name} is jammed and does not fire.`;
      const charge = ev.step.charge > 0 ? ` (Charge ${ev.step.charge})` : '';
      const thorns = ev.thornsTaken > 0 ? ` Thorns cost you ${ev.thornsTaken}.` : '';
      return `${name}${charge}: ${ev.step.results.map(resultText).join(', ')}.${thorns}`;
    }
    if (ev.type === 'enemy') {
      const e = enemy().name;
      const guard = ev.intent.guard > 0 ? ` It guards for ${ev.intent.guard}.` : '';
      if (ev.intent.attack === 0) return `${e} does not attack.${guard}`;
      if (ev.attack === 0) return `${e}'s attack is weakened to nothing.${guard}`;
      return `${e} attacks for ${ev.attack}: ${ev.blocked} blocked, you take ${ev.damage}.${guard}`;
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

  function show(ev: FightEvent, before: { enemy: number; party: number }, f: Fight): void {
    const ticker = root.querySelector<HTMLElement>('#ticker');
    if (ticker) ticker.textContent = describe(ev, f.board);
    root.querySelectorAll('.pc.firing').forEach((el) => el.classList.remove('firing'));
    if (ev.type === 'piece') {
      root.querySelector(`.board-svg [data-uid="${ev.step.uid}"]`)?.classList.add(ev.step.fired ? 'firing' : 'fizzled');
      setBar('enemy-health', ev.enemyHealth, f.enemy.maxHealth);
      setChip('enemy-block', ev.enemyBlock);
      setBar('party-health', ev.partyHealth, f.party.maxHealth);
      setChip('party-block', ev.partyBlock);
      if (ev.dealt > 0) float('enemy-health', `-${before.enemy - ev.enemyHealth}`, 'hurt');
      if (ev.partyHealth < before.party) float('party-health', `-${before.party - ev.partyHealth}`, 'hurt');
      if (ev.partyHealth > before.party) float('party-health', `+${ev.partyHealth - before.party}`, 'mend');
    } else if (ev.type === 'enemy') {
      root.querySelector('.enemy')?.classList.add('acting');
      setBar('party-health', ev.partyHealth, f.party.maxHealth);
      setChip('party-block', 0);
      setChip('enemy-block', ev.enemyBlock);
      if (ev.damage > 0) float('party-health', `-${ev.damage}`, 'hurt');
    }
  }

  async function play(): Promise<void> {
    if (state.playing || !state.fight || state.fight.result !== 'ongoing') return;
    const fight = state.fight;
    const after = state.run ? fightRound(state.run, content) : null;
    const { fight: next, events } = after ? { fight: after.run.fight!, events: after.events } : playRound(fight, defs, enemy(), rules());
    state.playing = true;
    state.skip = false;
    state.selected = null;
    state.message = null;
    render();
    root.querySelector('.board-panel')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

    const before = { enemy: fight.enemy.health, party: fight.party.health };
    for (const ev of events) {
      if (state.skip) break;
      show(ev, before, fight);
      if (ev.type === 'piece') {
        before.enemy = ev.enemyHealth;
        before.party = ev.partyHealth;
      }
      await sleep((ev.type === 'piece' ? 520 : 1100) / state.speed);
    }

    state.lastRound = events.map((ev) => describe(ev, fight.board));
    state.fight = next;
    state.playing = false;
    state.undo = [];
    if (after) setRun(after.run);
    else render();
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

  function enemyView(f: Fight, intent: ResolvedIntent, b: Board): HTMLElement {
    const e = enemy();
    const heading = state.screen === 'fight' ? `Round ${f.round}: ${intent.name}` : `Opening move: ${intent.name}`;
    const all = e.intents.map((_, i) => {
      const it = intentFor({ ...e, ramp: 0 }, i + 1, b);
      return h('li', {}, h('strong', {}, it.name), ' ', intentLines(it).map((l) => l.text).join(' '));
    });
    return h(
      'section',
      { class: 'enemy panel' },
      h('div', { class: 'who' }, h('h2', {}, e.name), chip('enemy-block', f.enemy.block, 'Enemy block')),
      barView('enemy-health', f.enemy.health, f.enemy.maxHealth, 'enemy-bar'),
      h(
        'div',
        { class: 'intent' },
        h('div', { class: 'intent-name' }, heading),
        h('ul', {}, intentLines(intent).map((l) => h('li', { class: `il il-${l.icon}` }, icon(l.icon), h('span', {}, l.text)))),
      ),
      h(
        'details',
        { class: 'moves-list' },
        h('summary', {}, 'All of its moves, in order'),
        h('ol', {}, all),
        h('p', { class: 'fine' }, `It repeats the list. Each time round, its attacks grow by ${e.ramp * b.benches.length}.`),
      ),
    );
  }

  function forecastView(f: Fight, after: Fight): HTMLElement {
    const dealt = f.enemy.health - after.enemy.health;
    const delta = after.party.health - f.party.health;
    const you = delta < 0 ? `You lose ${-delta}` : delta > 0 ? `You heal ${delta}` : 'You take nothing';
    let verdict: HTMLElement | null = null;
    if (after.result === 'won') verdict = h('strong', { class: 'good' }, 'This wins the fight.');
    if (after.result === 'lost') verdict = h('strong', { class: 'bad' }, 'This loses the fight.');
    return h(
      'section',
      { class: 'forecast panel' },
      h('div', { class: 'who' }, h('h2', {}, 'Party'), chip('party-block', 0, 'Party block')),
      barView('party-health', f.party.health, f.party.maxHealth, 'party-bar'),
      h(
        'p',
        { class: 'forecast-line' },
        h('span', { class: 'fine' }, 'If the spark runs now: '),
        `enemy loses ${dealt} (${f.enemy.health} → ${after.enemy.health}). ${you} (${f.party.health} → ${after.party.health}). `,
        verdict,
      ),
    );
  }

  function canAct(owner: number): boolean {
    return state.screen !== 'fight' || state.fight!.movesLeft[owner] > 0;
  }

  function boardView(b: Board, intent: ResolvedIntent, steps: ChainStep[]): HTMLElement {
    const sel = state.selected;
    const locked = lockedNow();
    const wrap = h('div', {
      class: 'board-wrap',
      // The board's shape, so that a wide screen can size it to fit the height of the window.
      style: `--ratio:${((b.width * CELL + MARGIN.left + MARGIN.right) / (b.height * CELL + MARGIN.top + MARGIN.bottom)).toFixed(3)}`,
      html: boardSvg(b, defs, { intent, steps, links: linksOf(b, defs), selected: sel, legal: [], chargeBonus: (c) => chargeBonus(c, rules()), locked }),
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
    const onBoardCount = b.placed.length;
    const reached = new Set(steps.map((s) => s.uid)).size;
    const loops = steps.length - reached;
    const status =
      onBoardCount === 0
        ? 'The board is empty. Drag a piece to the gold arrow, with its socket facing the arrow.'
        : reached === onBoardCount
          ? onBoardCount === 1
            ? 'The spark reaches the one piece on the board.'
            : `The spark reaches all ${onBoardCount} pieces on the board. The numbers show the order.${loops > 0 ? ` ${loops === 1 ? 'One piece takes the spark twice, so it fires twice.' : `${loops} pieces take the spark twice, so they fire twice.`}` : ''}`
          : `The spark reaches ${reached} of ${onBoardCount} pieces. Faded pieces are not connected, so they will not fire.${loops > 0 ? ` ${loops === 1 ? 'One piece takes the spark twice, so it fires twice.' : `${loops} pieces take the spark twice, so they fire twice.`}` : ''}`;
    return h(
      'section',
      { class: 'board-panel panel' },
      h('div', { class: 'chain-head' }, h('h2', {}, b.benches.length > 1 ? 'The party\'s board' : 'Your board'), h('span', { class: 'fine' }, state.run ? `Run ${state.run.seed}` : `Deal ${state.seed}`)),
      h('p', { class: `fine status${reached < onBoardCount ? ' warn' : ''}` }, status),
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
            h('span', {}, `Player ${owner + 1}'s spare pieces`),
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
                h('span', { html: pieceSvg(def, sel === uid ? state.rot : 0, owner, 24) }),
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
    const nth = (i: number) => `${i + 1}${i > 2 && i < 20 ? 'th' : ['st', 'nd', 'rd'][i % 10] ?? 'th'}`;
    const notes: HTMLElement[] = [];
    const tabs = def.ports.filter((port) => port.kind === 'tab').length;
    const sockets = def.ports.length - tabs;
    if (sockets > 1) notes.push(h('li', {}, 'Two sockets: it fires once for each socket the spark enters. Feed the second one from another branch, or lead the spark back round to it in a loop.'));
    if (tabs === 0) notes.push(h('li', {}, 'No tabs: this branch of the spark ends here.'));
    if (tabs > 1) notes.push(h('li', {}, 'Several tabs: the spark splits and carries on out of each one.'));
    if (def.anchor) notes.push(h('li', {}, 'Anchored: a jam does not stop it.'));
    if (step && !step.fired) notes.push(h('li', { class: 'bad' }, 'Jammed this round: it will not fire, and the spark leaves it with no Charge.'));
    else if (step) {
      for (const { s, i } of firings) {
        notes.push(h('li', {}, `Fires ${nth(i)} at Charge ${s.charge}${s.charge > 0 ? `, so its amounts are up ${chargeBonus(s.charge, rules())}%` : ''}.`));
      }
      if (firings.length > 1) notes.push(h('li', { class: 'good' }, 'The spark reaches both of its sockets, so it fires twice.'));
    } else if (placed) notes.push(h('li', { class: 'bad' }, 'Not connected to the spark: it will not fire.'));
    if (step?.broke === 'cut') notes.push(h('li', { class: 'bad' }, 'The link into it crosses a cut, so Charge was reset.'));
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
      ? state.run && !inFight
        ? 'Fixed: it has been through a fight on the board, so it stays where it is. A shop can free it.'
        : 'Fixed: it was on the board when the round began, so it stays where it is.'
      : !able
      ? `Player ${owner + 1} has no adjustments left this round.`
      : `Drag it to where it should go, or tap a cell. The white dot on the piece lands on that cell.${inFight ? ' Moving or turning it costs 1 adjustment.' : ''}`;

    return h(
      'section',
      { class: 'detail panel' },
      h(
        'div',
        { class: 'detail-top' },
        h('span', { class: 'detail-shape', html: pieceSvg(def, state.rot, owner, 26, true) }),
        h(
          'div',
          { class: 'detail-text' },
          h('div', { class: 'detail-head' }, h('h3', {}, def.name), h('span', { class: 'fine' }, `Player ${owner + 1} · ${def.cells.length} cell${def.cells.length > 1 ? 's' : ''}${def.rare ? ' · rare' : ''}`)),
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
    if (state.run) {
      const boss = state.run.encounter?.tier === 'boss';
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
          h('button', { type: 'button', class: 'primary', onclick: () => act((run) => finishFight(run, content)) }, won ? (boss ? 'Finish the run' : 'Take the winnings') : 'See how the run went'),
        ),
      );
    }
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
        h(
          'button',
          {
            type: 'button',
            class: 'primary',
            onclick: () => {
              state.board = f.board;
              state.fight = null;
              state.screen = 'arrange';
              state.undo = [];
              state.lastRound = [];
              render();
            },
          },
          'Same pieces again',
        ),
        h('button', { type: 'button', onclick: () => deal() }, 'New deal'),
        h('button', { type: 'button', onclick: toSetup }, 'Change enemy'),
      ),
    );
  }

  function playScreen(): HTMLElement[] {
    const b = board();
    const inFight = state.screen === 'fight';
    const run = state.run;
    const f = inFight ? state.fight! : startFight(b, enemy(), rules(), run ? { party: { health: run.health, maxHealth: run.maxHealth } } : {});
    const over = f.result !== 'ongoing';
    const intent = intentFor(enemy(), f.round, b);
    const shown: ResolvedIntent = over ? { ...intent, jammed: [], jamColumns: [], jamRows: [], cuts: [] } : intent;
    const steps = resolveChain(b, defs, rules(), shown);
    shownSteps = steps;
    const after = over ? f : playRound(f, defs, enemy(), rules()).fight;

    const actions = state.playing
      ? [h('button', { type: 'button', onclick: () => (state.skip = true) }, 'Skip')]
      : inFight
        ? over
          ? []
          : [
              h('button', { type: 'button', disabled: state.undo.length === 0, onclick: undo }, 'Undo'),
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
              h('button', { type: 'button', class: 'primary', onclick: () => void play() }, 'Play round'),
            ]
        : run
          ? [
              h('button', { type: 'button', onclick: toSetup }, 'Leave for now'),
              h('button', { type: 'button', disabled: state.undo.length === 0, onclick: undo }, 'Undo'),
              h('button', { type: 'button', class: 'primary', disabled: b.placed.length === 0, onclick: beginFight }, 'Start fight'),
            ]
          : [
              h('button', { type: 'button', onclick: toSetup }, 'Back'),
              h('button', { type: 'button', disabled: state.undo.length === 0, onclick: undo }, 'Undo'),
              h('button', { type: 'button', onclick: () => deal() }, 'New deal'),
              h('button', { type: 'button', class: 'primary', disabled: b.placed.length === 0, onclick: beginFight }, 'Start fight'),
            ];

    return [
      h(
        'header',
        { class: 'top' },
        h('h1', {}, inFight ? 'Fight' : 'Arrange the board'),
        run ? h('span', { class: 'fine' }, KIND_NAME[run.encounter?.tier === 'boss' ? 'boss' : run.encounter?.tier === 'elite' ? 'elite' : 'fight']) : null,
      ),
      run ? statusStrip(run, false) : null,
      inFight && over ? resultView(f) : null,
      enemyView(f, intent, b),
      over ? null : forecastView(f, after),
      h('div', { class: 'ticker', id: 'ticker', 'aria-live': 'polite' }, state.playing ? 'The spark runs…' : ''),
      boardView(b, shown, steps),
      benchesView(b),
      state.lastRound.length > 0 && !state.playing
        ? h('details', { class: 'last-round panel' }, h('summary', {}, 'What happened last round'), h('ol', {}, state.lastRound.map((l) => h('li', {}, l))))
        : null,
      h(
        'div',
        { class: 'dock' },
        state.message ? h('div', { class: 'message', role: 'status' }, state.message) : null,
        state.playing ? null : detailView(b, steps),
        actions.length > 0 ? h('div', { class: 'actions' }, actions) : null,
      ),
    ].filter((x): x is HTMLElement => x !== null);
  }

  function choice<T extends string | number>(label: string, options: { value: T; text: string }[], current: T, set: (v: T) => void): HTMLElement {
    return h(
      'div',
      { class: 'choice' },
      h('span', { class: 'choice-label' }, label),
      h(
        'div',
        { class: 'segmented', role: 'group', 'aria-label': label },
        options.map((o) =>
          h(
            'button',
            {
              type: 'button',
              class: o.value === current ? 'on' : '',
              'aria-pressed': String(o.value === current),
              onclick: () => {
                set(o.value);
                saveSetup();
                render();
              },
            },
            o.text,
          ),
        ),
      ),
    );
  }

  function setupScreen(): HTMLElement[] {
    const numbers = [1, 2, 3, 4].map((n) => ({ value: n, text: String(n) }));
    const modes: { value: Mode; name: string; about: string }[] = [
      { value: 'free', name: 'Pieces can move', about: 'Rearrange the board before every fight, and spend adjustments in a fight to move, turn or take off pieces.' },
      { value: 'fixed', name: 'Pieces stay put', about: 'Once a fight begins with a piece on the board, it stays where it is. You can only add spare pieces. Enemies are weaker to make up for it.' },
    ];
    return [
      h('header', { class: 'top' }, h('h1', {}, 'Chain game'), h('span', { class: 'fine' }, 'Prototype')),
      saved
        ? h(
            'section',
            { class: 'panel resume' },
            h('div', { class: 'chain-head' }, h('h2', {}, 'A run is waiting'), h('span', { class: 'fine' }, `Run ${saved.seed}`)),
            h(
              'p',
              { class: 'fine' },
              `${saved.players} player${saved.players > 1 ? 's' : ''}, ${saved.mode === 'fixed' ? 'pieces stay put' : 'pieces can move'}. ${floorOf(saved) === 0 ? 'Not yet set out' : `Floor ${floorOf(saved)} of ${saved.map.floors.length}`}, ${saved.health} of ${saved.maxHealth} health, ${saved.coins} coins.`,
            ),
            h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: resumeRun }, 'Carry on')),
          )
        : null,
      h(
        'section',
        { class: 'panel' },
        h('h2', {}, 'Game'),
        h(
          'div',
          { class: 'enemy-pick' },
          modes.map((m) =>
            h(
              'button',
              {
                type: 'button',
                class: m.value === state.mode ? 'on' : '',
                'aria-pressed': String(m.value === state.mode),
                onclick: () => {
                  state.mode = m.value;
                  saveSetup();
                  render();
                },
              },
              h('strong', {}, m.name),
              h('span', {}, m.about),
            ),
          ),
        ),
        choice('Players (all played on this screen)', numbers, state.players, (v) => (state.players = v)),
      ),
      h(
        'section',
        { class: 'panel' },
        h('h2', {}, 'A run'),
        h(
          'p',
          { class: 'fine' },
          `Travel a map of fights, events, shops and rests to a boss, ${content.run.map.floors + 1} floors away. Health, coins, pieces and the board carry on from place to place. You start with a few pieces and win more, until the board is too small for all of them.`,
        ),
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: startRun }, saved ? 'Start a new run' : 'Start a run')),
        saved ? h('p', { class: 'fine' }, 'Starting a new run replaces the one that is waiting.') : null,
      ),
      // The practice fight is not on the menu. It is kept for testing: add ?practice to the address.
      practiceShown
        ? h(
          'details',
          { class: 'panel practice' },
          h('summary', {}, 'Practice: one fight with a full set of pieces'),
          h(
            'div',
            { class: 'enemy-pick' },
            enemyList.map((e) =>
              h(
                'button',
                {
                  type: 'button',
                  class: e.id === state.enemyId ? 'on' : '',
                  'aria-pressed': String(e.id === state.enemyId),
                  onclick: () => {
                    state.enemyId = e.id;
                    saveSetup();
                    render();
                  },
                },
                h('strong', {}, e.name),
                h('span', {}, e.blurb),
              ),
            ),
          ),
          choice('Adjustments each per round', numbers, state.adjustments, (v) => (state.adjustments = v)),
          h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => deal() }, 'Deal pieces')),
        )
        : null,
      h(
        'details',
        { class: 'panel how' },
        h('summary', {}, 'How it works'),
        h(
          'ol',
          {},
          h('li', {}, 'The party shares one board. Every player has their own shaped pieces and can put them anywhere on it.'),
          h('li', {}, 'Pieces fit like jigsaw pieces. A tab fits a socket of the same shape: pointed, round or square. A tab cannot press against a flat edge, another tab or the edge of the board.'),
          h('li', {}, 'A spark enters at the gold arrow, into a piece\'s socket, and travels out of its tabs into the pieces they fit. Each piece fires when the spark reaches it. A piece the spark never reaches does nothing.'),
          h('li', {}, 'Many pieces have two or three tabs, which split the spark into branches. Some have no tabs: they end a branch and hit harder for it. Some big pieces have two sockets and fire once for each one the spark enters: feed both from two branches, or bring the spark back round in a loop. Each socket takes the spark once a round, so nothing fires without end.'),
          h('li', {}, 'Each piece on the path adds 1 Charge, and Charge makes the pieces after it stronger: 20% a point at first, then less for each extra point. So a long path through everyone\'s pieces is worth more than several short ones.'),
          h('li', {}, 'A rare piece is marked with a star: a big odd shape made up on the spot. The more awkward its shape and connectors, the harder it hits.'),
          h('li', {}, 'Each round the enemy shows what it will do. Some moves jam part of the board or cut across it.'),
          h('li', {}, 'Before the spark runs, each player may make a few adjustments: put a spare piece down, or move, turn or take off one of their pieces. When pieces stay put, only the first of those is allowed.'),
          h('li', {}, 'Drag a piece to where you want it, or drag it back to your spare pieces to take it off. To turn a piece, tap it and press Turn. With a mouse, rest the pointer on a piece to see what it does, right-click while dragging to turn the piece, and right-click a piece on the board to take it off. You can also tap a piece and then tap the cell it should go to. Nothing marks where a piece fits: that is for you to work out, and a piece that does not fit says why.'),
          h('li', {}, 'In a run, each player wins a new piece after a fight, and the party shares one purse and one health bar. Spare pieces cost nothing to keep, so take what might fit later.'),
        ),
      ),
    ].filter((x): x is HTMLElement => x !== null);
  }

  function render(): void {
    const scroll = window.scrollY;
    const run = state.screen === 'run' ? state.run : null;
    // On the map the party can arrange its board, so the map screen gets the real board, not a picture of it.
    const onMap = run?.phase === 'map';
    const mapSteps = run ? resolveChain(run.board, defs, rules(), NOTHING) : [];
    if (run) shownSteps = mapSteps;
    hideTip();
    const screen =
      state.screen === 'setup'
        ? columns(setupScreen(), ['practice', 'how'])
        : run
          ? columns(
              runScreen({
                run,
                content,
                defs,
                buyer: state.buyer,
                message: state.message,
                act,
                setBuyer: (player) => {
                  state.buyer = player;
                  render();
                },
                home: toSetup,
                newRun: startRun,
                workbench: onMap
                  ? {
                      board: [boardView(run.board, NOTHING, mapSteps), benchesView(run.board)],
                      detail: detailView(run.board, mapSteps),
                      undo: h('button', { type: 'button', disabled: state.undo.length === 0, onclick: undo }, 'Undo'),
                    }
                  : undefined,
              }),
              run.phase === 'won' || run.phase === 'lost' ? ['map-panel'] : onMap ? ['legend', 'board-panel', 'benches'] : ['legend', 'peek', 'owned', 'patch', 'sell'],
            )
          : columns(playScreen(), ['result', 'enemy', 'forecast', 'ticker'], true);
    root.replaceChildren(...screen);
    root.className = `screen-${state.screen}${state.playing ? ' playing' : ''}`;
    window.scrollTo(0, scroll);
  }

  render();
}
