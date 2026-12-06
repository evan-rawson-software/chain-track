// The screens of a run that are not a fight: the map, rewards, events, the
// shop and the end. They hold no rules: they show a run and pass choices back.

import {
  buy,
  buyHeal,
  chargeBonus,
  choiceCost,
  chooseEvent,
  floorOf,
  freeCost,
  freePiece,
  healCost,
  leave,
  linksOf,
  pickReward,
  reachable,
  resolveChain,
  sell,
  sellPrice,
  travel,
} from '../rules';
import type { Content, Defs, NodeKind, OpResult, ResolvedIntent, Run } from '../rules';
import { h } from './dom';
import { boardSvg, OWNER_COLOR, pieceSvg } from './draw';
import { iconAt, ICONS } from './icons';
import { effectsText, ownedPieces, pieceCard } from './parts';
import { effectText } from './text';

export interface RunCtx {
  run: Run;
  content: Content;
  defs: Defs;
  /** The player the shop is selling to. */
  buyer: number;
  message: string | null;
  act(fn: (run: Run) => OpResult<Run>): void;
  setBuyer(player: number): void;
  home(): void;
  newRun(): void;
}

export const KIND_NAME: Record<NodeKind, string> = { fight: 'Fight', elite: 'Hard fight', event: 'Event', shop: 'Shop', rest: 'Rest', boss: 'Boss' };
const KIND_ABOUT: Record<NodeKind, string> = {
  fight: 'An ordinary enemy. Win for coins and a new piece each.',
  elite: 'A tougher enemy. Win for more coins, and one of the pieces on offer is rare.',
  event: 'Something on the road, with a choice to make.',
  shop: 'Buy pieces, sell ones you do not use, and patch up.',
  rest: 'Heal, or train to raise the party\'s full health.',
  boss: 'The end of the run.',
};
const KIND_COLOR: Record<NodeKind, string> = { fight: '#ff9b8f', elite: '#ff6b6b', event: '#d5a6ff', shop: '#ffd166', rest: '#6fdc8c', boss: '#ff6b6b' };
const KIND_ICON: Record<NodeKind, 'damage' | 'thorns' | 'shop' | 'rest' | 'boss' | null> = { fight: 'damage', elite: 'thorns', event: null, shop: 'shop', rest: 'rest', boss: 'boss' };

const NOTHING: ResolvedIntent = { name: '', attack: 0, guard: 0, jammed: [], jamColumns: [], jamRows: [], cuts: [], thorns: 0, exposed: false };

const icon = (name: keyof typeof ICONS, cls = '') => h('span', { class: `icon ${cls}`, html: ICONS[name] });

/** Where the party stands: floor, health, coins and the mode. Shown at the top of every screen of a run. */
export function statusStrip(run: Run, showHealth = true): HTMLElement {
  const floors = run.map.floors.length;
  return h(
    'div',
    { class: 'run-strip' },
    h('span', {}, floorOf(run) === 0 ? 'Setting out' : `Floor ${floorOf(run)} of ${floors}`),
    showHealth ? h('span', { class: 'strip-health', title: 'Party health' }, icon('heart'), `${run.health} / ${run.maxHealth}`) : null,
    h('span', { class: 'strip-coins', title: 'Coins' }, icon('coin'), String(run.coins)),
    h('span', { class: 'fine' }, run.mode === 'fixed' ? 'Pieces stay put' : 'Pieces can move'),
  );
}

// ---- the map --------------------------------------------------------------

const ROW = 70;
const MAP_W = 320;

