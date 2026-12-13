// A run: three floors, each a map of fights, events, shops and rests that ends
// in a boss. The party carries its health, coins, pieces and board from place
// to place; each player has coins of their own. Beating a floor's boss heals the
// party, adds a row to the board and opens the next floor's map; beating the
// last floor's boss wins the run.
//
// Words: a "floor" is one of the big parts of a run, and only that. A "stop" is
// one row of a floor's map (map.ts). A board's "rows" are its rows of cells.
//
// A run is plain data and every function here returns a new run, so a run can
// be saved, sent to another player or replayed from its seed.

import { benchPiece, growBoard, makeBoard, placePiece } from './board';
import { baseOf, canLinkAll, copyId, makeCopy } from './copies';
import { playFight, startFight } from './fight';
import { makeFoe } from './foe';
import type { Adjustment } from './fight';
import { generateRare } from './generate';
import { generateMap, reachable } from './map';
import type { MapNode, MapRules, NodeKind, RunMap } from './map';
import { makeRng } from './rng';
import type { Rng } from './rng';
import { heals, mainEffect } from './strength';
import type { Board, Defs, EnemyDef, Fatigue, Fight, FightEvent, Leaning, OpResult, PieceDef, Rules, SimpleRule, Tier } from './types';

export type { MapNode, NodeKind, RunMap };

/** Whether pieces on the board can be moved once a fight has begun with them there. */
export type Mode = 'free' | 'fixed';

/** What an event choice does. Amounts are per player, so events keep their weight in a bigger party. */
export type EventEffect =
  | { op: 'gainCoins'; amount: number }
  | { op: 'loseCoins'; amount: number }
  | { op: 'heal'; amount: number }
  /** Heal this percent of the party's full health. Not per player. */
  | { op: 'healPercent'; amount: number }
  /** Never takes the party below 1 health: an event cannot end a run. */
  | { op: 'loseHealth'; amount: number }
  | { op: 'gainMaxHealth'; amount: number }
  /** Each player gets a random ordinary piece of this many cells. */
  | { op: 'gainPiece'; size: number }
  /** Each player gets a rare piece made for them. */
  | { op: 'gainRare' }
  /** Each player loses one of their pieces of this many cells, a spare one if they have one. */
  | { op: 'losePiece'; size: number }
  /** Each player gets a second copy of one of their pieces. */
  | { op: 'copyPiece' }
  /** Each player chooses one of a few pieces of these sizes. */
  | { op: 'pick'; sizes: number[] }
  /** A fight follows, with that tier's usual reward. */
  | { op: 'fight'; tier: Tier };

export interface EventChoice {
  label: string;
  effects: EventEffect[];
  /** What the party reads after choosing. */
  outcome: string;
}

export interface EventDef {
  id: string;
  name: string;
  text: string;
  choices: EventChoice[];
}

/**
 * How an enemy of one tier is scaled. Its health and the strength of its pieces
 * are a percent of what is written: the first number at the first stop of floor
 * 1, plus `PerStop` for each stop further along a floor (the boss is the stop
 * after the last) and `PerFloor` for each floor climbed.
 */
export interface TierRules {
  healthPercent: number;
  healthPercentPerStop: number;
  healthPercentPerFloor: number;
  strengthPercent: number;
  strengthPercentPerStop: number;
  strengthPercentPerFloor: number;
  coinsPerPlayer: number;
  /** The chance that the enemy has a rare piece, made for the fight, which the players can then win. */
  rarePercent: number;
  /**
   * Threats (proposed, 2026-12-12): the enemy's smashes and its heavy piece are this percent as strong as written for
   * each player in the party, plus `threatPercentPerFloor` for each floor climbed, since the party's health is so much a
   * player. Unset: at the enemy's strength percent.
   */
  threatPercent?: number;
  threatPercentPerFloor?: number;
}

/**
 * A class: what a player chooses to be in the lobby. It has a set of pieces of
 * its own that only its players are offered, and no starting pieces: a run
 * begins in a shop. Every ordinary piece that is in no class's set is generic,
 * and is offered to everyone.
 */
export interface ClassDef {
  id: string;
  name: string;
  blurb: string;
  /** The pieces only this class is offered. */
  pool: string[];
  /** How its pieces' connectors lean in shape when a copy is rolled. Unset: as a generic piece's. */
  connectors?: Leaning;
  /**
   * Its signature piece, one of its own pool: always one of the pieces for sale on its players' shelves in the starting
   * shop (the owner's decision, 2026-12-12), still bought, and otherwise offered like the rest of its pool.
   */
  signature?: string;
}

/** One floor of a run. */
export interface FloorRules {
  /** The enemy at the top of this floor's map. */
  boss: string;
  /** Bosses that may also be met as hard fights on this floor, besides the hard enemies. */
  alsoHard?: string[];
}

export interface RunRules {
  /** The floors of a run, in order, each ending in its boss. Beating the last one wins the run. */
  floors: FloorRules[];
  /** What beating the boss of a floor before the last brings, besides a reward as after a hard fight. */
  afterBoss: {
    /** Rows added to the bottom of the party's board, and so to every enemy's. */
    rows: number;
    /** The most rows a board can gain in a run. */
    mostRows: number;
    /** Healing, as a percent of full health. */
    healPercent: number;
  };
  /** Each player's coins at the start. Most are spent in the starting shop. */
  startingCoinsPerPlayer: number;
  /**
   * The shop a run begins in. Each player has a shelf of their own of this many
   * pieces, sized as on floor 1, about this percent of them from their class's
   * pool and the rest generic, and none rare.
   */
  startShop: { stock: number; classPercent: number };
  /** The most players in one run. */
  maxPlayers: number;
  map: MapRules;
  tiers: Record<Tier, TierRules>;
  /**
   * Enemy health and strength in each mode, as a percent of the usual. A party
   * that cannot move its pieces cannot dodge a jam or a cut, so it meets weaker enemies.
   */
  modes: Record<Mode, { healthPercent: number; strengthPercent: number }>;
  rewards: {
    /** How many pieces each player chooses from after a fight. They come from the beaten enemy's own set. */
    offers: number;
    /**
     * How likely each size of piece is, from a given floor and stop on (both from 1). The last entry
     * that applies is used. The same numbers decide what sizes an enemy reaches for when it builds its board.
     */
    sizeWeights: { floor: number; stop: number; weights: Record<string, number> }[];
    /** Coins paid to the player who skips a choice of pieces, each time (proposed). 0 pays nothing. */
    skipCoins: number;
  };
  shop: {
    stock: number;
    rareStock: number;
    /** Price by number of cells. */
    prices: Record<string, number>;
    rarePrice: number;
    /** A piece sells for this percent of its price. */
    sellPercent: number;
    /** One heal a visit, of this percent of full health. A percent of 0 means shops sell no healing. */
    heal: { coinsPerPlayer: number; percent: number };
    /** Fixed mode only: the fee to take a piece off the board, and how much it rises each time. */
    free: { start: number; step: number };
    /** The price of the first reroll in a shop, and how much it rises each time in that shop. */
    reroll: { start: number; step: number };
  };
  /** The event used for a rest. */
  restEvent: string;
  /**
   * A run's first few fights: until the party has won `fights` of them, the
   * enemy's board holds only pieces that are `simple` (no jams and the like),
   * and none of the enemy's own.
   */
  earlyFights: {
    fights: number;
    simple: SimpleRule;
    /**
     * The owner's answer (2026-12-12): in those fights the enemy has one big plain hit, which block answers,
     * and no aimed threat. This heavy piece goes on every enemy's board in those fights (unset: none). It is in the
     * content's pieces but never dealt, sold, given or offered.
     */
    bigHit?: PieceDef;
  };
  /**
   * Fatigue by time (the owner's decision of 2026-12-12; the numbers are proposed): the beat of a fight it starts at, by
   * the enemy's tier (0: none in fights of that tier), how many beats apart it comes after that, the share of full health
   * each side loses the first time and how much more each time after.
   */
  fatigue: { fromBeat: Record<Tier, number>; everyBeats: number; percent: number; percentPerTick: number };
  /**
   * Fewer repeats (proposed): a player is not offered a piece they already own
   * while there is another to offer, and a reroll does not bring back what it
   * replaced while there is anything else. False draws as before.
   */
  fewerRepeats: boolean;
}

