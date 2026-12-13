// The automated party that plays whole runs, for the run simulator (run-sim.ts), the choice report (choices.ts)
// and the whole-run tests (tests/runs.full.test.ts). Importing this file runs nothing.
//
// It plays only through `applyAction`, the one way a screen changes a run, and records every action it applies,
// so a run can be played again from its seed and its actions. It takes a random path up each floor's map (but
// rests when hurt), arranges before each fight, spends its adjustments each round, and
// picks rewards, shop pieces and event choices. Each of those decisions can be made carelessly instead
// (`Decision`), which is how the choice report measures whether a decision matters.

import {
  applyAction,
  beginFight,
  enemiesFor,
  placePiece,
  startFight,
  cannotPay,
  classOfPiece,
  createRun,
  currentNode,
  defOf,
  handleOf,
  healCost,
  locate,
  makeRng,
  mayTake,
  occupancy,
  onBoard,
  partyCoins,
  pathOf,
  pieceStrength,
  reachable,
  rerollCost,
  runDefs,
  shapeOf,
  shopHeals,
  SHELF_NEEDS,
  STEP,
} from '../src/rules';
import type { Action, Board, Content, Defs, Fight, FightEvent, Mode, PieceDef, Run } from '../src/rules';
import { makeBot } from './bot';

/**
 * A decision the party can make carelessly. `start`: buys random pieces it can afford in the starting shop;
 * `shop`: buys random pieces it can afford in later shops; `rewards`: takes a random offer, never the best;
 * `path`: takes a random place on the map, never steering to a rest when hurt; `arrange`: one random arrangement
 * that links, not the best of many; `adjust`: never adjusts during a fight; `events`: always the first choice it can pay for.
 */
export type Decision = 'start' | 'shop' | 'rewards' | 'path' | 'arrange' | 'adjust' | 'events';
export const DECISIONS: Decision[] = ['start', 'shop', 'rewards', 'path', 'arrange', 'adjust', 'events'];

export interface PlayOptions {
  players: number;
  mode: Mode;
  /** Each seat's class; a seat with none takes the classes in turn (as `createRun` does). */
  classes?: string[];
  /** The one decision made carelessly, or none. */
  careless?: Decision | null;
  /** Stop once the party has left this floor (for a short run), rather than at the end of the run. */
  lastFloor?: number;
  /** Called after every action, with the run before and after it and the action's place in the run (from 0). */
  onStep?: (before: Run, action: Action, after: Run, step: number) => void;
}

/** A run the automated party could not go on with: an action the rules refused, or a board it could not reach by actions. */
export class PlayError extends Error {}

/** The most actions in one run, and the most rounds in one fight, before the run counts as stuck. */
export const STEP_LIMIT = 50000;
const ROUND_LIMIT = 200;
/** After this many rounds the party stops adjusting and only plays rounds until the fight ends (fatigue ends it). */
const ADJUST_ROUNDS = 40;

/** A fight along the run, for the simulator's tables. */
export interface FightNote {
  floor: number;
  stop: number;
  kind: string;
  rounds: number;
  won: boolean;
  /** Health the party lost in the fight. */
  lost: number;
  enemy: string;
  /** Pieces on the enemy's board when the fight ended. */
  foe: number;
  /** Pieces the party owned as the fight began, and how many of them the spark reached. */
  owned: number;
  connected: number;
}

/** What the party did in the starting shop. */
export interface StartNote {
  /** Pieces each player bought. */
  bought: number[];
  rerolls: number;
  coinsLeft: number;
}

export interface PlayResult {
  seed: number;
  /** Every action applied, in order: `createRun` with the same seed and options, then these, gives `run`. */
  actions: Action[];
  /** The run as it was left: won, lost, or (with `lastFloor`, or stuck) still going. */
  run: Run;
  /** True when the run ended, won or lost. */
  ended: boolean;
  won: boolean;
  start: StartNote;
  classes: string[];
  floor: number;
  stop: number;
  /** At each boss, as its fight began: the board's size, the cells of every piece the party owns, and the cells on the board. */
  bosses: { rows: number; boardCells: number; owned: number; placed: number; won: boolean }[];
  fights: FightNote[];
  /** Fights that went past `ADJUST_ROUNDS` rounds, after which the party only played rounds. */
  longFights: number;
  /** How full the board was in the last fight, in percent. */
  fill: number;
  pieces: number;
  cells: number;
  boardCells: number;
  coins: number;
  health: number;
  maxHealth: number;
}