function mapSvg(run: Run): string {
  const floors = run.map.floors;
  const at = (f: number, i: number) => ({ x: Math.round((MAP_W * (i + 1)) / (floors[f].length + 1)), y: 32 + f * ROW });
  const open = reachable(run.map, run.path);
  const here = run.path.length - 1;
  let lines = '';
  let nodes = '';
  for (let f = 0; f < floors.length; f++) {
    for (const node of floors[f]) {
      const a = at(f, node.index);
      const done = run.path[f] === node.index;
      const next = f === run.path.length && open.includes(node.index);
      for (const j of node.next) {
        const b = at(f + 1, j);
        const walked = done && run.path[f + 1] === j;
        const ahead = done && f === here;
        lines += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${walked ? '#ffd166' : ahead ? '#e9ebf1' : '#3a4256'}" stroke-width="${walked || ahead ? 3 : 2}"${walked || ahead ? '' : ' stroke-dasharray="4 5"'} stroke-linecap="round"/>`;
      }
      const color = KIND_COLOR[node.kind];
      const cls = ['node', done ? (f === here ? 'here' : 'done') : next ? 'open' : f < run.path.length ? 'missed' : 'later'].join(' ');
      const iconName = KIND_ICON[node.kind];
      nodes +=
        `<g class="${cls}" data-index="${node.index}"${next ? ' role="button" tabindex="0"' : ''} aria-label="${KIND_NAME[node.kind]}">` +
        `<circle cx="${a.x}" cy="${a.y}" r="27" fill="transparent"/>` +
        `<circle class="disc" cx="${a.x}" cy="${a.y}" r="${node.kind === 'boss' ? 21 : 18}" fill="#1c2029" stroke="${color}" stroke-width="2.5"/>` +
        (iconName ? iconAt(iconName, a.x - 9, a.y - 9, 18, color) : `<text x="${a.x}" y="${a.y + 1}" font-size="20" font-weight="800" text-anchor="middle" dominant-baseline="central" fill="${color}">?</text>`) +
        `<text class="node-name" x="${a.x}" y="${a.y + (node.kind === 'boss' ? 35 : 32)}" font-size="10.5" text-anchor="middle" fill="#9aa3b5" stroke="#1c2029" stroke-width="4" paint-order="stroke">${KIND_NAME[node.kind]}</text>` +
        '</g>';
    }
    lines += `<text x="6" y="${32 + f * ROW}" font-size="10.5" dominant-baseline="central" fill="#6b7386">${f + 1}</text>`;
  }
  const height = 32 + (floors.length - 1) * ROW + 46;
  return `<svg viewBox="0 0 ${MAP_W} ${height}" class="map-svg" role="img" aria-label="The map">${lines}${nodes}</svg>`;
}

function piecesPanel(ctx: RunCtx): HTMLElement {
  const { run, defs } = ctx;
  return h(
    'details',
    { class: 'panel owned' },
    h('summary', {}, run.players > 1 ? 'The party\'s pieces' : 'Your pieces'),
    run.board.benches.map((_, owner) => {
      const mine = ownedPieces(run, defs, owner);
      const used = mine.filter((p) => p.placed).length;
      return h(
        'div',
        { class: 'owned-block', style: `--pc:${OWNER_COLOR[owner]}` },
        h('div', { class: 'fine' }, `${run.players > 1 ? `Player ${owner + 1}: ` : ''}${mine.length} piece${mine.length === 1 ? '' : 's'}, ${used} on the board`),
        h(
          'div',
          { class: 'owned-row' },
          mine.map((p) => h('span', { class: `owned-piece${p.placed ? '' : ' spare'}`, title: p.def.name, html: pieceSvg(p.def, 0, owner, 14) })),
        ),
      );
    }),
  );
}

