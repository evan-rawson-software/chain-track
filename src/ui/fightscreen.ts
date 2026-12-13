// The screen for arranging the board and for a fight: the enemy's card, the
// party's health, the board, the spare pieces, and the card for the piece that
// was tapped. It holds no rules: a tap or a drop goes to the rules through
// `change` and `dispatch`.

import { applyAction, bossPrize, carriedOf, chargeBonus, defOf, effectsAt, fatigueOn, fuseLeft, fusesOf, handleOf, linksOf, locate, NO_MARKS, occupancy, resolveChain, threatsOf } from '../rules';
import type { Board, ChainStep, Fight, Rot } from '../rules';
import { content, rules } from '../rules/content';
import type { App } from './appstate';
import { h, isWide } from './dom';
import type { Dragging } from './drag';
import { boardSvg, CELL, MARGIN, OWNER_COLOR, pieceSvg } from './draw';
import type { BoardView } from './draw';
import { connChips, icon, keywordChip, menuButton, pieceName } from './parts';
import { makeStage } from './stage/stage';
import { climbList, KIND_NAME, statusStrip } from './runscreens';
import { chargeLine, countdownText, effectText, KEYWORDS, keywordsOf, roundSummary } from './text';
import type { Keyword } from './text';

export type FightScreen = ReturnType<typeof makeFightScreen>;

/** The enemy card's one line. On a phone it is in the enemy's board shown full size, not on the fight screen. */
const FOE_NOTE = 'Its board changes every round.';

