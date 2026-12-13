// The screens of a run that are not a fight: the map, rewards, events, the
// shop and the end. They hold no rules: they show a run and pass choices back.

import { baseOf, cannotPay, choiceCost, classOf, classOfPiece, encounterEnemy, floorCount, freeCost, healCost, linksOf, mayTake, NO_MARKS, onLastFloor, reachable, partyCoins, rerollCost, resolveChain, sellPrice, shopHeals, stillToBuy } from '../rules';
import type { Action, Content, Defs, NodeKind, PieceDef, Run } from '../rules';
import { h, isWide } from './dom';
import { boardSvg, CELL, foeColor, INK, MARGIN, OWNER_COLOR, pieceSvg } from './draw';
import { markPlace } from './feel';
import { iconAt } from './icons';
import { coinCounter, coinsBeside, effectsText, icon, keywordChip, menuButton, messageLine, ownedPieces, pieceCard, pieceName } from './parts';
import { effectText, KEYWORDS, whereText } from './text';

export interface RunCtx {
  run: Run;
  content: Content;
  defs: Defs;
  /** The player the shop is selling to. */
  buyer: number;
  message: string | null;
  /**
   * The seat this device plays, when each player has their own device. Null
   * when every seat is played on this screen.
   */
  seat: number | null;
  /** What each player is called. */
  names: string[];
  /** A line saying which steps players have asked for and who is still to agree. Null when nothing is waiting. */
  waiting: HTMLElement | null;
  /** True when this device's player has asked for this step and is waiting for the others. */
  asked(action: Action): boolean;
  /** Ask the rules to do something to the run. */
  act(action: Action): void;
  setBuyer(player: number): void;
  home(): void;
  newRun(): void;
  /**
   * On the map and in the starting shop the party can arrange its board. The app supplies the board and
   * spare pieces that can be worked on, and the detail card for the dock.
   */
  workbench?: { board: HTMLElement[]; detail: HTMLElement | null };
}

export const KIND_NAME: Record<NodeKind, string> = { fight: 'Fight', elite: 'Hard fight', event: 'Event', shop: 'Shop', rest: 'Rest', boss: 'Boss' };
const KIND_ABOUT: Record<NodeKind, string> = {
  fight: 'An ordinary enemy. Win for coins and a new piece each.',
  elite: 'A tougher enemy. Win for more coins, and one of the pieces on offer is rare.',
  event: 'Something on the road, with a choice to make.',
  shop: 'Buy pieces, and sell ones you do not use.',
  rest: 'Heal, or train to raise max health.',
  boss: 'Beat it to climb to the next floor.',
};
/** What the boss at the top of the last floor is. */
const LAST_BOSS_ABOUT = 'The last boss. Beat it to win the run.';
const KIND_COLOR: Record<NodeKind, string> = { fight: '#ff8a3d', elite: '#f03e5a', event: '#b88cff', shop: '#ffd23f', rest: '#7df2a8', boss: '#ffffff' };
const KIND_ICON: Record<NodeKind, 'damage' | 'thorns' | 'shop' | 'rest' | 'boss' | null> = { fight: 'damage', elite: 'thorns', event: null, shop: 'shop', rest: 'rest', boss: 'boss' };

/**
 * Where the party stands: floor, stop and mode on the left, health and coins as
 * counters on the right. Shown at the top of every screen of a run. The coins are
 * `coinsOf`'s: this device's player online, or the player acting on one device; with
 * null and several players, each player's (`coinCounter`).
 */
export function statusStrip(run: Run, content: Content, showHealth = true, coinsOf: number | null = null): HTMLElement {
  const where = whereText(run, floorCount(content));
  const mode = run.mode === 'fixed' ? 'Pieces stay put' : 'Pieces can move';
  return h(
    'div',
    { class: 'run-strip', 'data-vt': 'strip' },
    h(
      'div',
      { class: 'strip-where' },
      h('strong', {}, run.shop?.start ? 'Setting out' : where.floor),
      h('span', {}, run.shop?.start || !where.stop ? mode : `${where.stop} · ${mode}`),
    ),
    h(
      'div',
      { class: 'strip-pills' },
      showHealth ? h('span', { class: 'pill strip-health', title: 'Party health' }, icon('heart'), `${run.health} / ${run.maxHealth}`) : null,
      coinCounter(run, coinsOf),
    ),
  );
}

