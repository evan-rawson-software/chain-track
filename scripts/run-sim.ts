// A rough check of a whole run. An automated party climbs the three floors,
// taking a random path on each floor's map (but resting when it is hurt),
// arranging before each fight and spending its adjustments each round. It shows
// how often a run is won, how many runs reach and beat each boss, where runs
// end, how long fights last along the run and how full the board gets.
//
//   npm run sim:run                 (30 runs, 2 players, pieces can move)
//   npm run sim:run -- 60 4 fixed   (60 runs, 4 players, pieces stay put)
//   npm run sim:run -- 60 1 keeper  (60 runs alone as a Keeper; "keeper,weaver" names the first two seats)
//
// Seats with no class named take the classes in turn.

import {
  beginFight,
  classOfPiece,
  buy,
  buyHeal,
  chooseEvent,
  cannotPay,
  createRun,
  currentNode,
  fightRound,
  finishFight,
  floorCount,
  healCost,
  leave,
  mayTake,
  makeRng,
  occupancy,
  onBoard,
  pathOf,
  STEP,
  partyCoins,
  pickReward,
  reachable,
  reroll,
  rerollCost,
  runDefs,
  SHELF_NEEDS,
  shapeOf,
  travel,
} from '../src/rules';
import type { Mode, OpResult, PieceDef, Run } from '../src/rules';
import { content, pieceStrength } from '../src/rules/content';
import { makeBot } from './bot';

const runs = Number(process.argv[2] ?? 30);
const players = Number(process.argv[3] ?? 2);
const extra = process.argv.slice(4);
const mode: Mode = extra.includes('fixed') ? 'fixed' : 'free';
const classes = (extra.find((arg) => arg !== 'fixed') ?? '').split(',').filter(Boolean);
for (const id of classes) if (!content.classes.some((c) => c.id === id)) throw new Error(`No class called "${id}". The classes are: ${content.classes.map((c) => c.id).join(', ')}.`);

/**
 * How much the party wants a piece. When pieces stay put, a piece that fits a
 * tab still open on the board is worth far more than one that fits nowhere,
 * and a piece with tabs of its own keeps the board open.
 */
function want(run: Run, def: PieceDef): number {
  const strength = pieceStrength(def);
  if (run.mode !== 'fixed') return strength;
  const defs = runDefs(run, content);
  const grid = occupancy(run.board, defs);
  const open = new Set<string>();
  for (const p of onBoard(run.board, defs)) {
    for (const port of p.ports) {
      if (port.kind !== 'tab') continue;
      const [x, y] = [port.x + STEP[port.side].dx, port.y + STEP[port.side].dy];
      if (x >= 0 && y >= 0 && x < run.board.width && y < run.board.height && grid[y * run.board.width + x] === null) open.add(port.type);
    }
  }
  const fits = run.board.placed.length === 0 || def.ports.some((port) => port.kind === 'socket' && open.has(port.type));
  const tabs = def.ports.filter((port) => port.kind === 'tab').length;
  return strength + (fits ? 500 : 0) + (tabs > 0 ? 100 : 0);
}

/** What the automated party did in the starting shop. */
interface StartNote {
  /** Pieces each player bought. */
  bought: number[];
  rerolls: number;
  coinsLeft: number;
}

/**
 * The starting shop. Each player in turn spends their own coins: the
 * strongest piece on their shelf that the party's pieces can link to, an
 * attack and a block piece first and then a piece with two tabs if the party
 * has none, keeping enough for four pieces in all, and nothing without a tab
 * before the party has one. When nothing on the shelf
 * will do, they reroll, at most twice, if that still leaves enough for a piece.
 */
