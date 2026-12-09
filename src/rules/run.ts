// A run: the party travels a map of fights, events, shops and rests to a boss,
// carrying its health, coins, pieces and board from place to place.
//
// A run is plain data and every function here returns a new run, so a run can
// be saved, sent to another player or replayed from its seed.

import { benchPiece, makeBoard, placePiece } from './board';
import { adjust, playRound, startFight } from './fight';
import { makeFoe } from './foe';
import type { Adjustment } from './fight';
import { generateRare } from './generate';
import { generateMap, reachable } from './map';
import type { MapNode, MapRules, NodeKind, RunMap } from './map';
import { makeRng } from './rng';
import type { Rng } from './rng';
import type { Board, Defs, EnemyDef, Fight, FightEvent, OpResult, PieceDef, PieceInstance, Rules, Tier } from './types';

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

export interface TierRules {
  /** Enemy health on floor 1, as a percent of what is written, and how much that grows each floor. */
  healthPercent: number;
  healthPercentPerFloor: number;
  /** How strong the enemy's pieces are on floor 1, as a percent of what is written, and how much that grows each floor. */
  strengthPercent: number;
  strengthPercentPerFloor: number;
  coinsPerPlayer: number;
  /** The chance that the enemy has a rare piece, made for the fight, which the players can then win. */
  rarePercent: number;
}

/**
 * A class: what a player chooses to be in the lobby. It sets the pieces they
 * start with, and it has a set of pieces of its own that only its players are
 * offered. Every ordinary piece that is in no class's set is generic, and is
 * offered to everyone.
 */
export interface ClassDef {
  id: string;
  name: string;
  blurb: string;
  /** The pieces a player of this class starts with: its own or generic ones. */
  starters: string[];
  /** The pieces only this class is offered. */
  pool: string[];
}

export interface RunRules {
  startingCoinsPerPlayer: number;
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
     * How likely each size of piece is, from a given floor on. The last entry that applies is used.
     * The same numbers decide what sizes an enemy reaches for when it builds its board.
     */
    sizeWeights: { fromFloor: number; weights: Record<string, number> }[];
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
  };
  /** The event used for a rest. */
  restEvent: string;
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

export interface Run {
  version: 4;
  seed: number;
  /** How many times the run has drawn on its seed. */
  draws: number;
  mode: Mode;
  players: number;
  /** Each player's class, by seat. */
  classes: string[];
  map: RunMap;
  /** The place visited on each floor so far. */
  path: number[];
  health: number;
  maxHealth: number;
  /** One purse for the party. */
  coins: number;
  /** The party's board and every piece it owns. The arrangement is kept between fights. */
  board: Board;
  /** Rare pieces made during this run. */
  generated: Defs;
  pieceCount: number;
  /** Fixed mode: pieces that have been through a fight on the board and cannot be moved. */
  locked: string[];
  phase: Phase;
  /**
   * The fight the party is at: the enemy, its opening board (shown before the
   * fight starts), the seed that decides how that board changes, and a rare
   * piece the enemy has for this fight, if any.
   */
  encounter: { enemyId: string; tier: Tier; foe: Board; seed: number; rare: string | null } | null;
  lastEnemy: string | null;
  fight: Fight | null;
  /** Pieces to choose from, per player. Null for a player who has chosen or passed. */
  offers: (string[] | null)[] | null;
  event: { id: string; chosen: number | null; changes: PieceChange[] } | null;
  seenEvents: string[];
  /** A fight an event has set up, which starts when the party moves on. */
  pendingFight: Tier | null;
  shop: { stock: ({ def: string; price: number } | null)[]; healed: boolean } | null;
  /** How many pieces have been freed in shops, which sets the next fee. */
  freed: number;
  fightsWon: number;
}

const fail = (reason: string): { ok: false; reason: string } => ({ ok: false, reason });
const draft = (run: Run): Run => JSON.parse(JSON.stringify(run)) as Run;

/** A generator for the run's next random choice. Each call moves the run on, so no two choices share one. */
function rngOf(d: Run): Rng {
  d.draws += 1;
  return makeRng((Math.imul(d.seed, 0x9e3779b1) ^ Math.imul(d.draws, 0x85ebca6b)) >>> 0);
}

