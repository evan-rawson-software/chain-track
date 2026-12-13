// One lasting walk through the real screens, with the owner's screen rules as checks
// (CLAUDE.md). It runs against the built game at 390 and 1280 wide (playwright.config.ts)
// before every deploy. No pictures are compared: the look changes often. Screenshots of
// each screen go to tests/e2e/out/ to look at by eye.
//
// The walk works the way a player does: buttons by their words, headings, the board's
// column and row numbers. Its moves were decided before it started, with the rules
// (plan.ts, run by setup.ts), and it checks what it finds against the run the game keeps
// in the browser's storage. What it depends on beyond words and roles is listed below, so
// a change to the screens that moves one of those knows to update the walk.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Page, TestInfo } from '@playwright/test';
import type { Run } from '../../src/rules';
import type { Buy, LongPlan, Place, WalkPlan } from './plan';

/**
 * What the walk relies on that a player does not read. Change the walk with any of these.
 * - the key the run is kept under in storage, `RUN_KEY`
 * - `#party-health`, `#party-block` (CLAUDE.md names them; since 2026-12-13 the block is a blue bar riding on the health
 *   bar, inside `#party-health`, hidden while the party has none, with its number in `.n`)
 * - `.pc` (a piece on a board) and `.piece-svg` (a piece drawn on its own): no digit inside
 * - `.shelf .piece-card` (a card for sale, in shelf order), `[data-uid]` on a spare piece's button
 * - `.board-svg` with `text.axis` (the column and row numbers) in the board that can be arranged,
 *   which is the one not inside `.peek`
 * - `[role=button][data-index]` for a place on the map that can be travelled to
 * - in a fight, `#enemy-health`, and the boards' pictures: `.enemy .board-svg` (the enemy's) and
 *   `.party-board .board-svg` (the party's), with `.pc` on the party's (the one-screen phone fight)

 * - `.aim` (a threat's lines on the party's board) and `.threat-ring` (an enemy's threat): none in a run's first fights
 * - `.spark.trace` (the arranging trace, in the `.spark-layer` over the party's board) and `#party-tally`, `#enemy-tally`
 *   (what each side has lost in the fight), for the spark show (2026-12-12)
 * - screen feel (2026-12-12): `.strip-coins` (the coin counter, which counts to its new amount), `.reward .piece-card` and
 *   `.piece-card.trophy` (the beaten enemy's own piece, last, in its trophy frame), and the end of a fight's ending (`.end-flash`)
 * - the screens' moving transitions (feel.ts) are View Transitions, whose animations are on `::view-transition` pseudo-elements
 * - an event's choices are `.choice-button`; the party's health above them is the meter named "Party health" (2026-12-12)
 */
const RUN_KEY = 'chain-run-v2';

/** The plan setup.ts made. Read when a test starts: the test files are listed before the setup runs. */
let made: WalkPlan | null = null;
const plan = (info: TestInfo): WalkPlan => (made ??= JSON.parse(readFileSync(join(info.project.testDir, 'out', 'plan.json'), 'utf8')) as WalkPlan);

const phone = (info: TestInfo) => info.project.name === 'phone';

/** Errors the page has reported, kept per page and checked at every screen and at the end of each test. */
const errors = new Map<Page, string[]>();