/**
 * The party's health as a bar, made like the party's bar in a fight, above an event's choices (the owner's words of
 * 2026-12-12: "You need to be able to see your health at rest sites"). On those screens it takes the strip's pill's place.
 */
function healthMeter(run: Run): HTMLElement {
  const share = Math.max(0, Math.min(100, Math.floor((run.health * 100) / Math.max(1, run.maxHealth))));
  return h(
    'div',
    { class: 'health-meter', role: 'meter', 'aria-label': 'Party health', 'aria-valuemin': 0, 'aria-valuemax': run.maxHealth, 'aria-valuenow': run.health, title: 'Party health' },
    icon('heart'),
    h('div', { class: 'bar party-bar' }, h('div', { class: 'fill', style: `width:${share}%` }), h('span', { class: 'bar-text' }, `${run.health} / ${run.maxHealth}`)),
  );
}

// ---- the map --------------------------------------------------------------

const ROW = 62;
const MAP_W = 340;

/**
 * The map as chunky discs on a dark panel, drawn from the bottom up: the party
 * starts on the bottom row and climbs to the boss at the top, as the owner
 * asked. The path walked is a solid white
 * line, the ways on from here are dotted in yellow, and the places the party
 * can go next carry a "Go" tag.
 */
function mapSvg(run: Run): string {
  // This floor's map only. Stop 1 is the bottom row and the floor's boss is the top one.
  const floors = run.map.stops;
  const rowY = (f: number) => 40 + (floors.length - 1 - f) * ROW;
  const at = (f: number, i: number) => ({ x: Math.round(18 + ((MAP_W - 18) * (i + 1)) / (floors[f].length + 1)), y: rowY(f) });
  const open = reachable(run.map, run.path);
  const here = run.path.length - 1;
  const height = 40 + (floors.length - 1) * ROW + 44;
  const tag = (x: number, y: number, text: string, fill: string) => {
    const w = text.length * 7 + 16;
    return `<rect x="${x + 26}" y="${y - 10}" width="${w}" height="20" rx="10" fill="${fill}" stroke="${INK}" stroke-width="2.5"/><text x="${x + 26 + w / 2}" y="${y + 0.5}" font-size="11" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${INK}">${text}</text>`;
  };
  let far = '';
  let near = '';
  let nodes = '';
  for (let f = 0; f < floors.length; f++) {
    for (const node of floors[f]) {
      const a = at(f, node.index);
      const done = run.path[f] === node.index;
      const next = f === run.path.length && open.includes(node.index);
      const missed = f < run.path.length && !done;
      for (const j of node.next) {
        const b = at(f + 1, j);
        const line = `x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke-linecap="round"`;
        if (done && run.path[f + 1] === j) near += `<line ${line} stroke="${INK}" stroke-width="10"/><line ${line} stroke="#ffffff" stroke-width="5"/>`;
        else if (done && f === here) near += `<line ${line} stroke="#ffd23f" stroke-width="5" stroke-dasharray="1 10"/>`;
        else far += `<line ${line} stroke="#5b64c9" stroke-width="3" stroke-dasharray="1 8"/>`;
      }
      const r = node.kind === 'boss' ? 23 : 18;
      const iconName = KIND_ICON[node.kind];
      const mark = missed ? '#8e96e6' : node.kind === 'boss' ? '#f03e5a' : INK;
      nodes +=
        `<g class="node${next ? ' open' : ''}" data-index="${node.index}"${next ? ' role="button" tabindex="0"' : ''} aria-label="${KIND_NAME[node.kind]}">` +
        `<circle cx="${a.x}" cy="${a.y}" r="29" fill="transparent"/>` +
        (next ? `<circle class="beckon" cx="${a.x}" cy="${a.y + 2}" r="${r + 6}" fill="none" stroke="#ffd23f" stroke-width="3.5"/>` : '') +
        (missed
          ? `<circle cx="${a.x}" cy="${a.y}" r="${r}" fill="#2f358c" stroke="${INK}" stroke-width="2.5"/>`
          : `<circle cx="${a.x}" cy="${a.y + 4}" r="${r}" fill="${INK}"/><circle cx="${a.x}" cy="${a.y}" r="${r}" fill="${KIND_COLOR[node.kind]}" stroke="${INK}" stroke-width="3"/>`) +
        (iconName
          ? iconAt(iconName, a.x - 9, a.y - 9, 18, mark)
          : `<text x="${a.x}" y="${a.y + 1}" font-size="21" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${mark}">?</text>`) +
        (done && f === here ? tag(a.x, a.y, 'You', '#ffffff') : '') +
        (next ? tag(a.x, a.y, 'Go', '#ffd23f') : '') +
        (node.kind === 'boss'
          ? ''
          : `<text x="${a.x}" y="${a.y + r + 16}" font-size="11" font-weight="${next ? 700 : 500}" text-anchor="middle" fill="${missed ? '#aab1f2' : '#ffffff'}" stroke="#1b1f5e" stroke-width="4" paint-order="stroke">${KIND_NAME[node.kind]}</text>`) +
        '</g>';
    }
    // Each stop is numbered; the boss's row is not a stop.
    if (f < floors.length - 1) far += `<text x="15" y="${rowY(f)}" font-size="11" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="#aab1f2">${f + 1}</text>`;
  }
  return (
    `<svg viewBox="0 0 ${MAP_W} ${height}" class="map-svg" role="img" aria-label="The map">` +
    `<rect x="1.5" y="1.5" width="${MAP_W - 3}" height="${height - 3}" rx="16" fill="#1b1f5e" stroke="${INK}" stroke-width="3"/>${far}${near}${nodes}</svg>`
  );
}

