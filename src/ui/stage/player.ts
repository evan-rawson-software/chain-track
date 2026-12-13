// The player: shows a fight that the rules have already played (2026-12-12: fights have no rounds; each side's spark
// starts again on its own timer until one side falls). It asks the director for the fight's cues and plays them
// against the stage in one requestAnimationFrame loop: the sparks run, pieces fill and punch as they are crossed, what
// they do flies to where it lands, the bars, numbers, the block on the bars and jams follow, and the ticker says what each
// piece did. Speed (which can change while the fight plays), Skip, hit-stops and reduced motion are handled here and
// nowhere else. When the last cue has played, the fight goes into the Combat log and the screen takes over again.
//
// It also plays the arranging trace (`syncTrace`): the faint spark that loops
// through the party's board while it can be arranged, from the director's
// `traceOf`. It is handed to the browser as endless Web Animations, so it costs
// no frame loop.

import { bossPrize, defOf, fightAtStart, playFight, resolveChain } from '../../rules';
import type { Board, Fight, FightEvent, PortType, Run, SideName } from '../../rules';
import { content } from '../../rules/content';
import type { App, LogSpark } from '../appstate';
import { h } from '../dom';
import { BOARD, BOARD_CELL, CELL, INK, MARGIN } from '../draw';
import { fightLine, fightSummary } from '../text';
import { direct, endingOf, endState, PIECE_BEAT, totalsOf, traceOf } from './director';
import type { Cue, Ending, Tone } from './director';
import type { Stage } from './stage';

/**
 * The glow round a spark: the colour of the connector it came in by, bright enough for the navy board. Gold at an entry with no socket known.
 * White where both sides of a link were rainbow (2026-12-13, proposed): every colour at once.
 */
const GLOW: Record<PortType | 'gold', string> = { ember: '#ff6a52', tide: '#4cc6ff', gale: '#52e391', rainbow: '#ffffff', gold: '#ffd23f' };

/** The colour of what flies from a piece: a hit, block, healing, what hinders, burn and thorns. */
const TONE: Record<Tone, string> = { damage: '#ff5a4f', block: '#4cc6ff', heal: '#52e391', hinder: '#c493ff', burn: '#ffb347' };

/** How long a number stays on a health bar, in milliseconds. */
const FLOAT_MS = 900;

/** How long the lines of a threat that lands flash, in milliseconds at normal speed. */
const THREAT_MS = 700;
/** The flash of a threat's lines: red where a smash hits, white where a guard stops it, purple for a sever. */
const THREAT_FLASH: Record<'hit' | 'stopped' | 'sever', string> = { hit: 'rgba(255, 59, 59, 0.62)', stopped: 'rgba(255, 255, 255, 0.55)', sever: 'rgba(207, 166, 255, 0.6)' };

/** How long a jam's or a cut's beam takes to sweep its lines, a piece's punch, a big hit's shake and a puff, in milliseconds at normal speed. */
const SWEEP_MS = 560;
const PUNCH_MS = 170;
const SHAKE_MS = 260;
const PUFF_MS = 460;

type SparkCue = Extract<Cue, { kind: 'spark' }>;
type TrailCue = Extract<Cue, { kind: 'trail' }>;
type LightCue = Extract<Cue, { kind: 'light' }>;
type BoltCue = Extract<Cue, { kind: 'bolt' }>;
type Point = { x: number; y: number };

/** Where a point on a board is in a layer of the board's size, in pixels, and how many pixels a cell is there. */
type Place = { at: (x: number, y: number) => Point; cell: number };

export type Player = ReturnType<typeof makePlayer>;