function watch(page: Page): void {
  const list: string[] = [];
  errors.set(page, list);
  page.on('pageerror', (e) => list.push(`page error: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') list.push(`console error: ${m.text()}`);
  });
}

test.afterEach(() => {
  const all = [...errors.values()].flat();
  errors.clear();
  expect(all, 'errors in the console').toEqual([]);
});

async function runOf(page: Page): Promise<Run> {
  const raw = await page.evaluate((key) => localStorage.getItem(key), RUN_KEY);
  expect(raw, 'the run is kept in storage').not.toBeNull();
  return JSON.parse(raw!) as Run;
}

/** Screenshots so far in each test, to number them in order. */
const shots = new WeakMap<TestInfo, number>();

/**
 * The checks made at every screen: no errors so far; at phone width nothing wider than the
 * window; no digit drawn inside any piece (the owner had numbers taken off pieces); a screenshot.
 */
async function look(page: Page, info: TestInfo, name: string): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await settled(page);
  expect(errors.get(page) ?? [], `errors by "${name}"`).toEqual([]);
  if (phone(info)) {
    const wide = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, window: window.innerWidth }));
    expect(wide.page, `nothing wider than the phone on "${name}"`).toBeLessThanOrEqual(wide.window);
  }
  const digits = await page.locator('.pc, .piece-svg').evaluateAll((els) => els.map((el) => el.textContent ?? '').filter((t) => /\d/.test(t)));
  expect(digits, `no digits on pieces on "${name}"`).toEqual([]);
  // The spark show (2026-12-12): numbers only where a hit lands, on the bars, never on a board.
  const onBoards = await page.locator('.spark-layer').evaluateAll((els) => els.map((el) => el.textContent ?? '').filter((t) => /\d/.test(t)));
  expect(onBoards, `no numbers over the boards on "${name}"`).toEqual([]);
  const n = (shots.get(info) ?? 0) + 1;
  shots.set(info, n);
  const which = info.title.split(':')[0].replace(/\W+/g, '-');
  await page.screenshot({ path: join(info.project.testDir, 'out', `${info.project.name}-${which}-${String(n).padStart(2, '0')}-${name}.png`), fullPage: true });
}

/**
 * A new screen moves into place over the old one (feel.ts, the View Transitions API): wait until it has, so that a
 * screenshot shows the screen and not the two screens crossing.
 */
async function settled(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => !((a.effect as KeyframeEffect | null)?.pseudoElement ?? '').startsWith('::view-transition')),
  );
}

/**
 * The party's health is seen at every event, above its choices (the owner's words of 2026-12-12: "You need to be able
 * to see your health at rest sites"): the meter is in the window and says the health the run has.
 */
async function healthShown(page: Page, name: string): Promise<void> {
  await settled(page);
  const run = await runOf(page);
  const meter = page.getByRole('meter', { name: 'Party health' });
  await expect(meter, `the party's health on "${name}"`).toBeVisible();
  await expect(meter).toHaveText(`${run.health} / ${run.maxHealth}`);
  const seen = await meter.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const choice = document.querySelector('.choice-button')?.getBoundingClientRect();
    return { inside: r.top >= 0 && r.bottom <= window.innerHeight, near: !choice || Math.abs(choice.top - r.bottom) < 40 };
  });
  expect(seen, `the party's health in the window and by the choices on "${name}"`).toEqual({ inside: true, near: true });
}

/**
 * The one-screen phone fight (the owner's choice, 2026-12-12): while the fight plays, the page does not
 * scroll, and both boards, both health bars and every piece of the party's board are inside the window, the
 * party's board above the buttons.
 */
async function oneScreen(page: Page, name: string): Promise<void> {
  const seen = await page.evaluate(() => {
    const H = window.innerHeight;
    const W = window.innerWidth;
    const inside = (sel: string) => {
      const els = [...document.querySelectorAll(sel)];
      return els.length > 0 && els.every((el) => {
        const r = el.getBoundingClientRect();
        return r.top >= -0.5 && r.left >= -0.5 && r.bottom <= H + 0.5 && r.right <= W + 0.5;
      });
    };
    // The buttons at the foot of the screen do not cover the party's board.
    const buttons = document.querySelector('.dock .actions')?.getBoundingClientRect().top ?? H;
    const board = document.querySelector('.party-board .board-svg')?.getBoundingClientRect().bottom ?? H + 1;
    return {
      scroll: document.documentElement.scrollHeight <= H,
      uncovered: board <= buttons + 0.5,
      enemyBoard: inside('.enemy .board-svg'),
      partyBoard: inside('.party-board .board-svg'),
      bars: inside('#party-health') && inside('#enemy-health'),
      pieces: inside('.party-board .pc'),
    };
  });
  expect(seen, `one screen on "${name}"`).toEqual({ scroll: true, uncovered: true, enemyBoard: true, partyBoard: true, bars: true, pieces: true });
}