function piecesPanel(ctx: RunCtx): HTMLElement {
  const { run, defs, content } = ctx;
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
        h('div', { class: 'fine' }, `${run.players > 1 ? `${ctx.names[owner]}, ` : ''}${classOf(run, content, owner)?.name ?? ''}: ${mine.length} piece${mine.length === 1 ? '' : 's'}, ${used} on the board`),
        h(
          'div',
          { class: 'owned-row' },
          mine.map((p) => h('span', { class: `owned-piece${p.placed ? '' : ' spare'}`, 'data-def': p.def.id, 'data-vt': `p-${p.def.id}`, 'data-vt-rank': 2, role: 'img', 'aria-label': p.def.name, html: pieceSvg(p.def, 0, 14) })),
        ),
      );
    }),
  );
}

function mapScreen(ctx: RunCtx): HTMLElement[] {
  const { run } = ctx;
  const open = reachable(run.map, run.path);
  const wrap = h('div', {
    class: 'map-wrap',
    html: mapSvg(run),
    onclick: (e: Event) => {
      const node = (e.target as Element).closest('.node.open');
      if (!node) return;
      const index = Number(node.getAttribute('data-index'));
      // The place opens into what is there (feel.ts): a disc of its colour over it, for the transition.
      const kind = run.map.stops[run.path.length]?.find((n) => n.index === index)?.kind;
      if (kind) markPlace(node.querySelector('circle[r="18"], circle[r="23"]') ?? node, KIND_COLOR[kind]);
      ctx.act({ kind: 'travel', index });
    },
  });
  const kinds = [...new Set(run.map.stops.flat().map((n) => n.kind))];
  const about = (kind: NodeKind) => (kind === 'boss' && onLastFloor(run, ctx.content) ? LAST_BOSS_ABOUT : KIND_ABOUT[kind]);
  return [
    h('header', { class: 'top' }, menuButton(ctx.home, ctx.seat !== null), h('h1', {}, 'The map'), h('span', { class: 'fine' }, `Run ${run.seed}`)),
    statusStrip(run, ctx.content, true, ctx.seat),
    h(
      'section',
      { class: 'panel map-panel' },
      h('p', { class: 'fine' }, run.path.length === 0 ? 'Choose where to start.' : open.length > 1 ? 'Choose where to go next.' : 'One path leads on from here.'),
      wrap,
    ),
    h(
      'details',
      { class: 'panel legend' },
      h('summary', {}, 'What the places are'),
      h('ul', {}, kinds.map((kind) => h('li', {}, h('span', { class: 'legend-dot', style: `background:${KIND_COLOR[kind]}` }), h('span', {}, h('strong', {}, KIND_NAME[kind]), ` ${about(kind)}`)))),
    ),
    ...(ctx.workbench ? ctx.workbench.board : [boardPeek(ctx), piecesPanel(ctx)]),
    h(
      'div',
      { class: 'dock' },
      messageLine(ctx.message),
      ctx.waiting,
      ctx.workbench?.detail ?? null,
    ),
  ];
}