/** Everything the run rules read from content. Tests pass a small fixed set. */
export interface Content {
  rules: Rules;
  run: RunRules;
  classes: ClassDef[];
  /** Every ordinary written piece: the classes' own and the generic ones. Not the enemies' own. */
  pieces: PieceDef[];
  defs: Defs;
  enemies: EnemyDef[];
  events: EventDef[];
}

export type Phase = 'map' | 'arrange' | 'fight' | 'reward' | 'event' | 'shop' | 'won' | 'lost';

/** A piece gained or lost in an event, for the screen to report. */
export interface PieceChange {
  player: number;
  def: string;
  change: 'gained' | 'lost';
}

/** A piece for sale. `player` marks a piece on one player's own shelf; without it the whole party shares the shelf. */
export interface ShopItem {
  def: string;
  price: number;
  player?: number;
}

export interface Shop {
  stock: (ShopItem | null)[];
  healed: boolean;
  /** The shop a run begins in: a shelf for each player, and nothing to arrange on yet. */
  start: boolean;
  /** Rerolls so far in this shop, by shelf: one shelf a player in the starting shop, one shared shelf elsewhere. */
  rerolls: number[];
}

/**
 * The version of a run's shape, saved with it and sent between players: a saved or sent run of another version is
 * dropped. Bump it whenever the shape of `Run` (or of anything it holds) changes. Read it here, nowhere else.
 */
export const RUN_VERSION = 15;

export interface Run {
  version: typeof RUN_VERSION;
  seed: number;
  /** How many times the run has drawn on its seed. */
  draws: number;
  mode: Mode;
  players: number;
  /** Each player's class, by seat. */
  classes: string[];
  /** The floor the party is on, counting from 1. */
  floor: number;
  /** The map of this floor, made when the party reached it. */
  map: RunMap;
  /** The place visited at each stop of this floor so far. */
  path: number[];
  /** Rows the board has gained in this run, by beating bosses. The enemy's board gains them too. */
  rowsGained: number;
  /**
   * What beating the last floor's boss brought (the health healed and the rows
   * added), kept until the party first travels on the new floor, so the screens can say so.
   */
  climb: { healed: number; rows: number } | null;
  health: number;
  maxHealth: number;
  /**
   * Each player's coins, by seat: a player buys, rerolls and frees with their own, and what
   * a fight or an event pays is shared out evenly (decided 2026-12-11; until then one purse for the party).
   */
  purses: number[];
  /** The party's board and every piece it owns. The arrangement is kept between fights. */
  board: Board;
  /**
   * Pieces made during this run: rare pieces, and the copies the party owns or
   * is offered, each with connectors of its own. Pruned of what nobody holds or is offered.
   */
  generated: Defs;
  pieceCount: number;
  /** How many copies have been made in this run, which numbers the next. */
  made: number;
  /** Fixed mode: pieces that have been through a fight on the board and cannot be moved. */
  locked: string[];
  phase: Phase;
  /**
   * The fight the party is at: the enemy, its opening board (shown before the
   * fight starts), the seed that decides how that board changes, a rare piece
   * the enemy has for this fight, if any, and whether it is one of the run's
   * first few fights (`earlyFights`), decided when the encounter starts. A run
   * saved before that was kept has no `early`, which counts as false.
   */
  encounter: { enemyId: string; tier: Tier; foe: Board; seed: number; rare: string | null; early?: boolean } | null;
  lastEnemy: string | null;
  fight: Fight | null;
  /** Pieces to choose from, per player. Null for a player who has chosen or passed. */
  offers: (string[] | null)[] | null;
  event: { id: string; chosen: number | null; changes: PieceChange[] } | null;
  seenEvents: string[];
  /** A fight an event has set up, which starts when the party moves on. */
  pendingFight: Tier | null;
  shop: Shop | null;
  /** How many pieces have been freed in shops, which sets the next fee. */
  freed: number;
  fightsWon: number;
}

const fail = (reason: string): { ok: false; reason: string } => ({ ok: false, reason });

/** The party's coins all together, as the end of a run counts them. */
export function partyCoins(run: Run): number {
  return run.purses.reduce((a, b) => a + b, 0);
}

