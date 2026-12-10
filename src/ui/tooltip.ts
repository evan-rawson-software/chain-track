// A tooltip for pieces. With a mouse, resting the pointer on a piece shows
// what it does: on the board, among the spare pieces, and in the small
// pictures of pieces owned. A finger has no hover; there, tapping a piece
// shows the same facts.

import type { App } from './appstate';
import { h } from './dom';
import type { Dragging } from './drag';
import type { FightScreen } from './fightscreen';
import { connChips, keywordChip, pieceName, pieceNotes } from './parts';
import { effectText, KEYWORDS } from './text';

export function makeTooltip(app: App, drag: Dragging, facts: Pick<FightScreen, 'pieceFacts' | 'foeFacts'>) {
  const { root, state, nameOf } = app;
  const { pieceFacts, foeFacts } = facts;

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
    const def = piece ? app.defs[piece.def] : app.defs[el.getAttribute('data-def') ?? ''];
    if (!def) return null;
    const facts = piece && b ? pieceFacts(b, app.shown.steps, piece.uid) : pieceNotes(def).map((n) => h('li', {}, n));
    // A fixed piece is fixed on every screen of a run, not only where the board can be worked on.
    const fixed = state.screen === 'fight' ? state.fight?.locked ?? [] : state.run?.locked ?? [];
    const isFixed = piece !== undefined && piece !== null && fixed.includes(piece.uid);
    // Whose piece it is matters only when several play.
    const owner = piece && b && b.benches.length > 1 ? nameOf(piece.owner) : null;
    return h(
      'div',
      { class: 'tooltip', role: 'tooltip' },
      h('div', { class: 'detail-head' }, h('h3', {}, pieceName(def)), owner ? h('span', { class: 'fine' }, owner) : null),
      connChips(def, isFixed ? [KEYWORDS.fixed] : []),
      h('ul', { class: 'effects' }, def.effects.map((e) => h('li', {}, effectText(e) + '.')), facts),
    );
  }

  function foeTip(uid: string): HTMLElement | null {
    const facts = foeFacts(uid);
    if (!facts) return null;
    return h('div', { class: 'tooltip', role: 'tooltip' }, h('div', { class: 'detail-head' }, h('h3', {}, facts.name)), facts.keywords.length ? h('p', { class: 'conns' }, facts.keywords.map(keywordChip)) : null, facts.body);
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
    if (e.pointerType !== 'mouse' || drag.held() || state.playing) return;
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

  return { hide: hideTip };
}