/** The board as it stands, to look at: on the screens where it cannot be arranged. */
function boardPeek(ctx: RunCtx): HTMLElement {
  const { run, defs, content } = ctx;
  const steps = resolveChain(run.board, defs, content.rules);
  return h(
    'details',
    { class: 'panel board-panel peek', open: isWide() },
    h('summary', {}, run.players > 1 ? 'Look at the party\'s board' : 'Look at your board'),
    h('div', {
      class: 'board-wrap',
      // The party's board slides between screens where it is open to look at (feel.ts).
      'data-vt': isWide() ? 'board' : null,
      html: boardSvg(run.board, defs, { marks: NO_MARKS, steps, links: linksOf(run.board, defs), selected: null, locked: run.locked }),
    }),
  );
}

// ---- rewards --------------------------------------------------------------

/**
 * After beating a floor's boss, until the party moves on: three short lines
 * saying the party is healed, the board has a new row, and the next floor begins.
 */
function climbNote(ctx: RunCtx): HTMLElement | null {
  const { run } = ctx;
  if (!run.climb) return null;
  return h('section', { class: 'panel climb' }, h('h2', {}, `Floor ${run.floor - 1} cleared`), climbList(run.health >= run.maxHealth, run.climb.healed, run.climb.rows, run.floor));
}

/** "Healed to full", "+1 board row" (with the icon for rows) and "Floor 2 begins", as a short list. Also on the fight's result, before the climb. */
export function climbList(full: boolean, healed: number, rows: number, floor: number): HTMLElement {
  return h(
    'ul',
    { class: 'climb-list' },
    h('li', {}, icon('heart'), full ? 'Healed to full' : `Healed ${healed}`),
    rows > 0 ? h('li', {}, icon('across'), `+${rows} board row${rows > 1 ? 's' : ''}`) : null,
    h('li', {}, `Floor ${floor} begins`),
  );
}

function rewardScreen(ctx: RunCtx): HTMLElement[] {
  const { run, defs, content } = ctx;
  return [
    h('header', { class: 'top' }, menuButton(ctx.home, ctx.seat !== null), h('h1', {}, run.players > 1 ? 'A piece each' : 'Choose a piece')),
    statusStrip(run, content, true, ctx.seat),
    climbNote(ctx),
    ...run.offers!.map((list, player) =>
      h(
        'section',
        { class: 'panel reward', style: `--pc:${OWNER_COLOR[player]}` },
        h(
          'h2',
          {},
          run.players > 1 ? `${ctx.names[player]}, ${classOf(run, content, player)?.name ?? ''}` : 'Take one, or skip',
          // On one device, each player's coins beside their name, since a skip pays the player who skips.
          run.players > 1 && ctx.seat === null ? coinsBeside(run.purses[player]) : null,
        ),
        list === null
          ? h('p', { class: 'fine' }, 'Has chosen.')
          : ctx.seat !== null && ctx.seat !== player
          ? h('p', { class: 'fine' }, `Choosing from ${list.map((def) => defs[def].name).join(', ')}.`)
          : [
              // The beaten enemy's own piece comes last, in its trophy frame (the owner's decision, 2026-12-12).
              ...list
                .map((def, i) => ({ def, i }))
                .sort((a, b) => Number(defs[a.def].enemy !== undefined) - Number(defs[b.def].enemy !== undefined) || a.i - b.i)
                .map(({ def, i }) => trophy(ctx, defs[def], pieceCard(defs[def], player, h('button', { type: 'button', class: 'primary', onclick: () => ctx.act({ kind: 'pickReward', player, choice: i }) }, 'Take')))),
              h('div', { class: 'row' }, skipButton(ctx, player)),
            ],
      ),
    ),
    boardPeek(ctx),
    piecesPanel(ctx),
    ctx.message ? h('div', { class: 'dock' }, messageLine(ctx.message)) : null,
  ].filter((x): x is HTMLElement => x !== null);
}