/** "Player 1, Player 2 and Player 3". */
function playerList(players: number[]): string {
  const names = players.map((player) => `Player ${player + 1}`);
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** A refusal for a player short of coins: "That costs 20 coins and you have 6.", or "… and Player 2 has 6." with several. */
function short(run: Run, what: string, cost: number, player: number): { ok: false; reason: string } {
  const has = run.purses[player];
  return fail(`${what} costs ${cost} coins and ${run.players === 1 ? 'you have' : `Player ${player + 1} has`} ${has}.`);
}
const draft = (run: Run): Run => JSON.parse(JSON.stringify(run)) as Run;

/** A generator for the run's next random choice. Each call moves the run on, so no two choices share one. */
function rngOf(d: Run): Rng {
  d.draws += 1;
  return makeRng((Math.imul(d.seed, 0x9e3779b1) ^ Math.imul(d.draws, 0x85ebca6b)) >>> 0);
}

/**
 * Every piece a run can name: the written pieces, the rare pieces and copies
 * made in this run, and the copies on the enemy's board, the fight's over the
 * opening board's.
 */
export function runDefs(run: Run, content: Content): Defs {
  return { ...content.defs, ...run.generated, ...run.encounter?.foe.defs, ...run.fight?.foe.defs };
}

/**
 * The stop the party is at on this floor, counting from 1: 0 before its first
 * move on the floor, and one more than the floor's stops at its boss.
 */
export const stopOf = (run: Run): number => run.path.length;

/** How many floors a run has. */
export const floorCount = (content: Content): number => content.run.floors.length;

/** The rows a board has gained on this floor (from 1): a boss's rows for each floor climbed, up to the most. */
export function rowsGainedOn(content: Content, floor: number): number {
  return Math.min(content.run.afterBoss?.mostRows ?? 0, (content.run.afterBoss?.rows ?? 0) * (floor - 1));
}

/** Is the party at a boss: the last stop of its floor's map? */
export const atBoss = (run: Run): boolean => currentNode(run)?.kind === 'boss';

/** Is the party on the last floor, whose boss ends the run? */
export const onLastFloor = (run: Run, content: Content): boolean => run.floor >= floorCount(content);

export function currentNode(run: Run): MapNode | null {
  return run.path.length === 0 ? null : run.map.stops[run.path.length - 1][run.path[run.path.length - 1]];
}

function addPiece(d: Run, owner: number, def: string): string {
  d.pieceCount += 1;
  const uid = `p${owner + 1}-${d.pieceCount}`;
  d.board.pieces[uid] = { uid, def, owner };
  d.board.benches[owner].push(uid);
  return uid;
}

function removePiece(d: Run, uid: string): void {
  delete d.board.pieces[uid];
  d.board.placed = d.board.placed.filter((p) => p.uid !== uid);
  d.board.benches = d.board.benches.map((b) => b.filter((u) => u !== uid));
  d.locked = d.locked.filter((u) => u !== uid);
}

function makeRare(d: Run, content: Content): string {
  // The seed and the draw decide the piece, so the same id always means the same piece.
  const rng = rngOf(d);
  const def = generateRare(rng, `rare-${d.seed}-${d.draws}`, content.rules);
  d.generated[def.id] = def;
  return def.id;
}

/**
 * The leaning of a piece's connectors from its pool: its class's, or the
 * generic one for a generic piece, a rare one and an enemy's own.
 */
export function poolLeaning(content: Content, id: string): Leaning {
  return classOfPiece(content, id)?.connectors ?? content.rules.connectors.generic;
}

/**
 * A new copy of a piece (written, rare, or itself a copy), with connectors of
 * its own, kept by the run. Every piece put in front of a player is one.
 */
function copyOf(d: Run, content: Content, rng: Rng, id: string): string {
  const def = runDefs(d, content)[id] ?? content.defs[baseOf(id)];
  d.made += 1;
  const copy = makeCopy(rng, def, copyId(id, d.made), poolLeaning(content, id), content.rules);
  d.generated[copy.id] = copy;
  return copy.id;
}

/** Forget rare pieces and copies that nobody holds or is offered. */
function prune(d: Run): void {
  const kept = new Set<string>(Object.values(d.board.pieces).map((p) => p.def));
  if (d.encounter?.rare) kept.add(d.encounter.rare);
  for (const list of d.offers ?? []) for (const def of list ?? []) kept.add(def);
  for (const item of d.shop?.stock ?? []) if (item) kept.add(item.def);
  for (const id of Object.keys(d.generated)) if (!kept.has(id)) delete d.generated[id];
}

/**
 * How likely each size of piece is where the party is now: by floor, then by
 * stop (before the first move of a floor, as at its first stop).
 */
export function sizeWeights(content: Content, run: Pick<Run, 'floor' | 'path'>): Record<string, number> {
  const stop = Math.max(1, run.path.length);
  let weights = content.run.rewards.sizeWeights[0].weights;
  for (const entry of content.run.rewards.sizeWeights) {
    if (run.floor > entry.floor || (run.floor === entry.floor && stop >= entry.stop)) weights = entry.weights;
  }
  return weights;
}

/** A random ordinary piece from `from` of one of these sizes, not one of `not`. Null when there is none. */
function randomPiece(rng: Rng, from: PieceDef[], weights: Record<string, number>, not: string[]): string | null {
  const content = { pieces: from };
  const sizes = Object.keys(weights).filter(
    (size) => weights[size] > 0 && content.pieces.some((p) => !p.rare && p.cells.length === Number(size) && !not.includes(p.id)),
  );
  const total = sizes.reduce((n, size) => n + weights[size], 0);
  if (total <= 0) return null;
  let roll = rng.int(total);
  const size = Number(sizes.find((s) => (roll -= weights[s]) < 0));
  const pool = content.pieces.filter((p) => !p.rare && p.cells.length === size && !not.includes(p.id));
  return pool[rng.int(pool.length)].id;
}

/** The class that a piece belongs to, or undefined for a generic piece. */
export function classOfPiece(content: Content, def: string): ClassDef | undefined {
  const base = baseOf(def);
  return content.classes.find((c) => c.pool.includes(base));
}

/** The pieces everyone is offered: those in no class's set. */
export function genericPieces(content: Content): PieceDef[] {
  return content.pieces.filter((p) => !classOfPiece(content, p.id));
}

/** A player's class. */
export function classOf(run: Run, content: Content, player: number): ClassDef | undefined {
  return content.classes.find((c) => c.id === run.classes[player]);
}

/** May this player be given this piece? Another class's piece is the only kind they may not. */
export function mayTake(run: Run, content: Content, def: string, player: number): boolean {
  const cls = classOfPiece(content, def);
  return !cls || cls.id === run.classes[player];
}

/** The pieces of a player's own class. */
function ownPieces(run: Run, content: Content, player: number): PieceDef[] {
  const own = classOf(run, content, player)?.pool ?? [];
  return content.pieces.filter((p) => own.includes(p.id));
}

/** Everything one player can be offered outside a fight: the generic pieces and their own class's. */
function piecesFor(run: Run, content: Content, player: number): PieceDef[] {
  return [...genericPieces(content), ...ownPieces(run, content, player)];
}

const ANY_SIZE = { '1': 1, '2': 1, '3': 1, '4': 1 };

/** The pieces a player owns, on the board or spare, by base piece. */
function ownedBy(d: Run, player: number): string[] {
  return [...new Set(Object.values(d.board.pieces).filter((p) => p.owner === player).map((p) => baseOf(p.def)))];
}

/**
 * The pieces of `from` that every player who may take them already owns: a
 * shop's shared stock avoids these. With one player, the pieces that player owns.
 */
function ownedByParty(d: Run, content: Content, from: PieceDef[]): string[] {
  const owned = Array.from({ length: d.players }, (_, player) => ownedBy(d, player));
  return from
    .filter((p) => {
      const takers = owned.filter((_, player) => mayTake(d, content, p.id, player));
      return takers.length > 0 && takers.every((mine) => mine.includes(p.id));
    })
    .map((p) => p.id);
}

/**
 * A piece drawn as `randomPiece` draws, avoiding repeats where it can (`fewerRepeats`):
 * each list in `avoid` is tried in turn, the first the strictest, each with the
 * sizes in `weights` and then, unless `anySize` is false, with any size. Null
 * when every list leaves nothing, so the caller then draws as it always did.
 * With the rule off, or nothing to avoid, it draws nothing and uses no randomness.
 */
function avoiding(
  rng: Rng,
  content: Content,
  from: PieceDef[],
  weights: Record<string, number>,
  not: string[],
  avoid: string[][],
  anySize = true,
): string | null {
  if (!content.run.fewerRepeats) return null;
  for (const list of avoid) {
    if (list.length === 0) continue;
    const skip = [...not, ...list];
    const pick = randomPiece(rng, from, weights, skip) ?? (anySize ? randomPiece(rng, from, ANY_SIZE, skip) : null);
    if (pick) return pick;
  }
  return null;
}

/** Offers for an event: each player chooses from the generic pieces and their own class's. */
function makeOffers(d: Run, content: Content, weights: Record<string, number>): (string[] | null)[] {
  const offers: (string[] | null)[] = [];
  for (let player = 0; player < d.players; player++) {
    const rng = rngOf(d);
    const from = piecesFor(d, content, player);
    const owned = ownedBy(d, player);
    const list: string[] = [];
    for (let i = 0; i < content.run.rewards.offers; i++) {
      // The event names the sizes, so a piece the player owns comes before one of another size.
      const pick = avoiding(rng, content, from, weights, list, [owned], false) ?? randomPiece(rng, from, weights, list);
      if (pick) list.push(pick);
    }
    offers.push(list.length > 0 ? list.map((id) => copyOf(d, content, rng, id)) : null);
  }
  return offers;
}

/**
 * What every shelf in the starting shop has at least one of, so that a board
 * can always be started: an attack, a block piece and a piece with two or
 * more tabs. A piece counts by its main effect, which is also its colour.
 */
export const SHELF_NEEDS: [string, (p: PieceDef) => boolean][] = [
  ['an attack', (p) => mainEffect(p) === 'damage' || mainEffect(p) === 'bash'],
  ['a block piece', (p) => mainEffect(p) === 'block'],
  ['a piece with two tabs', (p) => p.ports.filter((port) => port.kind === 'tab').length >= 2],
];

/**
 * `count` pieces for one player's shelf in the starting shop: sized as on
 * floor 1, about `classPercent` of them from the player's class and the rest
 * generic, never another class's and never rare. What `SHELF_NEEDS` asks for
 * comes first, as far as there is room, and then the shelf is shuffled. With
 * `fewerRepeats`, each place avoids what the player owns and then `replaced`
 * (what a reroll is replacing) while something else will do.
 */
function drawShelf(d: Run, content: Content, player: number, count: number, replaced: string[] = []): string[] {
  const rng = rngOf(d);
  const weights = sizeWeights(content, { floor: 1, path: [] });
  const own = ownPieces(d, content, player);
  const generic = genericPieces(content);
  const list: string[] = [];
  // Avoid what the player owns and what a reroll is replacing, then only what they own (`fewerRepeats`).
  const owned = ownedBy(d, player);
  // The class's signature piece is always for sale, unless the player already has it (the owner's decision, 2026-12-12).
  // A reroll that replaces it puts it back.
  const signature = classOf(d, content, player)?.signature;
  if (signature && count > 0 && content.defs[signature] && !owned.includes(signature)) list.push(signature);
  const avoid = [[...owned, ...replaced], owned];
  const unrepeated = (from: PieceDef[]): string | null => avoiding(rng, content, from, weights, list, avoid);
  // A piece not yet on the shelf, of a size for floor 1 if there is one.
  const fresh = (from: PieceDef[]): string | null => randomPiece(rng, from, weights, list) ?? randomPiece(rng, from, ANY_SIZE, list);
  while (list.length < count) {
    const classFirst = rng.int(100) < content.run.startShop.classPercent;
    const sources = classFirst ? [own, generic] : [generic, own];
    const missing = SHELF_NEEDS.find(([, ok]) => !list.some((id) => ok(content.defs[id])));
    const fits = missing ? missing[1] : () => true;
    let next: string | null = null;
    // A piece the player does not own, from either source, before one they do (`fewerRepeats`).
    for (const from of sources) next ??= unrepeated(from.filter(fits));
    for (const from of sources) next ??= fresh(from.filter(fits));
    // Only when the pools are too small: a second copy of what meets the need, then anything at all.
    for (const from of sources) next ??= randomPiece(rng, from.filter(fits), ANY_SIZE, []);
    for (const from of sources) next ??= unrepeated(from) ?? fresh(from) ?? randomPiece(rng, from, ANY_SIZE, []);
    if (!next) break;
    list.push(next);
  }
  for (let i = list.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * Can a board be started from this shelf? Some attack, some block piece and
 * some piece with two tabs on it (one piece may be more than one of those) can
 * be put on the smallest board together so that the spark reaches all of them.
 * A short shelf is asked only for what it has.
 */
export function shelfStarts(shelf: PieceDef[], rules: Rules): boolean {
  const choices = SHELF_NEEDS.map(([, ok]) => shelf.filter(ok)).filter((list) => list.length > 0);
  const tried = new Set<string>();
  const pick = (at: number, chosen: PieceDef[]): boolean => {
    if (at === choices.length) {
      const set = [...new Set(chosen)];
      const key = set.map((p) => p.id).sort().join('|');
      if (tried.has(key)) return false;
      tried.add(key);
      return canLinkAll(set, rules);
    }
    return choices[at].some((p) => pick(at + 1, [...chosen, p]));
  };
  return pick(0, []);
}

/**
 * Copies of these pieces for one player's shelf in the starting shop. If the
 * shelf cannot be started (`shelfStarts`) its connectors are rolled again, the
 * same pieces, up to `connectors.shelfTries` times.
 */
function shelfCopies(d: Run, content: Content, rng: Rng, ids: string[]): string[] {
  let copies: PieceDef[] = [];
  for (let attempt = 0; attempt < content.rules.connectors.shelfTries; attempt++) {
    copies = ids.map((id, i) => makeCopy(rng, content.defs[id], copyId(id, d.made + i + 1), poolLeaning(content, id), content.rules));
    if (shelfStarts(copies, content.rules)) break;
  }
  d.made += copies.length;
  for (const copy of copies) d.generated[copy.id] = copy;
  return copies.map((copy) => copy.id);
}

/**
 * What each player may choose from after beating an enemy (the owner's rule):
 * one piece from the enemy's pool, which is always one of the pieces only
 * that enemy has; one from the pool of the player's class; and one generic
 * piece, in that order. If the run asks for more offers than three, the rest
 * are generic. A rare piece made for the fight is offered as well, last, to
 * every player. A boss's own piece that heals is never offered (no piece a
 * player can be given may heal); if it has no other, a generic piece takes its place.
 * With `fewerRepeats`, each place prefers a piece the player does not own.
 */
function fightOffers(d: Run, content: Content, enemy: EnemyDef, rare: string | null, weights: Record<string, number>): (string[] | null)[] {
  const generic = genericPieces(content);
  const offers: (string[] | null)[] = [];
  for (let player = 0; player < d.players; player++) {
    const rng = rngOf(d);
    const list: string[] = [];
    const owned = ownedBy(d, player);
    // The sizes that suit the floor come first; if there is none of those, any size will do. With
    // `fewerRepeats`, a piece the player does not own comes before either.
    const one = (from: PieceDef[]) =>
      avoiding(rng, content, from, weights, list, [owned]) ?? randomPiece(rng, from, weights, list) ?? randomPiece(rng, from, ANY_SIZE, list);
    // An enemy has few pieces of its own, so each is as likely as the next whatever its size.
    // With `fewerRepeats`, one the player does not own is chosen if there is one; it is still offered if not.
    const allTheirs = enemy.unique.filter((p) => !heals(p));
    const unowned = allTheirs.filter((p) => !owned.includes(p.id));
    const theirs = content.run.fewerRepeats && unowned.length > 0 ? unowned : allTheirs;
    if (theirs.length > 0) list.push(theirs[rng.int(theirs.length)].id);
    const own = one(ownPieces(d, content, player));
    if (own) list.push(own);
    do {
      const pick = one(generic);
      if (!pick) break;
      list.push(pick);
    } while (list.length < content.run.rewards.offers);
    // Each is a new copy, the enemy's own piece too. The rare piece is one of a kind already.
    const copies = list.map((id) => copyOf(d, content, rng, id));
    if (rare) copies.push(rare);
    offers.push(copies.length > 0 ? copies : null);
  }
  return offers;
}

/**
 * Start a run, in the starting shop: the party owns nothing yet and buys its
 * first pieces there. `classes` is each player's class by seat; a seat with
 * none, or with one that does not exist, is given the classes in turn.
 */
export function createRun(content: Content, players: number, seed: number, mode: Mode, classes: string[] = []): Run {
  const chosen: string[] = [];
  for (let owner = 0; owner < players; owner++) {
    const cls = content.classes.find((c) => c.id === classes[owner]) ?? content.classes[owner % content.classes.length];
    chosen.push(cls.id);
  }
  const maxHealth = content.rules.partyHealthPerPlayer * players;
  const run: Run = {
    version: RUN_VERSION,
    seed,
    draws: 0,
    mode,
    players,
    classes: chosen,
    floor: 1,
    map: { stops: [] },
    path: [],
    rowsGained: 0,
    climb: null,
    health: maxHealth,
    maxHealth,
    purses: Array.from({ length: players }, () => content.run.startingCoinsPerPlayer),
    board: makeBoard(content.rules, Array.from({ length: players }, () => [])),
    generated: {},
    pieceCount: 0,
    made: 0,
    locked: [],
    phase: 'shop',
    encounter: null,
    lastEnemy: null,
    fight: null,
    offers: null,
    event: null,
    seenEvents: [],
    pendingFight: null,
    shop: null,
    freed: 0,
    fightsWon: 0,
  };
  run.map = generateMap(content.run.map, rngOf(run), 1);
  const stock: ShopItem[] = [];
  for (let player = 0; player < players; player++) {
    const ids = drawShelf(run, content, player, content.run.startShop.stock);
    for (const def of shelfCopies(run, content, rngOf(run), ids)) stock.push({ def, price: priceOf(run.generated[def], content), player });
  }
  run.shop = { stock, healed: false, start: true, rerolls: Array.from({ length: players }, () => 0) };
  return run;
}

// ---- fights ---------------------------------------------------------------

const TIER_OF: Partial<Record<NodeKind, Tier>> = { fight: 'normal', elite: 'elite', boss: 'boss' };

/**
 * Who the party can meet in a fight of this tier on its floor: the floor's own
 * boss at the top; for a hard fight the hard enemies, and any boss the floor
 * lets in as one; otherwise the enemies of that tier. An enemy that names its
 * floors is met only on those.
 */
export function enemiesFor(content: Content, floor: number, tier: Tier): EnemyDef[] {
  const here = content.run.floors[Math.min(floor, content.run.floors.length) - 1];
  if (tier === 'boss') return content.enemies.filter((e) => e.id === here?.boss && e.tier === 'boss');
  const pool = content.enemies.filter((e) => (e.tier ?? 'normal') === tier && (!e.floors || e.floors.includes(floor)));
  if (tier === 'elite') pool.push(...content.enemies.filter((e) => here?.alsoHard?.includes(e.id) && !pool.includes(e)));
  return pool;
}

function startEncounter(d: Run, content: Content, tier: Tier): void {
  const pool = enemiesFor(content, d.floor, tier);
  const fresh = pool.filter((e) => e.id !== d.lastEnemy);
  const from = fresh.length > 0 ? fresh : pool;
  if (from.length === 0) throw new Error(`No ${tier} enemy in content.`);
  const rng = rngOf(d);
  const enemy = from[rng.int(from.length)];
  const seed = rng.int(0x7fffffff);
  const rare = rng.int(100) < content.run.tiers[tier].rarePercent ? makeRare(d, content) : null;
  // In the run's first few fights the enemy uses only simple pieces (the owner's rule), for the whole fight.
  const early = isEarly(d, content);
  const simple = early ? content.run.earlyFights.simple : undefined;
  // The opening board is built against the party's board as it stands when the party meets the enemy (proposed): it is shown before the fight.
  const foe = makeFoe(enemy, runDefs(d, content), content.rules, d.players, seed, extraFor(content, rare, early), sizeWeights(content, d), d.rowsGained, simple, {
    threats: early ? 0 : content.rules.foe.threats?.[tier] ?? 0,
    aimAt: content.rules.foe.aim ? d.board : undefined,
  });
  d.encounter = { enemyId: enemy.id, tier, foe, seed, rare, early };
  d.fight = null;
  d.phase = 'arrange';
}

/** What an enemy has beside its own set for a fight: a rare piece made for it, and early in a run the big plain hit. */
function extraFor(content: Content, rare: string | null, early: boolean | undefined): string[] {
  const big = early ? content.run.earlyFights.bigHit?.id : undefined;
  return [...(rare ? [rare] : []), ...(big ? [big] : [])];
}

/** The percent an enemy's smashes and heavy piece are at in the fight the party is at (`TierRules.threatPercent`). */
export function threatStrength(run: Run, content: Content): number {
  if (!run.encounter) return 100;
  const t = content.run.tiers[run.encounter.tier];
  if (t.threatPercent === undefined) return encounterStrength(run, content);
  const here = t.threatPercent + (t.threatPercentPerFloor ?? 0) * Math.max(0, run.floor - 1);
  return Math.max(1, Math.floor((here * content.run.modes[run.mode].strengthPercent * run.players) / 100));
}

/** Is the party still in the run's first few fights, when an enemy uses only simple pieces? */
export function isEarly(run: Pick<Run, 'fightsWon'>, content: Content): boolean {
  return run.fightsWon < content.run.earlyFights.fights;
}

/** A tier's percent where the party is: by the stops it has come along this floor and the floors it has climbed. */
function tierPercent(run: Run, base: number, perStop: number, perFloor: number): number {
  return base + perStop * Math.max(0, stopOf(run) - 1) + perFloor * Math.max(0, run.floor - 1);
}

/** The enemy the party is facing, with its health scaled for its tier, how far through the run the party is, and the mode. Null when there is no fight on. */
export function encounterEnemy(run: Run, content: Content): EnemyDef | null {
  if (!run.encounter) return null;
  const base = content.enemies.find((e) => e.id === run.encounter!.enemyId);
  if (!base) return null;
  const t = content.run.tiers[run.encounter.tier];
  const percent = Math.floor((tierPercent(run, t.healthPercent, t.healthPercentPerStop, t.healthPercentPerFloor) * content.run.modes[run.mode].healthPercent) / 100);
  return { ...base, healthPerPlayer: Math.max(1, Math.floor((base.healthPerPlayer * percent) / 100)) };
}

/** How strong that enemy's pieces are, as a percent of what is written. */
export function encounterStrength(run: Run, content: Content): number {
  if (!run.encounter) return 100;
  const t = content.run.tiers[run.encounter.tier];
  const here = Math.floor((tierPercent(run, t.strengthPercent, t.strengthPercentPerStop, t.strengthPercentPerFloor) * content.run.modes[run.mode].strengthPercent) / 100);
  return Math.max(1, Math.floor((here * (100 + content.rules.foe.strengthPerExtraPlayerPercent * (run.players - 1))) / 100));
}

/** Can the board be arranged now? On the map, before a fight, and in the starting shop. */
export function canArrange(run: Run): boolean {
  return run.phase === 'arrange' || run.phase === 'map' || (run.phase === 'shop' && run.shop?.start === true);
}

/** On the map, before a fight and in the starting shop: put down, move or take off a piece, as often as the party likes. */
export function arrange(run: Run, content: Content, op: Adjustment): OpResult<Run> {
  if (!canArrange(run)) return fail('The party is not arranging the board now.');
  if (!run.board.pieces[op.uid]) return fail('There is no such piece.');
  if (run.locked.includes(op.uid)) {
    return fail('That piece has been through a fight on the board, so in this mode it stays where it is. A shop can free it.');
  }
  const defs = runDefs(run, content);
  const result = op.kind === 'place' ? placePiece(run.board, defs, op.uid, op.x, op.y, op.rot) : benchPiece(run.board, defs, op.uid);
  return result.ok ? { ok: true, value: { ...run, board: result.value } } : result;
}

/** Fatigue in a fight against an enemy of this tier, as the run's rules set it; undefined where that tier has none. Kept in the fight. */
export function fatigueFor(content: Content, tier: Tier): Fatigue | undefined {
  const f = content.run.fatigue;
  const from = f?.fromBeat?.[tier] ?? 0;
  return from > 0 ? { from, every: f.everyBeats, percent: f.percent, percentPerTick: f.percentPerTick } : undefined;
}

/** The fight the party is arranging for, as it would begin, not yet played: the enemy's opening board, both sides' health. Null when there is none. */
export function openingFight(run: Run, content: Content): Fight | null {
  const enemy = encounterEnemy(run, content);
  if (run.phase !== 'arrange' || !enemy) return null;
  return startFight(run.board, enemy, content.rules, runDefs(run, content), {
    party: { health: run.health, maxHealth: run.maxHealth },
    seed: run.encounter!.seed,
    foe: run.encounter!.foe,
    foePercent: encounterStrength(run, content),
    extraPool: extraFor(content, run.encounter!.rare, run.encounter!.early),
    sizes: sizeWeights(content, run),
    simple: run.encounter!.early ? content.run.earlyFights.simple : undefined,
    fatigue: fatigueFor(content, run.encounter!.tier),
    threatPercent: threatStrength(run, content),
    // By the tier it is met at: a boss let in as a hard fight keeps a hard enemy's number.
    threats: content.rules.foe.threats?.[run.encounter!.tier] ?? 0,
  });
}

/**
 * Start the fight and play it to its end (2026-12-12, "Separate spark timers"): nothing on either board changes once it
 * begins, so the rules play it all at once (`playFight`). The run holds the fight as it ended; the screens show it from
 * its start with the events (`fightAtStart`). Then `finishFight` moves on.
 */
export function startTheFight(run: Run, content: Content): OpResult<{ run: Run; events: FightEvent[] }> {
  const opening = openingFight(run, content);
  if (!opening) return fail('There is no fight to start.');
  const { fight, events } = playFight(opening, runDefs(run, content), content.rules);
  return { ok: true, value: { run: { ...run, fight, phase: 'fight' }, events } };
}

/** `startTheFight`, for the run alone. */
export function beginFight(run: Run, content: Content): OpResult<Run> {
  const r = startTheFight(run, content);
  return r.ok ? { ok: true, value: r.value.run } : r;
}

/** Where the party goes when it is done with a place. */
function advance(d: Run, content: Content): void {
  d.event = null;
  d.shop = null;
  d.fight = null;
  if (d.offers && d.offers.some((o) => o !== null)) {
    d.phase = 'reward';
    return;
  }
  d.offers = null;
  d.encounter = null;
  prune(d);
  if (d.pendingFight) {
    const tier = d.pendingFight;
    d.pendingFight = null;
    startEncounter(d, content, tier);
    return;
  }
  d.phase = 'map';
}

/**
 * What beating the boss being fought would bring: the health it would heal and
 * the rows it would add, and the floor the party would climb to. Null when the
 * fight is not a boss's, or is the last floor's, whose boss ends the run.
 */
export function bossPrize(run: Run, content: Content): { healed: number; rows: number; floor: number } | null {
  if (run.encounter?.tier !== 'boss' || onLastFloor(run, content)) return null;
  const after = content.run.afterBoss;
  const health = run.fight?.party.health ?? run.health;
  return {
    healed: Math.min(run.maxHealth - health, Math.floor((run.maxHealth * after.healPercent) / 100)),
    rows: Math.max(0, Math.min(after.rows, after.mostRows - run.rowsGained)),
    floor: run.floor + 1,
  };
}

/** Climb to the next floor after beating a boss: heal, add rows to the board, and make the new floor's map. */
function climb(d: Run, content: Content): void {
  const prize = bossPrize(d, content)!;
  d.health += prize.healed;
  d.rowsGained += prize.rows;
  d.board = growBoard(d.board, prize.rows);
  d.floor = prize.floor;
  d.map = generateMap(content.run.map, rngOf(d), d.floor);
  d.path = [];
  d.climb = { healed: prize.healed, rows: prize.rows };
}

/**
 * After a fight ends: go on to the rewards, or end the run. Beating a
 * boss of a floor before the last also heals the party, adds a row to the
 * board and opens the next floor's map (`climb`), and then the party chooses
 * pieces as after a hard fight. Beating the last floor's boss wins the run.
 */
export function finishFight(run: Run, content: Content): OpResult<Run> {
  if (run.phase !== 'fight' || !run.fight || !run.encounter || run.fight.result === 'ongoing') return fail('The fight is not over.');
  const d = draft(run);
  const fight = d.fight!;
  const tier = d.encounter!.tier;
  d.board = fight.board;
  d.health = fight.party.health;
  if (d.mode === 'fixed') d.locked = d.board.placed.map((p) => p.uid);
  if (fight.result === 'lost') {
    d.phase = 'lost';
    return { ok: true, value: d };
  }
  d.fightsWon += 1;
  d.lastEnemy = d.encounter!.enemyId;
  // What the fight pays is shared out evenly: the same amount to each player.
  d.purses = d.purses.map((coins) => coins + content.run.tiers[tier].coinsPerPlayer);
  if (tier === 'boss' && onLastFloor(d, content)) {
    d.phase = 'won';
    return { ok: true, value: d };
  }
  // Pieces sized for where the fight was, before any climb.
  const weights = sizeWeights(content, d);
  const enemy = content.enemies.find((e) => e.id === d.encounter!.enemyId)!;
  if (tier === 'boss') climb(d, content);
  d.offers = fightOffers(d, content, enemy, d.encounter!.rare, weights);
  advance(d, content);
  return { ok: true, value: d };
}

/**
 * A player takes one of their offered pieces, or skips with `choice` null. A skip pays
 * `rewards.skipCoins` to the player who skipped, after a fight and after an event's offer alike.
 */
export function pickReward(run: Run, content: Content, player: number, choice: number | null): OpResult<Run> {
  const list = run.phase === 'reward' ? run.offers?.[player] : null;
  if (!list) return fail('That player has nothing to choose.');
  if (choice !== null && !list[choice]) return fail('There is no such piece on offer.');
  const d = draft(run);
  if (choice !== null) addPiece(d, player, list[choice]);
  else d.purses[player] += content.run.rewards.skipCoins;
  d.offers![player] = null;
  if (d.offers!.every((o) => o === null)) advance(d, content);
  return { ok: true, value: d };
}

// ---- the map --------------------------------------------------------------

/** A shop stocks generic pieces and pieces of the classes in the party. A class's piece is sold only to that class. */
function partyPieces(d: Run, content: Content): PieceDef[] {
  return content.pieces.filter((p) => {
    const cls = classOfPiece(content, p.id);
    return !cls || d.classes.includes(cls.id);
  });
}

function enterShop(d: Run, content: Content): void {
  const rng = rngOf(d);
  const shop = content.run.shop;
  const weights = sizeWeights(content, d);
  const inParty = partyPieces(d, content);
  const owned = ownedByParty(d, content, inParty);
  const stock: ShopItem[] = [];
  const picked: string[] = [];
  for (let i = 0; i < shop.stock; i++) {
    const pick = avoiding(rng, content, inParty, weights, picked, [owned]) ?? randomPiece(rng, inParty, weights, picked);
    if (pick) picked.push(pick);
  }
  for (const pick of picked) stock.push({ def: copyOf(d, content, rng, pick), price: priceOf(content.defs[pick], content) });
  for (let i = 0; i < shop.rareStock; i++) stock.push({ def: makeRare(d, content), price: shop.rarePrice });
  d.shop = { stock, healed: false, start: false, rerolls: [0] };
  d.phase = 'shop';
}

function enterEvent(d: Run, content: Content, rest: boolean): void {
  let id = content.run.restEvent;
  if (!rest) {
    const all = content.events.filter((e) => e.id !== content.run.restEvent);
    const unseen = all.filter((e) => !d.seenEvents.includes(e.id));
    const pool = unseen.length > 0 ? unseen : all;
    if (pool.length === 0) throw new Error('No events in content.');
    id = pool[rngOf(d).int(pool.length)].id;
    d.seenEvents.push(id);
  }
  d.event = { id, chosen: null, changes: [] };
  d.phase = 'event';
}

/** Go to a place at the next stop of this floor. `index` is its position there. */
export function travel(run: Run, content: Content, index: number): OpResult<Run> {
  if (run.phase !== 'map') return fail('The party is busy where it is.');
  if (!reachable(run.map, run.path).includes(index)) return fail('No path leads there from here.');
  const d = draft(run);
  d.path.push(index);
  d.climb = null;
  const kind = currentNode(d)!.kind;
  const tier = TIER_OF[kind];
  if (tier) startEncounter(d, content, tier);
  else if (kind === 'shop') enterShop(d, content);
  else enterEvent(d, content, kind === 'rest');
  return { ok: true, value: d };
}

// ---- events ---------------------------------------------------------------

/** The coins a choice costs each player. */
export function choiceCost(choice: EventChoice): number {
  return choice.effects.reduce((n, e) => n + (e.op === 'loseCoins' ? e.amount : 0), 0);
}

/** The players who cannot pay their share of what a choice costs. The choice can be made only when there are none. */
export function cannotPay(run: Run, choice: EventChoice): number[] {
  const cost = choiceCost(choice);
  return run.purses.map((coins, player) => (coins < cost ? player : -1)).filter((player) => player >= 0);
}

export function chooseEvent(run: Run, content: Content, index: number): OpResult<Run> {
  const event = run.phase === 'event' && run.event ? content.events.find((e) => e.id === run.event!.id) : undefined;
  if (!event || run.event!.chosen !== null) return fail('There is nothing to choose.');
  const choice = event.choices[index];
  if (!choice) return fail('There is no such choice.');
  const broke = cannotPay(run, choice);
  if (broke.length > 0) {
    const cost = choiceCost(choice);
    if (run.players === 1) return fail(`You do not have ${cost} coins.`);
    return fail(`${playerList(broke)} ${broke.length === 1 ? 'does' : 'do'} not have ${cost} coins.`);
  }
  const d = draft(run);
  const n = d.players;
  const changes: PieceChange[] = [];
  for (const effect of choice.effects) {
    switch (effect.op) {
      case 'gainCoins':
        d.purses = d.purses.map((coins) => coins + effect.amount);
        break;
      case 'loseCoins':
        d.purses = d.purses.map((coins) => Math.max(0, coins - effect.amount));
        break;
      case 'heal':
        d.health = Math.min(d.maxHealth, d.health + effect.amount * n);
        break;
      case 'healPercent':
        d.health = Math.min(d.maxHealth, d.health + Math.floor((d.maxHealth * effect.amount) / 100));
        break;
      case 'loseHealth':
        d.health = Math.max(1, d.health - effect.amount * n);
        break;
      case 'gainMaxHealth':
        d.maxHealth += effect.amount * n;
        d.health += effect.amount * n;
        break;
      case 'gainPiece':
        for (let player = 0; player < n; player++) {
          const rng = rngOf(d);
          const from = piecesFor(d, content, player);
          const size = { [String(effect.size)]: 1 };
          const pick = avoiding(rng, content, from, size, [], [ownedBy(d, player)], false) ?? randomPiece(rng, from, size, []);
          if (!pick) continue;
          const copy = copyOf(d, content, rng, pick);
          addPiece(d, player, copy);
          changes.push({ player, def: copy, change: 'gained' });
        }
        break;
      case 'gainRare':
        for (let player = 0; player < n; player++) {
          const def = makeRare(d, content);
          addPiece(d, player, def);
          changes.push({ player, def, change: 'gained' });
        }
        break;
      case 'losePiece':
        for (let player = 0; player < n; player++) {
          const defs = runDefs(d, content);
          const mine = Object.values(d.board.pieces).filter(
            (p) => p.owner === player && defs[p.def].cells.length === effect.size && !d.locked.includes(p.uid),
          );
          const spare = mine.filter((p) => d.board.benches[player].includes(p.uid));
          const pool = (spare.length > 0 ? spare : mine).sort((a, b) => (a.uid < b.uid ? -1 : 1));
          if (pool.length === 0) continue;
          const gone = pool[rngOf(d).int(pool.length)];
          changes.push({ player, def: gone.def, change: 'lost' });
          removePiece(d, gone.uid);
        }
        break;
      case 'copyPiece':
        for (let player = 0; player < n; player++) {
          const mine = Object.values(d.board.pieces)
            .filter((p) => p.owner === player)
            .sort((a, b) => (a.uid < b.uid ? -1 : 1));
          if (mine.length === 0) continue;
          // A new copy of the same piece: it rolls connectors of its own.
          const rng = rngOf(d);
          const def = copyOf(d, content, rng, mine[rng.int(mine.length)].def);
          addPiece(d, player, def);
          changes.push({ player, def, change: 'gained' });
        }
        break;
      case 'pick':
        d.offers = makeOffers(d, content, Object.fromEntries(effect.sizes.map((s) => [String(s), 1])));
        break;
      case 'fight':
        d.pendingFight = effect.tier;
        break;
    }
  }
  d.event = { id: event.id, chosen: index, changes };
  return { ok: true, value: d };
}

// ---- the shop -------------------------------------------------------------

/** What a piece costs in a shop. */
function priceOf(def: PieceDef, content: Content): number {
  return def.rare ? content.run.shop.rarePrice : content.run.shop.prices[String(def.cells.length)] ?? 0;
}

export function sellPrice(def: PieceDef, content: Content): number {
  return Math.floor((priceOf(def, content) * content.run.shop.sellPercent) / 100);
}

export function healCost(run: Run, content: Content): number {
  return content.run.shop.heal.coinsPerPlayer * run.players;
}

/** Fixed mode: what the shop charges to take one piece off the board. */
export function freeCost(run: Run, content: Content): number {
  return content.run.shop.free.start + content.run.shop.free.step * run.freed;
}

/** Buy the piece at `index` in the stock, for `player`. */
export function buy(run: Run, content: Content, index: number, player: number): OpResult<Run> {
  const item = run.phase === 'shop' ? run.shop?.stock[index] : null;
  if (!item) return fail('That is not for sale.');
  if (player < 0 || player >= run.players) return fail('There is no such player.');
  if (item.player !== undefined && item.player !== player) return fail('That is on another player\'s shelf.');
  if (!mayTake(run, content, item.def, player)) {
    const cls = classOfPiece(content, item.def)!;
    return fail(`That is a ${cls.name} piece. Only a ${cls.name} can take it.`);
  }
  if (item.price > run.purses[player]) return short(run, 'That', item.price, player);
  const d = draft(run);
  d.purses[player] -= item.price;
  addPiece(d, player, item.def);
  d.shop!.stock[index] = null;
  return { ok: true, value: d };
}

export function sell(run: Run, content: Content, uid: string): OpResult<Run> {
  const piece = run.board.pieces[uid];
  if (run.phase !== 'shop' || !piece) return fail('That cannot be sold here.');
  if (run.locked.includes(uid)) return fail('That piece is fixed to the board. Free it first.');
  const d = draft(run);
  d.purses[piece.owner] += sellPrice(runDefs(run, content)[piece.def], content);
  removePiece(d, uid);
  prune(d);
  return { ok: true, value: d };
}

/** Do shops sell healing in this run? Not when the rules set what a heal restores to nothing. */
export function shopHeals(content: Content): boolean {
  return content.run.shop.heal.percent > 0;
}

/** Buy the shop's heal, paid from `player`'s coins. Shops sell none in the prototype's content. */
export function buyHeal(run: Run, content: Content, player: number): OpResult<Run> {
  if (run.phase !== 'shop' || !run.shop) return fail('There is no shop here.');
  if (player < 0 || player >= run.players) return fail('There is no such player.');
  if (!shopHeals(content)) return fail('Shops do not sell healing.');
  if (run.shop.healed) return fail('The shop has no more to give.');
  if (run.health >= run.maxHealth) return fail('The party is at full health.');
  const cost = healCost(run, content);
  if (cost > run.purses[player]) return short(run, 'That', cost, player);
  const d = draft(run);
  d.purses[player] -= cost;
  d.health = Math.min(d.maxHealth, d.health + Math.floor((d.maxHealth * content.run.shop.heal.percent) / 100));
  d.shop!.healed = true;
  return { ok: true, value: d };
}

/** Which shelf of the shop a player buys from and rerolls: their own in the starting shop, the shared one elsewhere. */
const shelfOf = (shop: Shop, player: number): number => (shop.start ? player : 0);

/** What the next reroll costs this player. It rises with each reroll of the same shelf, in this shop. */
export function rerollCost(run: Run, content: Content, player: number): number {
  const done = run.shop ? run.shop.rerolls[shelfOf(run.shop, player)] ?? 0 : 0;
  return content.run.shop.reroll.start + content.run.shop.reroll.step * done;
}

/**
 * Replace every piece still for sale on this player's shelf with new ones, paid
 * from that player's coins, even for a shared shelf. In the starting shop that is the player's own shelf, drawn by the same
 * rules as at first; in any other shop it is the shared stock, drawn as that
 * shop draws it, a rare piece for a rare piece. Places already sold stay empty.
 */
export function reroll(run: Run, content: Content, player: number): OpResult<Run> {
  if (run.phase !== 'shop' || !run.shop) return fail('There is no shop here.');
  if (player < 0 || player >= run.players) return fail('There is no such player.');
  const shelf = shelfOf(run.shop, player);
  const places = run.shop.stock.map((item, i) => (item && (!run.shop!.start || item.player === player) ? i : -1)).filter((i) => i >= 0);
  if (places.length === 0) return fail('There is nothing left to reroll.');
  const cost = rerollCost(run, content, player);
  if (cost > run.purses[player]) return short(run, 'A reroll', cost, player);
  const d = draft(run);
  const shop = d.shop!;
  d.purses[player] -= cost;
  shop.rerolls[shelf] = (shop.rerolls[shelf] ?? 0) + 1;
  const defs = runDefs(d, content);
  if (shop.start) {
    const replaced = places.map((at) => baseOf(shop.stock[at]!.def));
    const fresh = shelfCopies(d, content, rngOf(d), drawShelf(d, content, player, places.length, replaced));
    places.forEach((at, i) => {
      shop.stock[at] = fresh[i] ? { def: fresh[i], price: priceOf(d.generated[fresh[i]], content), player } : null;
    });
  } else {
    const rng = rngOf(d);
    const inParty = partyPieces(d, content);
    const weights = sizeWeights(content, d);
    const rares = places.filter((at) => defs[shop.stock[at]!.def].rare);
    const plain = places.filter((at) => !rares.includes(at));
    // Pieces kept on the shelf are not drawn again. With `fewerRepeats`, what the party owns and
    // then those being replaced are avoided while anything else will do; otherwise they may come back.
    const not = shop.stock.filter((item, at) => item && !places.includes(at)).map((item) => baseOf(item!.def));
    const owned = ownedByParty(d, content, inParty);
    const avoid = [[...owned, ...plain.map((at) => baseOf(shop.stock[at]!.def))], owned];
    for (const at of plain) {
      const pick = avoiding(rng, content, inParty, weights, not, avoid) ?? randomPiece(rng, inParty, weights, not);
      shop.stock[at] = pick ? { def: copyOf(d, content, rng, pick), price: priceOf(content.defs[pick], content) } : null;
      if (pick) not.push(pick);
    }
    for (const at of rares) shop.stock[at] = { def: makeRare(d, content), price: content.run.shop.rarePrice };
  }
  prune(d);
  return { ok: true, value: d };
}

/**
 * Fixed mode: pay to take a fixed piece off the board, from its owner's coins. It goes
 * to its owner's spare pieces and can be placed again.
 */
export function freePiece(run: Run, content: Content, uid: string): OpResult<Run> {
  if (run.phase !== 'shop' || !run.locked.includes(uid)) return fail('That piece is not fixed to the board.');
  const cost = freeCost(run, content);
  const owner = run.board.pieces[uid].owner;
  if (cost > run.purses[owner]) return short(run, 'That', cost, owner);
  const lifted = benchPiece(run.board, runDefs(run, content), uid);
  if (!lifted.ok) return lifted;
  const d = draft({ ...run, board: lifted.value });
  d.purses[owner] -= cost;
  d.freed += 1;
  d.locked = d.locked.filter((u) => u !== uid);
  return { ok: true, value: d };
}

/** Leave a shop, or move on from an event once a choice has been made. */
/**
 * The players who must still buy a piece before the party leaves the starting shop: those who own
 * none. A player who cannot afford any piece left on their own shelf with their own coins is let off,
 * since rerolls may have spent them, so a party is never stuck. Empty everywhere but the starting shop.
 */
export function stillToBuy(run: Run, content: Content): number[] {
  if (run.phase !== 'shop' || !run.shop?.start) return [];
  const owns = (player: number) => Object.values(run.board.pieces).some((p) => p.owner === player);
  const canBuy = (player: number) =>
    run.shop!.stock.some((item) => item !== null && item.player === player && item.price <= run.purses[player] && mayTake(run, content, item.def, player));
  return Array.from({ length: run.players }, (_, player) => player).filter((player) => !owns(player) && canBuy(player));
}

export function leave(run: Run, content: Content): OpResult<Run> {
  if (run.phase === 'event' && run.event?.chosen === null) return fail('Choose something first.');
  if (run.phase !== 'event' && run.phase !== 'shop') return fail('There is nothing to leave.');
  const owing = stillToBuy(run, content);
  if (owing.length > 0) {
    if (run.players === 1) return fail('Buy a piece first.');
    return fail(`${playerList(owing)} ${owing.length === 1 ? 'has' : 'have'} not bought a piece.`);
  }
  const d = draft(run);
  advance(d, content);
  return { ok: true, value: d };
}