function mapScreen(ctx: RunCtx): HTMLElement[] {
  const { run, content } = ctx;
  const open = reachable(run.map, run.path);
  const wrap = h('div', {
    class: 'map-wrap',
    html: mapSvg(run),
    onclick: (e: Event) => {
      const node = (e.target as Element).closest('.node.open');
      if (node) ctx.act((r) => travel(r, content, Number(node.getAttribute('data-index'))));
    },
  });
  const kinds = [...new Set(run.map.floors.flat().map((n) => n.kind))];
  return [
    h('header', { class: 'top' }, h('h1', {}, 'The map'), h('span', { class: 'fine' }, `Run ${run.seed}`)),
    statusStrip(run),
    h(
      'section',
      { class: 'panel map-panel' },
      h('p', { class: 'fine' }, run.path.length === 0 ? 'Choose where to start. Then follow the paths down to the boss.' : open.length > 1 ? 'Choose where to go next. The bright paths lead on from where you are.' : 'One path leads on from here.'),
      wrap,
    ),
    h(
      'details',
      { class: 'panel legend' },
      h('summary', {}, 'What the places are'),
      h('ul', {}, kinds.map((kind) => h('li', {}, h('strong', { style: `color:${KIND_COLOR[kind]}` }, KIND_NAME[kind]), ` ${KIND_ABOUT[kind]}`))),
    ),
    piecesPanel(ctx),
    h('div', { class: 'dock' }, ctx.message ? h('div', { class: 'message', role: 'status' }, ctx.message) : null, h('div', { class: 'actions' }, h('button', { type: 'button', onclick: ctx.home }, 'Leave for now'))),
  ];
}

// ---- rewards --------------------------------------------------------------

function boardPeek(ctx: RunCtx): HTMLElement {
  const { run, defs, content } = ctx;
  const steps = resolveChain(run.board, defs, content.rules, NOTHING);
  return h(
    'details',
    { class: 'panel board-panel peek' },
    h('summary', {}, 'Look at the board'),
    h('div', {
      class: 'board-wrap',
      html: boardSvg(run.board, defs, { intent: NOTHING, steps, links: linksOf(run.board, defs), selected: null, legal: [], chargeBonus: (c) => chargeBonus(c, content.rules), locked: run.locked }),
    }),
  );
}

function rewardScreen(ctx: RunCtx): HTMLElement[] {
  const { run, defs, content } = ctx;
  return [
    h('header', { class: 'top' }, h('h1', {}, run.players > 1 ? 'A piece each' : 'Choose a piece')),
    statusStrip(run),
    ...run.offers!.map((list, player) =>
      h(
        'section',
        { class: 'panel reward', style: `--pc:${OWNER_COLOR[player]}` },
        h('h2', {}, run.players > 1 ? `Player ${player + 1}` : 'Take one, or none'),
        list === null
          ? h('p', { class: 'fine' }, 'Has chosen.')
          : [
              ...list.map((def, i) =>
                pieceCard(defs[def], player, h('button', { type: 'button', class: 'primary', onclick: () => ctx.act((r) => pickReward(r, content, player, i)) }, 'Take')),
              ),
              h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => ctx.act((r) => pickReward(r, content, player, null)) }, 'Take none')),
            ],
      ),
    ),
    boardPeek(ctx),
    piecesPanel(ctx),
    ctx.message ? h('div', { class: 'dock' }, h('div', { class: 'message', role: 'status' }, ctx.message)) : null,
  ].filter((x): x is HTMLElement => x !== null);
}

// ---- events ---------------------------------------------------------------

