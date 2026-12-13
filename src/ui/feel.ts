// Screen feel (2026-12-12, the owner's "All of it": moving transitions, feedback on every action, reward cards
// that deal in, tiered endings, and a trophy frame on the enemy's own piece). What is here is how the screens move
// outside a fight; how a fight and its ending move is the stage's (stage/director.ts, stage/player.ts).
// It holds no rules and changes nothing: it only moves what the screens have drawn. Every motion here is absent under
// reduced motion and finished at once by a tap. How each looks and every time is proposed.
//
// What later screens should use:
// - `transition(root, update)`: draw a change of screen, or of what a player owns, as a moving transition (the View
//   Transitions API) where the browser has it; elsewhere, and under reduced motion, a cut. An element with `data-vt`
//   keeps its identity across the change: `p-<piece id>` for a piece's picture (on a card, a spare piece, a tile),
//   `card-<piece id>` and `tile-<piece id>` for a card for sale or a tile to sell, `board` for the party's board,
//   `place` for where the map's chosen place opens, `strip` for the run's status line. `data-vt-rank` (lowest first)
//   decides which of two elements with one name has it.
// - `snap(root, uids)`: a piece just put down squashes, and the links it makes flicker. `pop(el)`: something arrived.
// - `refuse(ghost, back)`: the piece in hand shakes, then goes back. `nudge(el)`: a refusal's line shakes.
// - `flip(cards)`: cards turn over one by one (a reroll). `deal(root, key)`: the reward's cards deal in and flip.
// - `tickCoins(root)`: a coin counter counts to its new amount. A coin amount is a `[data-coins]` element (`coinCounter`).
// - `celebrate(root, key, replay)`: a won run's floor marks light one by one and its board is replayed.

/** True when the player has asked their device for less motion. */
export const calm = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- moving transitions ----

type ViewTransitionLike = { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> };
type StartViewTransition = (update: () => void) => ViewTransitionLike;

/** The transition under way, if any. */
let running: ViewTransitionLike | null = null;
/** Elements given a name for the transition under way, to take it off again. */
let named: HTMLElement[] = [];