/**
 * An enemy's own piece in a reward is framed as its trophy, in the enemy's colour, with a tab that says whom it was won
 * from (the owner's decision of 2026-12-12: the frame shows where the piece comes from; tooltips stay as they are).
 */
function trophy(ctx: RunCtx, def: PieceDef, card: HTMLElement): HTMLElement {
  if (!def.enemy) return card;
  const name = ctx.content.enemies.find((e) => e.id === def.enemy)?.name;
  card.classList.add('trophy');
  card.style.setProperty('--foe', foeColor(def.enemy));
  card.prepend(h('span', { class: 'trophy-tag' }, name ? `Won from ${name}` : 'Trophy'));
  return card;
}

/** Taking none of the offered pieces: "Skip", with what a skip pays the player when it pays anything. */
function skipButton(ctx: RunCtx, player: number): HTMLElement {
  const coins = ctx.content.run.rewards.skipCoins;
  const act = () => ctx.act({ kind: 'pickReward', player, choice: null });
  return coins > 0
    ? h('button', { type: 'button', class: 'price', onclick: act }, 'Skip', icon('coin'), `+${coins}`)
    : h('button', { type: 'button', onclick: act }, 'Skip');
}

// ---- events ---------------------------------------------------------------

/**
 * Under a choice that someone cannot pay for: "You have 6 coins." alone; with several,
 * "Ann has 6 coins." or "Ann and Bo do not have 15 coins."
 */
function shortLine(run: Run, names: string[], broke: number[], cost: number): string {
  if (run.players === 1) return `You have ${run.purses[0]} coins.`;
  if (broke.length === 1) return `${names[broke[0]]} has ${run.purses[broke[0]]} coins.`;
  const who = broke.map((p) => names[p]);
  return `${who.slice(0, -1).join(', ')} and ${who[who.length - 1]} do not have ${cost} coins.`;
}

function eventScreen(ctx: RunCtx): HTMLElement[] {
  const { run, defs, content } = ctx;
  const event = content.events.find((e) => e.id === run.event!.id)!;
  const chosen = run.event!.chosen;
  const who = (player: number) => (run.players > 1 ? ctx.names[player] : 'You');
  const body =
    chosen === null
      ? h(
          'div',
          { class: 'choices' },
          event.choices.map((choice, i) => {
            // Each player pays their share, so the choice waits on whoever cannot.
            const cost = choiceCost(choice);
            const broke = cannotPay(run, choice);
            const short = broke.length > 0;
            return h(
              'button',
              { type: 'button', class: `choice-button${ctx.asked({ kind: 'chooseEvent', index: i }) ? ' asked' : ''}`, disabled: short, onclick: () => ctx.act({ kind: 'chooseEvent', index: i }) },
              h('strong', {}, choice.label),
              h('span', {}, effectsText(choice.effects, run)),
              short ? h('span', { class: 'bad' }, shortLine(run, ctx.names, broke, cost)) : null,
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
                  const def = defs[x.def] ?? content.defs[baseOf(x.def)];
                  const name = def ? pieceName(def) : 'a piece';
                  const solo = run.players === 1;
                  return h(
                    'li',
                    { class: x.change === 'gained' ? 'good' : 'bad' },
                    def ? h('span', { class: 'change-shape', 'data-def': def.id, 'data-vt': `p-${def.id}`, 'data-vt-rank': 2, html: pieceSvg(def, 0, 14) }) : null,
                    h('span', {}, `${who(x.player)} ${x.change === 'gained' ? (solo ? 'gain' : 'gains') : solo ? 'lose' : 'loses'} ${name}${def && x.change === 'gained' ? `: ${def.effects.map(effectText).join(', ').toLowerCase()}` : ''}.`),
                  );
                }),
              )
            : null,
        );
  return [
    // The event's name is on a sticker, so the way back to the menu has a row of its own above it.
    h('div', { class: 'top' }, menuButton(ctx.home, ctx.seat !== null)),
    h('header', { class: 'top sticker' }, h('h1', {}, event.name)),
    // The party's health is a bar beside the choices here, so the strip leaves out its pill (as in a fight).
    statusStrip(run, content, false, ctx.seat),
    h('section', { class: 'panel event', 'data-vt': 'place' }, h('p', { class: 'event-text' }, event.text), healthMeter(run), body),
    boardPeek(ctx),
    piecesPanel(ctx),
    h(
      'div',
      { class: 'dock' },
      messageLine(ctx.message),
      ctx.waiting,
      chosen !== null ? h('div', { class: 'actions' }, h('button', { type: 'button', class: `primary${ctx.asked({ kind: 'leave' }) ? ' asked' : ''}`, onclick: () => ctx.act({ kind: 'leave' }) }, 'Move on')) : null,
    ),
  ];
}

