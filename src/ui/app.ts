// The prototype's screens: set up, arrange, fight. The screens hold no rules:
// they ask src/rules what is legal and what happens, and draw the answer.

import {
  adjust,
  benchPiece,
  chargeBonus,
  dealAll,
  defOf,
  handleOf,
  intentFor,
  legalSpots,
  linksOf,
  locate,
  makeBoard,
  occupancy,
  placePiece,
  playRound,
  resolveChain,
  startFight,
} from '../rules';
import type { Adjustment, Board, ChainStep, Defs, EffectResult, EnemyDef, Fight, FightEvent, OpResult, ResolvedIntent, Rot, Rules } from '../rules';
import { defs as writtenDefs, enemies, enemyList, pieceList, rules as baseRules } from '../rules/content';
import { h, sleep } from './dom';
import { boardSvg, CELL, MARGIN, OWNER_COLOR, pieceSvg } from './draw';
import { CONNECTOR_NAME, CONNECTOR_SHAPE, ICONS } from './icons';
import { effectText, intentLines } from './text';

type Screen = 'setup' | 'arrange' | 'fight';

interface State {
  screen: Screen;
  enemyId: string;
  players: number;
  adjustments: number;
  seed: number;
  board: Board | null;
  fight: Fight | null;
  selected: string | null;
  /** How the selected piece is turned, before it is put down. */
  rot: Rot;
  undo: (Board | Fight)[];
  message: string | null;
  playing: boolean;
  skip: boolean;
  speed: 1 | 2;
  lastRound: string[];
}

const SETUP_KEY = 'chain-prototype-setup-v2';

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
    return out;
  } catch {
    return {};
  }
}

const newSeed = () => 1 + Math.floor(Math.random() * 9999);

