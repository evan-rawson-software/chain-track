// The prototype's screens: set up, arrange, fight. The screens hold no rules:
// they ask src/rules what is legal and what happens, and draw the answer.

import {
  adjust,
  benchPiece,
  defOf,
  dealHands,
  emptyBoard,
  intentFor,
  legalStarts,
  locate,
  movePiece,
  occupancy,
  playRound,
  resolveChain,
  startFight,
  swapPieces,
} from '../rules';
import type {
  Adjustment,
  Board,
  ChainStep,
  EffectResult,
  EnemyDef,
  Fight,
  FightEvent,
  OpResult,
  PieceDef,
  ResolvedIntent,
  Rules,
} from '../rules';
import { defs, enemies, enemyList, pieceList, rules as baseRules } from '../rules/content';
import { h, sleep } from './dom';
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
  swapMode: boolean;
  undo: (Board | Fight)[];
  message: string | null;
  playing: boolean;
  skip: boolean;
  speed: 1 | 2;
  lastRound: string[];
}

const SETUP_KEY = 'chain-prototype-setup-v1';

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
    swapMode: false,
    undo: [],
    message: null,
    playing: false,
    skip: false,
    speed: 1,
    lastRound: [],
    ...loadSetup(),
  };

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

  function deal(seed = newSeed()): void {
    state.seed = seed;
    state.board = emptyBoard(baseRules.sectionLength, dealHands(pieceList, baseRules, state.players, seed));
    state.fight = null;
    state.screen = 'arrange';
    clearSelection();
    state.undo = [];
    state.lastRound = [];
    state.message = null;
    saveSetup();
    render();
  }

  function clearSelection(): void {
    state.selected = null;
    state.swapMode = false;
  }

  /** Apply a change to the track: free while arranging, one adjustment in a fight. */
  function change(op: Adjustment): void {
    if (state.playing) return;
    let result: OpResult<Board | Fight>;
    if (state.screen === 'fight') {
      result = adjust(state.fight!, defs, op);
    } else if (op.kind === 'move') {
      result = movePiece(state.board!, defs, op.uid, op.start);
    } else if (op.kind === 'bench') {
      result = benchPiece(state.board!, defs, op.uid);
    } else {
      result = swapPieces(state.board!, defs, op.a, op.b);
    }
    if (!result.ok) {
      state.message = result.reason;
      state.swapMode = false;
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
    clearSelection();
    render();
  }

  function undo(): void {
    const previous = state.undo.pop();
    if (!previous || state.playing) return;
    if (state.screen === 'fight') state.fight = previous as Fight;
    else state.board = previous as Board;
    state.message = null;
    clearSelection();
    render();
  }

  function tapPiece(uid: string): void {
    if (state.playing) return;
    state.message = null;
    if (state.swapMode && state.selected && state.selected !== uid) {
      if (board().pieces[uid].owner !== board().pieces[state.selected].owner) {
        state.message = 'You can only swap pieces of the same player.';
        state.swapMode = false;
        render();
        return;
      }
      change({ kind: 'swap', a: state.selected, b: uid });
      return;
    }
    if (state.selected === uid) clearSelection();
    else {
      state.selected = uid;
      state.swapMode = false;
    }
    render();
  }

  function tapSlot(owner: number, slot: number): void {
    if (state.playing) return;
    const uid = state.selected;
    if (!uid) {
      state.message = 'Tap a piece first, then tap where it should go.';
      render();
      return;
    }
    const b = board();
    if (b.pieces[uid].owner !== owner) {
      state.message = `That piece belongs to Player ${b.pieces[uid].owner + 1}. It can only go in their section.`;
      render();
      return;
    }
    // A long piece can be dropped by tapping any slot it would cover.
    const legal = legalStarts(b, defs, uid);
    const length = defOf(b, defs, uid).length;
    let start = slot;
    for (let back = 0; back < length; back++) {
      if (legal.includes(slot - back)) {
        start = slot - back;
        break;
      }
    }
    change({ kind: 'move', uid, start });
  }

  function beginFight(): void {
    state.fight = startFight(state.board!, enemy(), rules());
    state.screen = 'fight';
    clearSelection();
    state.undo = [];
    state.lastRound = [];
    state.message = null;
    window.scrollTo(0, 0);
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
      const parts = ev.step.results.map(resultText);
      const charge = ev.step.charge > 0 ? ` (Charge ${ev.step.charge})` : '';
      const thorns = ev.thornsTaken > 0 ? ` Thorns cost you ${ev.thornsTaken}.` : '';
      return `${name}${charge}: ${parts.join(', ')}.${thorns}`;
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
    const label = root.querySelector<HTMLElement>(`#${id} .bar-text`);
    if (fill) fill.style.width = `${Math.max(0, Math.min(100, (value / max) * 100))}%`;
    if (label) label.textContent = `${value} / ${max}`;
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
    root.querySelectorAll('.piece.firing').forEach((el) => el.classList.remove('firing'));
    if (ev.type === 'piece') {
      const el = root.querySelector<HTMLElement>(`.track [data-uid="${ev.step.uid}"]`);
      if (el) {
        el.classList.add(ev.step.fired ? 'firing' : 'fizzled');
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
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
    clearSelection();
    state.message = null;
    render();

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

  function baseResults(def: PieceDef): EffectResult[] {
    return def.effects.map((e) => ({
      kind: e.kind,
      value: e.amount,
      hits: e.kind === 'damage' ? e.hits ?? 1 : 1,
    }));
  }

  function fxView(r: EffectResult): HTMLElement {
    const text = r.kind === 'charge' ? `+${r.value}` : `${r.value}`;
    const times = r.kind === 'damage' && r.hits > 1 ? h('span', { class: 'times' }, `×${r.hits}`) : null;
    return h('span', { class: `fx fx-${r.kind}` }, icon(r.kind), h('span', {}, text), times);
  }

  function pieceView(b: Board, uid: string, step: ChainStep | undefined): HTMLElement {
    const def = defOf(b, defs, uid);
    const jammed = step !== undefined && !step.fired;
    const classes = ['piece', `len-${def.length}`];
    if (state.selected === uid) classes.push('selected');
    if (jammed) classes.push('jammed');
    if (def.anchor) classes.push('anchor');
    if (step && step.fired && step.charge > 0) classes.push('linked');
    if (state.swapMode && state.selected && state.selected !== uid && b.pieces[uid].owner === b.pieces[state.selected].owner) {
      classes.push('swap-target');
    }
    const results = step && step.fired ? step.results : baseResults(def);
    const cap = (side: 'left' | 'right') =>
      h('span', { class: `cap ${side} ${def[side]}`, html: CONNECTOR_SHAPE[def[side]], title: CONNECTOR_NAME[def[side]] });
    const badges: HTMLElement[] = [];
    if (step && step.fired && step.charge > 0) {
      badges.push(h('span', { class: 'badge charge' }, `+${step.charge * rules().chargePercent}%`));
    }
    if (step && step.fired && (step.broke === 'cut' || step.broke === 'jam')) {
      badges.push(h('span', { class: 'badge reset', title: 'Charge was reset just before this piece' }, 'reset'));
    }
    return h(
      'button',
      {
        class: classes.join(' '),
        type: 'button',
        'data-uid': uid,
        'aria-label': `${def.name}, ${def.length} slot${def.length > 1 ? 's' : ''}, ${CONNECTOR_NAME[def.left]} to ${CONNECTOR_NAME[def.right]}`,
        onclick: (e: Event) => {
          e.stopPropagation();
          tapPiece(uid);
        },
      },
      cap('left'),
      h(
        'span',
        { class: 'body' },
        h('span', { class: 'name' }, def.name),
        h('span', { class: 'fxs' }, jammed ? icon('jam', 'jam-mark') : results.map(fxView)),
      ),
      cap('right'),
      badges,
    );
  }

  function sectionView(
    owner: number,
    b: Board,
    intent: ResolvedIntent,
    steps: Map<string, ChainStep>,
  ): { row: HTMLElement; bench: HTMLElement } {
    const len = b.sectionLength;
    const section = b.sections[owner];
    const base = owner * len;
    const jammed = new Set(intent.jammed);
    const cuts = new Set(intent.cuts);
    const sel = state.selected;
    const mine = sel !== null && b.pieces[sel].owner === owner;
    const here = mine ? locate(b, sel!).start : null;
    const canAct = state.screen !== 'fight' || state.fight!.movesLeft[owner] > 0;
    const legal = new Set(mine && !state.swapMode && canAct ? legalStarts(b, defs, sel!).filter((s) => s !== here) : []);

    const labels = h('div', { class: 'labels', style: `--slots:${len}` });
    const track = h('div', { class: 'track', style: `--slots:${len}` });
    for (let s = 0; s < len; s++) {
      const isJam = jammed.has(base + s);
      const isCut = cuts.has(base + s);
      labels.append(
        h(
          'span',
          { class: `label${isJam ? ' jam' : ''}${isCut ? ' cut-after' : ''}` },
          isJam ? icon('jam') : null,
          String(base + s + 1),
          isCut ? h('span', { class: 'cut-mark', title: 'The chain is cut here' }, icon('cut')) : null,
        ),
      );
      track.append(
        h('button', {
          class: `slot${isJam ? ' jam' : ''}${isCut ? ' cut-after' : ''}${legal.has(s) ? ' legal' : ''}`,
          type: 'button',
          style: `grid-column:${s + 1}`,
          'aria-label': `Player ${owner + 1}, slot ${base + s + 1}${isJam ? ', jammed' : ''}`,
          onclick: () => tapSlot(owner, s),
        }),
      );
    }
    for (const p of section.placed) {
      const el = pieceView(b, p.uid, steps.get(p.uid));
      el.style.gridColumn = `${p.start + 1} / span ${defOf(b, defs, p.uid).length}`;
      track.append(el);
    }

    const bench = h(
      'div',
      {
        class: `bench${mine && here !== null && canAct ? ' droppable' : ''}`,
        style: `--slots:${len}`,
        onclick: () => {
          if (mine && here !== null) change({ kind: 'bench', uid: sel! });
        },
      },
      section.bench.length === 0 ? h('span', { class: 'bench-empty' }, 'Bench is empty') : null,
    );
    for (const uid of section.bench) {
      const el = pieceView(b, uid, undefined);
      el.style.gridColumn = `span ${defOf(b, defs, uid).length}`;
      bench.append(el);
    }

    const moves =
      state.screen === 'fight' && state.fight!.result === 'ongoing'
        ? h(
            'span',
            { class: `moves${state.fight!.movesLeft[owner] === 0 ? ' none' : ''}` },
            `${state.fight!.movesLeft[owner]} adjustment${state.fight!.movesLeft[owner] === 1 ? '' : 's'} left`,
          )
        : null;

    return {
      row: h(
        'div',
        { class: `row-block p${owner + 1}` },
        h('header', { class: 'section-head' }, h('h3', {}, `Player ${owner + 1}`), moves),
        labels,
        track,
      ),
      bench: h(
        'div',
        { class: `bench-block p${owner + 1}` },
        h('div', { class: 'bench-head' }, `Player ${owner + 1}'s bench`),
        bench,
      ),
    };
  }

  const connChip = (c: 'ember' | 'tide' | 'gale') =>
    h('span', { class: `conn ${c}` }, h('span', { class: 'icon', html: CONNECTOR_SHAPE[c] }), CONNECTOR_NAME[c]);

  /** The join between two players' sections: what one hands to the next. */
  function seamView(owner: number, b: Board, intent: ResolvedIntent, steps: Map<string, ChainStep>): HTMLElement {
    const len = b.sectionLength;
    const lastSlot = owner * len + len;
    const a = `Player ${owner + 1}`;
    const c = `Player ${owner + 2}`;
    const last = b.sections[owner].placed.find((p) => p.start + defOf(b, defs, p.uid).length === len);
    const first = b.sections[owner + 1].placed.find((p) => p.start === 0);
    const cut = intent.cuts.includes(owner * len + len - 1);
    const lastStep = last ? steps.get(last.uid) : undefined;
    const firstStep = first ? steps.get(first.uid) : undefined;
    const ready =
      lastStep && lastStep.fired
        ? lastStep.charge + 1 + lastStep.results.filter((r) => r.kind === 'charge').reduce((n, r) => n + r.value, 0)
        : 0;
    const pct = (n: number) => `+${n * rules().chargePercent}%`;

    let kind: 'joined' | 'open' | 'broken';
    let text: (HTMLElement | string)[];
    if (last && first) {
      if (firstStep && firstStep.fired && !firstStep.broke) {
        kind = 'joined';
        text = [`The chain carries on. ${c} starts at Charge ${firstStep.charge} (${pct(firstStep.charge)}), built by ${a}.`];
      } else if (cut) {
        kind = 'broken';
        text = [`The enemy cuts the chain here this round. ${c} starts again from Charge 0.`];
      } else {
        kind = 'broken';
        text = [`Joined, but a jam breaks the chain here this round. ${c} starts again from Charge 0.`];
      }
    } else if (last) {
      kind = 'open';
      text = [
        `${a} ends on `,
        connChip(defOf(b, defs, last.uid).right),
        ` with Charge ${ready} to hand on. ${c}: put a piece that starts with `,
        connChip(defOf(b, defs, last.uid).right),
        ` in slot ${lastSlot + 1} to take it.`,
      ];
    } else if (first) {
      kind = 'open';
      text = [
        `${c} starts on `,
        connChip(defOf(b, defs, first.uid).left),
        `. ${a}: end slot ${lastSlot} on `,
        connChip(defOf(b, defs, first.uid).left),
        ' to hand your Charge on.',
      ];
    } else {
      kind = 'broken';
      text = [
        `The chain is broken here, so ${c} starts from Charge 0. To link up, fill slots ${lastSlot} and ${lastSlot + 1} with matching connectors.`,
      ];
    }
    return h('div', { class: `seam ${kind}` }, h('span', { class: 'seam-arrow' }, kind === 'broken' ? '✕' : '↳'), h('span', {}, ...text));
  }

  /** The whole chain in one line: how Charge climbs along it, and where it drops. */
  function chargeMap(b: Board, steps: Map<string, ChainStep>): HTMLElement {
    const len = b.sectionLength;
    const occ = occupancy(b, defs);
    const top = Math.max(3, ...[...steps.values()].map((st) => (st.fired ? st.charge : 0)));
    const cells = occ.map((uid, g) => {
      const step = uid ? steps.get(uid) : undefined;
      const owner = Math.floor(g / len);
      const starts = uid !== null && (g === 0 || occ[g - 1] !== uid);
      let inner: HTMLElement | null = null;
      if (uid && step && step.fired) {
        inner = h(
          'span',
          { class: 'cm-bar', style: `height:${Math.round(((step.charge + 1) / (top + 1)) * 100)}%` },
          starts ? h('span', { class: 'cm-n' }, String(step.charge)) : null,
        );
      } else if (uid) inner = h('span', { class: 'cm-jam' }, starts ? icon('jam') : null);
      return h('span', { class: `cm-cell p${owner + 1}${g > 0 && g % len === 0 ? ' cm-seam' : ''}` }, inner);
    });
    return h(
      'div',
      { class: 'charge-map' },
      h('div', { class: 'cm-title' }, 'Charge along the whole chain'),
      h('div', { class: 'cm-cells', style: `--slots:${occ.length}` }, cells),
      h(
        'div',
        { class: 'cm-owners', style: `--players:${b.sections.length}` },
        b.sections.map((_, i) => h('span', { class: `p${i + 1}` }, `Player ${i + 1}`)),
      ),
      h('p', { class: 'fine' }, 'It climbs while pieces stay joined, across players too, and drops to nothing at a gap.'),
    );
  }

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
      return h('li', {}, h('strong', {}, it.name), ' ', intentLines(it, b).map((l) => l.text).join(' '));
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
        h('ul', {}, intentLines(intent, b).map((l) => h('li', { class: `il il-${l.icon}` }, icon(l.icon), h('span', {}, l.text)))),
      ),
      h(
        'details',
        { class: 'moves-list' },
        h('summary', {}, 'All of its moves, in order'),
        h('ol', {}, all),
        h('p', { class: 'fine' }, `It repeats the list. Each time round, its attacks grow by ${e.ramp * b.sections.length}.`),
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
        h('span', { class: 'fine' }, 'If the chain plays as it is: '),
        `enemy loses ${dealt} (${f.enemy.health} → ${after.enemy.health}). ${you} (${f.party.health} → ${after.party.health}). `,
        verdict,
      ),
    );
  }

  function detailView(b: Board, steps: Map<string, ChainStep>): HTMLElement | null {
    const uid = state.selected;
    if (!uid) return null;
    const def = defOf(b, defs, uid);
    const owner = b.pieces[uid].owner;
    const where = locate(b, uid);
    const step = steps.get(uid);
    const inFight = state.screen === 'fight';
    const left = inFight ? state.fight!.movesLeft[owner] : Infinity;
    const conn = (c: 'ember' | 'tide' | 'gale') =>
      h('span', { class: `conn ${c}` }, h('span', { class: 'icon', html: CONNECTOR_SHAPE[c] }), CONNECTOR_NAME[c]);

    const notes: (HTMLElement | string)[] = [];
    if (def.anchor) notes.push(h('li', {}, 'Anchored: a jam does not stop it.'));
    if (step && !step.fired) notes.push(h('li', { class: 'bad' }, 'Jammed this round: it will not fire, and the run breaks here.'));
    else if (step && step.charge > 0) {
      notes.push(h('li', {}, `Charge ${step.charge} here: its amounts are up ${step.charge * rules().chargePercent}%.`));
    } else if (step) notes.push(h('li', {}, 'Charge 0 here: it starts a run.'));
    if (step?.broke === 'cut') notes.push(h('li', { class: 'bad' }, 'The enemy cuts the chain just before it.'));

    const hint = state.swapMode
      ? 'Now tap the piece to swap it with.'
      : left <= 0
        ? `Player ${owner + 1} has no adjustments left this round.`
        : where.start === null
          ? 'Tap a highlighted slot to place it.'
          : 'Tap a highlighted slot to move it, or the bench to take it off.';

    return h(
      'section',
      { class: 'detail panel' },
      h(
        'div',
        { class: 'detail-head' },
        h('h3', {}, def.name),
        h('span', { class: 'fine' }, `Player ${owner + 1} · ${def.length} slot${def.length > 1 ? 's' : ''}`),
      ),
      h('p', { class: 'conns' }, conn(def.left), h('span', { class: 'arrow' }, '→'), conn(def.right)),
      h('ul', { class: 'effects' }, def.effects.map((e) => h('li', {}, effectText(e) + '.')), notes),
      h('p', { class: 'fine hint' }, hint, inFight && left > 0 ? ' Each change costs 1 adjustment.' : ''),
      h(
        'div',
        { class: 'detail-actions' },
        h(
          'button',
          {
            type: 'button',
            class: state.swapMode ? 'on' : '',
            disabled: left <= 0,
            onclick: () => {
              state.swapMode = !state.swapMode;
              state.message = null;
              render();
            },
          },
          state.swapMode ? 'Cancel swap' : 'Swap with…',
        ),
        where.start !== null
          ? h('button', { type: 'button', disabled: left <= 0, onclick: () => change({ kind: 'bench', uid }) }, 'To bench')
          : null,
        h(
          'button',
          {
            type: 'button',
            onclick: () => {
              clearSelection();
              render();
            },
          },
          'Close',
        ),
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
        h('button', { type: 'button', onclick: () => toSetup() }, 'Change enemy'),
      ),
    );
  }

  function toSetup(): void {
    state.screen = 'setup';
    state.fight = null;
    clearSelection();
    state.message = null;
    render();
  }

  function playScreen(): HTMLElement[] {
    const b = board();
    const inFight = state.screen === 'fight';
    const f = inFight ? state.fight! : startFight(b, enemy(), rules());
    const over = f.result !== 'ongoing';
    const intent = intentFor(enemy(), f.round, b);
    const quiet: ResolvedIntent = { ...intent, jammed: [], cuts: [] };
    const shown = over ? quiet : intent;
    const steps = new Map(resolveChain(b, defs, rules(), shown).map((s) => [s.uid, s]));
    const after = over ? f : playRound(f, defs, enemy(), rules()).fight;

    const rows: HTMLElement[] = [];
    const benches: HTMLElement[] = [];
    b.sections.forEach((_, owner) => {
      const view = sectionView(owner, b, shown, steps);
      rows.push(view.row);
      benches.push(view.bench);
      if (owner < b.sections.length - 1) rows.push(seamView(owner, b, shown, steps));
    });
    const many = b.sections.length > 1;
    const chain = h(
      'section',
      { class: 'chain panel' },
      h(
        'div',
        { class: 'chain-head' },
        h('h2', {}, many ? 'The party\'s chain' : 'Your chain'),
        h('span', { class: 'fine' }, many ? 'One chain, played in slot order' : 'Played in slot order'),
      ),
      chargeMap(b, steps),
      ...rows,
    );
    const benchArea = h('section', { class: 'benches' }, benches);

    const placedCount = b.sections.reduce((n, s) => n + s.placed.length, 0);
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
            h('button', { type: 'button', class: 'primary', disabled: placedCount === 0, onclick: beginFight }, 'Start fight'),
          ];

    return [
      h(
        'header',
        { class: 'top' },
        h('h1', {}, inFight ? 'Fight' : 'Arrange your chain'),
        h('span', { class: 'fine' }, `Deal ${state.seed}`),
      ),
      inFight && over ? resultView(f) : null,
      enemyView(f, intent, b),
      over ? null : forecastView(f, after),
      !inFight
        ? h(
            'p',
            { class: 'fine lead' },
            'Tap a piece, then a slot. Touching pieces must share a connector. Everyone builds the same chain: it runs through Player 1\'s slots, then straight on into the next player\'s.',
          )
        : null,
      h('div', { class: 'ticker', id: 'ticker', 'aria-live': 'polite' }, state.playing ? 'The chain plays…' : ''),
      chain,
      benchArea,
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
          h('li', {}, 'The party builds one chain on one long track. Each player owns a stretch of it and a handful of pieces of different lengths.'),
          h('li', {}, 'Every piece has a connector on each end. Pieces that touch must share a connector. An empty slot is always allowed.'),
          h('li', {}, 'The chain plays left to right. Each piece in an unbroken run adds 1 Charge, and Charge makes the pieces after it stronger. A gap resets it.'),
          h('li', {}, 'Charge carries from one player into the next when their pieces join at the seam, so an early player can build it up for a later player to spend.'),
          h('li', {}, 'Each round the enemy shows what it will do. Some moves jam slots or cut the chain.'),
          h('li', {}, 'Before the chain plays, each player may make a few adjustments: move a piece, bench one, or swap two.'),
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