/** The written pieces plus the rare ones made in this run. */
export function runDefs(run: Run, content: Content): Defs {
  return { ...content.defs, ...run.generated };
}

/** The floor the party is on, counting from 1. 0 before the first move. */
export const floorOf = (run: Run): number => run.path.length;

export function currentNode(run: Run): MapNode | null {
  return run.path.length === 0 ? null : run.map.floors[run.path.length - 1][run.path[run.path.length - 1]];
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

/** Forget rare pieces that were offered and not taken. */
function prune(d: Run): void {
  const kept = new Set<string>(Object.values(d.board.pieces).map((p) => p.def));
  if (d.encounter?.rare) kept.add(d.encounter.rare);
  for (const list of d.offers ?? []) for (const def of list ?? []) kept.add(def);
  for (const item of d.shop?.stock ?? []) if (item) kept.add(item.def);
  for (const id of Object.keys(d.generated)) if (!kept.has(id)) delete d.generated[id];
}

function sizeWeights(content: Content, floor: number): Record<string, number> {
  let weights = content.run.rewards.sizeWeights[0].weights;
  for (const entry of content.run.rewards.sizeWeights) if (floor >= entry.fromFloor) weights = entry.weights;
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
  return content.classes.find((c) => c.pool.includes(def));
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

/** Offers for an event: each player chooses from the generic pieces and their own class's. */
function makeOffers(d: Run, content: Content, weights: Record<string, number>): (string[] | null)[] {
  const offers: (string[] | null)[] = [];
  for (let player = 0; player < d.players; player++) {
    const rng = rngOf(d);
    const from = piecesFor(d, content, player);
    const list: string[] = [];
    for (let i = 0; i < content.run.rewards.offers; i++) {
      const pick = randomPiece(rng, from, weights, list);
      if (pick) list.push(pick);
    }
    offers.push(list.length > 0 ? list : null);
  }
  return offers;
}

/**
 * What each player may choose from after beating an enemy (the owner's rule):
 * one piece from the enemy's pool, which is always one of the pieces only
 * that enemy has; one from the pool of the player's class; and one generic
 * piece, in that order. If the run asks for more offers than three, the rest
 * are generic. A rare piece made for the fight is offered as well, last, to
 * every player.
 */
function fightOffers(d: Run, content: Content, enemy: EnemyDef, rare: string | null, weights: Record<string, number>): (string[] | null)[] {
  const generic = genericPieces(content);
  const offers: (string[] | null)[] = [];
  for (let player = 0; player < d.players; player++) {
    const rng = rngOf(d);
    const list: string[] = [];
    // The sizes that suit the floor come first; if there is none of those, any size will do.
    const one = (from: PieceDef[]) => randomPiece(rng, from, weights, list) ?? randomPiece(rng, from, ANY_SIZE, list);
    // An enemy has few pieces of its own, so each is as likely as the next whatever its size.
    if (enemy.unique.length > 0) list.push(enemy.unique[rng.int(enemy.unique.length)].id);
    const own = one(ownPieces(d, content, player));
    if (own) list.push(own);
    do {
      const pick = one(generic);
      if (!pick) break;
      list.push(pick);
    } while (list.length < content.run.rewards.offers);
    if (rare) list.push(rare);
    offers.push(list.length > 0 ? list : null);
  }
  return offers;
}

/**
 * Start a run. `classes` is each player's class by seat; a seat with none, or
 * with one that does not exist, is given the classes in turn.
 */
export function createRun(content: Content, players: number, seed: number, mode: Mode, classes: string[] = []): Run {
  const hands: PieceInstance[][] = [];
  const chosen: string[] = [];
  let pieceCount = 0;
  for (let owner = 0; owner < players; owner++) {
    const cls = content.classes.find((c) => c.id === classes[owner]) ?? content.classes[owner % content.classes.length];
    chosen.push(cls.id);
    hands.push(cls.starters.map((def) => ({ uid: `p${owner + 1}-${++pieceCount}`, def, owner })));
  }
  const maxHealth = content.rules.partyHealthPerPlayer * players;
  return {
    version: 4,
    seed,
    draws: 0,
    mode,
    players,
    classes: chosen,
    map: generateMap(content.run.map, makeRng(seed)),
    path: [],
    health: maxHealth,
    maxHealth,
    coins: content.run.startingCoinsPerPlayer * players,
    board: makeBoard(content.rules, hands),
    generated: {},
    pieceCount,
    locked: [],
    phase: 'map',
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
}

// ---- fights ---------------------------------------------------------------

const TIER_OF: Partial<Record<NodeKind, Tier>> = { fight: 'normal', elite: 'elite', boss: 'boss' };

function startEncounter(d: Run, content: Content, tier: Tier): void {
  const pool = content.enemies.filter((e) => (e.tier ?? 'normal') === tier);
  const fresh = pool.filter((e) => e.id !== d.lastEnemy);
  const from = fresh.length > 0 ? fresh : pool;
  if (from.length === 0) throw new Error(`No ${tier} enemy in content.`);
  const rng = rngOf(d);
  const enemy = from[rng.int(from.length)];
  const seed = rng.int(0x7fffffff);
  const rare = rng.int(100) < content.run.tiers[tier].rarePercent ? makeRare(d, content) : null;
  const foe = makeFoe(enemy, runDefs(d, content), content.rules, d.players, seed, rare ? [rare] : [], sizeWeights(content, floorOf(d)));
  d.encounter = { enemyId: enemy.id, tier, foe, seed, rare };
  d.fight = null;
  d.phase = 'arrange';
}

/** The enemy the party is facing, with its health scaled for its tier, the floor and the mode. Null when there is no fight on. */
export function encounterEnemy(run: Run, content: Content): EnemyDef | null {
  if (!run.encounter) return null;
  const base = content.enemies.find((e) => e.id === run.encounter!.enemyId);
  if (!base) return null;
  const t = content.run.tiers[run.encounter.tier];
  const steps = Math.max(0, floorOf(run) - 1);
  const percent = Math.floor(((t.healthPercent + t.healthPercentPerFloor * steps) * content.run.modes[run.mode].healthPercent) / 100);
  return { ...base, healthPerPlayer: Math.max(1, Math.floor((base.healthPerPlayer * percent) / 100)) };
}

/** How strong that enemy's pieces are, as a percent of what is written. */
export function encounterStrength(run: Run, content: Content): number {
  if (!run.encounter) return 100;
  const t = content.run.tiers[run.encounter.tier];
  const steps = Math.max(0, floorOf(run) - 1);
  const byFloor = Math.floor(((t.strengthPercent + t.strengthPercentPerFloor * steps) * content.run.modes[run.mode].strengthPercent) / 100);
  return Math.max(1, Math.floor((byFloor * (100 + content.rules.foe.strengthPerExtraPlayerPercent * (run.players - 1))) / 100));
}

/** On the map and before a fight: put down, move or take off a piece, as often as the party likes. */
export function arrange(run: Run, content: Content, op: Adjustment): OpResult<Run> {
  if (run.phase !== 'arrange' && run.phase !== 'map') return fail('The party is not arranging the board now.');
  if (!run.board.pieces[op.uid]) return fail('There is no such piece.');
  if (run.locked.includes(op.uid)) {
    return fail('That piece has been through a fight on the board, so in this mode it stays where it is. A shop can free it.');
  }
  const defs = runDefs(run, content);
  const result = op.kind === 'place' ? placePiece(run.board, defs, op.uid, op.x, op.y, op.rot) : benchPiece(run.board, defs, op.uid);
  return result.ok ? { ok: true, value: { ...run, board: result.value } } : result;
}

export function beginFight(run: Run, content: Content): OpResult<Run> {
  const enemy = encounterEnemy(run, content);
  if (run.phase !== 'arrange' || !enemy) return fail('There is no fight to start.');
  const fight = startFight(run.board, enemy, content.rules, runDefs(run, content), {
    party: { health: run.health, maxHealth: run.maxHealth },
    fixed: run.mode === 'fixed',
    seed: run.encounter!.seed,
    foe: run.encounter!.foe,
    foePercent: encounterStrength(run, content),
    extraPool: run.encounter!.rare ? [run.encounter!.rare] : [],
    sizes: sizeWeights(content, floorOf(run)),
  });
  return { ok: true, value: { ...run, fight, phase: 'fight' } };
}

export function fightAdjust(run: Run, content: Content, op: Adjustment): OpResult<Run> {
  if (run.phase !== 'fight' || !run.fight) return fail('There is no fight on.');
  const result = adjust(run.fight, runDefs(run, content), op);
  return result.ok ? { ok: true, value: { ...run, fight: result.value } } : result;
}

export function fightRound(run: Run, content: Content): { run: Run; events: FightEvent[] } {
  if (run.phase !== 'fight' || !run.fight) return { run, events: [] };
  const { fight, events } = playRound(run.fight, runDefs(run, content), content.rules);
  return { run: { ...run, fight }, events };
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

/** After a fight ends: take the winnings and move on, or end the run. */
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
  d.coins += content.run.tiers[tier].coinsPerPlayer * d.players;
  if (tier === 'boss') {
    d.phase = 'won';
    return { ok: true, value: d };
  }
  const enemy = content.enemies.find((e) => e.id === d.encounter!.enemyId)!;
  d.offers = fightOffers(d, content, enemy, d.encounter!.rare, sizeWeights(content, floorOf(d)));
  advance(d, content);
  return { ok: true, value: d };
}

/** A player takes one of their offered pieces, or passes with `choice` null. */
export function pickReward(run: Run, content: Content, player: number, choice: number | null): OpResult<Run> {
  const list = run.phase === 'reward' ? run.offers?.[player] : null;
  if (!list) return fail('That player has nothing to choose.');
  if (choice !== null && !list[choice]) return fail('There is no such piece on offer.');
  const d = draft(run);
  if (choice !== null) addPiece(d, player, list[choice]);
  d.offers![player] = null;
  if (d.offers!.every((o) => o === null)) advance(d, content);
  return { ok: true, value: d };
}

// ---- the map --------------------------------------------------------------

function enterShop(d: Run, content: Content): void {
  const rng = rngOf(d);
  const shop = content.run.shop;
  const weights = sizeWeights(content, floorOf(d));
  // A shop stocks generic pieces and pieces of the classes in the party. A class's piece is sold only to that class.
  const inParty = content.pieces.filter((p) => {
    const cls = classOfPiece(content, p.id);
    return !cls || d.classes.includes(cls.id);
  });
  const stock: { def: string; price: number }[] = [];
  for (let i = 0; i < shop.stock; i++) {
    const pick = randomPiece(rng, inParty, weights, stock.map((s) => s.def));
    if (pick) stock.push({ def: pick, price: shop.prices[String(content.defs[pick].cells.length)] });
  }
  for (let i = 0; i < shop.rareStock; i++) stock.push({ def: makeRare(d, content), price: shop.rarePrice });
  d.shop = { stock, healed: false };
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

/** Go to a place on the next floor. `index` is its position on that floor. */
export function travel(run: Run, content: Content, index: number): OpResult<Run> {
  if (run.phase !== 'map') return fail('The party is busy where it is.');
  if (!reachable(run.map, run.path).includes(index)) return fail('No path leads there from here.');
  const d = draft(run);
  d.path.push(index);
  const kind = currentNode(d)!.kind;
  const tier = TIER_OF[kind];
  if (tier) startEncounter(d, content, tier);
  else if (kind === 'shop') enterShop(d, content);
  else enterEvent(d, content, kind === 'rest');
  return { ok: true, value: d };
}

// ---- events ---------------------------------------------------------------

/** The coins a choice costs the party. */
export function choiceCost(run: Run, choice: EventChoice): number {
  return choice.effects.reduce((n, e) => n + (e.op === 'loseCoins' ? e.amount * run.players : 0), 0);
}

export function chooseEvent(run: Run, content: Content, index: number): OpResult<Run> {
  const event = run.phase === 'event' && run.event ? content.events.find((e) => e.id === run.event!.id) : undefined;
  if (!event || run.event!.chosen !== null) return fail('There is nothing to choose.');
  const choice = event.choices[index];
  if (!choice) return fail('There is no such choice.');
  if (choiceCost(run, choice) > run.coins) return fail('The party does not have the coins for that.');
  const d = draft(run);
  const n = d.players;
  const changes: PieceChange[] = [];
  for (const effect of choice.effects) {
    switch (effect.op) {
      case 'gainCoins':
        d.coins += effect.amount * n;
        break;
      case 'loseCoins':
        d.coins = Math.max(0, d.coins - effect.amount * n);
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
          const pick = randomPiece(rngOf(d), piecesFor(d, content, player), { [String(effect.size)]: 1 }, []);
          if (!pick) continue;
          addPiece(d, player, pick);
          changes.push({ player, def: pick, change: 'gained' });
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
          const def = mine[rngOf(d).int(mine.length)].def;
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
export function priceOf(def: PieceDef, content: Content): number {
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
  if (!mayTake(run, content, item.def, player)) {
    const cls = classOfPiece(content, item.def)!;
    return fail(`That is a ${cls.name} piece. Only a ${cls.name} can take it.`);
  }
  if (item.price > run.coins) return fail(`That costs ${item.price} coins and the party has ${run.coins}.`);
  const d = draft(run);
  d.coins -= item.price;
  addPiece(d, player, item.def);
  d.shop!.stock[index] = null;
  return { ok: true, value: d };
}

export function sell(run: Run, content: Content, uid: string): OpResult<Run> {
  const piece = run.board.pieces[uid];
  if (run.phase !== 'shop' || !piece) return fail('That cannot be sold here.');
  if (run.locked.includes(uid)) return fail('That piece is fixed to the board. Free it first.');
  const d = draft(run);
  d.coins += sellPrice(runDefs(run, content)[piece.def], content);
  removePiece(d, uid);
  prune(d);
  return { ok: true, value: d };
}

/** Do shops sell healing in this run? Not when the rules set what a heal restores to nothing. */
export function shopHeals(content: Content): boolean {
  return content.run.shop.heal.percent > 0;
}

export function buyHeal(run: Run, content: Content): OpResult<Run> {
  if (run.phase !== 'shop' || !run.shop) return fail('There is no shop here.');
  if (!shopHeals(content)) return fail('Shops do not sell healing.');
  if (run.shop.healed) return fail('The shop has no more to give.');
  if (run.health >= run.maxHealth) return fail('The party is at full health.');
  const cost = healCost(run, content);
  if (cost > run.coins) return fail(`That costs ${cost} coins and the party has ${run.coins}.`);
  const d = draft(run);
  d.coins -= cost;
  d.health = Math.min(d.maxHealth, d.health + Math.floor((d.maxHealth * content.run.shop.heal.percent) / 100));
  d.shop!.healed = true;
  return { ok: true, value: d };
}

/** Fixed mode: pay to take a fixed piece off the board. It goes to its owner's spare pieces and can be placed again. */
export function freePiece(run: Run, content: Content, uid: string): OpResult<Run> {
  if (run.phase !== 'shop' || !run.locked.includes(uid)) return fail('That piece is not fixed to the board.');
  const cost = freeCost(run, content);
  if (cost > run.coins) return fail(`That costs ${cost} coins and the party has ${run.coins}.`);
  const lifted = benchPiece(run.board, runDefs(run, content), uid);
  if (!lifted.ok) return lifted;
  const d = draft({ ...run, board: lifted.value });
  d.coins -= cost;
  d.freed += 1;
  d.locked = d.locked.filter((u) => u !== uid);
  return { ok: true, value: d };
}

/** Leave a shop, or move on from an event once a choice has been made. */
export function leave(run: Run, content: Content): OpResult<Run> {
  if (run.phase === 'event' && run.event?.chosen === null) return fail('Choose something first.');
  if (run.phase !== 'event' && run.phase !== 'shop') return fail('There is nothing to leave.');
  const d = draft(run);
  advance(d, content);
  return { ok: true, value: d };
}