function startShop(start: Run): { run: Run; note: StartNote } {
  let run = start;
  const note: StartNote = { bought: [], rerolls: 0, coinsLeft: 0 };
  const cheapest = Math.min(...Object.values(content.run.shop.prices));
  const [attack, block, twoTabs] = SHELF_NEEDS.map(([, ok]) => ok);
  for (let player = 0; player < run.players; player++) {
    let budget = content.run.startingCoinsPerPlayer;
    let bought = 0;
    let rerolls = 0;
    for (;;) {
      const defs = runDefs(run, content);
      const party = Object.values(run.board.pieces).map((p) => defs[p.def]);
      const mine = Object.values(run.board.pieces).filter((p) => p.owner === player).map((p) => defs[p.def]);
      const tabs = new Set(party.flatMap((d) => d.ports.filter((port) => port.kind === 'tab').map((port) => port.type)));
      // The first pieces can take the spark at an entry; after that a piece needs a tab of the right kind to link to.
      // A piece with no tab of its own would leave nothing to link to, so it waits until the party has a tab.
      const links = (d: PieceDef) =>
        (party.length < run.board.sources.length || d.ports.some((port) => port.kind === 'socket' && tabs.has(port.type))) &&
        (tabs.size > 0 || d.ports.some((port) => port.kind === 'tab'));
      const reserve = cheapest * Math.max(0, 4 - bought - 1);
      const worth = (d: PieceDef) =>
        want(run, d) + (!mine.some(attack) && attack(d) ? 5000 : 0) + (!mine.some(block) && block(d) ? 5000 : 0) + (!party.some(twoTabs) && twoTabs(d) ? 2500 : 0);
      const shelf = run.shop!.stock
        .map((item, i) => ({ item, i }))
        .filter(({ item }) => item && item.player === player && item.price <= Math.min(budget, run.purses[player]) && budget - item.price >= reserve && links(defs[item.def]));
      if (shelf.length > 0) {
        shelf.sort((a, b) => worth(defs[b.item!.def]) - worth(defs[a.item!.def]));
        budget -= shelf[0].item!.price;
        bought += 1;
        run = must(buy(run, content, shelf[0].i, player));
        continue;
      }
      const cost = rerollCost(run, content, player);
      if (rerolls < 2 && cost + cheapest <= Math.min(budget, run.purses[player])) {
        const again = reroll(run, content, player);
        if (!again.ok) break;
        run = again.value;
        budget -= cost;
        rerolls += 1;
        continue;
      }
      break;
    }
    // The party may not set out while a player who could buy a piece owns none: buy the cheapest one that player can afford.
    if (bought === 0) {
      const cheap = run.shop!.stock
        .map((item, i) => ({ item, i }))
        .filter(({ item }) => item && item.player === player && item.price <= run.purses[player] && mayTake(run, content, item.def, player))
        .sort((a, b) => a.item!.price - b.item!.price)[0];
      if (cheap) {
        run = must(buy(run, content, cheap.i, player));
        bought += 1;
      }
    }
    note.bought.push(bought);
    note.rerolls += rerolls;
  }
  note.coinsLeft = partyCoins(run);
  return { run: must(leave(run, content)), note };
}

const must = (r: OpResult<Run>): Run => {
  if (!r.ok) throw new Error(r.reason);
  return r.value;
};

interface FightNote {
  floor: number;
  stop: number;
  kind: string;
  rounds: number;
  won: boolean;
  lost: number;
  enemy: string;
  /** Pieces on the enemy's board when the fight ended. */
  foe: number;
  /** Pieces the party owned as the fight began, and how many of them the spark reached. */
  owned: number;
  connected: number;
}

