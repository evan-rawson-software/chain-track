// The fight stage: the part of the fight screen that stays on screen from the
// moment the fight is first shown (arranging against the enemy's opening
// board) until the party leaves it. It holds the enemy's card with its board,
// the ticker, the party's health and board, a spark layer over each board and
// an overlay above both for things that will move between them. `render()` in
// app.ts never takes these out of the page: `frame` puts the screen's other
// parts (the result, the dock, the spare pieces, the log, the cards of tapped
// pieces) round them with `place`, and a board that changes has its picture
// drawn again inside its own wrapper. The player (player.ts) moves things on
// the stage; the stage itself decides nothing.

import type { Board, Defs, Marks, SideName } from '../../rules';
import { h, place } from '../dom';
import { boardSvg, CELL, MARGIN } from '../draw';
import type { BoardView } from '../draw';
import { icon } from '../parts';


/** What a board on the stage is drawn from: the board and everything `boardSvg` is told about it but its marks. */
export interface StageBoard {
  board: Board;
  defs: Defs;
  view: Omit<BoardView, 'marks'>;
}

/** What the screen hands the stage's boards: where to send a tap, a press or a right click. */
export interface StageHooks {
  partyPointerDown(e: PointerEvent): void;
  partyClick(e: MouseEvent, svg: SVGSVGElement): void;
  partyContextMenu(e: MouseEvent): void;
  foeClick(e: MouseEvent): void;
  /** A tap on the enemy's name: on a phone it opens the enemy's board full size. */
  foeNameClick(e: MouseEvent): void;
}

/** One board on the stage: its wrapper (kept), the picture inside it (drawn again when the board changes) and its spark layer (kept). */
interface Slot {
  wrap: HTMLElement;
  art: HTMLElement;
  sparks: HTMLElement;
  /** The picture drawn last, so the same picture is not drawn again. */
  drawn: string;
  last: StageBoard | null;
  marks: Marks | null;
  /** Pieces found on the picture, by uid. Cleared when the picture is drawn again. */
  pieces: Map<string, SVGGElement | null>;
}

export type Stage = ReturnType<typeof makeStage>;