const hurt = (run: Run) => run.health * 2 < run.maxHealth;

/**
 * A typical enemy board to try pieces against (`want`): the last one the party met, as its fight began, or before the
 * first fight an ordinary enemy of floor 1 at a weak strength. Kept by `playRun` for the run it is playing.
 */
let typical: Fight | null = null;
/** The pieces that fight knew (a rare piece made for it is forgotten by the run afterwards). */
let typicalDefs: Defs = {};
/** What `want` has worked out, by piece and by the party's pieces, so a shop's sort does not work it out again. */
const wanted = new Map<string, number>();

/** A first ordinary enemy's board, for trying pieces before the party has met any. */
function firstFoe(content: Content, run: Run): Fight {
  const enemy = enemiesFor(content, 1, 'normal')[0];
  return startFight(run.board, enemy, content.rules, runDefs(run, content), { seed: 1, foePercent: 20 });
}

/**
 * What a piece adds to the party's board, found by trying it (the bot drafts by trying, proposed 2026-12-12): on the
 * party's arrangement as it stands, hung from each open tab, and at the head of a quick rebuild with the party's other
 * pieces hung after it (so a set-up has pieces after it to set up); each board is scored by one round against a
 * typical enemy board, as the bot scores its arrangements. Spare pieces are laid out quickly first, so a starting shelf
 * is judged against the pieces already bought. A piece that fits nowhere is worth a third of its strength, since the
 * party rearranges before each fight.
 */
function tried(content: Content, run: Run, def: PieceDef): number {
  const key = `${def.id}|${JSON.stringify(run.board.placed)}|${JSON.stringify(run.board.benches)}|${typical ? typical.enemyId + typical.seed : ''}`;
  const known = wanted.get(key);
  if (known !== undefined) return known;
  const defs = { ...typicalDefs, ...runDefs(run, content), [def.id]: def };
  const bot = makeBot(defs, content.rules);
  const probe = 'want-probe';
  const foe = typical ?? firstFoe(content, run);
  // Every countdown threat on it is due, so a piece is judged against the enemy's big blows too, not only its first round.
  const due = Object.fromEntries(foe.foe.placed.filter((p) => (defOf(foe.foe, defs, p.uid).fuse ?? 0) > 0).map((p) => [p.uid, 0]));
  const value = (board: Board) => bot.score(board, { ...foe, board, round: 1, party: { health: run.maxHealth, maxHealth: run.maxHealth }, carry: { fuses: { party: {}, foe: due } } });
  /** Hang pieces one after another from the first opening each fits, in this order. */
  const lay = (from: Board, uids: string[]): Board => {
    let b = from;
    for (const uid of uids) {
      for (const op of bot.attachments(b, uid, bot.openings(b))) {
        if (op.kind !== 'place') continue;
        const r = placePiece(b, defs, uid, op.x, op.y, op.rot);
        if (r.ok) {
          b = r.value;
          break;
        }
      }
    }
    return b;
  };
  const owned = Object.keys(run.board.pieces);
  const order = [...new Set([...pathOf(run.board, defs).map((v) => v.uid), ...owned])];
  const withProbe: Board = { ...run.board, pieces: { ...run.board.pieces, [probe]: { uid: probe, def: def.id, owner: 0 } }, benches: run.board.benches.map((b, i) => (i === 0 ? [...b, probe] : b)) };
  // The party's pieces as they stand, with any spares hung on quickly.
  const now = lay(withProbe, owned.filter((uid) => !locate(run.board, uid)));
  const before = value(now);
  let best = -Infinity;
  for (const op of bot.attachments(now, probe, bot.openings(now)).slice(0, 12)) {
    if (op.kind !== 'place') continue;
    const r = placePiece(now, defs, probe, op.x, op.y, op.rot);
    if (r.ok) best = Math.max(best, value(r.value));
  }
  // At the head of a quick rebuild, with the rest hung after it.
  const empty: Board = { ...withProbe, placed: [], benches: withProbe.benches.map((b, i) => (i === 0 ? [...b, ...owned.filter((u) => locate(run.board, u))] : b)) };
  const rebuilt = lay(empty, [probe, ...order]);
  if (locate(rebuilt, probe)) best = Math.max(best, value(rebuilt));
  const out = best === -Infinity ? Math.floor(pieceStrength(def) / 3) : Math.max(0, best - before) + 1;
  wanted.set(key, out);
  return out;
}