function playRun(seed: number) {
  const rng = makeRng(seed * 31 + 7);
  const opening = startShop(createRun(content, players, seed, mode, classes));
  let run = opening.run;
  const fights: FightNote[] = [];
  let fill = 0;
  /** What the party had linked as the fight began. */
  let linked = { owned: 0, connected: 0 };
  /** At each boss, as its fight began: the board's size, the cells of every piece the party owns, and the cells on the board. */
  const bosses: { rows: number; boardCells: number; owned: number; placed: number; won: boolean }[] = [];
  for (let guard = 0; guard < 400 && run.phase !== 'won' && run.phase !== 'lost'; guard++) {
    const defs = runDefs(run, content);
    if (run.phase === 'map') {
      const open = reachable(run.map, run.path);
      const next = run.map.stops[run.path.length];
      const rest = open.find((i) => next[i].kind === 'rest');
      run = must(travel(run, content, run.health * 2 < run.maxHealth && rest !== undefined ? rest : open[rng.int(open.length)]));
    } else if (run.phase === 'arrange') {
      const bot = makeBot(defs, content.rules);
      const board = bot.arrange(must(beginFight(run, content)).fight!, seed + guard, run.locked, run.mode === 'fixed');
      run = must(beginFight({ ...run, board }, content));
      linked = { owned: Object.keys(board.pieces).length, connected: new Set(pathOf(board, defs).map((v) => v.uid)).size };
      if (run.encounter!.tier === 'boss' && currentNode(run)?.kind === 'boss') {
        const owned = Object.values(board.pieces).reduce((n, p) => n + defs[p.def].cells.length, 0);
        const placed = board.placed.reduce((n, p) => n + defs[board.pieces[p.uid].def].cells.length, 0);
        bosses.push({ rows: board.height, boardCells: board.width * board.height, owned, placed, won: false });
      }
    } else if (run.phase === 'fight') {
      const bot = makeBot(defs, content.rules);
      const before = run.health;
      while (run.fight!.result === 'ongoing' && run.fight!.round <= 40) {
        run = { ...run, fight: bot.react(run.fight!, run.mode === 'fixed') };
        run = fightRound(run, content).run;
      }
      const f = run.fight!;
      if (f.result === 'ongoing') run = { ...run, fight: { ...f, result: 'lost' } };
      if (currentNode(run)!.kind === 'boss' && f.result === 'won') bosses[bosses.length - 1].won = true;
      fights.push({ floor: run.floor, stop: run.path.length, kind: currentNode(run)!.kind, rounds: f.round, won: f.result === 'won', lost: before - f.party.health, enemy: f.enemyId, foe: f.foe.placed.length, ...linked });
      const cells = f.board.placed.reduce((n, p) => n + shapeOf(defs[f.board.pieces[p.uid].def], p.rot).cells.length, 0);
      fill = Math.round((cells * 100) / (f.board.width * f.board.height));
      run = must(finishFight(run, content));
    } else if (run.phase === 'reward') {
      const player = run.offers!.findIndex((o) => o !== null);
      const list = run.offers![player]!;
      let best = 0;
      list.forEach((def, i) => {
        if (want(run, defs[def]) > want(run, defs[list[best]])) best = i;
      });
      run = must(pickReward(run, content, player, best));
    } else if (run.phase === 'event') {
      const event = content.events.find((e) => e.id === run.event!.id)!;
      if (run.event!.chosen === null) {
        const open = event.choices.map((c, i) => ({ c, i })).filter(({ c }) => cannotPay(run, c).length === 0);
        // A hurt party does not pick a fight or pay in blood.
        const hurt = run.health * 2 < run.maxHealth;
        const safe = open.filter(({ c }) => !hurt || !c.effects.some((x) => x.op === 'fight' || x.op === 'loseHealth'));
        const from = safe.length > 0 ? safe : open;
        run = must(chooseEvent(run, content, from[rng.int(from.length)].i));
      } else run = must(leave(run, content));
    } else if (run.phase === 'shop') {
      // The richest player pays for a heal.
      const richest = run.purses.indexOf(Math.max(...run.purses));
      if (run.health * 10 < run.maxHealth * 7 && healCost(run, content) <= run.purses[richest]) {
        const healed = buyHeal(run, content, richest);
        if (healed.ok) run = healed.value;
      }
      for (;;) {
        // Who may take a piece and can pay for it with their own coins: a class's piece goes only to that class.
        const buyersOf = (def: string, price: number) => {
          const cls = classOfPiece(content, def);
          return run.board.benches.map((_, owner) => owner).filter((owner) => (!cls || run.classes[owner] === cls.id) && price <= run.purses[owner]);
        };
        const stock = run.shop!.stock.map((item, i) => ({ item, i })).filter(({ item }) => item && buyersOf(item.def, item.price).length > 0);
        if (stock.length === 0) break;
        stock.sort((a, b) => want(run, defs[b.item!.def]) - want(run, defs[a.item!.def]));
        // The piece goes to the player with the fewest of those who may take it and can pay.
        const buyers = buyersOf(stock[0].item!.def, stock[0].item!.price);
        const count = (owner: number) => Object.values(run.board.pieces).filter((p) => p.owner === owner).length;
        buyers.sort((a, b) => count(a) - count(b));
        run = must(buy(run, content, stock[0].i, buyers[0]));
      }
      run = must(leave(run, content));
    }
  }
  const defs = runDefs(run, content);
  const owned = Object.values(run.board.pieces);
  return {
    start: opening.note,
    won: run.phase === 'won',
    classes: run.classes.map((id) => content.classes.find((c) => c.id === id)!.name),
    floor: run.floor,
    stop: run.path.length,
    bosses,
    fights,
    fill,
    pieces: owned.length,
    cells: owned.reduce((n, p) => n + defs[p.def].cells.length, 0),
    boardCells: run.board.width * run.board.height,
    coins: partyCoins(run),
    health: run.health,
    maxHealth: run.maxHealth,
  };
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0).toFixed(1);
const results = Array.from({ length: runs }, (_, i) => playRun(2000 + i));
const won = results.filter((r) => r.won);
const floors = floorCount(content);
const stops = content.run.map.stops;

