// The browser walk's plan, made with the rules before the walk starts:
//   npx vite-node tests/e2e/plan.ts <file>     (the walk's global setup runs it)
// writes, as JSON, every move the walk will make through the screens (what to buy,
// where each piece goes so the spark reaches it, where to travel, which choice to make
// at an event) and what the walk should then find.
//
// The walk needs runs that go a certain way: a first fight it wins, then a shop and an
// event; and a first fight it loses. Rather than fix a seed that the next change to the
// content would spoil, this plays the walk's moves with the rules, seed after seed, and
// picks the first seed that goes the way the walk needs.
//
// It is a separate step, not imported by the walk, because Playwright's loader cannot
// read the content's JSON the way Vite does; and so the walk itself holds no rules.

import { writeFileSync } from 'node:fs';
import { applyAction, createRun, fatigueOn, legalSpots, mayTake, pathOf, placePiece, reachable, runDefs } from '../../src/rules';
import type { Action, NodeKind, Rot, Run } from '../../src/rules';
import { content } from '../../src/rules/content';

/** Putting a spare piece on the board: by dragging it (the first) or tapping it, then its cell, turned first if `rot` > 0. */
export interface Place {
  uid: string;
  x: number;
  y: number;
  rot: Rot;
  drag: boolean;
}

/** A piece bought: its place among the cards on the shelf, and the coins the buyer has left. */
export interface Buy {
  card: number;
  coinsAfter: number;
}

export interface StartPlan {
  seed: number;
  /** In the long walk: buy, reroll, buy while the coins last. In the losing one: the first buy only. */
  buys: Buy[];
  /** After how many buys the walk rerolls, or null for no reroll. */
  rerollAfter: number | null;
  places: Place[];
  /** The fight at stop 1, by its index on the map. */
  fight: number;
  /** How long the fight lasts, in beats (2026-12-12: a fight has no rounds; it plays to its end by itself). */
  beats: number;
  /** The party's block as the fight ends (block lasts the whole fight): over 0, the walk sees it on the health bar as the fight plays. */
  block: number;
}

export interface LongPlan extends StartPlan {
  /** Take the first piece offered (true) or skip (false). */
  take: boolean;
  shop: { index: number; buy: Buy | null };
  event: { index: number; name: string; label: string; outcome: string };
}

export interface WalkPlan {
  /** The long walk, with the reward taken (played at 390) and skipped (at 1280): the same seed. */
  take: LongPlan;
  skip: LongPlan;
  losing: StartPlan;
  /** Three seats on one screen, on the long walk's seed: the second player's first buy. */
  seats: { seed: number; buy: Buy };
}

/** The first piece on the player's shelf they may take and can afford, as its index in the stock and its place among the cards shown. */
function buyChoice(run: Run, player: number): { index: number; card: number } | null {
  const shop = run.shop;
  if (!shop) return null;
  let card = 0;
  for (let index = 0; index < shop.stock.length; index++) {
    const item = shop.stock[index];
    if (!item || (item.player !== undefined && item.player !== player)) continue;
    if (item.price <= run.purses[player] && mayTake(run, content, item.def, player)) return { index, card };
    card++;
  }
  return null;
}

/** Where a spare piece can go, at one of these turns, so that the spark reaches it. Null when nowhere does. */
function spotFor(run: Run, uid: string, rots: Rot[]): { x: number; y: number; rot: Rot } | null {
  const defs = runDefs(run, content);
  for (const rot of rots) {
    for (const { x, y } of legalSpots(run.board, defs, uid, rot)) {
      const placed = placePiece(run.board, defs, uid, x, y, rot);
      if (placed.ok && pathOf(placed.value, defs).some((v) => v.uid === uid)) return { x, y, rot };
    }
  }
  return null;
}

/** The first open place on the map of this kind, by its index at the next stop. */
function placeOfKind(run: Run, kind: NodeKind): number | null {
  const stop = run.map.stops[run.path.length];
  return reachable(run.map, run.path).find((i) => stop?.[i]?.kind === kind) ?? null;
}

/** Apply an action the walk expects to be allowed; throws with the rules' reason if it is not. */
function must(run: Run, action: Action): Run {
  const done = applyAction(run, content, action);
  if (!done.ok) throw new Error(`${action.kind}: ${done.reason}`);
  return done.value.run;
}

function buy(run: Run, player = 0): { run: Run; buy: Buy } | null {
  const pick = buyChoice(run, player);
  if (!pick) return null;
  const next = must(run, { kind: 'buy', index: pick.index, player });
  return { run: next, buy: { card: pick.card, coinsAfter: next.purses[player] } };
}

/**
 * Put each spare piece, in the order they are shown, where the spark reaches it: the first by dragging,
 * the rest by tapping. The second is turned if it can be, so that the walk turns a piece.
 */
function placeSpares(run: Run): { run: Run; places: Place[] } {
  const places: Place[] = [];
  [...run.board.benches[0]].forEach((uid, n) => {
    const spot = spotFor(run, uid, n === 1 ? [1, 2, 3, 0] : [0, 1, 2, 3]);
    if (!spot) return;
    run = must(run, { kind: 'arrange', op: { kind: 'place', uid, ...spot } });
    places.push({ uid, ...spot, drag: places.length === 0 });
  });
  return { run, places };
}

