// Dragging a piece. A piece can be dragged from the spare pieces onto the
// board, from one cell to another, or back to its owner's spare pieces.
// Tapping still works too: tap a piece, then a cell. Nothing here decides what
// is legal; a drop goes through `change`, like a tap.

import { defOf, handleOf, locate, shapeOf } from '../rules';
import type { Rot } from '../rules';
import type { App, Outcome } from './appstate';
import { h } from './dom';
import { CELL, MARGIN, pieceSvg } from './draw';
import { refuse } from './feel';

export type Dragging = ReturnType<typeof makeDrag>;

export function makeDrag(app: App) {
  const { root, state, board, lockedNow, arranging, mine, canAct, change, render } = app;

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
    const shape = shapeOf(defOf(b, app.defs, d.uid), d.rot);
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
    const picture = pieceSvg(defOf(b, app.defs, d.uid), d.rot, d.cellPx);
    d.landing = h('div', { class: 'drag-landing', html: picture, hidden: true });
    d.ghost = h('div', { class: 'drag-ghost', html: picture });
    document.body.append(d.landing, d.ghost);
    d.frame = requestAnimationFrame(scrollWhileDragging);
  }

  /** The pictures of the piece, in hand and on the grid, at the way it is turned now. */
  function drawDragged(d: Drag): void {
    const b = board();
    const picture = pieceSvg(defOf(b, app.defs, d.uid), d.rot, d.cellPx);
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
    // The piece in hand outlives the drag for a moment: a refused drop shakes it before it goes back (feel.ts).
    const ghost = d.ghost;
    d.ghost = null;
    stopWatching();
    dragEndedAt = Date.now();
    const handle = handleOf(b, app.defs, uid);
    let outcome: Outcome | 'back' = 'back';
    if (cell) {
      const unmoved = handle !== null && handle.x === cell.x && handle.y === cell.y && locate(b, uid)!.rot === rot;
      if (unmoved) render();
      else outcome = change({ kind: 'place', uid, x: cell.x, y: cell.y, rot });
    } else if (onOwnBench && handle !== null) outcome = change({ kind: 'bench', uid });
    else render();
    if (!ghost) return;
    // Put down: the piece is in its place and snaps there. Refused: shake, then back. Dropped where nothing goes: back.
    if (outcome === 'done' || outcome === 'sent') ghost.remove();
    else refuse(ghost, root.querySelector(`[data-uid="${CSS.escape(uid)}"]`), outcome === 'refused');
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

  return {
    /** Call from a pointerdown on a piece. The drag begins only if the pointer then moves. */
    watchForDrag,
    /** True while a piece is held. */
    held: (): boolean => drag !== null,
    /** When the last drag ended, as a time in milliseconds. */
    endedAt: (): number => dragEndedAt,
    /** What the last press was made with: 'mouse', 'touch' or 'pen'. */
    pointer: (): string => lastPointer,
  };
}