export function makeStage(root: HTMLElement, hooks: StageHooks) {
  let key: string | null = null;
  /** Goes up each time a board's picture is drawn again, so the player knows to light its pieces again. */
  let drawnTimes = 0;

  function slot(cls: string): Slot {
    const art = h('div', { class: 'board-art' });
    const sparks = h('div', { class: 'spark-layer', 'aria-hidden': 'true' });
    const wrap = h('div', { class: cls }, art, sparks);
    return { wrap, art, sparks, drawn: '', last: null, marks: null, pieces: new Map() };
  }

  function chip(id: string, label: string): HTMLElement {
    return h('span', { class: 'chip block-chip zero', id, title: label }, icon('block'), h('span', { class: 'n' }, '0'));
  }

  /** What a side has lost to hits and burn in the fight, beside its name: hidden until the first hit of a fight, kept until the next fight starts. */
  function tally(id: string): HTMLElement {
    return h('span', { class: 'tally', id, hidden: true }, h('span', { class: 'n' }, '0'));
  }

  function bar(id: string, cls: string): HTMLElement {
    return h('div', { class: `bar ${cls}`, id }, h('div', { class: 'fill' }), h('span', { class: 'bar-text' }));
  }

  /** The parts that stay. Made again only for another fight. */
  function build() {
    const foe = slot('board-wrap foe-board');
    const party = slot('board-wrap');
    // The screens' moving transitions (feel.ts): the map's chosen place opens into the enemy's board, and the party's board
    // slides between the map, the shop and the fight.
    foe.wrap.dataset.vt = 'place';
    party.wrap.dataset.vt = 'board';
    const enemyName = h('h2', {});
    const enemyWho = h('div', { class: 'who' }, enemyName, tally('enemy-tally'), chip('enemy-block', 'Enemy block'));
    const enemyBar = bar('enemy-health', 'enemy-bar');
    const enemy = h('section', { class: 'enemy panel' });
    const ticker = h('div', { class: 'ticker', id: 'ticker', 'aria-live': 'polite' });
    const partyWho = h('div', { class: 'who' }, h('h2', {}, 'Party'), tally('party-tally'), chip('party-block', 'Party block'));
    const partyBar = bar('party-health', 'party-bar');
    const partyPanel = h('section', { class: 'board-panel panel party-board' });
    const side = h('div', { class: 'col-side' });
    const main = h('div', { class: 'col-main' });
    const overlay = h('div', { class: 'stage-overlay', 'aria-hidden': 'true' });
    const el = h('div', { class: 'stage' }, side, main, overlay);
    foe.wrap.addEventListener('click', (e) => hooks.foeClick(e));
    enemyWho.addEventListener('click', (e) => hooks.foeNameClick(e));
    party.wrap.addEventListener('pointerdown', (e) => hooks.partyPointerDown(e));
    party.wrap.addEventListener('contextmenu', (e) => hooks.partyContextMenu(e));
    party.wrap.addEventListener('click', (e) => {
      const svg = party.art.querySelector<SVGSVGElement>('.board-svg');
      if (svg) hooks.partyClick(e, svg);
    });
    return { el, side, main, overlay, enemy, enemyName, enemyWho, enemyBar, ticker, partyPanel, partyWho, partyBar, slots: { party, foe } as Record<SideName, Slot> };
  }

  let parts: ReturnType<typeof build> | null = null;
  const ready = () => parts!;

  /** The stage for this fight: the same one as last time if the fight is the same, a new one if not. */
  function open(fight: string): void {
    if (parts && key === fight) return;
    key = fight;
    parts = build();
  }

  /** Forget the stage: the party has left the fight. */
  function close(): void {
    parts = null;
    key = null;
    kept = [];
  }

  // ---- what an ending leaves (2026-12-12) ----

  /** What an ending put on the stage that stays until the boards are looked at again: new rows drawn over the party's board. */
  let kept: Element[] = [];

  /** Mark a side's board as an ending left it: `gone` (its pieces have left) or `greyed` (its sparks went out). Kept when its picture is drawn again. */
  function endMark(side: SideName, what: 'gone' | 'greyed'): void {
    ready().slots[side].wrap.classList.add(what);
  }

  /** Keep something an ending drew until `clearEnding`. */
  function keep(el: Element): void {
    kept.push(el);
  }

  /** The boards as the fight left them, without what an ending did to them: for "See the board". */
  function clearEnding(): void {
    if (!parts) return;
    for (const s of Object.values(parts.slots)) {
      s.wrap.classList.remove('gone', 'greyed');
      for (const a of s.art.getAnimations({ subtree: true })) a.cancel();
    }
    for (const el of kept) el.remove();
    kept = [];
  }

  // ---- the boards ----

  function draw(side: SideName, marks: Marks): void {
    const s = ready().slots[side];
    const what = s.last;
    if (!what) return;
    const svg = boardSvg(what.board, what.defs, { ...what.view, marks });
    s.marks = marks;
    if (svg === s.drawn) return;
    s.drawn = svg;
    s.art.innerHTML = svg;
    s.pieces.clear();
    drawnTimes += 1;
    const b = what.board;
    s.wrap.style.setProperty('--ratio', ((b.width * CELL + MARGIN.left + MARGIN.right) / (b.height * CELL + MARGIN.top + MARGIN.bottom)).toFixed(3));
  }

  /** Show a board as the screen has it now. Its picture is drawn again only if it has changed. */
  function showBoard(side: SideName, what: StageBoard, marks: Marks): HTMLElement {
    ready().slots[side].last = what;
    draw(side, marks);
    return ready().slots[side].wrap;
  }

  /** Draw a board again with these jams and cuts on it, as it was last shown otherwise. For the player. */
  function drawMarks(side: SideName, marks: Marks): void {
    draw(side, marks);
  }

  /** A piece's picture on a board, or null. */
  function piece(side: SideName, uid: string): SVGGElement | null {
    const s = ready().slots[side];
    if (!s.pieces.has(uid)) s.pieces.set(uid, s.art.querySelector<SVGGElement>(`.pc[data-uid="${CSS.escape(uid)}"]`));
    return s.pieces.get(uid) ?? null;
  }

  // ---- the health bars, block counters, numbers and words ----

  function setBar(side: SideName, value: number, max: number): void {
    const el = side === 'party' ? ready().partyBar : ready().enemyBar;
    el.querySelector<HTMLElement>('.fill')!.style.width = `${Math.max(0, Math.min(100, (value / max) * 100))}%`;
    el.querySelector<HTMLElement>('.bar-text')!.textContent = `${value} / ${max}`;
  }

  function setBlock(side: SideName, value: number): void {
    const chipEl = blockChip(side);
    chipEl.querySelector('.n')!.textContent = String(value);
    chipEl.classList.toggle('zero', value === 0);
  }

  const blockChip = (side: SideName): HTMLElement => (side === 'party' ? ready().partyWho : ready().enemyWho).querySelector<HTMLElement>('.block-chip')!;
  const barOf = (side: SideName): HTMLElement => (side === 'party' ? ready().partyBar : ready().enemyBar);

  /** What a side has lost to hits and burn in the fight, or null to hide it (as a fight starts). */
  function setTally(side: SideName, value: number | null): void {
    const el = ready()[side === 'party' ? 'partyWho' : 'enemyWho'].querySelector<HTMLElement>('.tally')!;
    el.hidden = value === null;
    // A loss, written as the numbers on the bars are: "−52". It stays after the fight; the dark pill tells it from them.
    el.querySelector('.n')!.textContent = `−${value ?? 0}`;
    el.title = `${side === 'party' ? 'Taken' : 'Dealt'} in this fight: ${value ?? 0}`;
  }

  /**
   * A number on a health bar where the hit lands: `place` is the side's health after it as a share of its full health,
   * so the number sits at the edge of what is left (the style sheet turns it round on the enemy's bar where that empties
   * the other way); `size`, 0 to 1, how big it is. The caller takes it away when its time is up.
   */
  function float(side: SideName, text: string, tone: string, size = 0, place = 0.9): HTMLElement {
    const el = h('span', { class: `float ${tone}`, style: `--size:${size.toFixed(2)};--at:${Math.max(0.1, Math.min(0.9, place)).toFixed(3)}` }, text);
    barOf(side).append(el);
    return el;
  }

  /**
   * Where things fly to, on the screen (for the overlay): the edge of what is left of a side's health bar, or its block
   * counter. Reading these makes the browser lay the page out, so the player reads them once a moment at most.
   */
  function barEdge(side: SideName): { x: number; y: number } {
    const bar = barOf(side).getBoundingClientRect();
    const fill = barOf(side).querySelector<HTMLElement>('.fill')!.getBoundingClientRect();
    // A bar that empties towards its start (the enemy's on a phone) has its edge on the left of its fill.
    const edge = fill.left - bar.left > 6 ? fill.left : fill.right;
    return { x: edge, y: bar.top + bar.height / 2 };
  }

  function chipPoint(side: SideName): { x: number; y: number } {
    const box = blockChip(side).getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }

  /** What a big hit on a side shakes: its board and its health bar. */
  const shaken = (side: SideName): HTMLElement[] => [ready().slots[side].wrap, barOf(side)];

  /** A piece's shadow on its board, or null (a piece the spark does not reach has none). */
  function shadow(side: SideName, uid: string): SVGPathElement | null {
    return ready().slots[side].art.querySelector<SVGPathElement>(`.shadow[data-sh="${CSS.escape(uid)}"]`);
  }

  /** A piece's parts that punch when it fires: its body and its tabs (drawn over every piece, in a group of their own). */
  function punched(side: SideName, uid: string): SVGGElement[] {
    const body = piece(side, uid);
    if (!body) return [];
    const tabs = ready().slots[side].art.querySelector<SVGGElement>(`g[data-of="${CSS.escape(uid)}"]`);
    return tabs ? [body, tabs] : [body];
  }

  function setTicker(lines: { side: SideName | null; text: string }[] | string): void {
    const t = ready().ticker;
    if (typeof lines === 'string') t.textContent = lines;
    else t.replaceChildren(...lines.map((l) => h('div', { class: l.side ?? '' }, l.text)));
  }

  // ---- the frame ----

  /**
   * The fight screen: `above` over everything, then the side column and the main column, which hold the stage's
   * own parts among the others. From 900 pixels wide they sit side by side, as `columns()` in dom.ts lays out every
   * other screen. On a phone the style sheet lays the parts out as one screen ("the one-screen fight on a phone"):
   * the columns and cards have no boxes there, so the same elements in the same places in the page are put in a grid.
   */
  function frame(above: HTMLElement[], side: HTMLElement[], main: HTMLElement[]): HTMLElement[] {
    const p = ready();
    place(p.side, side);
    place(p.main, main);
    return [...above, p.el];
  }

  /** The enemy's card: name, health and board are the stage's own; `note` and `detail` are put round them. */
  function enemyCard(name: string, note: HTMLElement, wrap: HTMLElement, detail: HTMLElement | null): HTMLElement {
    const p = ready();
    p.enemyName.textContent = name;
    place(p.enemy, [p.enemyWho, p.enemyBar, note, wrap, ...(detail ? [detail] : [])]);
    return p.enemy;
  }

  /** The party's card: its health (when `head`), then `extra` (headings and lines while arranging), then its board. */
  function partyCard(head: boolean, extra: HTMLElement[], wrap: HTMLElement): HTMLElement {
    const p = ready();
    place(p.partyPanel, [...(head ? [p.partyWho, p.partyBar] : []), ...extra, wrap]);
    return p.partyPanel;
  }

  /**
   * Where a point on a board (in cells from its top-left corner) is in its spark layer, in pixels, and how many
   * pixels a cell is there. Read once when something starts to move: the board does not change size during a fight.
   */
  function inLayer(side: SideName): { at: (x: number, y: number) => { x: number; y: number }; cell: number } | null {
    const s = ready().slots[side];
    const b = s.last?.board;
    // The picture's own width: in the one-screen phone fight the wrapper is the whole room for both boards, and the
    // picture and its spark layer sit inside it, the same size and in the same place.
    const width = s.art.clientWidth;
    if (!b || width === 0) return null;
    const unit = width / (b.width * CELL + MARGIN.left + MARGIN.right);
    return { at: (x, y) => ({ x: (MARGIN.left + x * CELL) * unit, y: (MARGIN.top + y * CELL) * unit }), cell: CELL * unit };
  }

  /** Where a point on a board is on the screen, for the overlay above both boards. Null with no board. */
  function onScreen(side: SideName, x: number, y: number): { x: number; y: number } | null {
    const s = ready().slots[side];
    const local = inLayer(side);
    if (!local) return null;
    const box = s.art.getBoundingClientRect();
    const p = local.at(x, y);
    return { x: box.left + p.x, y: box.top + p.y };
  }

  return {
    open,
    close,
    /** True while a stage is up. */
    get on(): boolean {
      return parts !== null;
    },
    /** The stage's element: the same node for the whole fight. */
    get element(): HTMLElement {
      return ready().el;
    },
    /** The layer above both boards, for what moves between them. */
    get overlay(): HTMLElement {
      return ready().overlay;
    },
    /** How many times a board's picture has been drawn again. */
    get drawnTimes(): number {
      return drawnTimes;
    },
    /** The layer over a board for its sparks. `inLayer` says where a point of the board is in it. */
    sparkLayer: (side: SideName): HTMLElement => ready().slots[side].sparks,
    inLayer,
    /** The ticker's element. */
    get ticker(): HTMLElement {
      return ready().ticker;
    },
    showBoard,
    drawMarks,
    piece,
    shadow,
    /** A board's wrapper on the stage: its picture and its spark layer. */
    wrap: (side: SideName): HTMLElement => ready().slots[side].wrap,
    /** A board's picture. */
    art: (side: SideName): HTMLElement => ready().slots[side].art,
    endMark,
    keep,
    clearEnding,
    punched,
    setBar,
    setBlock,
    blockChip,
    bar: barOf,
    setTally,
    float,
    barEdge,
    chipPoint,
    shaken,
    setTicker,
    frame,
    enemyCard,
    partyCard,
    onScreen,
    /** True while the player is showing a fight: then the screen leaves the bars, counters, ticker and boards to it. */
    busy: false,
    root,
  };
}