export function makePlayer(app: App, stage: Stage) {
  const { root, state, render, enemy } = app;

  /** The words for an event, in the Combat log's style. */
  function line(ev: FightEvent, f: Fight): string {
    return fightLine(
      ev,
      (p) => {
        const ours = p.side === 'party';
        return `${ours ? '' : `${enemy().name}'s `}${defOf(ours ? f.board : f.foe, app.defs, p.step.uid).name}`;
      },
      // The guard that stopped a smash, by name.
      (side, uid) => defOf(side === 'party' ? f.board : f.foe, app.defs, uid).name,
    );
  }

  const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /**
   * Show a fight that has been played. `fight` is the fight at its start (`fightAtStart`). Both sparks run on their own
   * timers and keep the rules' time: pieces reached at the same moment fire together. The speed can change while it
   * plays: the fight is then shown on from where it had got to, at the new speed.
   */
  async function showFight(fight: Fight, events: FightEvent[]): Promise<void> {
    state.playing = true;
    state.skip = false;
    state.selected = null;
    state.foeSelected = null;
    state.message = null;
    render();
    root.querySelector('.enemy')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

    const reduced = reducedMotion();
    if (stage.on) {
      stage.busy = true;
      // What each side loses in the fight counts up from nothing.
      stage.setTally('party', null);
      stage.setTally('foe', null);
      try {
        /** How far into the fight the show has got, in beats, when the speed changed. */
        let from = 0;
        for (;;) {
          const speed = state.speed;
          const beat = PIECE_BEAT / speed;
          const cues = direct({ fight, events, defs: app.defs, beat: PIECE_BEAT, speed, reducedMotion: reduced, line: (ev) => line(ev, fight) });
          const stopped = await play(cues, reduced, Math.round(from * beat), () => state.speed !== speed);
          if (stopped === null) break;
          from = stopped / beat;
        }
      } finally {
        stage.busy = false;
      }
    }
    state.log = logOf(fight, events);
    state.playing = false;
  }

  /**
   * The Combat log of a fight (the owner's choice: the whole fight, newest first): its events in the order they
   * happened, under a heading for each of the party's sparks, newest first, with the enemy's in between; the last line
   * of all says what the fight came to. `fight` is the fight at its start.
   */
  function logOf(fight: Fight, events: FightEvent[]): LogSpark[] {
    const sections: LogSpark[] = [];
    for (const ev of events) {
      if (ev.type === 'spark' && ev.side === 'party') sections.push({ spark: ev.spark, lines: [] });
      const text = line(ev, fight);
      if (text === '') continue;
      if (sections.length === 0) sections.push({ spark: 1, lines: [] });
      sections[sections.length - 1].lines.push(text);
    }
    const kept = sections.filter((s) => s.lines.length > 0);
    const { dealt, took } = totalsOf(fight, events);
    if (kept.length > 0) Object.assign(kept[kept.length - 1], { lines: [...kept[kept.length - 1].lines, fightSummary(dealt, took)], dealt, took });
    return kept.reverse();
  }

  /** The Combat log of a fight that has been played, without showing it: played again from its start (after a reload, or for a guest who joins after it). */
  function logFor(f: Fight): LogSpark[] {
    const start = fightAtStart(f);
    return logOf(start, playFight(start, app.defs, content.rules).events);
  }

  /**
   * Play cues against the stage until the last one. One requestAnimationFrame loop starts each cue on time; what
   * moves smoothly in between (a spark along its track, a piece's fill, a bolt in flight) is handed to the browser as
   * a Web Animation started at the right point, so the loop itself does almost nothing between cues.
   */
  function play(cues: Cue[], reduced: boolean, from = 0, interrupt: () => boolean = () => false): Promise<number | null> {
    return new Promise((resolve) => {
      let start = performance.now() - from;
      let next = 0;
      let done = false;
      let frame = 0;
      let drawn = stage.drawnTimes;
      /** A hit-stop under way: when it began and ends, and the animations it has paused. */
      let hold: { from: number; until: number; paused: Animation[] } | null = null;
      /** The heads and trails of the sparks running now, the bolts in flight and the puffs, and when each goes (fight time). */
      const sparks: { el: Element; until: number }[] = [];
      const lights: LightCue[] = [];
      const fizzled: { side: SideName; uid: string }[] = [];
      /** Pieces that have been lit or marked, so the marks can be taken off at the end. */
      const touched = new Set<SVGGElement>();
      /** Numbers, flashes and beams: they go by the clock. */
      const floats: { el: Element; until: number }[] = [];
      /** The trail asked for behind each spark, by the spark's id. It comes just before its spark. */
      const trails = new Map<number, TrailCue>();
      /** Bolts to launch this frame: where they go is read for all of them before anything is added to the page. */
      let launching: BoltCue[] = [];

      /** Where each board's points are in its spark layer: read once a fight, since reading it makes the browser lay the page out. */
      const places = new Map<SideName, Place | null>();
      const placeOf = (side: SideName): Place | null => {
        if (!places.has(side)) places.set(side, stage.inLayer(side));
        return places.get(side) ?? null;
      };

      /** Start a spark (and its trail, if it has one) where it should be at time `t`. Its size and glow are its Charge. */
      function startSpark(cue: SparkCue, t: number): void {
        const layer = stage.sparkLayer(cue.side);
        const place = placeOf(cue.side);
        if (!place) return;
        const color = GLOW[cue.glow ?? 'gold'];
        const duration = Math.max(1, cue.end - cue.at);
        const frames = (opacity: number | null): Keyframe[] =>
          cue.track.map((p) => {
            const at = place.at(p.x, p.y);
            const frame: Keyframe = { offset: Math.max(0, Math.min(1, (p.t - cue.at) / duration)), transform: `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)` };
            if (opacity !== null) frame.opacity = opacity;
            return frame;
          });
        const make = (cls: string, opacity: number | null, delay: number): HTMLElement => {
          const el = h(
            'div',
            { class: `spark ${cls}${cue.dim ? ' dim' : ''}`, style: `--glow:${color};--cell:${place.cell.toFixed(1)}px;--power:${cue.power.toFixed(2)}` },
            h('div', { class: 'spark-glow' }),
            h('div', { class: 'spark-core' }),
          );
          layer.append(el);
          const anim = el.animate(frames(opacity), { duration, easing: 'linear', fill: 'both', delay });
          anim.currentTime = t - cue.at;
          return el;
        };
        // The trail: a smaller, fainter copy a moment behind, which catches up as the head goes out. One copy only: each
        // is another thing to animate on a phone. Not under reduced motion.
        const trail = trails.get(cue.id);
        if (trail && !cue.dim) sparks.push({ el: make('tail', 0.6, trail.length), until: cue.end + trail.length });
        sparks.push({ el: make('head', null, 0), until: cue.end });
      }

      /**
       * Light a piece's fill where it should be at time `t`: it spreads out from where the spark came in (the owner's
       * decision of 2026-12-12) and covers the piece by the time the spark reaches its farthest cell.
       */
      function light(cue: LightCue, el: SVGGElement, t: number): void {
        touched.add(el);
        el.classList.add('firing');
        // With less motion the piece is simply lit for that time, which the style sheet does.
        if (reduced) return;
        const wipe = el.querySelector<SVGPathElement>('.wipe');
        if (!wipe) return;
        const anim = wipe.animate(spreadFrames(wipe, cue.from), { duration: Math.max(1, cue.end - cue.at), easing: 'linear', fill: 'forwards' });
        anim.currentTime = t - cue.at;
        fills.get(el)?.cancel();
        fills.set(el, anim);
      }

      /** The fill running on each piece. */
      const fills = new Map<SVGGElement, Animation>();
      function unlight(el: SVGGElement): void {
        el.classList.remove('firing');
        fills.get(el)?.cancel();
        fills.delete(el);
      }

      /** A piece punches: it squashes and stretches about its middle, a little harder each time. Its tabs go with it. */
      function punch(side: SideName, uid: string, power: number): void {
        const parts = stage.punched(side, uid);
        if (parts.length === 0) return;
        const box = parts[0].getBBox();
        const origin = `${(box.x + box.width / 2).toFixed(1)}px ${(box.y + box.height / 2).toFixed(1)}px`;
        const a = 0.05 + 0.08 * power;
        for (const el of parts) {
          // The piece is put in place by its transform attribute; the punch keeps that place and scales on top of it.
          const m = el.transform.baseVal.consolidate()?.matrix;
          const base = `translate(${m?.e ?? 0}px, ${m?.f ?? 0}px)`;
          el.style.transformOrigin = origin;
          el.animate(
            [
              { transform: `${base} scale(1, 1)` },
              { transform: `${base} scale(${(1 + a).toFixed(3)}, ${(1 - a * 0.7).toFixed(3)})`, offset: 0.3 },
              { transform: `${base} scale(${(1 - a * 0.35).toFixed(3)}, ${(1 + a * 0.5).toFixed(3)})`, offset: 0.65 },
              { transform: `${base} scale(1, 1)` },
            ],
            { duration: Math.round(PUNCH_MS / state.speed), easing: 'ease-out' },
          );
        }
      }

      /** Launch the bolts asked for this frame: read where each goes first, then add them all. */
      function launch(t: number): void {
        if (launching.length === 0) return;
        const ways = launching.map((cue) => {
          const from = stage.onScreen(cue.side, cue.from.x, cue.from.y);
          const to = cue.onto === 'bar' ? stage.barEdge(cue.target) : cue.onto === 'block' ? stage.blockPoint(cue.target) : cue.to ? stage.onScreen(cue.target, cue.to.x, cue.to.y) : null;
          return { cue, from, to };
        });
        launching = [];
        for (const { cue, from, to } of ways) {
          if (!from || !to) continue;
          const duration = Math.max(1, cue.end - cue.at);
          // A slight arc, bowing up from the straight line, more for a longer way.
          const dx = to.x - from.x;
          const dy = to.y - from.y;
          const len = Math.hypot(dx, dy) || 1;
          const bow = Math.min(60, len * 0.18);
          const c = { x: (from.x + to.x) / 2 + (dy / len) * bow * (dx >= 0 ? 1 : -1), y: (from.y + to.y) / 2 - Math.abs(dx / len) * bow };
          const frames: Keyframe[] = [0, 0.25, 0.5, 0.75, 1].map((k) => {
            const x = (1 - k) * (1 - k) * from.x + 2 * (1 - k) * k * c.x + k * k * to.x;
            const y = (1 - k) * (1 - k) * from.y + 2 * (1 - k) * k * c.y + k * k * to.y;
            return { offset: k, transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(0.7 + 0.5 * k).toFixed(2)})` };
          });
          const px = 11 + 15 * cue.size;
          const el = h('div', { class: `bolt ${cue.tone}`, style: `--glow:${TONE[cue.tone]};--px:${px.toFixed(1)}px` }, h('div', { class: 'bolt-glow' }), h('div', { class: 'bolt-core' }));
          stage.overlay.append(el);
          const anim = el.animate(frames, { duration, easing: 'cubic-bezier(0.45, 0, 0.9, 0.65)', fill: 'both' });
          anim.currentTime = Math.min(duration, t - cue.at);
          sparks.push({ el, until: cue.end });
        }
      }

      /** Flash the lines a threat lands on, on its board's spark layer, and take the flash away when it has faded. */
      function flash(cue: Extract<Cue, { kind: 'threat' }>, now: number): void {
        const place = placeOf(cue.side);
        if (!place || cue.lines.length === 0) return;
        const box = lanesBox(place, cue.line, cue.lines, cue.width, cue.height);
        const el = h('div', {
          class: `threat-flash ${cue.outcome}`,
          style: `position:absolute;left:${box.left.toFixed(1)}px;top:${box.top.toFixed(1)}px;width:${box.width.toFixed(1)}px;height:${box.height.toFixed(1)}px;background:${THREAT_FLASH[cue.outcome]};border-radius:6px;pointer-events:none`,
        });
        stage.sparkLayer(cue.side).append(el);
        const ms = Math.round(THREAT_MS / state.speed);
        if (!reduced) {
          // A smash slams down its lines (or across them) before it fades; a stopped one and a sever just fade.
          el.style.transformOrigin = cue.line === 'columns' ? 'top' : 'left';
          const along = cue.line === 'columns' ? 'scaleY' : 'scaleX';
          el.animate(
            cue.outcome === 'hit'
              ? [{ transform: `${along}(0)`, opacity: 1 }, { transform: `${along}(1)`, opacity: 1, offset: 0.14 }, { transform: `${along}(1)`, opacity: 0 }]
              : [{ opacity: 1 }, { opacity: 0 }],
            { duration: ms, easing: 'ease-out', fill: 'forwards' },
          );
        }
        floats.push({ el, until: now + ms });
        // A guard that stops a smash rings: it punches hard, and the lines say so in a word.
        if (cue.outcome === 'stopped') {
          if (cue.guard && !reduced) punch(cue.side, cue.guard, 1);
          const word = h('div', { class: 'lane-word', style: `left:${(box.left + box.width / 2).toFixed(1)}px;top:${(box.top + box.height / 2).toFixed(1)}px` }, 'Stopped');
          stage.sparkLayer(cue.side).append(word);
          floats.push({ el: word, until: now + Math.max(ms, 900) });
        }
      }

      /** A jam's or a cut's beam sweeping the lines it lands on, as their hatching is drawn. */
      function sweep(cue: Extract<Cue, { kind: 'sweep' }>, now: number): void {
        const place = placeOf(cue.side);
        if (!place) return;
        const box = lanesBox(place, cue.line, cue.lines, cue.width, cue.height);
        const beam = h('div', { class: 'beam' });
        const el = h('div', { class: `lane-sweep ${cue.what} ${cue.line}`, style: `left:${box.left.toFixed(1)}px;top:${box.top.toFixed(1)}px;width:${box.width.toFixed(1)}px;height:${box.height.toFixed(1)}px` }, beam);
        stage.sparkLayer(cue.side).append(el);
        const ms = Math.round(SWEEP_MS / state.speed);
        if (!reduced) {
          const move = cue.line === 'columns' ? ['translateY(-100%)', `translateY(${box.height.toFixed(1)}px)`] : ['translateX(-100%)', `translateX(${box.width.toFixed(1)}px)`];
          beam.animate([{ transform: move[0] }, { transform: move[1] }], { duration: Math.round(ms * 0.7), easing: 'ease-in', fill: 'both' });
          el.animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], { duration: ms, fill: 'forwards' });
        }
        floats.push({ el, until: now + ms });
      }

      /** A puff where the spark loses its Charge: going into a cut piece, or leaving a severed one. */
      function puff(cue: Extract<Cue, { kind: 'puff' }>, t: number): void {
        const place = placeOf(cue.side);
        if (!place) return;
        const at = place.at(cue.x, cue.y);
        const el = h('div', { class: `puff ${cue.why}`, style: `--cell:${place.cell.toFixed(1)}px;transform:translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)` }, h('div', {}));
        stage.sparkLayer(cue.side).append(el);
        const ms = Math.round(PUFF_MS / state.speed);
        el.firstElementChild!.animate([{ transform: 'translate(-50%, -50%) scale(0.3)', opacity: 1 }, { transform: 'translate(-50%, -50%) scale(1.5)', opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
        sparks.push({ el, until: t + ms });
      }

      /** A big hit shakes the side it lands on: its board and its bar. */
      function shake(side: SideName, power: number): void {
        const d = 2 + 4 * power;
        for (const el of stage.shaken(side)) {
          el.animate(
            [
              { transform: 'translate(0, 0)' },
              { transform: `translate(${-d}px, ${(d * 0.4).toFixed(1)}px)` },
              { transform: `translate(${d}px, ${(-d * 0.3).toFixed(1)}px)` },
              { transform: `translate(${(-d * 0.5).toFixed(1)}px, 0)` },
              { transform: 'translate(0, 0)' },
            ],
            { duration: Math.round(SHAKE_MS / state.speed), easing: 'ease-out' },
          );
        }
      }

      /** Hold the show still for a moment (a hit-stop): every animation on the stage pauses, and the fight's clock stops. */
      function holdFor(ms: number, now: number): void {
        if (hold) return;
        const paused = stage.element.getAnimations({ subtree: true }).filter((a) => a.playState === 'running');
        for (const a of paused) a.pause();
        hold = { from: now, until: now + ms, paused };
      }

      /** Let a hit-stop go: the fight's clock carries on from where it stopped. */
      function release(now: number): void {
        if (!hold) return;
        start += Math.max(0, Math.min(now, hold.until) - hold.from);
        for (const a of hold.paused) a.play();
        hold = null;
      }

      /** A side's block bar pops as it goes up: it swells upwards from the health bar it rides on, and settles. */
      function pop(el: Element): void {
        if (!reduced) el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.04, 1.3)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
      }

      // ---- the endings ----

      /** A side's board flashes white as the last hit lands. */
      function flashBoard(side: SideName, power: number, now: number): void {
        const el = h('div', { class: 'end-flash' });
        stage.sparkLayer(side).append(el);
        const ms = 380;
        el.animate([{ opacity: 0.35 + 0.5 * power }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
        floats.push({ el, until: now + ms });
      }

      /** A piece leaves its board: it falls or is thrown, turning and fading. It stays gone (the stage's `gone` mark keeps it so). */
      function drop(cue: Extract<Cue, { kind: 'drop' }>, t: number): void {
        const parts = stage.punched(cue.side, cue.uid);
        if (parts.length === 0) return;
        const box = parts[0].getBBox();
        const origin = `${(box.x + box.width / 2).toFixed(1)}px ${(box.y + box.height / 2).toFixed(1)}px`;
        const duration = Math.max(1, cue.end - cue.at);
        const away = `translate(${(cue.dx * CELL).toFixed(1)}px, ${(cue.dy * CELL).toFixed(1)}px) rotate(${cue.spin}deg)`;
        for (const el of parts) {
          const m = el.transform.baseVal.consolidate()?.matrix;
          const base = `translate(${m?.e ?? 0}px, ${m?.f ?? 0}px)`;
          el.style.transformOrigin = origin;
          const anim = el.animate(
            [
              { transform: `${base} translate(0px, 0px) rotate(0deg)`, opacity: 1 },
              { transform: `${base} translate(0px, ${(-0.12 * CELL).toFixed(1)}px) rotate(${(cue.spin * 0.1).toFixed(1)}deg)`, opacity: 1, offset: 0.18 },
              { transform: `${base} ${away}`, opacity: 0 },
            ],
            { duration, easing: 'cubic-bezier(0.45, 0, 0.85, 0.5)', fill: 'forwards' },
          );
          anim.currentTime = Math.min(duration, Math.max(0, t - cue.at));
        }
        stage.shadow(cue.side, cue.uid)?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: Math.round(duration * 0.3), fill: 'forwards' });
      }

      /** A piece's spark goes out: the piece dims where it stands. */
      function fade(side: SideName, uid: string): void {
        for (const el of stage.punched(side, uid)) el.animate([{ opacity: 1 }, { opacity: 0.4 }], { duration: Math.round(420 / state.speed), easing: 'ease-out', fill: 'forwards' });
      }

      /** Words over the stage for a while, such as "Floor cleared". */
      function banner(cue: Extract<Cue, { kind: 'banner' }>, now: number): void {
        const el = h('div', { class: 'stage-banner', role: 'status' }, h('span', {}, cue.text));
        stage.overlay.append(el);
        const ms = Math.max(1, cue.end - cue.at);
        el.firstElementChild!.animate(
          [
            { transform: 'scale(0.5) rotate(-6deg)', opacity: 0 },
            { transform: 'scale(1.08) rotate(-2deg)', opacity: 1, offset: 0.12 },
            { transform: 'scale(1) rotate(-2deg)', opacity: 1, offset: 0.2 },
            { transform: 'scale(1) rotate(-2deg)', opacity: 1, offset: 0.85 },
            { transform: 'scale(0.96) rotate(-2deg)', opacity: 0 },
          ],
          { duration: ms, easing: 'ease-out', fill: 'forwards' },
        );
        floats.push({ el, until: now + ms });
      }

      /** New rows slide onto the bottom of a board: drawn over the page below its picture, and kept until the boards are looked at again. */
      function row(cue: Extract<Cue, { kind: 'row' }>, t: number): void {
        const a = stage.onScreen(cue.side, 0, cue.height);
        const b = stage.onScreen(cue.side, cue.width, cue.height + cue.rows);
        if (!a || !b) return;
        const w = cue.width * CELL;
        const hgt = cue.rows * CELL;
        let cells = '';
        for (let y = 0; y < cue.rows; y++) for (let x = 0; x < cue.width; x++) cells += `<rect x="${x * CELL + 3.5}" y="${y * CELL + 3.5}" width="${CELL - 7}" height="${CELL - 7}" rx="8" fill="${BOARD_CELL}"/>`;
        const el = h('div', {
          class: 'new-row',
          style: `left:${a.x.toFixed(1)}px;top:${a.y.toFixed(1)}px;width:${(b.x - a.x).toFixed(1)}px;height:${(b.y - a.y).toFixed(1)}px`,
          html: `<svg viewBox="-1.5 -1.5 ${w + 3} ${hgt + 3}" width="100%" height="100%"><rect x="0" y="0" width="${w}" height="${hgt}" rx="10" fill="${BOARD}" stroke="${INK}" stroke-width="3"/>${cells}</svg>`,
        });
        stage.overlay.append(el);
        stage.keep(el);
        const duration = Math.max(1, cue.end - cue.at);
        const anim = el.animate(
          [
            { transform: 'translateY(70%)', opacity: 0 },
            { transform: 'translateY(-6%)', opacity: 1, offset: 0.7 },
            { transform: 'translateY(0)', opacity: 1 },
          ],
          { duration, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'both' },
        );
        anim.currentTime = Math.min(duration, Math.max(0, t - cue.at));
      }

      /** A board greys once its last spark has gone out. */
      function grey(side: SideName): void {
        stage.endMark(side, 'greyed');
        stage.art(side).animate([{ filter: 'grayscale(0) brightness(1)' }, { filter: 'grayscale(1) brightness(0.8)' }], { duration: Math.round(600 / state.speed), easing: 'ease-out' });
      }

      function startCue(cue: Cue, t: number, now: number): void {
        switch (cue.kind) {
          case 'flash':
            flashBoard(cue.side, cue.power, now);
            break;
          case 'drop':
            drop(cue, t);
            break;
          case 'gone':
            stage.endMark(cue.side, 'gone');
            break;
          case 'banner':
            banner(cue, now);
            break;
          case 'row':
            row(cue, t);
            break;
          case 'fade':
            fade(cue.side, cue.uid);
            break;
          case 'grey':
            grey(cue.side);
            break;
          case 'threat':
            flash(cue, now);
            break;
          case 'sweep':
            sweep(cue, now);
            break;
          case 'trail':
            trails.set(cue.spark, cue);
            break;
          case 'spark':
            startSpark(cue, t);
            break;
          case 'light': {
            lights.push(cue);
            const el = stage.piece(cue.side, cue.uid);
            if (el) light(cue, el, t);
            break;
          }
          case 'punch':
            punch(cue.side, cue.uid, cue.power);
            break;
          case 'bolt':
            launching.push(cue);
            break;
          case 'puff':
            puff(cue, t);
            break;
          case 'fizzle': {
            fizzled.push({ side: cue.side, uid: cue.uid });
            const el = stage.piece(cue.side, cue.uid);
            if (el) {
              el.classList.add('fizzled');
              touched.add(el);
            }
            break;
          }
          case 'marks':
            stage.drawMarks(cue.side, cue.marks);
            break;
          case 'bar':
            stage.setBar(cue.side, cue.health, cue.max);
            break;
          case 'block':
            stage.setBlock(cue.side, cue.value);
            if (cue.gain) pop(stage.block(cue.side));
            break;
          case 'float': {
            const el = stage.float(cue.side, cue.text, cue.tone, cue.size, cue.place);
            floats.push({ el, until: now + FLOAT_MS });
            break;
          }
          case 'shake':
            shake(cue.side, cue.power);
            break;
          case 'hold':
            holdFor(cue.ms, now);
            break;
          case 'sting':
            stage
              .bar(cue.side)
              .animate([{ boxShadow: '0 0 0 0 rgba(255, 179, 71, 0)' }, { boxShadow: '0 0 0 5px rgba(255, 179, 71, 0.95)', offset: 0.3 }, { boxShadow: '0 0 0 0 rgba(255, 179, 71, 0)' }], { duration: 360 });
            break;
          case 'tally':
            stage.setTally(cue.side, cue.value);
            break;
          case 'summary':
            stage.setTicker([{ side: null, text: fightSummary(cue.dealt, cue.took) }]);
            break;
          case 'ticker':
            stage.setTicker(cue.lines);
            break;
          // Fatigue has started (2026-12-12: by time): its chip shows from now on. Its bars and words come as cues of their own.
          case 'fatigue':
            for (const chip of root.querySelectorAll<HTMLElement>('[data-fatigue]')) chip.hidden = false;
            break;
          // The result is shown by its bars and words; the cue is there for what comes later (sound, a bigger show).
          case 'result':
          case 'end':
            break;
        }
      }

      /** Take away what has finished by time `t`, and light again the pieces of a board that has been drawn again. */
      function update(t: number, now: number): void {
        // A board drawn again (a jam landed) has new pieces: they are lit again where they had got to.
        if (stage.drawnTimes !== drawn) {
          drawn = stage.drawnTimes;
          for (const cue of lights) {
            const el = stage.piece(cue.side, cue.uid);
            if (el && !el.classList.contains('firing')) light(cue, el, t);
          }
          for (const f of fizzled) {
            const el = stage.piece(f.side, f.uid);
            if (el && !el.classList.contains('fizzled')) {
              el.classList.add('fizzled');
              touched.add(el);
            }
          }
        }
        for (let k = lights.length - 1; k >= 0; k--) {
          const cue = lights[k];
          if (t < cue.end) continue;
          lights.splice(k, 1);
          const el = stage.piece(cue.side, cue.uid);
          // A piece that fires twice stays lit while its other fill runs.
          if (el && !lights.some((l) => l.side === cue.side && l.uid === cue.uid)) unlight(el);
        }
        for (let k = sparks.length - 1; k >= 0; k--) {
          if (t < sparks[k].until) continue;
          sparks[k].el.remove();
          sparks.splice(k, 1);
        }
        for (let k = floats.length - 1; k >= 0; k--) {
          if (now < floats[k].until) continue;
          floats[k].el.remove();
          floats.splice(k, 1);
        }
      }

      function finish(stopped: number | null = null): void {
        if (done) return;
        done = true;
        cancelAnimationFrame(frame);
        clearTimeout(watchdog);
        if (hold) for (const a of hold.paused) a.play();
        hold = null;
        // Everything that moved goes: the sparks, the bolts, the fills, the numbers. The screen draws the boards as they now are.
        for (const s of sparks) s.el.remove();
        for (const el of touched) {
          unlight(el);
          el.classList.remove('fizzled');
        }
        for (const f of floats) f.el.remove();
        resolve(stopped);
      }

      function step(now: number): void {
        if (done) return;
        // The speed changed: stop here and say how far the show had got, so it can go on from there at the new speed.
        if (interrupt() && !state.skip) {
          release(now);
          finish(now - start);
          return;
        }
        if (state.skip) {
          // Skip: straight to how the fight left things.
          release(now);
          for (const cue of endState(cues.slice(next))) startCue(cue, now - start, now);
          finish();
          return;
        }
        // A hit-stop holds everything still until it is over.
        if (hold) {
          if (now < hold.until) {
            frame = requestAnimationFrame(step);
            return;
          }
          release(now);
        }
        const t = now - start;
        while (next < cues.length && cues[next].at <= t && !hold) startCue(cues[next++], t, now);
        launch(t);
        update(t, now);
        if (next >= cues.length && !hold) {
          finish();
          return;
        }
        frame = requestAnimationFrame(step);
      }

      // Going on from part way through (the speed changed): the stage as the show had left it, and what was moving then.
      if (from > 0) {
        const at = cues.findIndex((c) => c.at >= from);
        next = at < 0 ? cues.length : at;
        const past = cues.slice(0, next);
        const now = performance.now();
        for (const cue of endState(past)) if (cue.kind !== 'end' && cue.kind !== 'summary') startCue(cue, from, now);
        for (const cue of past) if ((cue.kind === 'trail' || cue.kind === 'spark' || cue.kind === 'light') && cue.end > from) startCue(cue, from, now);
      }
      // A page in the background gets no frames. One timer at the end of the fight makes sure it still ends.
      const last = cues.length > 0 ? cues[cues.length - 1].at : 0;
      const held = cues.reduce((n, c) => n + (c.kind === 'hold' && c.at >= from ? c.ms : 0), 0);
      const watchdog = setTimeout(() => {
        const now = performance.now();
        release(now);
        while (next < cues.length) startCue(cues[next++], now - start, now);
        finish();
      }, Math.max(0, last - from) + held + 400);
      frame = requestAnimationFrame(step);
    });
  }

  /**
   * The ending of a fight (2026-12-12, the owner's "tiered endings"): played on the stage once the fight has been shown
   * and before the result, from the director's `endingOf`. `to` is the run with the fight played (nothing on its boards
   * changed in it). A tap anywhere, or Skip, skips it, and the tap does nothing else. Nothing under reduced motion.
   */
  async function playEnding(to: Run): Promise<void> {
    const f = to.fight;
    if (!f || f.result === 'ongoing' || !stage.on || reducedMotion()) return;
    const tier = to.encounter?.tier;
    const prize = f.result === 'won' ? bossPrize(to, content) : null;
    const ending: Ending = f.result === 'lost' ? 'lost' : tier === 'boss' ? (prize ? 'boss' : 'last') : tier === 'elite' ? 'elite' : 'win';
    const cues = endingOf({
      fight: f,
      ending,
      defs: app.defs,
      speed: state.speed,
      climb: prize ? { health: f.party.health + prize.healed, rows: prize.rows } : null,
    });
    state.playing = true;
    state.skip = false;
    // A tap skips the ending, and the click it makes is not passed on: the result is about to open under the finger.
    let swallowUntil = 0;
    const tap = (): void => {
      state.skip = true;
      swallowUntil = performance.now() + 600;
    };
    const swallow = (e: MouseEvent): void => {
      if (performance.now() < swallowUntil) {
        e.stopPropagation();
        e.preventDefault();
      }
    };
    window.addEventListener('pointerdown', tap, true);
    window.addEventListener('click', swallow, true);
    stage.busy = true;
    try {
      await play(cues, false);
    } finally {
      stage.busy = false;
      window.removeEventListener('pointerdown', tap, true);
      setTimeout(() => window.removeEventListener('click', swallow, true), Math.max(0, swallowUntil - performance.now()));
      state.playing = false;
      state.skip = false;
    }
  }

  // ---- the arranging trace ----

  /** The trace running now: where, for which board and size (its key), and its sparks. */
  let trace: { key: string; layer: HTMLElement; els: Element[] } | null = null;
  /** When the trace of the board with this key began, so that drawing the screen again carries it on where it was. */
  let traceFrom = { key: '', at: 0 };

  /** Where a board's points are in a layer laid over its picture. */
  function placeOver(svg: Element, b: Board): Place | null {
    const width = svg.clientWidth;
    if (width === 0) return null;
    const unit = width / (b.width * CELL + MARGIN.left + MARGIN.right);
    return { at: (x, y) => ({ x: (MARGIN.left + x * CELL) * unit, y: (MARGIN.top + y * CELL) * unit }), cell: CELL * unit };
  }

  function stopTrace(): void {
    if (!trace) return;
    for (const el of trace.els) el.remove();
    trace = null;
  }

  /**
   * Run the trace on the party's board wherever it can be arranged: on the map and in the starting shop, and on the
   * fight's stage before the fight. Called after every drawing of the screen; it starts again from the
   * entries only when the board has changed. Not while a fight plays or once it is over; hidden while a piece is
   * held (the style sheet), since the path is changing.
   */
  function syncTrace(): void {
    const where = traceHost();
    if (!where) {
      stopTrace();
      return;
    }
    const { layer, board: b, place } = where;
    const calm = reducedMotion();
    const key = `${b.width}x${b.height}:${b.placed.map((p) => `${p.uid}@${p.x},${p.y},${p.rot}`).join(';')}:${Math.round(place.cell * 100)}:${calm}`;
    if (trace && trace.key === key && trace.layer === layer && trace.els.every((el) => el.parentElement === layer)) return;
    stopTrace();
    const { sparks, period, lines } = traceOf(b, app.defs, app.shown.steps);
    if (sparks.length === 0) return;
    if (traceFrom.key !== key) traceFrom = { key, at: performance.now() };
    const els: Element[] = [];
    if (calm) {
      // With less motion nothing loops: a faint line along the path instead, brighter where the Charge is higher.
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'trace-lines');
      svg.innerHTML = lines
        .map((l) => {
          const pts = l.points.map((p) => place.at(p.x, p.y)).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
          return `<polyline points="${pts}" stroke-opacity="${(0.35 + 0.45 * l.power).toFixed(2)}" stroke-width="${(place.cell * (0.06 + 0.05 * l.power)).toFixed(1)}"/>`;
        })
        .join('');
      layer.append(svg);
      els.push(svg);
    } else {
      const phase = (performance.now() - traceFrom.at) % period;
      const off = (ms: number) => Math.max(0, Math.min(1, ms / period));
      const spot = (p: Point) => {
        const at = place.at(p.x, p.y);
        return `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
      };
      for (const s of sparks) {
        const first = s.track[0];
        const last = s.track[s.track.length - 1];
        // Out of sight until its time comes round, then along its way, then out of sight until the loop starts again.
        const frames: Keyframe[] = [
          { offset: 0, opacity: 0, transform: spot(first) },
          { offset: off(s.at), opacity: 0, transform: spot(first) },
          ...s.track.map((p) => ({ offset: off(p.t), opacity: 1, transform: spot(p) })),
          { offset: off(s.end), opacity: 0, transform: spot(last) },
          { offset: 1, opacity: 0, transform: spot(last) },
        ];
        const el = h(
          'div',
          { class: 'spark trace', style: `--glow:${GLOW[s.glow ?? 'gold']};--cell:${place.cell.toFixed(1)}px;--power:${s.power.toFixed(2)}` },
          h('div', { class: 'spark-glow' }),
          h('div', { class: 'spark-core' }),
        );
        layer.append(el);
        const anim = el.animate(frames, { duration: period, iterations: Infinity, easing: 'linear' });
        anim.currentTime = phase;
        els.push(el);
      }
    }
    trace = { key, layer, els };
  }

  /** The layer to run the trace in, the board, and where its points are; or null where the board cannot be arranged now. */
  function traceHost(): { layer: HTMLElement; board: Board; place: Place } | null {
    if (state.playing || !state.run) return null;
    if (stage.on) {
      if (stage.busy || (state.screen === 'fight' ? state.fight?.result !== 'ongoing' : state.screen !== 'arrange')) return null;
      const place = stage.inLayer('party');
      return place ? { layer: stage.sparkLayer('party'), board: app.board(), place } : null;
    }
    // The map and the starting shop: the board the screen drew, with a layer over it.
    const wrap = root.querySelector<HTMLElement>('.board-wrap.traced');
    const svg = wrap?.querySelector('.board-svg');
    const layer = wrap?.querySelector<HTMLElement>('.spark-layer');
    if (!svg || !layer) return null;
    const place = placeOver(svg, app.board());
    return place ? { layer, board: app.board(), place } : null;
  }

  /**
   * The final board of a won run, replayed (2026-12-12): the arranging trace's spark runs once through every piece of the
   * board in `wrap` (its picture and a spark layer over it), then is gone. Returns the animations, so a tap can finish them. Nothing under reduced motion.
   */
  function replay(wrap: HTMLElement, b: Board, delay = 0): Animation[] {
    const svg = wrap.querySelector('.board-svg');
    const layer = wrap.querySelector<HTMLElement>('.spark-layer');
    if (!svg || !layer || reducedMotion()) return [];
    const place = placeOver(svg, b);
    if (!place) return [];
    const { sparks } = traceOf(b, app.defs, resolveSteps(b));
    const out: Animation[] = [];
    for (const s of sparks) {
      const duration = Math.max(1, s.end);
      const frames: Keyframe[] = [
        { offset: 0, opacity: 0, transform: spotOf(place, s.track[0]) },
        { offset: Math.min(1, s.at / duration), opacity: 0, transform: spotOf(place, s.track[0]) },
        ...s.track.map((p) => ({ offset: Math.max(0, Math.min(1, p.t / duration)), opacity: 1, transform: spotOf(place, p) })),
        { offset: 1, opacity: 0, transform: spotOf(place, s.track[s.track.length - 1]) },
      ];
      const el = h(
        'div',
        { class: 'spark trace replay', style: `--glow:${GLOW[s.glow ?? 'gold']};--cell:${place.cell.toFixed(1)}px;--power:${s.power.toFixed(2)}` },
        h('div', { class: 'spark-glow' }),
        h('div', { class: 'spark-core' }),
      );
      layer.append(el);
      const anim = el.animate(frames, { duration, delay, easing: 'linear', fill: 'both' });
      anim.finished.then(() => el.remove(), () => el.remove());
      out.push(anim);
    }
    return out;
  }

  /** The spark's steps on a board on its own, for the replay. */
  const resolveSteps = (b: Board) => resolveChain(b, app.defs, content.rules);

  // A window that changes size moves the board's cells: the trace follows.
  let resized = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resized);
    resized = requestAnimationFrame(syncTrace);
  });

  return { showFight, logFor, playEnding, syncTrace, replay };
}