// ---- the shop -------------------------------------------------------------

function shopScreen(ctx: RunCtx): HTMLElement[] {
  const { run, defs, content } = ctx;
  const shop = run.shop!;
  const buyer = ctx.seat ?? Math.min(ctx.buyer, run.players - 1);
  const heal = healCost(run, content);
  const healBy = Math.floor((run.maxHealth * content.run.shop.heal.percent) / 100);
  const fee = freeCost(run, content);
  // In the starting shop each player has a shelf of their own; elsewhere the party shares one.
  const onShelf = (item: { player?: number } | null): boolean => item !== null && (item.player === undefined || item.player === buyer);
  const left = shop.stock.filter(onShelf).length;
  const reroll = rerollCost(run, content, buyer);
  return [
    h('header', { class: 'top' }, menuButton(ctx.home, ctx.seat !== null), h('h1', {}, shop.start ? 'Choose your first pieces' : 'Shop')),
    statusStrip(run, content, true, buyer),
    h(
      'section',
      { class: 'panel shop', style: `--pc:${OWNER_COLOR[buyer]}`, 'data-vt': 'place' },
      h('h2', {}, 'Pieces for sale'),
      run.players > 1 && ctx.seat === null
        ? h(
            'div',
            { class: 'choice' },
            h('span', { class: 'choice-label' }, 'Buying for'),
            h(
              'div',
              { class: 'segmented', role: 'group', 'aria-label': 'Buying for' },
              run.board.benches.map((_, player) =>
                h(
                  'button',
                  { type: 'button', class: player === buyer ? 'on' : '', 'aria-pressed': String(player === buyer), onclick: () => ctx.setBuyer(player) },
                  `P${player + 1}`,
                  // What each player has, so the one buying can see it before choosing them.
                  coinsBeside(run.purses[player]),
                ),
              ),
            ),
          )
        : null,
      left === 0 ? h('p', { class: 'fine' }, 'Sold out.') : null,
      // The cards on offer, all as tall as the tallest.
      h(
        'div',
        { class: 'shelf' },
        shop.stock.map((item, i) =>
          item === null || !onShelf(item)
            ? null
            : named(
                `card-${item.def}`,
                pieceCard(
                defs[item.def],
                buyer,
                h(
                  'button',
                  { type: 'button', class: 'primary price', disabled: item.price > run.purses[buyer] || !mayTake(run, content, item.def, buyer), onclick: () => ctx.act({ kind: 'buy', index: i, player: buyer }) },
                  icon('coin'),
                  String(item.price),
                ),
                // Another class's piece: say who it is for.
                mayTake(run, content, item.def, buyer) ? null : h('span', { class: 'fine for-class' }, `For a ${classOfPiece(content, item.def)!.name}`),
                ),
              ),
        ),
      ),
      left > 0
        ? h(
            'div',
            { class: 'service reroll' },
            h('button', { type: 'button', class: 'price', disabled: reroll > run.purses[buyer], onclick: () => ctx.act({ kind: 'reroll', player: buyer }) }, 'Reroll', icon('coin'), String(reroll)),
          )
        : null,
    ),
    // Shops sell healing only when the run's rules give them some to sell.
    ...(shopHeals(content)
      ? [
          h(
            'section',
            { class: 'panel patch' },
            h('h2', {}, 'Patch up'),
            h(
              'div',
              { class: 'service' },
              h('span', {}, shop.healed ? 'The shop has no more to give.' : run.health >= run.maxHealth ? 'The party is at full health.' : `Heal ${Math.min(healBy, run.maxHealth - run.health)} health.`),
              h(
                'button',
                { type: 'button', class: 'price', disabled: shop.healed || run.health >= run.maxHealth || heal > run.purses[buyer], onclick: () => ctx.act({ kind: 'buyHeal', player: buyer }) },
                icon('coin'),
                String(heal),
              ),
            ),
          ),
        ]
      : []),
    ...[sellPanel(ctx, fee)].filter((el): el is HTMLElement => el !== null),
    // In the starting shop the pieces just bought can be put on the board, as on the map.
    ...(ctx.workbench ? ctx.workbench.board : [boardPeek(ctx)]),
    h(
      'div',
      { class: 'dock' },
      messageLine(ctx.message),
      ctx.waiting,
      ctx.workbench?.detail ?? null,
      h(
        'div',
        { class: 'actions' },
        // The rules hold the party in the starting shop until each player has bought a piece.
        h(
          'button',
          { type: 'button', class: `primary${ctx.asked({ kind: 'leave' }) ? ' asked' : ''}`, disabled: stillToBuy(run, content).length > 0, onclick: () => ctx.act({ kind: 'leave' }) },
          shop.start ? 'Set out' : 'Leave the shop',
        ),
      ),
    ),
  ];
}