export function makeFightScreen(app: App, drag: Dragging) {
  const { state, render, dispatch, change, toMenu, saveChoices, enemy, board, lockedNow, mine, canAct, nameOf, asked, waitingLine, seatStrip, message } = app;

  /**
   * On a phone (the one-screen fight): whether the spare pieces' drawer is open, and whether the enemy's board is shown
   * full size. Screen state of this device only; both close when a round starts or another fight begins.
   */
  let drawerOpen = false;
  let zoomOpen = false;
  let sheetsFor = '';

  function closeZoom(): void {
    zoomOpen = false;
    state.foeSelected = null;
    render();
  }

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
    const here = occupancy(b, app.defs)[y * b.width + x];
    const sel = state.selected;
    if (sel && (here === null || here === sel)) {
      const handle = handleOf(b, app.defs, sel);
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

  /** What one of the enemy's pieces does, at the strength the enemy's pieces have, and what Charge makes of it where it stands. */
  function foeFacts(uid: string): { name: string; keywords: Keyword[]; body: HTMLElement } | null {
    const foe = app.shown.foe;
    const piece = foe?.board.pieces[uid];
    const def = piece ? app.defs[piece.def] : undefined;
    if (!foe || !def) return null;
    // An enemy's pieces are weaker than written, so its lines give the amounts it really has. With Charge it says what
    // that comes to, in the same words as the party's pieces. Its place in the order is not said: the owner wants that left to the players.
    const charged = foe.steps
      .filter((step) => step.uid === uid && step.fired && step.charge > 0)
      .map((step) => chargeLine(step.charge, chargeBonus(step.charge, rules), step.results))
      .flatMap((line) => (line ? [h('li', {}, line)] : []));
    // A countdown piece says when it fires; its smashes and a heavy piece are at the threat percent.
    const when = def.fuse ? [h('li', {}, countdownText(fuseLeft(foe.fuses, uid, def)))] : [];
    return {
      name: pieceName(def),
      keywords: keywordsOf(def),
      body: h('ul', { class: 'effects' }, effectsAt(def.effects, foe.percent, foe.threat ?? foe.percent, def.heavy).map((e) => h('li', {}, effectText(e) + '.')), when, charged),
    };
  }

  /** Threats (2026-12-12): what the boards are told about the enemy's threats and the countdowns. The rules work it out (`threatsOf`); nothing adds up the round. */
  function threatViews(f: Fight): { foe: Pick<BoardView, 'threats' | 'pips'>; party: Pick<BoardView, 'aims' | 'pips'> } {
    if (f.result !== 'ongoing') return { foe: {}, party: {} };
    const threats = threatsOf(f, app.defs);
    const pipsOf = (b: Board, fuses: Record<string, number>): BoardView['pips'] =>
      Object.fromEntries(b.placed.flatMap((p) => {
        const def = defOf(b, app.defs, p.uid);
        return def.fuse ? [[p.uid, { left: fuseLeft(fuses, p.uid, def), of: def.fuse }]] : [];
      }));
    return {
      foe: { threats: [...new Map(threats.map((t) => [t.uid, { uid: t.uid, waiting: (t.fuse ?? 0) > 0 }])).values()], pips: pipsOf(f.foe, fusesOf(f, 'foe')) },
      party: { aims: threats.map((t) => ({ kind: t.kind, line: t.line, at: t.at, waiting: (t.fuse ?? 0) > 0 })), pips: pipsOf(f.board, fusesOf(f, 'party')) },
    };
  }

  /** The stage that holds both boards for the whole fight: the enemy's card, the ticker and the party's board stay on screen. */
  const stage = makeStage(app.root, {
    partyPointerDown: (e) => {
      const uid = (e.target as Element).closest('.pc')?.getAttribute('data-uid');
      if (uid) drag.watchForDrag(e, uid);
    },
    partyContextMenu: (e) => {
      const uid = (e.target as Element).closest('.pc')?.getAttribute('data-uid');
      if (!uid) return;
      e.preventDefault();
      // While a piece is in hand the right button turns it instead.
      if (drag.held() || Date.now() - drag.endedAt() < 400 || drag.pointer() !== 'mouse' || state.playing) return;
      change({ kind: 'bench', uid });
    },
    partyClick: (e, svg) => tapCell(...cellAt(board(), svg, e)),
    foeClick: (e) => {
      // A finger has no hover: tapping one of its pieces shows what the piece does.
      if (state.playing) return;
      const uid = (e.target as Element).closest('.pc')?.getAttribute('data-uid') ?? null;
      if (!isWide()) {
        // On a phone the enemy's board is small: a tap opens it full size, with the card of the piece tapped.
        zoomOpen = true;
        state.foeSelected = uid;
        render();
        return;
      }
      state.foeSelected = uid === state.foeSelected ? null : uid;
      render();
    },
    foeNameClick: () => {
      if (state.playing || isWide()) return;
      zoomOpen = true;
      render();
    },
  });

  /** The cell of a board under a click. */
  function cellAt(b: Board, svg: SVGSVGElement, me: MouseEvent): [number, number] {
    const box = svg.getBoundingClientRect();
    const total = b.width * CELL + MARGIN.left + MARGIN.right;
    const scale = total / box.width;
    return [Math.floor(((me.clientX - box.left) * scale - MARGIN.left) / CELL), Math.floor(((me.clientY - box.top) * scale - MARGIN.top) / CELL)];
  }

  /** A board's shape, width over height, so that a wide screen can size it to fit the height of the window. */
  const ratioOf = (b: Board): string => ((b.width * CELL + MARGIN.left + MARGIN.right) / (b.height * CELL + MARGIN.top + MARGIN.bottom)).toFixed(3);

  /** The enemy: its health, and its board, which the players read to see what is coming. */
  function enemyView(f: Fight, steps: ChainStep[]): HTMLElement {
    const e = enemy();
    const foe = f.foe;
    const inFight = state.screen === 'fight';
    // The pieces that are new or have moved are ringed on the board. The owner had the sentence naming them removed.
    const note = FOE_NOTE;
    // While a round is being shown the player draws the board and its jams; the screen leaves it alone.
    const wrap = stage.busy
      ? stage.sparkLayer('foe').parentElement!
      : stage.showBoard('foe', { board: foe, defs: app.defs, view: { steps, links: linksOf(foe, app.defs), selected: state.foeSelected, foe: true, fresh: f.foeChanged, ...threatViews(f).foe } }, NO_MARKS);
    if (!stage.busy) {
      stage.setBar('foe', f.enemy.health, f.enemy.maxHealth);
      // Block that Lasting effects carried into the round is on the chip from its start (nothing forecasts the rest).
      stage.setBlock('foe', f.result === 'ongoing' ? carriedOf(f, 'foe').block : 0);
    }
    return stage.enemyCard(
      e.name,
      h(
        'div',
        { class: 'foe-note' },
        // From the round fatigue starts, its keyword sits beside the round: it names the rule and works out nothing.
        h('div', { class: 'foe-note-name' }, inFight ? `Round ${f.round}: its board` : 'Its board', inFight && fatigueOn(f) ? keywordChip(KEYWORDS.fatigue) : null),
        h('p', { class: 'fine' }, note),
      ),
      wrap,
      foeDetail(),
    );
  }

  /** The card of the enemy's piece that was tapped, or null. */
  function foeDetail(): HTMLElement | null {
    const picked = state.foeSelected ? foeFacts(state.foeSelected) : null;
    return picked ? h('div', { class: 'foe-detail' }, h('h3', {}, picked.name), picked.keywords.length ? h('p', { class: 'conns' }, picked.keywords.map(keywordChip)) : null, picked.body) : null;
  }

  /**
   * On a phone the enemy's board is drawn small in the fight; a tap on it or on the enemy's name opens it full size
   * over the screen, with the line that the wide screen has on the enemy's card and the card of a tapped piece.
   * Only between rounds. The style sheet hides it on a wide screen.
   */
  function zoomView(f: Fight, steps: ChainStep[]): HTMLElement | null {
    if (!zoomOpen || state.playing) return null;
    const foe = f.foe;
    const wrap = h('div', {
      class: 'board-wrap foe-board zoom-board',
      style: `--ratio:${ratioOf(foe)}`,
      html: boardSvg(foe, app.defs, { marks: NO_MARKS, steps, links: linksOf(foe, app.defs), selected: state.foeSelected, foe: true, fresh: f.foeChanged }),
      onclick: (e: Event) => {
        const uid = (e.target as Element).closest('.pc')?.getAttribute('data-uid') ?? null;
        state.foeSelected = uid === state.foeSelected ? null : uid;
        render();
      },
    });
    return h(
      'div',
      {
        class: 'zoom',
        onclick: (e: Event) => {
          if (e.target === e.currentTarget) closeZoom();
        },
      },
      h(
        'section',
        { class: 'zoom-card panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': `${enemy().name}'s board` },
        h('div', { class: 'zoom-head' }, h('h2', {}, enemy().name), h('button', { type: 'button', class: 'pill-button', onclick: closeZoom }, 'Close')),
        h('p', { class: 'fine' }, FOE_NOTE),
        wrap,
        foeDetail(),
      ),
    );
  }

  /** What the arranging screen says above the party's board: its heading and how many pieces the spark reaches. Nothing in a fight. */
  function boardLines(b: Board, steps: ChainStep[]): HTMLElement[] {
    const locked = lockedNow();
    const onBoardCount = b.placed.length;
    const reached = new Set(steps.map((s) => s.uid)).size;
    const loops = steps.length - reached;
    const twice = loops > 0 ? ` ${loops === 1 ? 'One piece takes the spark twice, so it fires twice.' : `${loops} pieces take the spark twice, so they fire twice.`}` : '';
    const status =
      onBoardCount === 0
        ? 'The board is empty. Drag a piece to the gold arrow, with its socket facing the arrow.'
        : reached === onBoardCount
          ? onBoardCount === 1
            ? '1 piece connected.'
            : `All ${onBoardCount} pieces connected.${twice}`
          : `${reached} of ${onBoardCount} pieces connected.${twice}`;
    const lines: (HTMLElement | null)[] = [
      // In a fight the board speaks for itself: the owner had its heading and the line about what the spark reaches removed there.
      state.screen === 'fight' ? null : h('div', { class: 'panel-head' }, h('h2', {}, b.benches.length > 1 ? 'The party\'s board' : 'Your board'), h('span', { class: 'fine' }, `Run ${state.run!.seed}`)),
      state.screen === 'fight' ? null : h('p', { class: `fine status${reached < onBoardCount ? ' warn' : ''}` }, status),
      locked.length > 0 ? h('p', { class: 'fine status' }, 'A piece with a pin cannot be moved. You can still put spare pieces down.') : null,
      movesLine(),
    ];
    return lines.filter((x): x is HTMLElement => x !== null);
  }

  /**
   * On a phone the spare pieces are in a drawer, where each player's adjustments left are said, so the one-screen fight
   * says them under the board as well: for the players on this device, between rounds. The style sheet hides it on a wide screen.
   */
  function movesLine(): HTMLElement | null {
    const f = state.fight;
    if (state.screen !== 'fight' || !f || f.result !== 'ongoing') return null;
    const here = f.movesLeft.map((left, owner) => ({ left, owner })).filter((x) => mine(x.owner));
    if (here.length === 0) return null;
    // Several players on this device: each one's number after a dot in their colour, as on their pieces.
    return h(
      'p',
      { class: 'fine status moves-line phone-only' },
      here.length === 1
        ? `${here[0].left} adjustment${here[0].left === 1 ? '' : 's'} left`
        : ['Adjustments left', ...here.map((x) => h('span', { class: 'moves-each', title: nameOf(x.owner) }, h('span', { class: 'owner-dot', style: `background:${OWNER_COLOR[x.owner]}` }), String(x.left)))],
    );
  }

  /**
   * The party's board on the stage, with the party's name, block and health at its top as the enemy's are at the top
   * of its own (`head`). Nothing here says what the round will do: the owner wants players to work that out.
   */
  function stageBoardView(b: Board, steps: ChainStep[], f: Fight, head: boolean): HTMLElement {
    const wrap = stage.busy
      ? stage.sparkLayer('party').parentElement!
      : stage.showBoard('party', { board: b, defs: app.defs, view: { steps, links: linksOf(b, app.defs), selected: state.selected, locked: lockedNow(), ...threatViews(f).party } }, NO_MARKS);
    if (!stage.busy) {
      // A floor's boss beaten: while its result is open, the bar shows the party healed, as its ending refilled it.
      const prize = f.result === 'won' && !state.resultClosed ? bossPrize(state.run!, content) : null;
      stage.setBar('party', prize ? Math.min(f.party.maxHealth, f.party.health + prize.healed) : f.party.health, f.party.maxHealth);
      stage.setBlock('party', f.result === 'ongoing' ? carriedOf(f, 'party').block : 0);
    }
    return stage.partyCard(head, boardLines(b, steps), wrap);
  }

  /** The party's board on the map and in the starting shop, where it can be arranged too. A fight has it on the stage. */
  function boardView(b: Board, steps: ChainStep[]): HTMLElement {
    const sel = state.selected;
    const locked = lockedNow();
    const wrap = h('div', {
      // `traced`: the player runs the arranging trace in its spark layer (stage/player.ts, `syncTrace`).
      class: 'board-wrap traced',
      style: `--ratio:${ratioOf(b)}`,
      'data-vt': 'board',
      html: boardSvg(b, app.defs, { marks: NO_MARKS, steps, links: linksOf(b, app.defs), selected: sel, locked }) + '<div class="spark-layer" aria-hidden="true"></div>',
      onpointerdown: (e: Event) => {
        const uid = (e.target as Element).closest('.pc')?.getAttribute('data-uid');
        if (uid) drag.watchForDrag(e as PointerEvent, uid);
      },
      oncontextmenu: (e: Event) => {
        const uid = (e.target as Element).closest('.pc')?.getAttribute('data-uid');
        if (!uid) return;
        e.preventDefault();
        // While a piece is in hand the right button turns it instead.
        if (drag.held() || Date.now() - drag.endedAt() < 400 || drag.pointer() !== 'mouse' || state.playing) return;
        change({ kind: 'bench', uid });
      },
      onclick: (e: Event) => tapCell(...cellAt(b, wrap.querySelector<SVGSVGElement>('.board-svg')!, e as MouseEvent)),
    });
    return h('section', { class: 'board-panel panel' }, boardLines(b, steps), wrap);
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
            h('span', {}, app.session && mine(owner) ? 'Your spare pieces' : `${nameOf(owner)}'s spare pieces`),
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
              const def = defOf(b, app.defs, uid);
              return h(
                'button',
                {
                  type: 'button',
                  class: `bench-piece${sel === uid ? ' selected' : ''}`,
                  'data-uid': uid,
                  'data-vt': `p-${def.id}`,
                  'aria-label': def.name,
                  onpointerdown: (e: Event) => drag.watchForDrag(e as PointerEvent, uid),
                  onclick: (e: Event) => {
                    e.stopPropagation();
                    select(sel === uid ? null : uid);
                  },
                },
                h('span', { html: pieceSvg(def, sel === uid ? state.rot : 0, 24) }),
                h('span', { class: `bench-name${def.rare ? ' rare' : ''}` }, pieceName(def)),
              );
            }),
          ),
        );
      }),
    );
  }

  /**
   * The fight's spare pieces. On a wide screen they are under the board, as on the map. On a phone they are a drawer
   * that the dock's "Spare pieces" button opens over the bottom of the screen. Pressing a piece in it closes it at the
   * next drawing of the screen: a drag keeps the piece in hand (the style sheet hides the drawer while a piece is
   * carried, without taking it out of the page, which would end a touch drag), and a tap selects the piece for a cell.
   */
  function drawerView(b: Board): HTMLElement {
    const open = drawerOpen && !state.playing;
    return h(
      'div',
      {
        class: `drawer${open ? ' open' : ''}`,
        onpointerdown: (e: Event) => {
          if ((e.target as Element).closest('.bench-piece')) drawerOpen = false;
        },
      },
      h(
        'div',
        { class: 'drawer-head' },
        h('h2', {}, 'Spare pieces'),
        h(
          'button',
          {
            type: 'button',
            class: 'pill-button',
            onclick: () => {
              drawerOpen = false;
              render();
            },
          },
          'Close',
        ),
      ),
      benchesView(b),
    );
  }

  /** What is worth knowing about one piece where it is now: its connectors' quirks, and when and how it fires. */
  function pieceFacts(b: Board, steps: ChainStep[], uid: string): HTMLElement[] {
    const def = defOf(b, app.defs, uid);
    const placed = locate(b, uid);
    const firings = steps.map((s, i) => ({ s, i })).filter((x) => x.s.uid === uid);
    const step = firings[0]?.s;
    const notes: HTMLElement[] = [];
    const sockets = def.ports.filter((port) => port.kind === 'socket').length;
    if (sockets > 1) notes.push(h('li', {}, 'Fires once per socket the spark enters.'));
    if (step) {
      // The numbers are not drawn on the piece, so with Charge this is where they are: what it comes to where it stands now.
      // Its place in the order is not said. With no Charge nothing is added: the owner had the "Here:" line removed.
      for (const { s } of firings) {
        const line = s.fired && s.charge > 0 ? chargeLine(s.charge, chargeBonus(s.charge, rules), s.results) : null;
        if (line) notes.push(h('li', {}, line));
      }
      if (firings.length > 1) notes.push(h('li', { class: 'good' }, 'The spark reaches both of its sockets, so it fires twice.'));
      // A countdown piece of the party's says when it fires, in a fight.
      if (def.fuse && state.screen === 'fight') notes.push(h('li', {}, countdownText(fuseLeft(app.shown.fuses, uid, def))));
    } else if (placed) notes.push(h('li', { class: 'bad' }, 'Not connected.'));
    return notes;
  }

  function detailView(b: Board, steps: ChainStep[]): HTMLElement | null {
    const uid = state.selected;
    if (!uid) return null;
    const def = defOf(b, app.defs, uid);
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
        : `${app.session ? 'You have' : `Player ${owner + 1} has`} no adjustments left this round.`
      : `Drag it, or tap a cell.${inFight ? ' Costs 1 adjustment.' : ''}`;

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
          h('div', { class: 'detail-head' }, h('h3', {}, pieceName(def)), b.benches.length > 1 ? h('span', { class: 'fine' }, nameOf(owner)) : null),
          connChips(def, pinned ? [KEYWORDS.fixed] : []),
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

  /**
   * How the fight ended: a dialog over the fight screen once the last round has been shown, or, after
   * "See the board" has closed it, a panel at the top of the screen with the same buttons.
   */
  function resultView(f: Fight, dialog: boolean): HTMLElement {
    const won = f.result === 'won';
    const run = state.run!;
    // A floor's boss before the last: say what beating it brings. The last one ends the run.
    const prize = won ? bossPrize(run, content) : null;
    const boss = run.encounter?.tier === 'boss';
    const last = boss && !prize;
    const lost = h(
      'ul',
      { class: 'climb-list' },
      h('li', {}, icon('heart'), `${f.enemy.health} / ${f.enemy.maxHealth}`),
      h('li', {}, `Floor ${run.floor} · ${boss ? 'Boss' : `Stop ${run.path.length}`}`),
    );
    return h(
      'section',
      dialog
        ? { class: `result panel ${won ? 'won' : 'lost'}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'result-title', tabindex: '-1' }
        : { class: `result panel ${won ? 'won' : 'lost'}` },
      h('h2', { id: dialog ? 'result-title' : null }, won ? 'Victory' : 'Defeat'),
      h('p', {}, won ? `${enemy().name} fell in round ${f.round} with the party on ${f.party.health} of ${f.party.maxHealth} health.` : `${enemy().name} won in round ${f.round}.`),
      won ? (prize ? climbList(prize.healed + f.party.health >= f.party.maxHealth, prize.healed, prize.rows, prize.floor) : null) : lost,
      dialog ? message() : null,
      dialog ? waitingLine() : null,
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          // Green only for good news. Online the party moves on once every player has pressed it; pressing again takes it back.
          { type: 'button', class: `${won ? 'primary' : ''}${asked({ kind: 'finishFight' }) ? ' asked' : ''}`.trim() || null, onclick: () => dispatch({ kind: 'finishFight' }) },
          won ? (last ? 'Finish the run' : 'Rewards') : 'Continue',
        ),
      ),
      dialog ? h('button', { type: 'button', class: 'quiet', onclick: closeResult }, 'See the board') : null,
    );
  }

  /** True while the result of the fight is shown as a dialog: the fight is over, its last round has been shown, and it has not been closed. */
  const resultOpen = (): boolean => state.screen === 'fight' && !state.playing && !state.resultClosed && state.fight !== null && state.fight.result !== 'ongoing';

  function closeResult(): void {
    state.resultClosed = true;
    // "See the board": the boards as the fight left them, without what its ending did to them.
    stage.clearEnding();
    render();
    app.root.querySelector<HTMLElement>('.result button')?.focus();
  }

  /** The dialog, over the dimmed fight screen, or null when it is not open. The app puts it after the screen's columns. */
  function resultDialog(): HTMLElement | null {
    if (!resultOpen()) return null;
    const card = resultView(state.fight!, true);
    // Tab stays inside the dialog.
    card.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const buttons = [...card.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
      const first = buttons[0];
      const end = buttons[buttons.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === card)) {
        e.preventDefault();
        end?.focus();
      } else if (!e.shiftKey && document.activeElement === end) {
        e.preventDefault();
        first?.focus();
      }
    });
    return h('div', { class: 'result-dialog' }, card);
  }

  // Escape does what "See the board" does.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (resultOpen()) closeResult();
    else if (zoomOpen && stage.on) closeZoom();
    else if (drawerOpen && stage.on) {
      drawerOpen = false;
      render();
    }
  });

  function playScreen(): HTMLElement[] {
    const b = board();
    const inFight = state.screen === 'fight';
    const run = state.run!;
    // Before the fight starts, show the fight as it would begin: the enemy's opening board and its health.
    const opening = inFight ? null : applyAction(run, content, { kind: 'beginFight' });
    const f = inFight ? state.fight! : opening && opening.ok ? opening.value.run.fight! : null;
    if (!f) return [h('section', { class: 'panel' }, h('p', {}, 'There is no fight here.'), h('button', { type: 'button', onclick: toMenu }, 'Main menu'))];
    const over = f.result !== 'ongoing';
    // Nothing is jammed or cut until a piece does it in the round, so the board is drawn clear.
    // Some pieces grow as a fight goes on, so the numbers on both boards are for this round.
    const steps = resolveChain(b, app.defs, rules, NO_MARKS, 100, f.round, 100, fusesOf(f, 'party'));
    const foeSteps = resolveChain(f.foe, app.defs, rules, NO_MARKS, f.foePercent, f.round, f.threatPercent ?? f.foePercent, fusesOf(f, 'foe'));
    app.shown.steps = steps;
    app.shown.fuses = fusesOf(f, 'party');
    app.shown.foe = { board: f.foe, steps: foeSteps, percent: f.foePercent, threat: f.threatPercent, fuses: fusesOf(f, 'foe') };

    // The sheets of the one-screen phone fight close when a round starts and when another fight begins.
    const sheetKey = `${run.seed}:${run.floor}:${run.path.length}:${run.encounter?.enemyId ?? ''}`;
    if (state.playing || sheetKey !== sheetsFor) {
      drawerOpen = false;
      zoomOpen = false;
      sheetsFor = sheetKey;
    }
    const spareCount = b.benches.reduce((n, bench) => n + bench.length, 0);
    // On a phone: opens the drawer of spare pieces. The style sheet hides it on a wide screen, where they are under the board.
    const sparesButton = h(
      'button',
      {
        type: 'button',
        class: `spares-button phone-only${drawerOpen ? ' on' : ''}`,
        'aria-expanded': String(drawerOpen),
        onclick: () => {
          drawerOpen = !drawerOpen;
          render();
        },
      },
      'Spare pieces',
      h('span', { class: 'count' }, String(spareCount)),
    );
    const actions = state.playing
      ? [h('button', { type: 'button', onclick: () => (state.skip = true) }, 'Skip')]
      : inFight
        ? over
          ? []
          : [
              sparesButton,
              h(
                'button',
                {
                  type: 'button',
                  title: 'Playback speed',
                  onclick: () => {
                    state.speed = state.speed === 1 ? 2 : 1;
                    saveChoices();
                    render();
                  },
                },
                `Speed ${state.speed}×`,
              ),
              h('button', { type: 'button', class: `primary${asked({ kind: 'round' }) ? ' asked' : ''}`, onclick: play }, 'Play round'),
            ]
        : [sparesButton, h('button', { type: 'button', class: `primary${asked({ kind: 'beginFight' }) ? ' asked' : ''}`, disabled: b.placed.length === 0, onclick: beginFight }, 'Start fight')];

    // One stage for the whole fight, from arranging against the enemy's opening board to leaving the fight.
    stage.open(sheetKey);
    // Between rounds the line says what the last round came to, after the fact (on a phone the tallies by the bars say it).
    const lastRound = state.log[0];
    const summary = inFight && lastRound && lastRound.round === f.round - 1 && lastRound.dealt !== undefined ? roundSummary(lastRound.dealt, lastRound.took ?? 0) : '';
    if (!stage.busy) stage.setTicker(state.playing ? 'The sparks run…' : summary);
    const above = [
      h(
        'header',
        { class: 'top' },
        // Not while a round is playing back: leaving then would cut the playback short.
        menuButton(toMenu, app.session !== null, state.playing),
        h('h1', {}, inFight ? 'Fight' : 'Arrange the board'),
        h('span', { class: 'fine' }, KIND_NAME[run.encounter?.tier === 'boss' ? 'boss' : run.encounter?.tier === 'elite' ? 'elite' : 'fight']),
      ),
      seatStrip(),
      statusStrip(run, content, false, app.session ? app.session.seat() : null),
    ].filter((x): x is HTMLElement => x !== null);
    const side = [
      inFight && over && !resultOpen() ? resultView(f, false) : null,
      enemyView(f, foeSteps),
      stage.ticker,
      h(
        'div',
        { class: 'dock' },
        message(),
        state.playing ? null : waitingLine(),
        state.playing ? null : detailView(b, steps),
        actions.length > 0 ? h('div', { class: 'actions' }, actions) : null,
      ),
    ].filter((x): x is HTMLElement => x !== null);
    const main = [
      // Once the fight is over the result says how it went, so the party's health is not shown again.
      stageBoardView(b, steps, f, !over),
      drawerView(b),
      state.log.length > 0 && !state.playing ? logView() : null,
      zoomView(f, foeSteps),
    ].filter((x): x is HTMLElement => x !== null);
    return stage.frame(above, side, main);
  }

  /** The Combat log: every round of the fight, newest first, each under its heading. It stays open if the player opened it. */
  function logView(): HTMLElement {
    return h(
      'details',
      {
        class: 'last-round panel',
        open: state.logOpen,
        ontoggle: (e: Event) => {
          state.logOpen = (e.currentTarget as HTMLDetailsElement).open;
        },
      },
      h('summary', {}, 'Combat log'),
      state.log.map((r) => h('section', { class: 'log-round' }, h('h3', {}, `Round ${r.round}`), h('ol', {}, r.lines.map((l) => h('li', {}, l))))),
    );
  }

  function play(): void {
    if (state.playing || !state.fight || state.fight.result !== 'ongoing') return;
    dispatch({ kind: 'round' });
  }

  return { playScreen, resultDialog, boardView, benchesView, detailView, pieceFacts, foeFacts, stage };
}
