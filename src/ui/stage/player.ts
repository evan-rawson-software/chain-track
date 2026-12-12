// The player: shows a round that the rules have already played. It asks the
// director for the round's cues and plays them against the stage in one
// requestAnimationFrame loop: the sparks run, pieces fill as they are crossed,
// the bars, block counters and jams follow, and the ticker says what each
// piece did. Speed, Skip and reduced motion are handled here and nowhere else.
// When the last cue has played, the round goes into the Combat log and the
// screen takes over again.

import { defOf } from '../../rules';
import type { Connector, Fight, FightEvent, SideName } from '../../rules';
import { storeLog } from '../appstate';
import type { App } from '../appstate';
import { h } from '../dom';
import { roundLine } from '../text';
import { direct, endState, PIECE_BEAT } from './director';
import type { Cue } from './director';
import type { Stage } from './stage';

/** The glow round a spark: the colour of the connector it came in by, bright enough for the navy board. Gold at an entry with no socket known. */
const GLOW: Record<Connector | 'gold', string> = { ember: '#ff6a52', tide: '#4cc6ff', gale: '#52e391', gold: '#ffd23f' };

/** How long a number stays on a health bar, in milliseconds. */
const FLOAT_MS = 900;

/** How long the lines of a threat that lands flash, in milliseconds at normal speed. */
const THREAT_MS = 700;
/** The flash of a threat's lines: red where a smash hits, white where a guard stops it, purple for a sever. */
const THREAT_FLASH: Record<'hit' | 'stopped' | 'sever', string> = { hit: 'rgba(255, 59, 59, 0.62)', stopped: 'rgba(255, 255, 255, 0.55)', sever: 'rgba(207, 166, 255, 0.6)' };

type SparkCue = Extract<Cue, { kind: 'spark' }>;
type TrailCue = Extract<Cue, { kind: 'trail' }>;
type LightCue = Extract<Cue, { kind: 'light' }>;

export type Player = ReturnType<typeof makePlayer>;