/**
 * The arranging trace (the owner's choice, 2026-12-12): wherever the party's board can be arranged, a faint spark loops
 * along its path. It shows no numbers (checked in `look`).
 */
async function traced(page: Page, name: string): Promise<void> {
  // With less motion it is a still line along the path instead.
  await expect(page.locator('.spark-layer .spark.trace, .spark-layer .trace-lines').first(), `the arranging trace runs on "${name}"`).toBeAttached();
}

/** The main menu: four options and nothing else. */
async function checkMenu(page: Page): Promise<void> {
  const menu = page.getByRole('navigation', { name: 'Main menu' });
  await expect(menu.getByRole('button')).toHaveText(['Single player', 'Multiplayer', 'Settings', 'Exit']);
  await expect(page.getByRole('button')).toHaveCount(4);
}

/** The middle of a board cell on screen, found from the column and row numbers drawn beside the board that can be arranged. */
async function cellAt(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const labels = page.locator('.board-panel:not(.peek) .board-svg text.axis');
  const boxes = await labels.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { text: el.textContent, x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }),
  );
  const col = boxes.filter((b) => b.text === String(x + 1)).sort((a, b) => a.y - b.y)[0];
  const row = boxes.filter((b) => b.text === String(y + 1)).sort((a, b) => b.x - a.x)[0];
  expect(col && row, `column ${x + 1} and row ${y + 1} are numbered`).toBeTruthy();
  return { x: col.x, y: row.y };
}

/**
 * Put the spare pieces where the plan says (the spark reaches them): the first by dragging it there,
 * the rest by tapping the piece and then the cell. A piece that must be turned is turned first.
 */
async function placeSpares(page: Page, places: Place[]): Promise<void> {
  for (const spot of places) {
    const piece = page.locator(`button[data-uid="${spot.uid}"]`);
    if (spot.rot > 0 || !spot.drag) {
      await piece.click();
      for (let i = 0; i < spot.rot; i++) await page.getByRole('button', { name: /^Turn/ }).click();
    }
    if (spot.drag) {
      // Dragged with the mouse: pick it up where nothing covers it, carry it over, drop it on the cell.
      // Near the top or bottom of the window the game scrolls the page while a piece is held, so the
      // walk carries it to the edge until the cell is in view, and follows the cell until it stays put.
      await piece.hover();
      const from = (await piece.boundingBox())!;
      await page.mouse.down();
      await page.mouse.move(from.x + from.width / 2 + 10, from.y + from.height / 2 - 10, { steps: 3 });
      const height = page.viewportSize()!.height;
      let held = { x: -1, y: -1 };
      for (let i = 0; ; i++) {
        expect(i, 'the cell comes into view while the piece is held').toBeLessThan(60);
        const to = await cellAt(page, spot.x, spot.y);
        const aim = to.y < 100 ? { x: to.x, y: 30 } : to.y > height - 100 ? { x: to.x, y: height - 30 } : to;
        await page.mouse.move(aim.x, aim.y, { steps: 4 });
        await page.waitForTimeout(50);
        if (aim === to && Math.abs(held.x - to.x) < 1 && Math.abs(held.y - to.y) < 1) break;
        if (aim === to) held = to;
      }
      await page.mouse.up();
      // The game ignores a click that comes within moments of a drop (the browser's own click after a drag).
      await page.waitForTimeout(100);
    } else {
      // Tapped where the cell can be seen, not under the buttons at the foot of the screen.
      await page.locator('.board-panel:not(.peek) .board-svg').evaluate((el) => el.scrollIntoView({ block: 'center' }));
      const to = await cellAt(page, spot.x, spot.y);
      const clear = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.board-svg'), [to.x, to.y]);
      if (!clear) {
        await page.evaluate((y) => window.scrollBy(0, y - window.innerHeight / 3), to.y);
        Object.assign(to, await cellAt(page, spot.x, spot.y));
      }
      await page.mouse.click(to.x, to.y);
    }
    await expect
      .poll(async () => (await runOf(page)).board.placed.find((p) => p.uid === spot.uid)?.rot, `${spot.drag ? 'dragged' : 'tapped'} piece ${spot.uid} is on the board, turned ${spot.rot}`)
      .toBe(spot.rot);
  }
  // The arranging screens say how many pieces the spark reaches.
  await expect(page.getByText(places.length === 1 ? '1 piece connected.' : `All ${places.length} pieces connected.`)).toBeVisible();
}