/**
 * The fill of a piece spreading out from `from` (in cells from the piece's top-left corner): a circle about that point,
 * in the piece's own units, growing until it covers the whole outline, tabs and all.
 */
function spreadFrames(wipe: SVGGraphicsElement, from: { x: number; y: number }): Keyframe[] {
  const box = wipe.getBBox();
  const cx = from.x * CELL - box.x;
  const cy = from.y * CELL - box.y;
  const r = Math.max(...[[0, 0], [box.width, 0], [0, box.height], [box.width, box.height]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
  const at = `at ${cx.toFixed(1)}px ${cy.toFixed(1)}px`;
  return [{ clipPath: `circle(0px ${at}) fill-box` }, { clipPath: `circle(${Math.ceil(r)}px ${at}) fill-box` }];
}

/** Where a point of a board is in a layer laid over it, as a transform. */
function spotOf(place: Place, p: Point): string {
  const at = place.at(p.x, p.y);
  return `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
}

/** The box of some lines on a board, in its layer's pixels. */
function lanesBox(place: Place, line: 'columns' | 'rows', lines: number[], width: number, height: number): { left: number; top: number; width: number; height: number } {
  const [from, to] = [Math.min(...lines), Math.max(...lines) + 1];
  const a = line === 'columns' ? place.at(from, 0) : place.at(0, from);
  const b = line === 'columns' ? place.at(to, height) : place.at(width, to);
  return { left: a.x, top: a.y, width: b.x - a.x, height: b.y - a.y };
}