console.log(`${runs} runs, ${players} player(s): ${results[0].classes.join(', ')}; pieces ${mode === 'fixed' ? 'stay put' : 'can move'}\n`);
console.log(`Runs won: ${won.length} of ${runs} (${Math.round((won.length * 100) / runs)}%)`);
console.log('\nboss  reached  beat   rows  board cells  owned cells  on the board');
for (let b = 0; b < floors; b++) {
  const here = results.map((r) => r.bosses[b]).filter(Boolean);
  if (here.length === 0) {
    console.log(String(b + 1).padStart(4), '      0      0');
    continue;
  }
  const cells = avg(here.map((x) => x.boardCells));
  console.log(
    String(b + 1).padStart(4),
    String(here.length).padStart(8),
    String(here.filter((x) => x.won).length).padStart(6),
    avg(here.map((x) => x.rows)).padStart(6),
    cells.padStart(12),
    `${avg(here.map((x) => x.owned))} (${Math.round((Number(avg(here.map((x) => x.owned))) * 100) / Number(cells))}%)`.padStart(12),
    `${avg(here.map((x) => x.placed))} (${Math.round((Number(avg(here.map((x) => x.placed))) * 100) / Number(cells))}%)`.padStart(13),
  );
}
const ends = results.filter((r) => !r.won).map((r) => `${r.floor}-${r.stop > stops ? 'boss' : r.stop}`);
console.log(`Where lost runs ended (floor-stop): ${[...new Set(ends)].sort().map((e) => `${e}: ${ends.filter((x) => x === e).length}`).join(', ') || 'none'}\n`);
console.log(`Health left after a win: ${avg(won.map((r) => r.health))} of ${avg(won.map((r) => r.maxHealth))}`);
const bought = results.flatMap((r) => r.start.bought);
const spread = [...new Set(bought)].sort((a, b) => a - b).map((n) => `${n}: ${bought.filter((b) => b === n).length}`).join(', ');
console.log(`Starting shop: ${avg(bought)} pieces bought a player (${spread}), ${avg(results.map((r) => r.start.rerolls / players))} rerolls a player, ${avg(results.map((r) => r.start.coinsLeft))} coins left`);
const firsts = results.map((r) => r.fights[0]).filter(Boolean);
const lasts = results.map((r) => r.fights[r.fights.length - 1]).filter(Boolean);
console.log(
  `Pieces the spark reaches as a fight begins: first fight ${avg(firsts.map((f) => f.connected))} of ${avg(firsts.map((f) => f.owned))} owned, last fight ${avg(lasts.map((f) => f.connected))} of ${avg(lasts.map((f) => f.owned))}`,
);
console.log(`At the end: ${avg(results.map((r) => r.pieces / players))} pieces a player, ${avg(results.map((r) => r.cells))} cells owned for a board of ${avg(results.map((r) => r.boardCells))}, board ${avg(results.map((r) => r.fill))}% full in the last fight, ${avg(results.map((r) => r.coins))} coins unspent\n`);
console.log('floor  stops  fights  won   rounds  health lost');
// Each floor in three parts: stops 1-4, stops 5-8 and its boss.
const parts: [string, number, number][] = [['1-4', 1, 4], [`5-${stops}`, 5, stops], ['boss', stops + 1, stops + 1]];
for (let floor = 1; floor <= floors; floor++) for (const [name, from, to] of parts) {
  const here = results.flatMap((r) => r.fights.filter((f) => f.floor === floor && f.stop >= from && f.stop <= to));
  if (here.length === 0) continue;
  console.log(
    String(floor).padStart(5),
    name.padStart(6),
    String(here.length).padStart(7),
    `${Math.round((here.filter((f) => f.won).length * 100) / here.length)}%`.padStart(5),
    avg(here.map((f) => f.rounds)).padStart(7),
    avg(here.map((f) => f.lost)).padStart(11),
  );
}
for (const kind of ['fight', 'elite', 'boss']) {
  const here = results.flatMap((r) => r.fights.filter((f) => f.kind === kind));
  if (here.length > 0) console.log(`${kind}: ${here.length} fights, ${Math.round((here.filter((f) => f.won).length * 100) / here.length)}% won, ${avg(here.map((f) => f.rounds))} rounds`);
}
console.log('\nenemy            fights  won   rounds  health lost  its pieces at the end');
for (const enemy of content.enemies) {
  const here = results.flatMap((r) => r.fights.filter((f) => f.enemy === enemy.id));
  if (here.length === 0) continue;
  console.log(
    enemy.name.padEnd(16),
    String(here.length).padStart(6),
    `${Math.round((here.filter((f) => f.won).length * 100) / here.length)}%`.padStart(5),
    avg(here.map((f) => f.rounds)).padStart(7),
    avg(here.map((f) => f.lost)).padStart(11),
    avg(here.map((f) => f.foe)).padStart(8),
  );
}