/** CSS identifiers only: a piece's id may hold a "~". */
const ident = (s: string): string => `vt-${s.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

/**
 * Give each `[data-vt]` element in the page its transition name. Names must be unique, so where two elements carry the
 * same one (a spare piece shown twice), the one with the lowest `data-vt-rank` has it, then the first in the page.
 */
function nameAll(): void {
  const els = [...document.querySelectorAll<HTMLElement>('[data-vt]')]
    .map((el, i) => ({ el, i, rank: Number(el.dataset.vtRank ?? 0) }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i);
  const used = new Set<string>();
  for (const { el } of els) {
    const name = ident(el.dataset.vt!);
    // An element with no box (in a closed section, or laid out as `display: contents`) cannot be captured.
    if (used.has(name) || el.getClientRects().length === 0) continue;
    used.add(name);
    el.style.setProperty('view-transition-name', name);
    named.push(el);
  }
}

function unnameAll(): void {
  for (const el of named) el.style.removeProperty('view-transition-name');
  named = [];
}

/**
 * Draw a change as a moving transition: `update` changes the page, and the browser moves what keeps its name from where
 * it was to where it is, and fades the rest across. Where the browser has no View Transitions, under reduced motion, and
 * while a piece is held, `update` simply runs. `update` runs a moment later than the call in a transition, so whatever
 * must follow the new page (scrolling, focus) belongs in it.
 */
export function transition(root: HTMLElement, update: () => void, kind: 'screen' | 'same' = 'screen'): void {
  const start = (document as Document & { startViewTransition?: StartViewTransition }).startViewTransition;
  if (!start || calm() || document.hidden || root.classList.contains('dragging')) {
    update();
    document.querySelectorAll('.vt-place-mark').forEach((el) => el.remove());
    return;
  }
  unnameAll();
  nameAll();
  // A new screen rises into place; a change on the same screen (a piece bought or sold) only fades across.
  document.documentElement.dataset.vtKind = kind;
  const vt = start.call(document, () => {
    unnameAll();
    try {
      update();
    } catch (e) {
      // An error in drawing the screen must still be seen, not lost in the transition's promise.
      setTimeout(() => {
        throw e;
      });
    }
    nameAll();
    // The marker the place on the map left for the transition has done its work.
    document.querySelectorAll('.vt-place-mark').forEach((el) => el.remove());
  });
  running = vt;
  // A transition the browser skips (two names alike, a hidden page) is no error: the change has still been drawn.
  vt.ready.catch(() => undefined);
  vt.updateCallbackDone.catch(() => undefined);
  vt.finished
    .catch(() => undefined)
    .then(() => {
      if (running !== vt) return;
      running = null;
      unnameAll();
      delete document.documentElement.dataset.vtKind;
      document.querySelectorAll('.vt-place-mark').forEach((el) => el.remove());
    });
}

/** Run `then` once the transition under way has finished, or now if there is none. */
export function afterTransition(then: () => void): void {
  if (running) running.finished.catch(() => undefined).then(then);
  else then();
}

/**
 * The place tapped on the map opens into what is there (the enemy's board, the shop, the event): a disc over it is
 * given the name `place` for the transition, which the next screen's main part also has.
 */
export function markPlace(node: Element, color: string): void {
  // Only for a transition: without one (no View Transitions, or less motion) the screen simply changes.
  if (calm() || !('startViewTransition' in document)) return;
  const r = node.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'vt-place-mark';
  el.dataset.vt = 'place';
  el.setAttribute('style', `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;background:${color}`);
  document.body.append(el);
  // Taken away if no transition comes for it.
  setTimeout(() => el.remove(), 1500);
}

// ---- feedback on every action ----

/** The parts of a piece on the board that can be arranged: its body and its tabs. */
function pieceParts(root: ParentNode, uid: string): SVGGraphicsElement[] {
  const board = root.querySelector('.board-panel:not(.peek) .board-svg');
  if (!board) return [];
  const id = CSS.escape(uid);
  return [...board.querySelectorAll<SVGGraphicsElement>(`.pc[data-uid="${id}"], g[data-of="${id}"]`)];
}

/**
 * A piece just put down: it squashes into place, and every link it makes (a tab of its in a socket, or a tab of another
 * piece in its socket) flickers. After the drop only: nothing marks where a piece would fit before.
 */
export function snap(root: ParentNode, uids: string[]): void {
  if (calm()) return;
  const board = root.querySelector('.board-panel:not(.peek) .board-svg');
  if (!board) return;
  for (const uid of uids) {
    const parts = pieceParts(root, uid);
    if (parts.length === 0) continue;
    const box = parts[0].getBBox();
    for (const el of parts) {
      const m = el.transform.baseVal.consolidate()?.matrix;
      const base = `translate(${m?.e ?? 0}px, ${m?.f ?? 0}px)`;
      el.style.transformOrigin = `${box.x + box.width / 2}px ${box.y + box.height}px`;
      el.animate(
        [
          { transform: `${base} scale(1.1, 0.86)` },
          { transform: `${base} scale(0.95, 1.06)`, offset: 0.45 },
          { transform: `${base} scale(1, 1)` },
        ],
        { duration: 260, easing: 'ease-out' },
      );
    }
    const id = CSS.escape(uid);
    // Each link's tick across the seam ("Shape keys": `.link-line`, the line in the tab's colour over its dark edge)
    // flickers gold and thicker, twice, and goes back to its own colour and width.
    const lines = [...board.querySelectorAll<SVGLineElement>(`g[data-of="${id}"] .link-line, .link-line[data-to="${id}"]`)];
    for (const line of lines) {
      const stroke = line.getAttribute('stroke') ?? '#ffffff';
      const width = Number(line.getAttribute('stroke-width') ?? '2.4');
      const rest = { stroke, strokeWidth: `${width}` };
      line.animate(
        [
          rest,
          { stroke: '#ffd23f', strokeWidth: `${width * 2.2}`, offset: 0.2 },
          { ...rest, offset: 0.45 },
          { stroke: '#ffd23f', strokeWidth: `${width * 1.9}`, offset: 0.65 },
          rest,
        ],
        { duration: 520, delay: 80, easing: 'linear' },
      );
    }
  }
}

/** Something arrived (a piece taken off the board, back among the spare pieces): it pops. */
export function pop(el: Element | null): void {
  if (!el || calm()) return;
  el.animate([{ transform: 'scale(0.8)' }, { transform: 'scale(1.12)', offset: 0.5 }, { transform: 'scale(1)' }], { duration: 240, easing: 'ease-out' });
}

/** A line saying why something was refused shakes as it shows. */
export function nudge(el: Element | null): void {
  if (!el || calm()) return;
  el.animate(
    [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(2px)' }, { transform: 'translateX(0)' }],
    { duration: 320, easing: 'ease-out' },
  );
}

/**
 * The piece in hand after a drop: refused, it shakes where it was dropped, then goes back to `back` (the piece where it
 * still is, on the board or among the spare pieces) and is gone; not refused, it simply goes back. Then it is removed.
 */
export function refuse(ghost: HTMLElement, back: Element | null, shake: boolean): void {
  if (calm()) {
    ghost.remove();
    return;
  }
  const at = ghost.style.transform || 'translate(0px, 0px)';
  const from = ghost.getBoundingClientRect();
  const to = back?.getBoundingClientRect();
  const home = to && to.width > 0 ? `translate(${to.left + to.width / 2 - (from.left + from.width / 2)}px, ${to.top + to.height / 2 - (from.top + from.height / 2)}px) ${at} scale(0.6)` : `${at} scale(0.6)`;
  const frames: Keyframe[] = shake
    ? [
        { transform: `${at}`, opacity: 1 },
        { transform: `translateX(-9px) ${at}`, opacity: 1, offset: 0.08 },
        { transform: `translateX(8px) ${at}`, opacity: 1, offset: 0.18 },
        { transform: `translateX(-6px) ${at}`, opacity: 1, offset: 0.28 },
        { transform: `translateX(3px) ${at}`, opacity: 1, offset: 0.36 },
        { transform: `${at}`, opacity: 0.9, offset: 0.44 },
        { transform: home, opacity: 0 },
      ]
    : [
        { transform: `${at}`, opacity: 0.9 },
        { transform: home, opacity: 0 },
      ];
  const anim = ghost.animate(frames, { duration: shake ? 620 : 280, easing: 'ease-in-out', fill: 'forwards' });
  anim.finished.then(
    () => ghost.remove(),
    () => ghost.remove(),
  );
}

/** Cards turn over one after another: a reroll's new stock. Each shows its back, then its face. */
export function flip(cards: HTMLElement[], gap = 90): Animation[] {
  if (calm()) return [];
  const out: Animation[] = [];
  cards.forEach((card, i) => {
    const back = document.createElement('div');
    back.className = 'card-back';
    card.append(back);
    const timing = { duration: 380, delay: i * gap, easing: 'ease-in-out', fill: 'backwards' as FillMode };
    out.push(card.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0.02)', offset: 0.5 }, { transform: 'scaleX(1)' }], timing));
    const b = back.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.501 }, { opacity: 0 }], { ...timing, fill: 'both' });
    b.finished.then(
      () => back.remove(),
      () => back.remove(),
    );
    out.push(b);
  });
  return out;
}

/** Coins shown now, by `[data-coins]` key, and the counts under way. */
const shownCoins = new Map<string, number>();
const counting = new Map<string, { from: number; to: number; start: number }>();
let coinFrame = 0;
const COUNT_MS = 480;

/**
 * Every coin counter on the page counts to its amount from what it showed before, so a purchase ticks the coins down and
 * a sale or a reward ticks them up; the pill flashes as it starts. Call after every drawing of the screen.
 */
export function tickCoins(root: ParentNode): void {
  const els = [...root.querySelectorAll<HTMLElement>('[data-coins]')];
  const now = performance.now();
  for (const el of els) {
    const key = el.dataset.coins!;
    const target = Number(el.dataset.value);
    const was = shownCoins.get(key);
    const under = counting.get(key);
    if (was === undefined || calm()) {
      shownCoins.set(key, target);
      counting.delete(key);
      continue;
    }
    if (under ? under.to !== target : was !== target) {
      counting.set(key, { from: was, to: target, start: now });
      const pill = el.closest('.pill, .coins-beside');
      pill?.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.14)', backgroundColor: target < was ? '#ffd0d8' : '#c9f7dc', offset: 0.3 }, { transform: 'scale(1)' }],
        { duration: 360, easing: 'ease-out' },
      );
    }
    if (counting.has(key)) el.textContent = String(shownCoins.get(key));
  }
  if (counting.size > 0 && coinFrame === 0) coinFrame = requestAnimationFrame(countStep);
}

function countStep(now: number): void {
  coinFrame = 0;
  for (const [key, c] of counting) {
    const k = Math.min(1, (now - c.start) / COUNT_MS);
    const eased = 1 - (1 - k) * (1 - k);
    const value = Math.round(c.from + (c.to - c.from) * eased);
    shownCoins.set(key, value);
    if (k >= 1) counting.delete(key);
    document.querySelectorAll<HTMLElement>(`[data-coins="${CSS.escape(key)}"]`).forEach((el) => (el.textContent = String(value)));
  }
  if (counting.size > 0) coinFrame = requestAnimationFrame(countStep);
}

// ---- the reward reveal and the end of a run ----

/** The shows already played, by key, so drawing the screen again does not play them twice. */
const played = new Set<string>();

/**
 * Finish the animations in `anims` at a tap anywhere. A tap on a card that is still moving is taken by the finish and
 * does nothing else; a tap on something that has stopped moving (a Take button on a card already face up, the Skip
 * button) goes through.
 */
function tapToFinish(root: HTMLElement, anims: Animation[], moving: (target: Element) => boolean): void {
  if (anims.length === 0) return;
  let swallow = false;
  const done = (): void => {
    root.removeEventListener('pointerdown', down, true);
    setTimeout(() => root.removeEventListener('click', click, true), 400);
  };
  const down = (e: PointerEvent): void => {
    swallow = moving(e.target as Element);
    for (const a of anims) if (a.playState !== 'finished') a.finish();
    done();
  };
  const click = (e: MouseEvent): void => {
    if (!swallow) return;
    swallow = false;
    e.stopPropagation();
    e.preventDefault();
  };
  root.addEventListener('pointerdown', down, true);
  root.addEventListener('click', click, true);
  Promise.all(anims.map((a) => a.finished.catch(() => undefined))).then(done);
}

/**
 * The reward's cards deal in from below and flip face up one by one, the beaten enemy's own piece last, in its trophy
 * frame (`.trophy`); a rare piece shimmers (the style sheet). Played once for `key`, after any transition under way. A tap
 * finishes it.
 */
export function deal(root: HTMLElement, key: string): void {
  if (played.has(key)) return;
  played.add(key);
  if (calm()) return;
  const cards = [...root.querySelectorAll<HTMLElement>('.reward .piece-card')];
  if (cards.length === 0) return;
  // Face down and out of sight until the deal begins.
  for (const card of cards) card.style.opacity = '0';
  afterTransition(() => {
    const anims: Animation[] = [];
    cards.forEach((card, i) => {
      card.style.removeProperty('opacity');
      if (!card.isConnected) return;
      const back = document.createElement('div');
      back.className = 'card-back';
      card.append(back);
      const delay = i * 180;
      const timing = { duration: 640, delay, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'backwards' as FillMode };
      anims.push(
        card.animate(
          [
            { transform: 'translateY(56px) rotate(-5deg) scaleX(1)', opacity: 0 },
            { transform: 'translateY(0) rotate(0deg) scaleX(1)', opacity: 1, offset: 0.42 },
            { transform: 'scaleX(0.02)', offset: 0.7 },
            { transform: 'scaleX(1)' },
          ],
          timing,
        ),
      );
      const b = back.animate([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0, offset: 0.701 }, { opacity: 0 }], { ...timing, fill: 'both' });
      b.finished.then(
        () => back.remove(),
        () => back.remove(),
      );
      anims.push(b);
      // The trophy glows in the enemy's colour once it is face up.
      if (card.classList.contains('trophy')) anims.push(card.animate([{ boxShadow: '0 4px 0 #14142b, 0 0 0 0 var(--foe)' }, { boxShadow: '0 4px 0 #14142b, 0 0 0 10px transparent' }], { duration: 700, delay: delay + 640, easing: 'ease-out' }));
    });
    tapToFinish(root, anims, (target) => {
      const card = target.closest('.reward .piece-card');
      return card ? card.getAnimations().some((a) => a.playState === 'running') : false;
    });
  });
}

/**
 * A won run's end screen: the floor marks light one by one, then the final board is replayed with the spark running
 * through every piece once (`replay`, the player's). Played once for `key`. A tap finishes it.
 */
export function celebrate(root: HTMLElement, key: string, replay: (wrap: HTMLElement, delay: number) => Animation[]): void {
  if (played.has(key)) return;
  played.add(key);
  if (calm()) return;
  afterTransition(() => {
    const anims: Animation[] = [];
    const marks = [...root.querySelectorAll<HTMLElement>('.floor-marks li .mark')];
    marks.forEach((mark, i) => {
      anims.push(
        mark.animate(
          [
            { transform: 'scale(0.6)', filter: 'grayscale(1) brightness(0.8)', opacity: 0.5 },
            { transform: 'scale(1.25)', filter: 'grayscale(0) brightness(1.15)', opacity: 1, offset: 0.55 },
            { transform: 'scale(1)', filter: 'grayscale(0) brightness(1)', opacity: 1 },
          ],
          { duration: 520, delay: 200 + i * 420, easing: 'ease-out', fill: 'backwards' },
        ),
      );
    });
    const wrap = root.querySelector<HTMLElement>('.end-board .board-wrap');
    if (wrap) anims.push(...replay(wrap, 200 + marks.length * 420 + 200));
    tapToFinish(root, anims, () => false);
  });
}