/** Buy the piece on this card of the shelf, and check the coins went. */
async function buy(page: Page, card: Buy, player = 0): Promise<void> {
  await page.locator('.shelf .piece-card').nth(card.card).getByRole('button').last().click();
  await expect.poll(async () => (await runOf(page)).purses[player], 'the coins are paid').toBe(card.coinsAfter);
  // The counter ticks down to what is left (screen feel, 2026-12-12).
  await expect(page.locator('.strip-coins').first(), 'the coin counter counts to what is left').toContainText(String(card.coinsAfter));
}

/** Nothing on the page is moving: for less motion, outside a fight (where the spark still runs, as decided). */
async function still(page: Page, name: string): Promise<void> {
  const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => (a as CSSAnimation).animationName ?? a.constructor.name));
  expect(moving, `nothing moves with less motion on "${name}"`).toEqual([]);
}

/** In the starting shop: buy, reroll after as many buys as the plan says, put the pieces on the board. */
async function startingShop(page: Page, plan: { buys: Buy[]; rerollAfter: number | null; places: Place[] }): Promise<void> {
  for (const [n, card] of plan.buys.entries()) {
    if (n === plan.rerollAfter) {
      const stock = JSON.stringify((await runOf(page)).shop!.stock);
      await page.getByRole('button', { name: /^Reroll/ }).click();
      await expect.poll(async () => JSON.stringify((await runOf(page)).shop!.stock), 'the reroll changes the shelf').not.toBe(stock);
    }
    await buy(page, card);
  }
  await placeSpares(page, plan.places);
}

/** Travel to a place at the next stop of the map, by its index there, and check it is the kind expected. */
async function travelTo(page: Page, index: number, kind: string): Promise<void> {
  const place = page.locator(`[role="button"][data-index="${index}"]`);
  await expect(place).toHaveAttribute('aria-label', kind);
  await place.click();
}

/**
 * Start the fight from the arranging screen, and see it play to its end by itself (2026-12-12: no rounds, and no button
 * between its sparks). Before it starts nothing is shown (the owner's rule): no tally, no number, nothing flying. While it
 * plays: the party's health and block, Speed and Skip, no spare pieces, no trace. With `watch`, it is watched to its end,
 * the speed raised as it plays; otherwise it is skipped. Then the result's dialog shows.
 */