export function makePlayer(app: App, stage: Stage) {
  const { root, state, render, enemy } = app;

  /** The words for an event, in the Combat log's style. */
  function line(ev: FightEvent, f: Fight): string {
    return roundLine(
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
   * Show a round that has been played. `fight` is the fight as it stood before the round. Both sparks run at once
   * and keep the rules' time: pieces reached at the same moment fire together.
   */
  async function playRound(fight: Fight, events: FightEvent[]): Promise<void> {
    state.playing = true;
    state.skip = false;
    state.selected = null;
    state.foeSelected = null;
    state.message = null;
    render();
    root.querySelector('.enemy')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

    const reduced = reducedMotion();
    const cues = direct({ fight, events, defs: app.defs, beat: PIECE_BEAT, speed: state.speed, reducedMotion: reduced, line: (ev) => line(ev, fight) });
    if (stage.on) {
      stage.busy = true;
      try {
        await play(cues, reduced);
      } finally {
        stage.busy = false;
      }
    }

    // The Combat log keeps every round of the fight, newest first, each in the order things happened.
    state.log = [{ round: fight.round, lines: events.map((ev) => line(ev, fight)).filter((l) => l !== '') }, ...state.log];
    if (state.run) storeLog(state.run, state.log);
    state.playing = false;
  }

  /**
   * Play cues against the stage until the last one. One requestAnimationFrame loop starts each cue on time; what
   * moves smoothly in between (a spark along its track, a piece's fill) is handed to the browser as a Web Animation
   * started at the right point, so the loop itself does almost nothing between cues.
   */
  function play(cues: Cue[], reduced: boolean): Promise<void> {
    return new Promise((resolve) => {
      const start = performance.now();
      let next = 0;
      let done = false;
      let frame = 0;
      let drawn = stage.drawnTimes;
      /** The heads and trails of the sparks running now, and when each goes out. */
      const sparks: { el: HTMLElement; until: number }[] = [];
      const lights: LightCue[] = [];
      const fizzled: { side: SideName; uid: string }[] = [];
      /** Pieces that have been lit or marked, so the marks can be taken off at the end. */
      const touched = new Set<SVGGElement>();
      const floats: { el: HTMLElement; until: number }[] = [];
      /** The trail asked for behind each spark, by the spark's id. It comes just before its spark. */
      const trails = new Map<number, TrailCue>();

      /** Start a spark (and its trail, if it has one) where it should be at time `t`. */
      /** Where each board's points are in its spark layer: read once a round, since reading it makes the browser lay the page out. */
      const places = new Map<SideName, ReturnType<Stage['inLayer']>>();
      function startSpark(cue: SparkCue, t: number): void {
        const layer = stage.sparkLayer(cue.side);
        if (!places.has(cue.side)) places.set(cue.side, stage.inLayer(cue.side));
        const place = places.get(cue.side);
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
          const el = h('div', { class: `spark ${cls}${cue.dim ? ' dim' : ''}`, style: `--glow:${color};--cell:${place.cell.toFixed(1)}px` }, h('div', { class: 'spark-glow' }), h('div', { class: 'spark-core' }));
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

      /** Light a piece's fill where it should be at time `t`: a bar from left to right over the time the spark takes to cross it. */
      function light(cue: LightCue, el: SVGGElement, t: number): void {
        touched.add(el);
        el.classList.add('firing');
        // With less motion the piece is simply lit for that time, which the style sheet does.
        if (reduced) return;
        const wipe = el.querySelector<SVGPathElement>('.wipe');
        if (!wipe) return;
        const anim = wipe.animate([{ clipPath: 'inset(0 100% 0 0) fill-box' }, { clipPath: 'inset(0 0 0 0) fill-box' }], { duration: Math.max(1, cue.end - cue.at), easing: 'linear', fill: 'forwards' });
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

      /** Flash the lines a threat lands on, on its board's spark layer, and take the flash away when it has faded. */
      function flash(cue: Extract<Cue, { kind: 'threat' }>, now: number): void {
        if (!places.has(cue.side)) places.set(cue.side, stage.inLayer(cue.side));
        const place = places.get(cue.side);
        if (!place || cue.lines.length === 0) return;
        const [from, to] = [Math.min(...cue.lines), Math.max(...cue.lines) + 1];
        const a = cue.line === 'columns' ? place.at(from, 0) : place.at(0, from);
        const b = cue.line === 'columns' ? place.at(to, cue.height) : place.at(cue.width, to);
        const el = h('div', {
          class: `threat-flash ${cue.outcome}`,
          style: `position:absolute;left:${a.x.toFixed(1)}px;top:${a.y.toFixed(1)}px;width:${(b.x - a.x).toFixed(1)}px;height:${(b.y - a.y).toFixed(1)}px;background:${THREAT_FLASH[cue.outcome]};border-radius:6px;pointer-events:none`,
        });
        stage.sparkLayer(cue.side).append(el);
        const ms = Math.round(THREAT_MS / state.speed);
        if (!reduced) el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
        floats.push({ el, until: now + ms });
      }

      function startCue(cue: Cue, t: number, now: number): void {
        switch (cue.kind) {
          case 'threat':
            flash(cue, now);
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
            break;
          case 'float': {
            const el = stage.float(cue.side, cue.text, cue.tone);
            floats.push({ el, until: now + FLOAT_MS });
            break;
          }
          case 'ticker':
            stage.setTicker(cue.lines);
            break;
          // Fatigue and the result are shown by their bars and words; the cues are there for what comes later (sound, a bigger show).
          case 'fatigue':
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

      function finish(): void {
        if (done) return;
        done = true;
        cancelAnimationFrame(frame);
        clearTimeout(watchdog);
        // Everything that moved goes: the sparks, the fills, the numbers. The screen draws the boards as they now are.
        for (const s of sparks) s.el.remove();
        for (const el of touched) {
          unlight(el);
          el.classList.remove('fizzled');
        }
        for (const f of floats) f.el.remove();
        resolve();
      }

      function step(now: number): void {
        if (done) return;
        const t = now - start;
        if (state.skip) {
          // Skip: straight to how the round left things.
          for (const cue of endState(cues.slice(next))) startCue(cue, t, now);
          finish();
          return;
        }
        while (next < cues.length && cues[next].at <= t) startCue(cues[next++], t, now);
        update(t, now);
        if (next >= cues.length) {
          finish();
          return;
        }
        frame = requestAnimationFrame(step);
      }

      // A page in the background gets no frames. One timer at the end of the round makes sure it still ends.
      const last = cues.length > 0 ? cues[cues.length - 1].at : 0;
      const watchdog = setTimeout(() => step(performance.now()), last + 250);
      frame = requestAnimationFrame(step);
    });
  }

  return { playRound };
}
