// A rough check of a whole run. An automated party travels the map, taking a
// random path (but resting when it is hurt), arranging before each fight and
// spending its adjustments each round. It shows how often a run is won, where
// runs end, how long fights last on each floor and how full the board gets.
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
  choiceCost,
  createRun,
  currentNode,
  fightRound,
  finishFight,
  floorOf,
  healCost,
  leave,
  makeRng,
  occupancy,
  onBoard,
  pathOf,
  STEP,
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
  return strength + (fits ? 100 : 0) + (tabs > 0 ? 20 : 0);
}

/** What the automated party did in the starting shop. */
interface StartNote {
  /** Pieces each player bought. */
  bought: number[];
  rerolls: number;
  coinsLeft: number;
}

/**
 * The starting shop. Each player in turn spends their share of the purse: the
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
        want(run, d) + (!mine.some(attack) && attack(d) ? 1000 : 0) + (!mine.some(block) && block(d) ? 1000 : 0) + (!party.some(twoTabs) && twoTabs(d) ? 500 : 0);
      const shelf = run.shop!.stock
        .map((item, i) => ({ item, i }))
        .filter(({ item }) => item && item.player === player && item.price <= Math.min(budget, run.coins) && budget - item.price >= reserve && links(defs[item.def]));
      if (shelf.length > 0) {
        shelf.sort((a, b) => worth(defs[b.item!.def]) - worth(defs[a.item!.def]));
        budget -= shelf[0].item!.price;
        bought += 1;
        run = must(buy(run, content, shelf[0].i, player));
        continue;
      }
      const cost = rerollCost(run, content, player);
      if (rerolls < 2 && cost + cheapest <= Math.min(budget, run.coins)) {
        const again = reroll(run, content, player);
        if (!again.ok) break;
        run = again.value;
        budget -= cost;
        rerolls += 1;
        continue;
      }
      break;
    }
    note.bought.push(bought);
    note.rerolls += rerolls;
  }
  note.coinsLeft = run.coins;
  return { run: must(leave(run, content)), note };
}

const must = (r: OpResult<Run>): Run => {
  if (!r.ok) throw new Error(r.reason);
  return r.value;
};

interface FightNote {
  floor: number;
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
  for (let guard = 0; guard < 400 && run.phase !== 'won' && run.phase !== 'lost'; guard++) {
    const defs = runDefs(run, content);
    if (run.phase === 'map') {
      const open = reachable(run.map, run.path);
      const next = run.map.floors[run.path.length];
      const rest = open.find((i) => next[i].kind === 'rest');
      run = must(travel(run, content, run.health * 2 < run.maxHealth && rest !== undefined ? rest : open[rng.int(open.length)]));
    } else if (run.phase === 'arrange') {
      const bot = makeBot(defs, content.rules);
      const board = bot.arrange(must(beginFight(run, content)).fight!, seed + guard, run.locked, run.mode === 'fixed');
      run = must(beginFight({ ...run, board }, content));
      linked = { owned: Object.keys(board.pieces).length, connected: new Set(pathOf(board, defs).map((v) => v.uid)).size };
    } else if (run.phase === 'fight') {
      const bot = makeBot(defs, content.rules);
      const before = run.health;
      while (run.fight!.result === 'ongoing' && run.fight!.round <= 40) {
        run = { ...run, fight: bot.react(run.fight!, run.mode === 'fixed') };
        run = fightRound(run, content).run;
      }
      const f = run.fight!;
      if (f.result === 'ongoing') run = { ...run, fight: { ...f, result: 'lost' } };
      fights.push({ floor: floorOf(run), kind: currentNode(run)!.kind, rounds: f.round, won: f.result === 'won', lost: before - f.party.health, enemy: f.enemyId, foe: f.foe.placed.length, ...linked });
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
        const open = event.choices.map((c, i) => ({ c, i })).filter(({ c }) => choiceCost(run, c) <= run.coins);
        // A hurt party does not pick a fight or pay in blood.
        const hurt = run.health * 2 < run.maxHealth;
        const safe = open.filter(({ c }) => !hurt || !c.effects.some((x) => x.op === 'fight' || x.op === 'loseHealth'));
        const from = safe.length > 0 ? safe : open;
        run = must(chooseEvent(run, content, from[rng.int(from.length)].i));
      } else run = must(leave(run, content));
    } else if (run.phase === 'shop') {
      if (run.health * 10 < run.maxHealth * 7 && healCost(run, content) <= run.coins) {
        const healed = buyHeal(run, content);
        if (healed.ok) run = healed.value;
      }
      for (;;) {
        const stock = run.shop!.stock.map((item, i) => ({ item, i })).filter(({ item }) => item && item.price <= run.coins);
        if (stock.length === 0) break;
        stock.sort((a, b) => want(run, defs[b.item!.def]) - want(run, defs[a.item!.def]));
        // The piece goes to the player with the fewest who may take it: a class's piece goes only to that class.
        const cls = classOfPiece(content, stock[0].item!.def);
        const buyers = run.board.benches.map((_, owner) => owner).filter((owner) => !cls || run.classes[owner] === cls.id);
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
    floor: floorOf(run),
    fights,
    fill,
    pieces: owned.length,
    cells: owned.reduce((n, p) => n + defs[p.def].cells.length, 0),
    boardCells: run.board.width * run.board.height,
    coins: run.coins,
    health: run.health,
    maxHealth: run.maxHealth,
  };
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0).toFixed(1);
const results = Array.from({ length: runs }, (_, i) => playRun(2000 + i));
const won = results.filter((r) => r.won);
const boss = content.run.map.floors + 1;

console.log(`${runs} runs, ${players} player(s): ${results[0].classes.join(', ')}; pieces ${mode === 'fixed' ? 'stay put' : 'can move'}\n`);
console.log(`Runs won: ${won.length} of ${runs} (${Math.round((won.length * 100) / runs)}%)`);
console.log(`Runs that reached the boss: ${results.filter((r) => r.floor === boss).length}`);
console.log(`Health left after a win: ${avg(won.map((r) => r.health))} of ${avg(won.map((r) => r.maxHealth))}`);
const bought = results.flatMap((r) => r.start.bought);
const spread = [...new Set(bought)].sort((a, b) => a - b).map((n) => `${n}: ${bought.filter((b) => b === n).length}`).join(', ');
console.log(`Starting shop: ${avg(bought)} pieces bought a player (${spread}), ${avg(results.map((r) => r.start.rerolls / players))} rerolls a player, ${avg(results.map((r) => r.start.coinsLeft))} coins left`);
const firsts = results.map((r) => r.fights[0]).filter(Boolean);
const lasts = results.map((r) => r.fights[r.fights.length - 1]).filter(Boolean);
console.log(
  `Pieces the spark reaches as a fight begins: first fight ${avg(firsts.map((f) => f.connected))} of ${avg(firsts.map((f) => f.owned))} owned, last fight ${avg(lasts.map((f) => f.connected))} of ${avg(lasts.map((f) => f.owned))}`,
);
console.log(`At the end: ${avg(results.map((r) => r.pieces / players))} pieces a player, ${avg(results.map((r) => r.cells))} cells owned for a board of ${results[0].boardCells}, board ${avg(results.map((r) => r.fill))}% full in the last fight, ${avg(results.map((r) => r.coins))} coins unspent\n`);
console.log('floor  fights  won   rounds  health lost');
for (let floor = 1; floor <= boss; floor++) {
  const here = results.flatMap((r) => r.fights.filter((f) => f.floor === floor));
  if (here.length === 0) continue;
  console.log(
    String(floor).padStart(5),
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
