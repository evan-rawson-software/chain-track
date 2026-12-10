// Small pieces of screen shared by the fight screens and the run screens.

import { classOfPiece } from '../rules';
import type { Defs, EventEffect, PieceDef, Run } from '../rules';
import { content } from '../rules/content';
import { h } from './dom';
import { OWNER_COLOR, pieceSvg } from './draw';
import { CONNECTOR_NAME, CONNECTOR_SHAPE, ICONS } from './icons';
import { effectText } from './text';

/** An icon the size of the text beside it. */
export const icon = (name: keyof typeof ICONS, cls = ''): HTMLElement => h('span', { class: `icon ${cls}`, html: ICONS[name] });

/** A piece's name, with a star before a rare one. */
export const pieceName = (def: PieceDef): string => (def.rare ? `★ ${def.name}` : def.name);

/** "1 cell", "3 cells" */
export const cells = (n: number): string => `${n} cell${n === 1 ? '' : 's'}`;

/** A piece's size in a few words, saying so when it is rare. */
export const sizeText = (def: PieceDef): string => `${cells(def.cells.length)}${def.rare ? ' · rare' : ''}`;

/** What the screen has to say just now, such as why the rules refused something. Null when there is nothing. */
export const messageLine = (text: string | null): HTMLElement | null => (text ? h('div', { class: 'message', role: 'status' }, text) : null);

/** One chip for each of a piece's connectors: outlined for a socket, filled for a tab. */
export function connChips(def: PieceDef): HTMLElement {
  return h(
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
  );
}

/** What is unusual about a piece's connectors, in a line or two. */
export function pieceNotes(def: PieceDef): string[] {
  const tabs = def.ports.filter((port) => port.kind === 'tab').length;
  const sockets = def.ports.length - tabs;
  const notes: string[] = [];
  if (sockets > 1) notes.push(`${sockets === 2 ? 'Two' : 'Three'} sockets: it fires once for each one the spark enters.`);
  if (def.anchor) notes.push('Anchored: it cannot be jammed or staggered.');
  if (def.enemy) notes.push('An enemy\'s own piece: it is won, never bought or found.');
  const cls = classOfPiece(content, def.id);
  if (cls) notes.push(`A ${cls.name} piece: only a ${cls.name} is offered it.`);
  return notes;
}

/**
 * The way back to the main menu: a small button for the top left of every
 * screen in a run. The run is saved at every step, so nothing is lost. Online
 * it says what it does there, which is leave the game.
 */
export function menuButton(go: () => void, online: boolean, disabled = false): HTMLElement {
  return h('button', { type: 'button', class: 'to-menu', disabled, onclick: go }, online ? 'Leave game' : 'Main menu');
}

/** A piece shown on its own with what it does, and buttons beside it. */
export function pieceCard(def: PieceDef, owner: number, ...actions: (HTMLElement | null)[]): HTMLElement {
  return h(
    'div',
    { class: `piece-card${def.rare ? ' rare' : ''}`, style: `--pc:${OWNER_COLOR[owner]}` },
    h('span', { class: 'detail-shape', html: pieceSvg(def, 0, 20) }),
    h(
      'div',
      { class: 'detail-text' },
      h('div', { class: 'detail-head' }, h('h3', {}, pieceName(def)), h('span', { class: 'fine' }, sizeText(def))),
      connChips(def),
      h('ul', { class: 'effects' }, def.effects.map((e) => h('li', {}, effectText(e) + '.')), pieceNotes(def).map((n) => h('li', {}, n))),
    ),
    h('div', { class: 'card-actions' }, actions),
  );
}

function effectLine(e: EventEffect, run: Run): string {
  const n = run.players;
  const each = n > 1 ? 'Each player' : 'You';
  const s = n > 1 ? 's' : '';
  switch (e.op) {
    case 'gainCoins':
      return `Gain ${e.amount * n} coins.`;
    case 'loseCoins':
      return `Pay ${e.amount * n} coins.`;
    case 'heal':
      return `Heal ${e.amount * n}.`;
    case 'healPercent':
      return `Heal ${Math.floor((run.maxHealth * e.amount) / 100)}.`;
    case 'loseHealth':
      return e.amount * n >= run.health ? 'Lose all your health but 1.' : `Lose ${e.amount * n} health.`;
    case 'gainMaxHealth':
      return `Full health goes up by ${e.amount * n}.`;
    case 'gainPiece':
      return `${each} get${s} a random piece of ${cells(e.size)}.`;
    case 'gainRare':
      return `${each} get${s} a rare piece.`;
    case 'losePiece':
      return `${each} give${s} up a piece of ${cells(e.size)}, chosen at random from the spare ones first.`;
    case 'copyPiece':
      return `${each} get${s} a second copy of one of ${n > 1 ? 'their' : 'your'} pieces, chosen at random.`;
    case 'pick':
      return `${each} choose${s} one of a few pieces of ${e.sizes.join(' or ')} cells.`;
    case 'fight':
      return e.tier === 'normal' ? 'Then a fight.' : e.tier === 'elite' ? 'Then a hard fight, with a rare piece on offer if you win.' : 'Then a boss fight.';
  }
}

/** What a choice does, worked out from its effects so the words cannot drift from the rules. */
export function effectsText(effects: EventEffect[], run: Run): string {
  return effects.length === 0 ? 'Nothing happens.' : effects.map((e) => effectLine(e, run)).join(' ');
}

/** A player's pieces as small pictures: the ones on the board, then the spare ones. */
export function ownedPieces(run: Run, defs: Defs, owner: number): { uid: string; def: PieceDef; placed: boolean; locked: boolean }[] {
  const board = run.board;
  const on = new Set(board.placed.map((p) => p.uid));
  return Object.values(board.pieces)
    .filter((p) => p.owner === owner)
    .sort((a, b) => Number(on.has(b.uid)) - Number(on.has(a.uid)) || defs[b.def].cells.length - defs[a.def].cells.length || (a.uid < b.uid ? -1 : 1))
    .map((p) => ({ uid: p.uid, def: defs[p.def], placed: on.has(p.uid), locked: run.locked.includes(p.uid) }));
}
