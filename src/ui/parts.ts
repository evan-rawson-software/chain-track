// Small pieces of screen shared by the fight screens and the run screens.

import type { Defs, EventEffect, PieceDef, Run } from '../rules';
import { CONNECTOR_NAME } from '../rules';
import { h } from './dom';
import { OWNER_COLOR, pieceSvg } from './draw';
import { CONNECTOR_SHAPE, ICONS } from './icons';
import { effectText, keywordsOf, RAINBOW_ABOUT } from './text';
import type { Keyword } from './text';

/** An icon the size of the text beside it. */
export const icon = (name: keyof typeof ICONS, cls = ''): HTMLElement => h('span', { class: `icon ${cls}`, html: ICONS[name] });

/** A piece's name, with a star before a rare one. */
export const pieceName = (def: PieceDef): string => (def.rare ? `★ ${def.name}` : def.name);

/** "1 cell", "3 cells": for events that give or take a piece of a size. A piece's own facts do not say its size, which shows. */
const cells = (n: number): string => `${n} cell${n === 1 ? '' : 's'}`;

/**
 * The coin counter for the top of a screen: one player's coins, or, with
 * `player` null and several players, each player's coins in one pill, after a
 * dot of their colour. A dot marks whose coins they are whenever several play.
 */
export function coinCounter(run: Run, player: number | null): HTMLElement {
  const known = player !== null && player >= 0 && player < run.players;
  if (run.players === 1 || known) {
    const who = known ? player : 0;
    return h(
      'span',
      { class: 'pill strip-coins', title: run.players > 1 ? `Player ${who + 1}'s coins` : 'Coins' },
      run.players > 1 ? ownerDot(who) : null,
      icon('coin'),
      coinAmount(run, who),
    );
  }
  return h(
    'span',
    { class: 'pill strip-coins all', title: 'Coins', 'aria-label': run.purses.map((coins, p) => `Player ${p + 1}: ${coins} coins`).join(', ') },
    icon('coin'),
    run.purses.map((_, p) => h('span', { class: 'purse' }, ownerDot(p), coinAmount(run, p))),
  );
}

/** A player's coins as a number that counts to a new amount when it changes (`tickCoins` in feel.ts). */
const coinAmount = (run: Run, player: number): HTMLElement =>
  h('span', { class: 'coin-n', 'data-coins': `${run.seed}:${player}`, 'data-value': run.purses[player] }, String(run.purses[player]));

/** A small dot of a player's colour. */
const ownerDot = (player: number): HTMLElement => h('span', { class: 'owner-dot', style: `background:${OWNER_COLOR[player]}` });

/** A player's coins beside their name, where a screen lists the players: the coin icon and the amount. */
export const coinsBeside = (coins: number): HTMLElement => h('span', { class: 'coins-beside', title: 'Coins' }, icon('coin'), String(coins));

/** What the screen has to say just now, such as why the rules refused something. Null when there is nothing. */
export const messageLine = (text: string | null): HTMLElement | null => (text ? h('div', { class: 'message', role: 'status' }, text) : null);

/**
 * A keyword as a chip: only its name. What it means shows when the pointer rests on it or it is tapped, which
 * the style sheet does from `data-about`. The empty click handler is what makes a tap count on a phone.
 */
export const keywordChip = (k: Keyword): HTMLElement =>
  h('span', { class: 'conn keyword', tabindex: '0', 'data-about': k.about, 'aria-label': `${k.name}: ${k.about}`, onclick: () => {} }, k.name);

/**
 * One chip for each of a piece's connectors, outlined for a socket and filled for a tab, then one for each of
 * its keywords. `more` is for keywords the piece has by where it stands, such as Fixed. A rainbow connector's chip
 * says what it means when hovered or tapped, as a keyword's does (2026-12-13).
 */
export function connChips(def: PieceDef, more: Keyword[] = []): HTMLElement {
  return h(
    'p',
    { class: 'conns' },
    def.ports.map((port) => {
      const name = `${CONNECTOR_NAME[port.type]} ${port.kind}`;
      const about = port.type === 'rainbow' ? { tabindex: '0', 'data-about': RAINBOW_ABOUT, 'aria-label': `${name}: ${RAINBOW_ABOUT}`, onclick: () => {} } : {};
      return h('span', { class: `conn ${port.type}${port.kind === 'socket' ? ' in' : ''}`, ...about }, h('span', { class: 'icon', html: CONNECTOR_SHAPE[port.type] }), name);
    }),
    [...keywordsOf(def), ...more].map(keywordChip),
  );
}

/**
 * What is unusual about a piece, in a line or two. Where a piece comes from, a
 * class's pool or an enemy, is not said: the owner had that taken out. Nor is
 * its size, which shows, or a keyword, which is a chip beside its connectors.
 */
export function pieceNotes(def: PieceDef): string[] {
  const tabs = def.ports.filter((port) => port.kind === 'tab').length;
  const sockets = def.ports.length - tabs;
  const notes: string[] = [];
  if (sockets > 1) notes.push('Fires once per socket the spark enters.');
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
    // `data-vt`: a piece bought or taken flies from its card to where it goes (feel.ts).
    h('span', { class: 'detail-shape', 'data-vt': `p-${def.id}`, html: pieceSvg(def, 0, 20) }),
    h(
      'div',
      { class: 'detail-text' },
      h('div', { class: 'detail-head' }, h('h3', {}, pieceName(def))),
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
    // Each player has coins of their own, so a choice gives or costs each their share.
    case 'gainCoins':
      return n > 1 ? `Each player gains ${e.amount} coins.` : `Gain ${e.amount} coins.`;
    case 'loseCoins':
      return n > 1 ? `Each player pays ${e.amount} coins.` : `Pay ${e.amount} coins.`;
    case 'heal':
      return `Heal ${e.amount * n}.`;
    case 'healPercent':
      return `Heal ${Math.floor((run.maxHealth * e.amount) / 100)}.`;
    case 'loseHealth':
      return e.amount * n >= run.health ? 'Lose all your health but 1.' : `Lose ${e.amount * n} health.`;
    case 'gainMaxHealth':
      return `+${e.amount * n} max health.`;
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
      return e.tier === 'normal' ? 'Then a fight.' : e.tier === 'elite' ? 'Then an elite fight, with a rare piece on offer if you win.' : 'Then a boss fight.';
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
