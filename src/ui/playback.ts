// Playing a round back: the pieces light up as their sparks reach them, the
// health bars and block counters follow, and the ticker says what each piece
// did. The rules have already played the round; this only shows it.

import { defOf, NO_MARKS, raisedByCharge } from '../rules';
import type { Fight, FightEvent, SideName } from '../rules';
import { storeLog } from './appstate';
import type { App } from './appstate';
import { h, sleep } from './dom';
import { resultText } from './text';

export function makePlayback(app: App) {
  const { root, state, render, enemy } = app;

  function describe(ev: FightEvent, f: Fight): string {
    if (ev.type === 'piece') {
      const ours = ev.side === 'party';
      const name = `${ours ? '' : `${enemy().name}'s `}${defOf(ours ? f.board : f.foe, app.defs, ev.step.uid).name}`;
      if (!ev.step.fired) return `${name} is ${ev.step.skipped === 'stagger' ? 'staggered' : 'jammed'} and does not fire.`;
      // A Charge that raised nothing it did (a bash's) is not named.
      const charge = ev.step.charge > 0 && ev.step.results.some((r) => raisedByCharge(r.kind)) ? ` (Charge ${ev.step.charge})` : '';
      const thorns = ev.thornsTaken > 0 ? ` ${ours ? 'You take' : 'It takes'} ${ev.thornsTaken} damage from thorns.` : '';
      const burn = ev.burnTaken > 0 ? ` ${ours ? 'You take' : 'It takes'} ${ev.burnTaken} damage from burn.` : '';
      const wards = ev.warded === 1 ? ' A ward stops one hit.' : ev.warded > 1 ? ` Wards stop ${ev.warded} hits.` : '';
      return `${name}${charge}${ev.step.twice ? ', twice' : ''}: ${ev.step.results.map((r) => resultText(r, true)).join(', ')}.${wards}${thorns}${burn}`;
    }
    // In the log's third person, as thorns and burn are.
    if (ev.type === 'fatigue') return `${ev.side === 'party' ? 'You take' : 'It takes'} ${ev.amount} damage from fatigue.`;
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

  type PieceEvent = Extract<FightEvent, { type: 'piece' }>;
  type FatigueEvent = Extract<FightEvent, { type: 'fatigue' }>;

  /**
   * The pieces lit during playback. Several are lit at once now that both sparks run by distance, and a board
   * is drawn again when a jam or a cut lands on it, so each is remembered here and lit again where it had got to.
   */
  const lit = new Map<string, { side: SideName; uid: string; fired: boolean; from: number; lasts: number }>();
  const dimming = new Set<ReturnType<typeof setTimeout>>();

  function pieceOn(side: SideName, uid: string): SVGElement | null {
    return root.querySelector<SVGElement>(`${side === 'party' ? '.board-panel' : '.foe-board'} [data-uid="${uid}"]`);
  }

  function light(key: string): void {
    const entry = lit.get(key);
    if (!entry) return;
    const piece = pieceOn(entry.side, entry.uid);
    if (!piece) return;
    if (!entry.fired) {
      piece.classList.add('fizzled');
      return;
    }
    const gone = performance.now() - entry.from;
    if (gone >= entry.lasts) return;
    // The bar across a piece fills in the time the spark takes to cross it: what follows it fires as the bar ends.
    piece.style.setProperty('--beat', `${Math.round(entry.lasts)}ms`);
    piece.style.setProperty('--since', `${-Math.round(gone)}ms`);
    piece.classList.remove('firing');
    void piece.getBoundingClientRect();
    piece.classList.add('firing');
  }

  function unlight(): void {
    dimming.forEach((t) => clearTimeout(t));
    dimming.clear();
    lit.clear();
  }

  /** Show everything that fires at one moment of a round: the pieces the two sparks reach at the same time. */
  function show(moment: PieceEvent[], before: { enemy: number; party: number; partyMarks: string; foeMarks: string }, f: Fight): void {
    const ticker = root.querySelector<HTMLElement>('#ticker');
    ticker?.replaceChildren(...moment.map((ev) => h('div', { class: ev.side }, describe(ev, f))));
    const last = moment[moment.length - 1];
    // A jam or a cut shows on the board it lands on from the moment its piece fires.
    if (JSON.stringify(last.partyMarks) !== before.partyMarks) {
      app.redraw.party?.(last.partyMarks);
      for (const [key, entry] of lit) if (entry.side === 'party') light(key);
    }
    if (JSON.stringify(last.foeMarks) !== before.foeMarks) {
      app.redraw.foe?.(last.foeMarks);
      for (const [key, entry] of lit) if (entry.side === 'foe') light(key);
    }
    for (const ev of moment) {
      const key = `${ev.side} ${ev.step.uid}`;
      const entry = { side: ev.side, uid: ev.step.uid, fired: ev.step.fired, from: performance.now(), lasts: (ev.takes * PIECE_BEAT) / state.speed };
      lit.set(key, entry);
      light(key);
      if (!ev.step.fired) continue;
      const timer = setTimeout(() => {
        dimming.delete(timer);
        if (lit.get(key) !== entry) return;
        lit.delete(key);
        pieceOn(entry.side, entry.uid)?.classList.remove('firing');
      }, entry.lasts);
      dimming.add(timer);
    }
    setBar('enemy-health', last.enemyHealth, f.enemy.maxHealth);
    setChip('enemy-block', last.enemyBlock);
    setBar('party-health', last.partyHealth, f.party.maxHealth);
    setChip('party-block', last.partyBlock);
    // One number for each side for the moment, so that two hits at once do not print over each other.
    if (last.enemyHealth < before.enemy) float('enemy-health', `-${before.enemy - last.enemyHealth}`, 'hurt');
    if (last.enemyHealth > before.enemy) float('enemy-health', `+${last.enemyHealth - before.enemy}`, 'mend');
    if (last.partyHealth < before.party) float('party-health', `-${before.party - last.partyHealth}`, 'hurt');
    if (last.partyHealth > before.party) float('party-health', `+${last.partyHealth - before.party}`, 'mend');
    before.enemy = last.enemyHealth;
    before.party = last.partyHealth;
    before.partyMarks = JSON.stringify(last.partyMarks);
    before.foeMarks = JSON.stringify(last.foeMarks);
  }

  /** Show fatigue at the end of a round: both sides' lines, and the health it took floating on each bar. */
  function showFatigue(moment: FatigueEvent[], before: { enemy: number; party: number }, f: Fight): void {
    root.querySelector<HTMLElement>('#ticker')?.replaceChildren(...moment.map((ev) => h('div', { class: ev.side }, describe(ev, f))));
    const last = moment[moment.length - 1];
    setBar('enemy-health', last.enemyHealth, f.enemy.maxHealth);
    setBar('party-health', last.partyHealth, f.party.maxHealth);
    if (last.enemyHealth < before.enemy) float('enemy-health', `-${before.enemy - last.enemyHealth}`, 'hurt');
    if (last.partyHealth < before.party) float('party-health', `-${before.party - last.partyHealth}`, 'hurt');
    before.enemy = last.enemyHealth;
    before.party = last.partyHealth;
  }

  /** How long the spark takes to cross one cell of a piece in a round played back at normal speed, in milliseconds. */
  const PIECE_BEAT = 480;

  /**
   * Show a round that has been played. Both sparks run at once and the playback keeps their time: pieces
   * reached at the same moment fire together, and the wait before the next ones is the time a spark takes
   * to reach them. `fight` is the fight as it stood before the round.
   */
  async function playRound(fight: Fight, events: FightEvent[]): Promise<void> {
    state.playing = true;
    state.skip = false;
    state.selected = null;
    state.foeSelected = null;
    state.message = null;
    render();
    root.querySelector('.enemy')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

    const before = { enemy: fight.enemy.health, party: fight.party.health, partyMarks: JSON.stringify(NO_MARKS), foeMarks: JSON.stringify(NO_MARKS) };
    let i = 0;
    let ends = 0;
    while (i < events.length && !state.skip) {
      const first = events[i];
      if (first.type === 'fatigue') {
        // Both sides' fatigue lands at once, after the last piece has been crossed.
        const moment: FatigueEvent[] = [];
        for (let ev = events[i]; ev && ev.type === 'fatigue'; ev = events[i]) {
          moment.push(ev);
          i += 1;
        }
        showFatigue(moment, before, fight);
        await sleep(1100 / state.speed);
        continue;
      }
      if (first.type !== 'piece') {
        root.querySelector<HTMLElement>('#ticker')?.replaceChildren(describe(first, fight));
        i += 1;
        await sleep(1100 / state.speed);
        continue;
      }
      const moment: PieceEvent[] = [];
      for (let ev = events[i]; ev && ev.type === 'piece' && ev.time === first.time; ev = events[i]) {
        moment.push(ev);
        i += 1;
      }
      show(moment, before, fight);
      ends = Math.max(ends, ...moment.map((ev) => ev.time + ev.takes));
      // Wait for the next pieces to be reached; after the last ones, for the sparks to finish crossing them.
      const next = events[i];
      // Fatigue waits for the sparks to finish crossing the last pieces, as the end of the round does.
      const beats = next?.type === 'piece' ? next.time - first.time : next?.type === 'fatigue' ? next.time - first.time : next ? 1 : ends - first.time;
      await sleep((beats * PIECE_BEAT) / state.speed);
    }
    unlight();

    // The Combat log keeps every round of the fight, newest first, each in the order things happened.
    state.log = [{ round: fight.round, lines: events.map((ev) => describe(ev, fight)) }, ...state.log];
    if (state.run) storeLog(state.run, state.log);
    state.playing = false;
  }

  return { playRound };
}