export function startApp(root: HTMLElement): void {
  const state: State = {
    screen: 'setup',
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

  const rules = (): Rules => ({ ...baseRules, adjustmentsPerRound: state.adjustments });
  const enemy = (): EnemyDef => enemies[state.enemyId];
  const board = (): Board => (state.screen === 'fight' ? state.fight!.board : state.board!);

  function saveSetup(): void {
    try {
      const { enemyId, players, adjustments, speed } = state;
      localStorage.setItem(SETUP_KEY, JSON.stringify({ enemyId, players, adjustments, speed }));
    } catch {
      // Storage can be unavailable; the choices just won't be remembered.
    }
  }

  // ---- actions -----------------------------------------------------------

  /** A deal number in the address (?deal=1234) is used for the first deal, so a deal can be shared. */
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
    if (state.screen === 'fight') state.fight = previous as Fight;
    else state.board = previous as Board;
    state.message = null;
    state.selected = null;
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
      state.message = 'Tap a piece first, then tap the cell it should go to.';
      render();
    }
  }

  function beginFight(): void {
    state.fight = startFight(state.board!, enemy(), rules());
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
    const { fight: next, events } = playRound(fight, defs, enemy(), rules());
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
    render();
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
    const legal = sel && canAct(b.pieces[sel].owner) ? legalSpots(b, defs, sel, state.rot) : [];
    const handle = sel ? handleOf(b, defs, sel) : null;
    const here = sel ? locate(b, sel) : null;
    const spots = legal.filter((s) => !(handle && here && here.rot === state.rot && s.x === handle.x && s.y === handle.y));
    const wrap = h('div', {
      class: 'board-wrap',
      html: boardSvg(b, defs, { intent, steps, links: linksOf(b, defs), selected: sel, legal: spots, chargeBonus: (c) => chargeBonus(c, rules()) }),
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
        ? 'The board is empty. Start at the gold arrow: put a piece there with its socket facing the arrow.'
        : reached === onBoardCount
          ? onBoardCount === 1
            ? 'The spark reaches the one piece on the board.'
            : `The spark reaches all ${onBoardCount} pieces on the board. The numbers show the order.${loops > 0 ? ` ${loops === 1 ? 'One piece takes the spark twice, so it fires twice.' : `${loops} pieces take the spark twice, so they fire twice.`}` : ''}`
          : `The spark reaches ${reached} of ${onBoardCount} pieces. Faded pieces are not connected, so they will not fire.${loops > 0 ? ` ${loops === 1 ? 'One piece takes the spark twice, so it fires twice.' : `${loops} pieces take the spark twice, so they fire twice.`}` : ''}`;
    return h(
      'section',
      { class: 'board-panel panel' },
      h('div', { class: 'chain-head' }, h('h2', {}, b.benches.length > 1 ? 'The party\'s board' : 'Your board'), h('span', { class: 'fine' }, `Deal ${state.seed}`)),
      h('p', { class: `fine status${reached < onBoardCount ? ' warn' : ''}` }, status),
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
          { class: `bench-block p${owner + 1}`, style: `--pc:${OWNER_COLOR[owner]}` },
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
            bench.length === 0 ? h('span', { class: 'bench-empty' }, droppable ? 'Tap here to take the piece off the board' : 'None') : null,
            bench.map((uid) => {
              const def = defOf(b, defs, uid);
              return h(
                'button',
                {
                  type: 'button',
                  class: `bench-piece${sel === uid ? ' selected' : ''}`,
                  'data-uid': uid,
                  'aria-label': def.name,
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

  function detailView(b: Board, steps: ChainStep[]): HTMLElement | null {
    const uid = state.selected;
    if (!uid) return null;
    const def = defOf(b, defs, uid);
    const owner = b.pieces[uid].owner;
    const placed = locate(b, uid);
    const firings = steps.map((s, i) => ({ s, i })).filter((x) => x.s.uid === uid);
    const step = firings[0]?.s;
    const nth = (i: number) => `${i + 1}${i > 2 && i < 20 ? 'th' : ['st', 'nd', 'rd'][i % 10] ?? 'th'}`;
    const inFight = state.screen === 'fight';
    const able = canAct(owner);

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

    const hint = !able
      ? `Player ${owner + 1} has no adjustments left this round.`
      : `Tap a green dot to put it there. The white dot on the piece lands on the cell you tap.${inFight ? ' Moving or turning it costs 1 adjustment.' : ''}`;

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
    const f = inFight ? state.fight! : startFight(b, enemy(), rules());
    const over = f.result !== 'ongoing';
    const intent = intentFor(enemy(), f.round, b);
    const shown: ResolvedIntent = over ? { ...intent, jammed: [], jamColumns: [], jamRows: [], cuts: [] } : intent;
    const steps = resolveChain(b, defs, rules(), shown);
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
        : [
            h('button', { type: 'button', onclick: toSetup }, 'Back'),
            h('button', { type: 'button', disabled: state.undo.length === 0, onclick: undo }, 'Undo'),
            h('button', { type: 'button', onclick: () => deal() }, 'New deal'),
            h('button', { type: 'button', class: 'primary', disabled: b.placed.length === 0, onclick: beginFight }, 'Start fight'),
          ];

    return [
      h('header', { class: 'top' }, h('h1', {}, inFight ? 'Fight' : 'Arrange the board')),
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
    return [
      h('header', { class: 'top' }, h('h1', {}, 'Chain game'), h('span', { class: 'fine' }, 'Fight prototype')),
      h(
        'section',
        { class: 'panel how' },
        h('h2', {}, 'How it works'),
        h(
          'ol',
          {},
          h('li', {}, 'The party shares one board. Every player has their own shaped pieces and can put them anywhere on it.'),
          h('li', {}, 'Pieces fit like jigsaw pieces. A tab fits a socket of the same shape: pointed, round or square. A tab cannot press against a flat edge, another tab or the edge of the board.'),
          h('li', {}, 'A spark enters at the gold arrow, into a piece\'s socket, and travels out of its tabs into the pieces they fit. Each piece fires when the spark reaches it. A piece the spark never reaches does nothing.'),
          h('li', {}, 'Many pieces have two or three tabs, which split the spark into branches. Some have no tabs: they end a branch and hit harder for it. Some big pieces have two sockets and fire once for each one the spark enters: feed both from two branches, or bring the spark back round in a loop. Each socket takes the spark once a round, so nothing fires without end.'),
          h('li', {}, 'Each piece on the path adds 1 Charge, and Charge makes the pieces after it stronger: 20% a point at first, then less for each extra point. So a long path through everyone\'s pieces is worth more than several short ones.'),
          h('li', {}, 'Now and then a player is dealt a rare piece, marked with a star: a big odd shape made up for that deal. The more awkward its shape and connectors, the harder it hits.'),
          h('li', {}, 'Each round the enemy shows what it will do. Some moves jam part of the board or cut across it.'),
          h('li', {}, 'Before the spark runs, each player may make a few adjustments: move or turn one of their pieces, or take one off.'),
        ),
      ),
      h(
        'section',
        { class: 'panel' },
        h('h2', {}, 'Enemy'),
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
        choice('Players (all played on this screen)', numbers, state.players, (v) => (state.players = v)),
        choice('Adjustments each per round', numbers, state.adjustments, (v) => (state.adjustments = v)),
      ),
      h('div', { class: 'dock' }, h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: () => deal() }, 'Deal pieces'))),
    ];
  }

  function render(): void {
    const scroll = window.scrollY;
    root.replaceChildren(...(state.screen === 'setup' ? setupScreen() : playScreen()));
    root.className = `screen-${state.screen}${state.playing ? ' playing' : ''}`;
    window.scrollTo(0, scroll);
  }

  render();
}