function eventScreen(ctx: RunCtx): HTMLElement[] {
  const { run, defs, content } = ctx;
  const event = content.events.find((e) => e.id === run.event!.id)!;
  const chosen = run.event!.chosen;
  const who = (player: number) => (run.players > 1 ? `Player ${player + 1}` : 'You');
  const body =
    chosen === null
      ? h(
          'div',
          { class: 'choices' },
          event.choices.map((choice, i) => {
            const cost = choiceCost(run, choice);
            const short = cost > run.coins;
            return h(
              'button',
              { type: 'button', class: 'choice-button', disabled: short, onclick: () => ctx.act((r) => chooseEvent(r, content, i)) },
              h('strong', {}, choice.label),
              h('span', {}, effectsText(choice.effects, run)),
              short ? h('span', { class: 'bad' }, `You have ${run.coins} coins.`) : null,
            );
          }),
        )
      : h(
          'div',
          { class: 'outcome' },
          h('p', {}, event.choices[chosen].outcome),
          run.event!.changes.length > 0
            ? h(
                'ul',
                { class: 'changes' },
                run.event!.changes.map((x) => {
                  const def = defs[x.def] ?? content.defs[x.def];
                  const name = def ? (def.rare ? `★ ${def.name}` : def.name) : 'a piece';
                  const solo = run.players === 1;
                  return h(
                    'li',
                    { class: x.change === 'gained' ? 'good' : 'bad' },
                    def ? h('span', { class: 'change-shape', html: pieceSvg(def, 0, x.player, 14) }) : null,
                    h('span', {}, `${who(x.player)} ${x.change === 'gained' ? (solo ? 'gain' : 'gains') : solo ? 'lose' : 'loses'} ${name}${def && x.change === 'gained' ? `: ${def.effects.map(effectText).join(', ').toLowerCase()}` : ''}.`),
                  );
                }),
              )
            : null,
        );
  return [
    h('header', { class: 'top' }, h('h1', {}, event.name)),
    statusStrip(run),
    h('section', { class: 'panel event' }, h('p', { class: 'event-text' }, event.text), body),
    piecesPanel(ctx),
    h(
      'div',
      { class: 'dock' },
      ctx.message ? h('div', { class: 'message', role: 'status' }, ctx.message) : null,
      chosen !== null ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: () => ctx.act((r) => leave(r, content)) }, 'Move on')) : null,
    ),
  ];
}

// ---- the shop -------------------------------------------------------------

function shopScreen(ctx: RunCtx): HTMLElement[] {
  const { run, defs, content } = ctx;
  const shop = run.shop!;
  const buyer = Math.min(ctx.buyer, run.players - 1);
  const heal = healCost(run, content);
  const healBy = Math.floor((run.maxHealth * content.run.shop.heal.percent) / 100);
  const fee = freeCost(run, content);
  const left = shop.stock.filter((item) => item !== null).length;
  return [
    h('header', { class: 'top' }, h('h1', {}, 'Shop')),
    statusStrip(run),
    h(
      'section',
      { class: 'panel shop', style: `--pc:${OWNER_COLOR[buyer]}` },
      h('h2', {}, 'Pieces for sale'),
      run.players > 1
        ? h(
            'div',
            { class: 'choice' },
            h('span', { class: 'choice-label' }, 'Buying for'),
            h(
              'div',
              { class: 'segmented', role: 'group', 'aria-label': 'Buying for' },
              run.board.benches.map((_, player) =>
                h('button', { type: 'button', class: player === buyer ? 'on' : '', 'aria-pressed': String(player === buyer), onclick: () => ctx.setBuyer(player) }, `P${player + 1}`),
              ),
            ),
          )
        : null,
      left === 0 ? h('p', { class: 'fine' }, 'Sold out.') : null,
      shop.stock.map((item, i) =>
        item === null
          ? null
          : pieceCard(
              defs[item.def],
              buyer,
              h(
                'button',
                { type: 'button', class: 'primary price', disabled: item.price > run.coins, onclick: () => ctx.act((r) => buy(r, content, i, buyer)) },
                icon('coin'),
                String(item.price),
              ),
            ),
      ),
    ),
    h(
      'section',
      { class: 'panel' },
      h('h2', {}, 'Patch up'),
      h(
        'div',
        { class: 'service' },
        h('span', {}, shop.healed ? 'The shop has no more to give.' : run.health >= run.maxHealth ? 'The party is at full health.' : `Heal ${Math.min(healBy, run.maxHealth - run.health)} health.`),
        h(
          'button',
          { type: 'button', class: 'price', disabled: shop.healed || run.health >= run.maxHealth || heal > run.coins, onclick: () => ctx.act((r) => buyHeal(r, content)) },
          icon('coin'),
          String(heal),
        ),
      ),
    ),
    h(
      'details',
      { class: 'panel sell' },
      h('summary', {}, run.mode === 'fixed' ? 'Sell pieces, or free ones fixed to the board' : 'Sell pieces'),
      run.mode === 'fixed'
        ? h('p', { class: 'fine' }, `A piece with a pin has been through a fight on the board and stays where it is. The shop will take one off for ${fee} coins, and it becomes a spare piece again. The fee goes up by ${content.run.shop.free.step} each time.`)
        : h('p', { class: 'fine' }, 'A piece sells for half its price. Spare pieces cost nothing to keep.'),
      run.board.benches.map((_, owner) =>
        h(
          'div',
          { class: 'owned-block', style: `--pc:${OWNER_COLOR[owner]}` },
          run.players > 1 ? h('div', { class: 'fine' }, `Player ${owner + 1}`) : null,
          h(
            'div',
            { class: 'sell-list' },
            ownedPieces(run, defs, owner).map((p) =>
              h(
                'div',
                { class: 'sell-item' },
                h('span', { html: pieceSvg(p.def, 0, owner, 14) }),
                h('span', { class: 'sell-name' }, p.def.rare ? `★ ${p.def.name}` : p.def.name, h('span', { class: 'fine' }, p.locked ? ' fixed' : p.placed ? ' on the board' : ' spare')),
                p.locked
                  ? h('button', { type: 'button', class: 'price', disabled: fee > run.coins, onclick: () => ctx.act((r) => freePiece(r, content, p.uid)) }, 'Free ', icon('coin'), String(fee))
                  : h('button', { type: 'button', class: 'price', onclick: () => ctx.act((r) => sell(r, content, p.uid)) }, 'Sell +', String(sellPrice(p.def, content))),
              ),
            ),
          ),
        ),
      ),
    ),
    boardPeek(ctx),
    h(
      'div',
      { class: 'dock' },
      ctx.message ? h('div', { class: 'message', role: 'status' }, ctx.message) : null,
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: () => ctx.act((r) => leave(r, content)) }, 'Leave the shop')),
    ),
  ];
}