/**
 * How much the party wants a piece: what it adds when tried on the party's board (`tried`). When pieces stay put, a
 * piece that fits a tab still open on the board is worth far more than one that fits nowhere, and a piece with tabs
 * of its own keeps the board open.
 */
export function want(content: Content, run: Run, def: PieceDef): number {
  const strength = tried(content, run, def);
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

/** Play one run with the automated party, from `createRun` to its end (or to the end of `lastFloor`). */
export function playRun(content: Content, options: PlayOptions, seed: number): PlayResult {
  const { players, mode, classes = [], careless = null } = options;
  const rng = makeRng(seed * 31 + 7);
  // Careless choices draw from a generator of their own.
  const sloppy = makeRng(seed * 131 + 17);
  const actions: Action[] = [];
  let run = createRun(content, players, seed, mode, classes);
  typical = null;
  typicalDefs = {};
  wanted.clear();

  const attempt = (action: Action): { ok: true; events: FightEvent[] } | { ok: false; reason: string } => {
    if (actions.length >= STEP_LIMIT) throw new PlayError(`Seed ${seed}: the run did not end within ${STEP_LIMIT} actions.`);
    const r = applyAction(run, content, action);
    if (!r.ok) return r;
    options.onStep?.(run, action, r.value.run, actions.length);
    actions.push(action);
    run = r.value.run;
    return { ok: true, events: r.value.events };
  };
  /** An action the party means to take; the rules refusing it is a fault in the party or the rules. */
  const act = (action: Action): void => {
    const r = attempt(action);
    if (!r.ok) throw new PlayError(`Seed ${seed}, action ${actions.length + 1} (${JSON.stringify(action)}) was refused: ${r.reason}`);
  };

  /** Arrange the board as the bot found it: take off what moves or goes, then put down the rest. */
  const arrangeTo = (target: Board) => {
    for (const p of run.board.placed) {
      const t = locate(target, p.uid);
      if (!t || t.x !== p.x || t.y !== p.y || t.rot !== p.rot) act({ kind: 'arrange', op: { kind: 'bench', uid: p.uid } });
    }
    const defs = runDefs(run, content);
    for (const p of target.placed) {
      if (locate(run.board, p.uid)) continue;
      const at = handleOf(target, defs, p.uid)!;
      act({ kind: 'arrange', op: { kind: 'place', uid: p.uid, x: at.x, y: at.y, rot: p.rot } });
    }
    if (JSON.stringify(run.board) !== JSON.stringify(target)) throw new PlayError(`Seed ${seed}: the board the party chose cannot be reached by arranging, action ${actions.length}.`);
  };

  const start = startShop();
  const fights: FightNote[] = [];
  let fill = 0;
  let longFights = 0;
  /** What the party had linked as the fight began. */
  let linked = { owned: 0, connected: 0 };
  const bosses: PlayResult['bosses'] = [];
  const done = () => run.phase === 'won' || run.phase === 'lost' || (options.lastFloor !== undefined && run.floor > options.lastFloor);
  for (let guard = 0; guard < 400 && !done(); guard++) {
    const defs = runDefs(run, content);
    if (run.phase === 'map') {
      const open = reachable(run.map, run.path);
      const next = run.map.stops[run.path.length];
      const rest = open.find((i) => next[i].kind === 'rest');
      // A random place, but a rest when hurt. (Also steering to a shop when the party had coins for two 3-cell
      // pieces a player was tried on 2026-12-12 and won fewer runs, 26% against 30% for a lone Stoker and a lone
      // Keeper over 50 seeds, so it was left out.)
      let index: number;
      if (careless === 'path') index = open[sloppy.int(open.length)];
      else if (hurt(run) && rest !== undefined) index = rest;
      else index = open[rng.int(open.length)];
      act({ kind: 'travel', index });
    } else if (run.phase === 'arrange') {
      const bot = makeBot(defs, content.rules);
      const fresh = beginFight(run, content);
      if (!fresh.ok) throw new PlayError(`Seed ${seed}: ${fresh.reason}`);
      const board = bot.arrange(fresh.value.fight!, seed + guard, run.locked, run.mode === 'fixed', careless === 'arrange');
      arrangeTo(board);
      act({ kind: 'beginFight' });
      typical = run.fight;
      typicalDefs = runDefs(run, content);
      linked = { owned: Object.keys(board.pieces).length, connected: new Set(pathOf(board, defs).map((v) => v.uid)).size };
      if (run.encounter!.tier === 'boss' && currentNode(run)?.kind === 'boss') {
        const owned = Object.values(board.pieces).reduce((n, p) => n + defs[p.def].cells.length, 0);
        const placed = board.placed.reduce((n, p) => n + defs[board.pieces[p.uid].def].cells.length, 0);
        bosses.push({ rows: board.height, boardCells: board.width * board.height, owned, placed, won: false });
      }
    } else if (run.phase === 'fight') {
      const bot = makeBot(defs, content.rules);
      const before = run.health;
      while (run.fight!.result === 'ongoing' && run.fight!.round <= ADJUST_ROUNDS) {
        if (careless !== 'adjust') {
          const { fight, ops } = bot.reactSteps(run.fight!, run.mode === 'fixed');
          for (const op of ops) act({ kind: 'adjust', op });
          if (JSON.stringify(run.fight) !== JSON.stringify(fight)) throw new PlayError(`Seed ${seed}: the adjustments did not give the fight the party chose, action ${actions.length}.`);
        }
        act({ kind: 'round' });
      }
      if (run.fight!.result === 'ongoing') longFights += 1;
      while (run.fight!.result === 'ongoing') {
        if (run.fight!.round > ROUND_LIMIT) throw new PlayError(`Seed ${seed}: a fight went past ${ROUND_LIMIT} rounds.`);
        act({ kind: 'round' });
      }
      const f = run.fight!;
      if (currentNode(run)!.kind === 'boss' && f.result === 'won') bosses[bosses.length - 1].won = true;
      fights.push({ floor: run.floor, stop: run.path.length, kind: currentNode(run)!.kind, rounds: f.round, won: f.result === 'won', lost: before - f.party.health, enemy: f.enemyId, foe: f.foe.placed.length, ...linked });
      const cells = f.board.placed.reduce((n, p) => n + shapeOf(defs[f.board.pieces[p.uid].def], p.rot).cells.length, 0);
      fill = Math.round((cells * 100) / (f.board.width * f.board.height));
      act({ kind: 'finishFight' });
    } else if (run.phase === 'reward') {
      const player = run.offers!.findIndex((o) => o !== null);
      const list = run.offers![player]!;
      let best = 0;
      if (careless === 'rewards') best = sloppy.int(list.length);
      else {
        list.forEach((def, i) => {
          if (want(content, run, defs[def]) > want(content, run, defs[list[best]])) best = i;
        });
      }
      act({ kind: 'pickReward', player, choice: best });
    } else if (run.phase === 'event') {
      const event = content.events.find((e) => e.id === run.event!.id)!;
      if (run.event!.chosen === null) {
        const open = event.choices.map((c, i) => ({ c, i })).filter(({ c }) => cannotPay(run, c).length === 0);
        if (careless === 'events') act({ kind: 'chooseEvent', index: open[0].i });
        else {
          // A hurt party does not pick a fight or pay in blood.
          const safe = open.filter(({ c }) => !hurt(run) || !c.effects.some((x) => x.op === 'fight' || x.op === 'loseHealth'));
          const from = safe.length > 0 ? safe : open;
          act({ kind: 'chooseEvent', index: from[rng.int(from.length)].i });
        }
      } else act({ kind: 'leave' });
    } else if (run.phase === 'shop') {
      // The richest player pays for a heal, where the shop has one.
      const richest = run.purses.indexOf(Math.max(...run.purses));
      if (shopHeals(content) && hurt70(run) && healCost(run, content) <= run.purses[richest]) attempt({ kind: 'buyHeal', player: richest });
      for (;;) {
        // Who may take a piece and can pay for it with their own coins: a class's piece goes only to that class.
        const buyersOf = (def: string, price: number) => {
          const cls = classOfPiece(content, def);
          return run.board.benches.map((_, owner) => owner).filter((owner) => (!cls || run.classes[owner] === cls.id) && price <= run.purses[owner]);
        };
        const stock = run.shop!.stock.map((item, i) => ({ item, i })).filter(({ item }) => item && buyersOf(item.def, item.price).length > 0);
        if (stock.length === 0) break;
        const shelfDefs = runDefs(run, content);
        const pick = careless === 'shop' ? stock[sloppy.int(stock.length)] : stock.sort((a, b) => want(content, run, shelfDefs[b.item!.def]) - want(content, run, shelfDefs[a.item!.def]))[0];
        // The piece goes to the player with the fewest of those who may take it and can pay.
        const buyers = buyersOf(pick.item!.def, pick.item!.price);
        const count = (owner: number) => Object.values(run.board.pieces).filter((p) => p.owner === owner).length;
        buyers.sort((a, b) => count(a) - count(b));
        act({ kind: 'buy', index: pick.i, player: buyers[0] });
      }
      act({ kind: 'leave' });
    }
  }

  /**
   * The starting shop. Each player in turn spends their own coins: the
   * piece on their shelf that adds most (`want`) that the party's pieces can link to, an
   * attack and a block piece first and then a piece with two tabs if the party
   * has none, keeping enough for four pieces in all, and nothing without a tab
   * before the party has one. When nothing on the shelf
   * will do, they reroll, at most twice, if that still leaves enough for a piece.
   * Careless (`start`), each buys random pieces from their shelf while they can afford one.
   */
  function startShop(): StartNote {
    const note: StartNote = { bought: [], rerolls: 0, coinsLeft: 0 };
    const cheapest = Math.min(...Object.values(content.run.shop.prices));
    const [attack, block, twoTabs] = SHELF_NEEDS.map(([, ok]) => ok);
    for (let player = 0; player < run.players; player++) {
      let budget = content.run.startingCoinsPerPlayer;
      let bought = 0;
      let rerolls = 0;
      for (;;) {
        const defs = runDefs(run, content);
        if (careless === 'start') {
          const shelf = run.shop!.stock.map((item, i) => ({ item, i })).filter(({ item }) => item && item.player === player && item.price <= run.purses[player]);
          if (shelf.length === 0) break;
          act({ kind: 'buy', index: shelf[sloppy.int(shelf.length)].i, player });
          bought += 1;
          continue;
        }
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
          want(content, run, d) + (!mine.some(attack) && attack(d) ? 5000 : 0) + (!mine.some(block) && block(d) ? 5000 : 0) + (!party.some(twoTabs) && twoTabs(d) ? 2500 : 0);
        const shelf = run
          .shop!.stock.map((item, i) => ({ item, i }))
          .filter(({ item }) => item && item.player === player && item.price <= Math.min(budget, run.purses[player]) && budget - item.price >= reserve && links(defs[item.def]));
        if (shelf.length > 0) {
          shelf.sort((a, b) => worth(defs[b.item!.def]) - worth(defs[a.item!.def]));
          budget -= shelf[0].item!.price;
          bought += 1;
          act({ kind: 'buy', index: shelf[0].i, player });
          continue;
        }
        const cost = rerollCost(run, content, player);
        if (rerolls < 2 && cost + cheapest <= Math.min(budget, run.purses[player])) {
          if (!attempt({ kind: 'reroll', player }).ok) break;
          budget -= cost;
          rerolls += 1;
          continue;
        }
        break;
      }
      // The party may not set out while a player who could buy a piece owns none: buy the cheapest one that player can afford.
      if (bought === 0) {
        const cheap = run
          .shop!.stock.map((item, i) => ({ item, i }))
          .filter(({ item }) => item && item.player === player && item.price <= run.purses[player] && mayTake(run, content, item.def, player))
          .sort((a, b) => a.item!.price - b.item!.price)[0];
        if (cheap) {
          act({ kind: 'buy', index: cheap.i, player });
          bought += 1;
        }
      }
      note.bought.push(bought);
      note.rerolls += rerolls;
    }
    note.coinsLeft = partyCoins(run);
    act({ kind: 'leave' });
    return note;
  }

  const defs = runDefs(run, content);
  const owned = Object.values(run.board.pieces);
  return {
    seed,
    actions,
    run,
    ended: run.phase === 'won' || run.phase === 'lost',
    won: run.phase === 'won',
    start,
    classes: run.classes.map((id) => content.classes.find((c) => c.id === id)!.name),
    floor: run.floor,
    stop: run.path.length,
    bosses,
    fights,
    longFights,
    fill,
    pieces: owned.length,
    cells: owned.reduce((n, p) => n + defs[p.def].cells.length, 0),
    boardCells: run.board.width * run.board.height,
    coins: partyCoins(run),
    health: run.health,
    maxHealth: run.maxHealth,
  };
}

/** Below 70% health: the party buys the shop's heal, where there is one. */
const hurt70 = (run: Run) => run.health * 10 < run.maxHealth * 7;