/** Give an element a transition name (feel.ts): it keeps its identity, and moves, when the screen changes. */
function named(name: string, el: HTMLElement): HTMLElement {
  el.dataset.vt = name;
  return el;
}

/** Spare pieces first, then those on the board, then fixed ones. */
const sellOrder = (p: { placed: boolean; locked: boolean }): number => (p.locked ? 2 : p.placed ? 1 : 0);

/**
 * Selling, the counterpart of the pieces for sale: always open, one tile per piece. Online a player sees only
 * their own pieces, since the others' cannot be sold from this device; on one device each player has a group.
 */
function sellPanel(ctx: RunCtx, fee: number): HTMLElement | null {
  const { run, defs, content } = ctx;
  const owners = ctx.seat !== null ? [ctx.seat] : run.board.benches.map((_, owner) => owner);
  // Nothing to sell yet, as at the start of a run: no section at all.
  if (owners.every((owner) => ownedPieces(run, defs, owner).length === 0)) return null;
  const grid = (owner: number): HTMLElement => {
    const mine = ownedPieces(run, defs, owner)
      .map((p, i) => ({ p, i }))
      .sort((a, b) => sellOrder(a.p) - sellOrder(b.p) || a.i - b.i)
      .map(({ p }) => p);
    if (mine.length === 0) return h('p', { class: 'fine' }, 'No pieces to sell.');
    return h(
      'div',
      { class: 'sell-grid' },
      mine.map((p) =>
        h(
          'div',
          { class: 'sell-tile', 'data-vt': `tile-${p.def.id}` },
          h('span', { class: 'sell-pic', 'data-def': p.def.id, 'data-vt': `p-${p.def.id}`, 'data-vt-rank': 1, role: 'img', 'aria-label': p.def.name, html: pieceSvg(p.def, 0, 16) }),
          h('span', { class: 'sell-name' }, pieceName(p.def)),
          p.locked || p.placed ? h('span', { class: 'sell-tag' }, p.locked ? keywordChip(KEYWORDS.fixed) : h('span', { class: 'conn' }, 'On the board')) : null,
          p.locked
            ? h('button', { type: 'button', class: 'price', disabled: fee > run.purses[owner], onclick: () => ctx.act({ kind: 'freePiece', uid: p.uid }) }, 'Free', icon('coin'), String(fee))
            : h('button', { type: 'button', class: 'price', onclick: () => ctx.act({ kind: 'sell', uid: p.uid }) }, 'Sell', icon('coin'), String(sellPrice(p.def, content))),
        ),
      ),
    );
  };
  return h(
    'section',
    { class: 'panel sell' },
    h('h2', {}, 'Sell pieces'),
    h(
      'p',
      { class: 'fine' },
      run.mode === 'fixed'
        ? `A piece sells for half its price. A Fixed piece must be freed first: that costs ${fee} coins now, and ${content.run.shop.free.step} more each time.`
        : 'A piece sells for half its price.',
    ),
    owners.length > 1
      ? owners.map((owner) => h('div', { class: 'owned-block', style: `--pc:${OWNER_COLOR[owner]}` }, h('div', { class: 'fine' }, ctx.names[owner], ' ', coinsBeside(run.purses[owner])), grid(owner)))
      : grid(owners[0]),
  );
}

// ---- the end --------------------------------------------------------------