// ---- the end --------------------------------------------------------------

function endScreen(ctx: RunCtx): HTMLElement[] {
  const { run } = ctx;
  const won = run.phase === 'won';
  const node = run.map.floors[run.path.length - 1]?.[run.path[run.path.length - 1]];
  return [
    h('header', { class: 'top' }, h('h1', {}, won ? 'The run is won' : 'The run is over'), h('span', { class: 'fine' }, `Run ${run.seed}`)),
    h(
      'section',
      { class: `result panel ${won ? 'won' : 'lost'}` },
      h('h2', {}, won ? 'The boss is down' : `The party fell on floor ${floorOf(run)} of ${run.map.floors.length}`),
      h(
        'p',
        {},
        won
          ? `You finished with ${run.health} of ${run.maxHealth} health, ${run.coins} coins and ${Object.keys(run.board.pieces).length} pieces, after ${run.fightsWon} fights.`
          : `It was ${node ? (node.kind === 'boss' ? 'the boss' : node.kind === 'elite' ? 'a hard fight' : 'a fight') : 'a fight'}. You had won ${run.fightsWon} fight${run.fightsWon === 1 ? '' : 's'} and owned ${Object.keys(run.board.pieces).length} pieces.`,
      ),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: ctx.newRun }, 'New run'), h('button', { type: 'button', onclick: ctx.home }, 'Home')),
    ),
    h('section', { class: 'panel map-panel' }, h('div', { class: 'map-wrap', html: mapSvg(run) })),
  ];
}

export function runScreen(ctx: RunCtx): HTMLElement[] {
  switch (ctx.run.phase) {
    case 'reward':
      return rewardScreen(ctx);
    case 'event':
      return eventScreen(ctx);
    case 'shop':
      return shopScreen(ctx);
    case 'won':
    case 'lost':
      return endScreen(ctx);
    default:
      return mapScreen(ctx);
  }
}