async function fightToTheEnd(page: Page, info: TestInfo, watch = true, block = 0): Promise<void> {
  const dialog = page.getByRole('dialog');
  await expect(page.locator('#party-health')).toBeVisible();
  // The party's block rides on its health bar (the owner's words, 2026-12-13), and before the fight there is none to show.
  await expect(page.locator('#party-health #party-block')).toHaveCount(1);
  await expect(page.locator('#party-block')).toBeHidden();
  await expect(page.locator('#party-tally')).toBeHidden();
  await expect(page.locator('#enemy-tally')).toBeHidden();
  await expect(page.locator('.float, .bolt')).toHaveCount(0);
  // The owner's rule (2026-12-12): no aimed threat and no marked lines in a run's first 2 fights, only a big plain hit.
  if ((await runOf(page)).encounter?.early) {
    await expect(page.locator('.board-svg .aim'), 'no marked lines in the first fights').toHaveCount(0);
    await expect(page.locator('.board-svg .threat-ring'), 'no threat in the first fights').toHaveCount(0);
  }
  await expect(page.getByRole('heading', { name: 'Arrange the board' })).toBeVisible();
  await settled(page);
  await page.getByRole('button', { name: 'Fight', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Fight', exact: true })).toBeVisible();
  const skip = page.getByRole('button', { name: 'Skip' });
  await expect(skip).toBeVisible();
  await expect(page.locator('#party-health')).toBeVisible();
  await expect(page.locator('#party-health #party-block')).toHaveCount(1);
  // Once a fight begins nothing on the board can be moved (the owner's decision of 2026-12-12): no spare pieces.
  await expect(page.getByRole('button', { name: /^Spare pieces/ })).toHaveCount(0);
  await expect(page.locator('.benches')).toHaveCount(0);
  // While the fight plays the trace is gone: the fight's own sparks run.
  await expect(page.locator('.spark.trace')).toHaveCount(0);
  if (watch) {
    if (phone(info)) await oneScreen(page, 'fight-playing');
    await look(page, info, 'fight-playing');
    // The speed can change while the fight plays: the show goes on, faster.
    const speed = page.getByRole('button', { name: /^Speed / });
    await speed.click();
    await expect(speed).toHaveText('Speed 4×');
    // The owner's words (2026-12-13): "Display block as a blue bar over top of the health bar". Once the party has block
    // (it lasts the fight, so a fight that ends with some shows it), a blue bar with its number lies over the bar's top edge.
    if (block > 0) await blockOnTheBar(page);
    // It plays to its end by itself: no button to press between its sparks.
    await expect(dialog).toBeVisible({ timeout: 60_000 });
  } else {
    await skip.click();
    await expect(dialog).toBeVisible({ timeout: 30_000 });
  }
}

/** The party's block, shown while the fight plays: a bar with a number in it, riding on the top edge of the health bar. */
async function blockOnTheBar(page: Page): Promise<void> {
  const block = page.locator('#party-health #party-block');
  await expect(block).toBeVisible({ timeout: 60_000 });
  await expect(block.locator('.n')).toHaveText(/^[1-9]\d*$/);
  const [b, h] = await Promise.all([block.boundingBox(), page.locator('#party-health').boundingBox()]);
  expect(b && h, 'the block bar and the health bar are on the screen').toBeTruthy();
  expect(Math.abs(b!.y + b!.height - h!.y), 'the block bar lies over the health bar\'s top edge').toBeLessThanOrEqual(6);
  expect(b!.width, 'the block bar is no longer than the health bar').toBeLessThanOrEqual(h!.width * 1.05);
}

/** After a fight, with its result closed ("See the board"): a tapped piece of the party's only says what it does. */
async function tapAfterFight(page: Page): Promise<void> {
  const inside = await page.locator('.party-board .board-svg [data-uid]').first().evaluate((g) => {
    // The middle of the piece's first icon, which is drawn in a cell of its own: a tap goes by the cell, so a point
    // on a tab's knob, which reaches into the next cell, would tap that cell instead.
    const icon = g.querySelector('svg')?.getBoundingClientRect();
    if (icon && icon.width > 0) {
      const [x, y] = [icon.left + icon.width / 2, icon.top + icon.height / 2];
      if (document.elementFromPoint(x, y)?.closest('[data-uid]') === g) return { x, y };
    }
    // Failing that, a point that is on the piece itself (its box may hold empty cells).
    const r = g.getBoundingClientRect();
    for (let i = 1; i < 8; i++)
      for (let j = 1; j < 8; j++) {
        const x = r.left + (r.width * i) / 8;
        const y = r.top + (r.height * j) / 8;
        if (document.elementFromPoint(x, y)?.closest('[data-uid]') === g) return { x, y };
      }
    return null;
  });
  expect(inside, 'a piece of the party\'s board can be tapped').not.toBeNull();
  await page.mouse.click(inside!.x, inside!.y);
  await expect(page.locator('.detail')).toBeVisible();
  await expect(page.locator('.detail').getByRole('button', { name: /^(Turn|Take off)/ })).toHaveCount(0);
  await page.locator('.detail').getByRole('button', { name: 'Close' }).click();
}

test('the long walk: menu, starting shop, fight, reward, shop, event, leave and carry on', async ({ page }, info) => {
  watch(page);
  const wide = !phone(info);
  // At 390 the reward is taken, at 1280 skipped: the same seed, so the shop and the event may differ only in coins.
  const walk: LongPlan = wide ? plan(info).skip : plan(info).take;
  await page.goto(`./?run=${walk.seed}`);
  await expect(page.getByRole('heading', { name: 'Chain game' })).toBeVisible();
  await checkMenu(page);
  await look(page, info, 'menu');

  // Settings: the fastest playback.
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Fast', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Fast', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await look(page, info, 'settings');
  await page.getByRole('button', { name: 'Back' }).click();

  // The lobby.
  await page.getByRole('button', { name: 'Single player' }).click();
  await expect(page.getByRole('heading', { name: 'Single player' })).toBeVisible();
  await look(page, info, 'lobby');
  await page.getByRole('button', { name: 'Start the run' }).click();

  // The starting shop: buy, reroll, buy while the coins last, put the pieces on the board.
  await expect(page.getByRole('heading', { name: 'Choose your first pieces' })).toBeVisible();
  expect((await runOf(page)).seed).toBe(walk.seed);
  await expect(page.getByRole('heading', { name: 'Sell pieces' }), 'no Sell section with nothing to sell').toHaveCount(0);
  await look(page, info, 'start-shop');
  await startingShop(page, walk);
  await look(page, info, 'start-shop-placed');
  await traced(page, 'start-shop-placed');
  await page.getByRole('button', { name: 'Set out' }).click();

  // The map, and the fight at stop 1.
  await expect(page.getByRole('heading', { name: 'The map' })).toBeVisible();
  await look(page, info, 'map');
  await traced(page, 'map');
  await travelTo(page, walk.fight, 'Fight');
  await expect(page.getByRole('heading', { name: 'Arrange the board' })).toBeVisible();
  await expect(page.locator('#party-health')).toBeVisible();
  await look(page, info, 'arrange');
  await traced(page, 'arrange');
  await fightToTheEnd(page, info, true, walk.block);

  // The result: a dialog; "See the board" closes it and the result stays on the screen.
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Victory' })).toBeVisible();
  // What the fight came to stays by the enemy's bar, after the fact, and the dialog says it.
  await expect(page.locator('#enemy-tally')).toBeVisible();
  await expect(dialog.getByText(/^You dealt \d+, took \d+\.$/)).toBeVisible();
  await look(page, info, 'victory');
  await dialog.getByRole('button', { name: 'See the board' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Victory' })).toBeVisible();
  await tapAfterFight(page);
  // The Combat log has the whole fight, under a heading for each of the party's sparks.
  await page.getByText('Combat log').click();
  await expect(page.getByRole('heading', { name: /^Your spark \d+$/ }).first()).toBeVisible();
  await look(page, info, 'victory-closed');
  await page.getByRole('button', { name: 'Rewards' }).click();

  // The reward: take one at one width, skip at the other.
  await expect(page.getByRole('heading', { name: 'Choose a piece' })).toBeVisible();
  // The cards deal in; the beaten enemy's own piece comes last, in its trophy frame, which says whom it was won from.
  const cards = page.locator('.reward .piece-card');
  await expect(cards.last()).toHaveClass(/\btrophy\b/);
  await expect(page.locator('.piece-card.trophy')).toHaveCount(1);
  await expect(page.locator('.piece-card.trophy')).toContainText(/Won from /);
  await expect.poll(() => cards.evaluateAll((els) => els.every((el) => getComputedStyle(el).opacity === '1' && el.getAnimations().length === 0)), 'the cards have been dealt').toBe(true);
  await look(page, info, 'reward');
  const owned = Object.keys((await runOf(page)).board.pieces).length;
  const coins = (await runOf(page)).purses[0];
  if (wide) await page.getByRole('button', { name: /^Skip/ }).click();
  else await page.getByRole('button', { name: 'Take', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'The map' })).toBeVisible();
  const after = await runOf(page);
  if (wide) expect(after.purses[0], 'a skip pays').toBeGreaterThan(coins);
  else expect(Object.keys(after.board.pieces).length, 'the piece taken is owned').toBe(owned + 1);

  // A shop at stop 2.
  await travelTo(page, walk.shop.index, 'Shop');
  await expect(page.getByRole('heading', { name: 'Shop', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sell pieces' })).toBeVisible();
  await look(page, info, 'shop');
  if (walk.shop.buy) await buy(page, walk.shop.buy);
  await page.getByRole('button', { name: 'Leave the shop' }).click();

  // An event at stop 3.
  await expect(page.getByRole('heading', { name: 'The map' })).toBeVisible();
  await travelTo(page, walk.event.index, 'Event');
  await expect(page.getByRole('heading', { name: walk.event.name })).toBeVisible();
  await healthShown(page, 'event');
  await look(page, info, 'event');
  await page.getByRole('button', { name: walk.event.label }).click();
  await expect(page.getByText(walk.event.outcome)).toBeVisible();
  await healthShown(page, 'event-chosen');
  await look(page, info, 'event-chosen');
  await page.getByRole('button', { name: 'Move on' }).click();
  await expect(page.getByRole('heading', { name: 'The map' })).toBeVisible();
  const kept = await runOf(page);

  // The small button at the top left goes to the menu; the run is carried on from the lobby.
  await page.getByRole('button', { name: 'Main menu', exact: true }).click();
  await checkMenu(page);
  await page.getByRole('button', { name: 'Single player' }).click();
  await expect(page.getByRole('heading', { name: 'A run is waiting' })).toBeVisible();
  await look(page, info, 'lobby-waiting');
  await page.getByRole('button', { name: 'Carry on' }).click();
  await expect(page.getByRole('heading', { name: 'The map' })).toBeVisible();

  // And after a reload, the same.
  await page.reload();
  await checkMenu(page);
  await page.getByRole('button', { name: 'Single player' }).click();
  await page.getByRole('button', { name: 'Carry on' }).click();
  await expect(page.getByRole('heading', { name: 'The map' })).toBeVisible();
  const back = await runOf(page);
  expect([back.seed, back.path, back.purses, Object.keys(back.board.pieces).length]).toEqual([kept.seed, kept.path, kept.purses, Object.keys(kept.board.pieces).length]);
  await look(page, info, 'map-again');
});

test('three seats on one screen: the starting shop sells to each', async ({ page }, info) => {
  test.skip(!phone(info), 'one width is enough');
  watch(page);
  await page.goto(`./?run=${plan(info).seats.seed}&seats=3`);
  await page.getByRole('button', { name: 'Single player' }).click();
  await expect(page.getByText('Testing: 3 seats are played on this screen.')).toBeVisible();
  await page.getByRole('button', { name: 'Start the run' }).click();
  await expect(page.getByRole('heading', { name: 'Choose your first pieces' })).toBeVisible();
  const seats = page.getByRole('group', { name: 'Buying for' }).getByRole('button');
  await expect(seats).toHaveCount(3);
  await expect(seats.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await look(page, info, 'seats-p1');
  await seats.nth(1).click();
  await expect(seats.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await buy(page, plan(info).seats.buy, 1);
  expect((await runOf(page)).board.benches.map((b) => b.length)).toEqual([0, 1, 0]);
  await look(page, info, 'seats-p2');
});

test('playing together over the local link: one hosts, one joins with the code, both reach the starting shop', async ({ page, context }, info) => {
  test.skip(!phone(info), 'one width is enough');
  watch(page);
  await page.goto('./?net=local');
  await page.getByRole('button', { name: 'Multiplayer' }).click();
  const code = page.locator('[aria-label^="Invite code "]');
  await expect(code).toHaveText(/^[A-Z0-9]{4,}$/);
  const invite = (await code.textContent())!;
  await look(page, info, 'host-lobby');

  const guest = await context.newPage();
  watch(guest);
  await guest.goto('./?net=local');
  await guest.getByRole('button', { name: 'Multiplayer' }).click();
  await guest.getByRole('textbox', { name: 'Invite code' }).fill(invite);
  await guest.getByRole('button', { name: 'Join' }).click();
  await expect(guest.getByText('You are in. The host starts the run when everyone has joined.')).toBeVisible();
  await look(guest, info, 'guest-lobby');

  await page.getByRole('button', { name: 'Start the run with 2 players' }).click();
  for (const p of [page, guest]) {
    await expect(p.getByRole('heading', { name: 'Choose your first pieces' })).toBeVisible();
    await expect(p.getByText(`Game ${invite}.`)).toBeVisible();
  }
  await look(page, info, 'host-shop');
  await look(guest, info, 'guest-shop');
});

test('a lost run: the end screen, and the run is not offered again', async ({ page }, info) => {
  test.skip(!phone(info), 'one width is enough');
  watch(page);
  const walk = plan(info).losing;
  await page.goto(`./?run=${walk.seed}`);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Fast', exact: true }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Single player' }).click();
  await page.getByRole('button', { name: 'Start the run' }).click();
  await startingShop(page, walk);
  await page.getByRole('button', { name: 'Set out' }).click();
  await travelTo(page, walk.fight, 'Fight');
  // A reload while the fight plays goes straight to its result (proposed, 2026-12-12): the run keeps the fight as it ended.
  await expect(page.getByRole('heading', { name: 'Arrange the board' })).toBeVisible();
  await settled(page);
  await page.getByRole('button', { name: 'Fight', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Single player' }).click();
  await page.getByRole('button', { name: 'Carry on' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Defeat' })).toBeVisible();
  // A defeat's button is plain white: green is for good news.
  await expect(dialog.getByRole('button', { name: 'Continue' })).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await look(page, info, 'defeat');
  // Escape closes the dialog as "See the board" does; the result stays.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Defeat' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'Run over' })).toBeVisible();
  await expect(page.getByRole('listitem', { name: /^Floor 1: / })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New run' })).toBeVisible();
  await look(page, info, 'run-over');
  await page.getByRole('button', { name: 'Main menu', exact: true }).click();
  await checkMenu(page);
  await page.getByRole('button', { name: 'Single player' }).click();
  await expect(page.getByRole('button', { name: 'Carry on' })).toHaveCount(0);
});

test.describe('with less motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('nothing moves outside a fight: no transition, no reveal, no ending, no celebration', async ({ page }, info) => {
    test.skip(!phone(info), 'one width is enough');
    watch(page);
    const walk = plan(info).losing;
    await page.goto(`./?run=${walk.seed}`);
    await page.getByRole('button', { name: 'Single player' }).click();
    await page.getByRole('button', { name: 'Start the run' }).click();
    await still(page, 'start-shop');
    await startingShop(page, walk);
    await still(page, 'start-shop-placed');
    // Under less motion the trace is a still line, not a moving spark.
    await expect(page.locator('.spark-layer .trace-lines')).toBeAttached();
    await page.getByRole('button', { name: 'Set out' }).click();
    await expect(page.getByRole('heading', { name: 'The map' })).toBeVisible();
    await still(page, 'map');
    await travelTo(page, walk.fight, 'Fight');
    await fightToTheEnd(page, info, false);
    // No ending is played: the result opens as the fight ends, and nothing was flashed or dropped.
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Defeat' })).toBeVisible();
    await expect(page.locator('.end-flash, .stage-banner, .new-row, .board-wrap.greyed')).toHaveCount(0);
    await still(page, 'defeat');
    await look(page, info, 'calm-defeat');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'Run over' })).toBeVisible();
    await still(page, 'run-over');
  });
});