/** Travel to the fight at stop 1 and start it: it plays to its end. `block`: the party's block as it ended. */
function firstFight(run: Run): { run: Run; fight: number; block: number } | string {
  const fight = placeOfKind(run, 'fight');
  if (fight === null) return 'no fight at stop 1';
  const begun = applyAction(must(run, { kind: 'travel', index: fight }), content, { kind: 'beginFight' });
  if (!begun.ok) throw new Error(`The plan's beginFight was refused: ${begun.reason}`);
  const last = begun.value.events.filter((ev) => ev.type === 'piece').pop();
  return { run: begun.value.run, fight, block: last?.type === 'piece' ? last.partyBlock : 0 };
}

/** A run as the lobby starts it with nothing chosen: the first class (and the classes after it for more seats), pieces can move. */
const newRun = (seed: number, players = 1): Run =>
  createRun(content, players, seed, 'free', Array.from({ length: players }, (_, i) => content.classes[i % content.classes.length].id));

/**
 * The long walk: the starting shop, the fight at stop 1 (won), the reward taken or skipped, a shop at stop 2
 * (buy one piece if any can be bought), an event at stop 3 (a choice with no fight and no list), back to the map.
 * Says why the seed does not go that way, or how it does.
 */
function longWalk(seed: number, take: boolean): string | LongPlan {
  let run = newRun(seed);
  const first = buy(run);
  if (!first) return 'nothing to buy';
  const buys = [first.buy];
  run = must(first.run, { kind: 'reroll', player: 0 });
  for (let more = buy(run); more; more = buy(run)) {
    buys.push(more.buy);
    run = more.run;
  }
  const placed = placeSpares(run);
  if (placed.places.length < 2) return 'fewer than two pieces placed';
  const fought = firstFight(must(placed.run, { kind: 'leave' }));
  if (typeof fought === 'string') return fought;
  run = fought.run;
  if (run.fight?.result !== 'won') return `first fight ${run.fight?.result}`;
  const beats = run.fight.beats ?? 0;
  // The walk checks what the fight came to by the enemy's bar, so the win must come from hits, not fatigue.
  if (fatigueOn(run.fight)) return 'first fight won only once fatigue had started';
  run = must(must(run, { kind: 'finishFight' }), { kind: 'pickReward', player: 0, choice: take ? 0 : null });
  const shopAt = placeOfKind(run, 'shop');
  if (shopAt === null) return 'no shop at stop 2';
  run = must(run, { kind: 'travel', index: shopAt });
  const shopBuy = buy(run);
  if (shopBuy) run = shopBuy.run;
  run = must(run, { kind: 'leave' });
  const eventAt = placeOfKind(run, 'event');
  if (eventAt === null) return 'no event at stop 3';
  run = must(run, { kind: 'travel', index: eventAt });
  const event = content.events.find((e) => e.id === run.event?.id)!;
  const plain = (i: number) => !event.choices[i].effects.some((e) => e.op === 'fight' || e.op === 'pick') && applyAction(run, content, { kind: 'chooseEvent', index: i }).ok;
  const index = event.choices.findIndex((_, i) => plain(i));
  if (index < 0) return 'no plain choice at the event';
  run = must(must(run, { kind: 'chooseEvent', index }), { kind: 'leave' });
  if (run.phase !== 'map') return `after the event: ${run.phase}`;
  return {
    seed,
    buys,
    rerollAfter: 1,
    places: placed.places,
    fight: fought.fight,
    beats,
    block: fought.block,
    take,
    shop: { index: shopAt, buy: shopBuy?.buy ?? null },
    event: { index: eventAt, name: event.name, label: event.choices[index].label, outcome: event.choices[index].outcome },
  };
}

/** The short walk to a lost run: buy the first piece on the shelf, put it on the board, set out, fight at stop 1 with it alone. */
function losingWalk(seed: number): string | StartPlan {
  const first = buy(newRun(seed));
  if (!first) return 'nothing to buy';
  const placed = placeSpares(first.run);
  if (placed.places.length !== 1) return 'the piece does not go on the board';
  const fought = firstFight(must(placed.run, { kind: 'leave' }));
  if (typeof fought === 'string') return fought;
  if (fought.run.fight?.result !== 'lost') return `first fight ${fought.run.fight?.result}`;
  return { seed, buys: [first.buy], rerollAfter: null, places: placed.places, fight: fought.fight, beats: fought.run.fight.beats ?? 0, block: fought.block };
}

/** The first seed from 1 on that goes the way the walk needs. */
function firstSeed<T>(test: (seed: number) => string | T, most = 5000): T {
  const why = new Map<string, number>();
  for (let seed = 1; seed <= most; seed++) {
    const got = test(seed);
    if (typeof got !== 'string') return got;
    why.set(got, (why.get(got) ?? 0) + 1);
  }
  throw new Error(`No seed from 1 to ${most} goes the way the walk needs: ${[...why].map(([w, n]) => `${w} (${n} seeds)`).join(', ')}`);
}

export function walkPlan(): WalkPlan {
  const [take, skip] = firstSeed((seed) => {
    const a = longWalk(seed, true);
    if (typeof a === 'string') return a;
    const b = longWalk(seed, false);
    return typeof b === 'string' ? b : ([a, b] as const);
  });
  const losing = firstSeed(losingWalk);
  // Three seats, as `?seats=3` starts them: the second player's first buy.
  const seatsBuy = buy(newRun(take.seed, 3), 1);
  if (!seatsBuy) throw new Error('the second of three players can buy nothing');
  return { take, skip, losing, seats: { seed: take.seed, buy: seatsBuy.buy } };
}

const out = process.argv[2];
if (out) writeFileSync(out, JSON.stringify(walkPlan(), null, 1));