/**
 * The three floors as marks in a row, each with its boss's crown: beaten bosses
 * filled and ticked, the floor the run ended on marked (the crown crossed when
 * the boss won, a plain cross when the party fell before the boss), floors not
 * reached faded.
 */
function floorMarks(run: Run, content: Content): HTMLElement {
  const won = run.phase === 'won';
  const toBoss = run.encounter?.tier === 'boss';
  return h(
    'ol',
    { class: 'floor-marks' },
    content.run.floors.map((floor, i) => {
      const n = i + 1;
      const state = won || n < run.floor ? 'beaten' : n === run.floor ? 'fell' : 'ahead';
      const early = state === 'fell' && !toBoss;
      const boss = content.enemies.find((e) => e.id === floor.boss)?.name ?? 'the boss';
      const says = state === 'beaten' ? `${boss} beaten` : state === 'fell' ? (early ? 'fell before the boss' : `fell to ${boss}`) : 'not reached';
      return h(
        'li',
        { class: early ? 'fell early' : state, 'aria-label': `Floor ${n}: ${says}` },
        early
          ? h('span', { class: 'mark', 'aria-hidden': 'true' }, '✕')
          : h('span', { class: 'mark', 'aria-hidden': 'true' }, icon('boss'), state === 'beaten' ? h('span', { class: 'badge' }, '✓') : state === 'fell' ? h('span', { class: 'badge' }, '✕') : null),
        h('span', { class: 'floor-name' }, `Floor ${n}`),
      );
    }),
  );
}

function endScreen(ctx: RunCtx): HTMLElement[] {
  const { run, defs, content } = ctx;
  const won = run.phase === 'won';
  const floors = floorCount(content);
  // The fight that ended a lost run is still the run's encounter.
  const foe = won ? null : encounterEnemy(run, content);
  const line = won
    ? `All ${floors} floors climbed.`
    : run.encounter?.tier === 'boss'
      ? `Fell to ${foe?.name ?? 'the boss'}, the boss of floor ${run.floor}.`
      : `Fell to ${foe?.name ?? 'an enemy'} on floor ${run.floor}, stop ${run.path.length}.`;
  const tile = (value: string | number, label: string, mark: HTMLElement | null = null) =>
    h('li', {}, h('strong', {}, String(value)), h('span', { class: 'tile-label' }, mark, label));
  const steps = resolveChain(run.board, defs, content.rules);
  return [
    h('header', { class: 'top' }, h('h1', {}, won ? 'Run won' : 'Run over'), h('span', { class: 'fine' }, `Run ${run.seed}`)),
    h(
      'section',
      { class: `result end panel ${won ? 'won' : 'lost'}` },
      floorMarks(run, content),
      h('p', { class: 'end-line' }, line),
      h(
        'ul',
        { class: 'end-tiles' },
        tile(run.fightsWon, 'Fights won'),
        tile(won ? floors : run.floor - 1, 'Bosses beaten'),
        tile(Object.keys(run.board.pieces).length, 'Pieces'),
        tile(partyCoins(run), 'Coins', icon('coin')),
        won ? tile(run.health, 'Health left', icon('heart', 'heart')) : null,
      ),
      h('div', { class: 'row' }, ctx.seat === null ? h('button', { type: 'button', class: 'primary', onclick: ctx.newRun }, 'New run') : null, h('button', { type: 'button', onclick: ctx.home }, 'Main menu')),
    ),
    h(
      'section',
      { class: 'panel board-panel peek end-board' },
      h('h2', {}, run.players > 1 ? "The party's board" : 'Your board'),
      h('div', {
        class: 'board-wrap',
        'data-vt': 'board',
        // Its shape, so that a wide screen can size it to the height of the window.
        style: `--ratio:${((run.board.width * CELL + MARGIN.left + MARGIN.right) / (run.board.height * CELL + MARGIN.top + MARGIN.bottom)).toFixed(3)}`,
        // The spark layer: a won run's board is replayed with the spark running through it once (feel.ts, `celebrate`).
        html: boardSvg(run.board, defs, { marks: NO_MARKS, steps, links: linksOf(run.board, defs), selected: null, locked: [] }) + '<div class="spark-layer" aria-hidden="true"></div>',
      }),
    ),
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
