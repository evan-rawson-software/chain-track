// Shared data types for the rules. No DOM, no browser APIs, no wall clock:
// everything here is plain data so the rules can be ported or run headless.

export type Connector = 'ember' | 'tide' | 'gale';
export const CONNECTORS: Connector[] = ['ember', 'tide', 'gale'];
/**
 * What players read for each connector: its colour (the owner's request, 2026-12-11). The ids stay
 * `ember`, `tide` and `gale` in the content, the rules, the code and the CSS, and in saved runs; only
 * what is shown or spoken changes. A sentence uses them in lower case ("red tab").
 */
export const CONNECTOR_NAME: Record<Connector, string> = { ember: 'Red', tide: 'Blue', gale: 'Green' };

export type Side = 'N' | 'E' | 'S' | 'W';
export const SIDES: Side[] = ['N', 'E', 'S', 'W'];
/** 0 is as written in content; each step turns the piece a quarter turn clockwise. */
export type Rot = 0 | 1 | 2 | 3;

/** Whether a jam or a cut runs down the board (columns) or across it (rows). */
export type Line = 'columns' | 'rows';

/**
 * What a piece does when it fires. A piece means the same on either side's
 * board: damage goes to the other side, block and heal to its own. Amounts are
 * scaled by Charge unless noted.
 */
export type Effect =
  /**
   * `pierce`: the damage ignores block. `leech`: the piece's side heals by what gets through.
   * `grow`: this much more for each round of the fight before this one.
   * `near`: this much more for each other piece touching this one.
   * `wounded`: doubled while the piece's own side is at or below half health.
   * `finish`: doubled while the other side is at or below half health.
   * `lasting` (on block, burn and thorns): at the end of the round, half of what it left on its side carries into the
   * next round, and what was carried halves again each round after (`Carry.lasting`).
   * `per` (a payoff that reads the round so far, proposed 2026-12-12): this much more for each thing it counts (`Per`).
   * `alone` (on damage): doubled while no other piece stands in any of its columns.
   */
  | { kind: 'damage'; amount: number; hits?: number; pierce?: boolean; leech?: boolean; grow?: number; near?: number; wounded?: boolean; finish?: boolean; per?: Per; alone?: boolean }
  | { kind: 'block'; amount: number; grow?: number; near?: number; wounded?: boolean; lasting?: boolean; per?: Per }
  | { kind: 'heal'; amount: number }
  /** For the rest of the round, every hit the other side lands does this percent less. */
  | { kind: 'weaken'; amount: number }
  /** Adds extra Charge for the pieces after this one. Not scaled. */
  | { kind: 'charge'; amount: number }
  /** For the rest of the round, the other side takes this much for every hit it lands. */
  | { kind: 'thorns'; amount: number; lasting?: boolean }
  /** The other side loses up to this much block. */
  | { kind: 'strip'; amount: number }
  /** The other side's next piece does not fire: the spark passes through it with no Charge. An anchored piece shrugs it off. */
  | { kind: 'stagger' }
  /** Every jam and cut is taken off this piece's own board. */
  | { kind: 'clear' }
  /** This piece's own side takes this much. Block stops it. Not scaled by Charge. */
  | { kind: 'backlash'; amount: number }
  /** Deals damage equal to this percent of the block its side has when it fires. */
  | { kind: 'bash'; amount: number }
  /** The next `amount` hits on this piece's side, this round, do nothing. A count: not scaled. */
  | { kind: 'ward'; amount: number }
  /** For the rest of the round, every hit on the other side does this percent more. */
  | { kind: 'expose'; amount: number }
  /** For the rest of the round, the other side takes this much each time one of its pieces fires. Block stops it. */
  | { kind: 'burn'; amount: number; lasting?: boolean }
  /** Takes up to this much block from the other side and adds it to this piece's side. */
  | { kind: 'steal'; amount: number }
  /** The next piece of this side to fire does everything twice. */
  | { kind: 'echo' }
  /** For the rest of the round, pieces on the other side's board in the columns or rows this piece stands in do not fire. */
  | { kind: 'jam'; line: Line }
  /** For the rest of the round, pieces on the other side's board in the columns or rows this piece stands in take the spark with no Charge. */
  | { kind: 'cut'; line: Line }
  /**
   * One heavy hit on the other side, aimed at the columns or rows this piece stands in: block softens it as it does
   * any hit (the owner's answer of 2026-12-12), and it is stopped entirely by a guard, a piece of the other side's in
   * those lines with a block or ward effect that has already fired this round. Not raised by Charge. On an enemy's
   * board it is at the enemy's threat percent.
   */
  | { kind: 'smash'; amount: number; line: Line }
  /**
   * This round, the first piece of the other side's still to be reached that stands in the columns or rows this
   * piece stands in fires as usual, and every piece below it on that branch fires with no Charge (the owner's answer
   * of 2026-12-12: "Sever only slows it"). A cut drains the pieces standing in its lines; a sever, the rest of a branch.
   */
  | { kind: 'sever'; line: Line }
  /**
   * Path-reading set-ups (proposed, 2026-12-12). Ignite: this round, each attack after this piece on its branch (the
   * pieces the spark reaches through it) also adds this much burn to the opponent. Raised by Charge.
   */
  | { kind: 'ignite'; amount: number }
  /** The first attack after this piece on its branch this round deals ×2. */
  | { kind: 'prime' }
  /** Each block piece after this one on its branch this round also deals this percent of the block it gains as damage. A percent: not raised by Charge. */
  | { kind: 'barb'; amount: number };

/**
 * What a payoff counts, at the moment it fires, on its own side this round (proposed, 2026-12-12):
 * `burn`, `block`, `attack`, `steal`, `backlash`: pieces fired before it that added burn (an ignited attack too), gained
 * block, dealt damage, stole block, or cost their own side health; `hit`: hits its side has landed; `twice`: pieces that
 * have fired twice (the spark looped back into them through a second socket, or an echo), this firing included;
 * `wall`: block pieces touching it.
 */
export type PerCount = 'burn' | 'block' | 'attack' | 'steal' | 'backlash' | 'hit' | 'twice' | 'wall';
export const PER_COUNTS: PerCount[] = ['burn', 'block', 'attack', 'steal', 'backlash', 'hit', 'twice', 'wall'];
export interface Per {
  count: PerCount;
  amount: number;
}

/** A tab sticks out of a piece; a socket is the notch a tab fits into. */
export type PortKind = 'tab' | 'socket';

/** A jigsaw connector on the outer edge of one of a piece's cells. */
export interface Port {
  x: number;
  y: number;
  side: Side;
  /** The connector's shape. A tab only fits a socket of the same shape. */
  type: Connector;
  kind: PortKind;
}

export interface PieceDef {
  id: string;
  /**
   * Set on a copy: the id of the written (or rare) piece it is a copy of. A copy is
   * what a player is offered and owns, and what stands on an enemy's board: the same
   * piece with connectors of its own, rolled when the copy was made. Ask `baseOf(id)`
   * (in copies.ts) which piece an id is, rather than reading this.
   */
  base?: string;
  name: string;
  /** The cells the piece covers, as [x, y]. Always includes [0, 0], the handle. */
  cells: [number, number][];
  /**
   * Its connectors. On a copy, and on a rare piece, these are what it has. On a
   * written piece only how many sockets and how many tabs count: every copy rolls
   * where they sit and their shapes. Where they are written is used only when a
   * written piece is used as it is (the tests, and when no roll works out).
   */
  ports: Port[];
  effects: Effect[];
  /** An anchored piece ignores jams and is not staggered. */
  anchor?: boolean;
  /** A rare piece: an odd shape of 5 to 8 cells, generated for the deal and dealt only now and then. */
  rare?: boolean;
  /** The enemy this piece belongs to. It is won from that enemy and found nowhere else. */
  enemy?: string;
  /**
   * A countdown: the piece fires only once every `fuse + 1` rounds. In the rounds it waits, the spark crosses it and
   * it passes on its Charge as a piece that fired would, but it does nothing else. How many rounds it has left is
   * kept in the fight (`Fight.carry`).
   */
  fuse?: number;
  /**
   * An enemy's heavy piece (the big plain hit of a run's first fights): on an enemy's board its amounts are at the
   * enemy's threat percent, not its strength percent, and Charge does not raise them.
   */
  heavy?: boolean;
}

export interface Rules {
  boardWidth: number;
  /** Board height is rowsBase + rowsPerPlayer for each player. */
  rowsBase: number;
  rowsPerPlayer: number;
  /** Adjustments each player may make between rounds. */
  adjustmentsPerRound: number;
  /**
   * What Charge is worth. Each point up to the first step's `upTo` adds that step's percent,
   * each point after that up to the next step's adds less, and so on. `upTo: null` has no end.
   */
  chargeSteps: { upTo: number | null; percent: number }[];
  /** Shared party health is this times the number of players. */
  partyHealthPerPlayer: number;
  /**
   * Enemy health is per player, plus this percent for every player beyond the first:
   * a bigger party shares one longer path, so it hits harder than its size alone suggests.
   */
  enemyHealthPerExtraPlayerPercent: number;
  /** How many ordinary pieces of each size (cell count) a player is dealt. */
  deal: Record<string, number>;
  /** Weaken adds up, but a side's hits never lose more than this percent. */
  weakenCap: number;
  /** Expose adds up, but a side's hits never do more than this percent extra. */
  exposeCap: number;
  /** How an enemy builds and changes its board. */
  foe: {
    /** Pieces it adds to its opening board for every player beyond the first. */
    piecesPerExtraPlayer: number;
    /** Its pieces are this percent stronger for every player beyond the first: a bigger party covers for itself better. */
    strengthPerExtraPlayerPercent: number;
    /** Each round it changes its board this many times, plus one for every two players beyond the first. */
    changesPerRound: number;
    /** The chance, in percent, that a change moves a piece instead of adding one. */
    movePercent: number;
    /**
     * The most of the same ordinary piece (by base piece) on its board, unless
     * nothing else fits. It never puts down two of its own or of a rare piece.
     */
    copies: number;
    /**
     * How many threats (pieces with an aimed effect: a smash, a sever, a jam or a cut) an enemy keeps on its board,
     * by tier. Each round its change is one new or moved threat. Unset or 0: no threats, and its board changes as before.
     */
    threats?: Partial<Record<Tier, number>>;
    /** When it places or moves a threat, it aims at the party's board (true), or puts it anywhere it fits (false). */
    aim?: boolean;
  };
  /** Rare pieces are generated: a random shape, with a strength worked out from what came up. */
  rare: {
    /** The chance, in percent, that a player is also dealt one rare piece. */
    percent: number;
    /** Strength per cell before the adjustments below. */
    perCell: number;
    /** Percent added for every corner in the outline beyond the 4 of a plain block. */
    cornerPercent: number;
    /** Percent added for every socket beyond the first. */
    socketPercent: number;
    /** Percent added (or taken off) by number of tabs. The last entry also covers more tabs. */
    tabBonusPercent: Record<string, number>;
    /** No rare piece is stronger than this. */
    cap: number;
  };
  /** How a copy of a piece rolls its connectors. */
  connectors: ConnectorRules;
}

/** How likely each connector shape is, as weights. */
export type Leaning = Record<Connector, number>;

/**
 * Where a copy's connectors sit is random; their shape is drawn by weight. The
 * weight of a shape is the piece's pool's leaning (its class's, in
 * content/classes.json, or `generic`) times its main effect's leaning.
 */
export interface ConnectorRules {
  /** The leaning of a piece in no class's pool, a rare piece, and every piece on an enemy's board. */
  generic: Leaning;
  /** The leaning of a piece by its main effect. The first entry that names it is used. */
  effects: { kinds: Effect['kind'][]; weights: Leaning }[];
  /** The leaning of a piece whose main effect no entry names. */
  otherEffects: Leaning;
  /** How many times a copy rolls where its connectors sit before it falls back on where the written piece has them. */
  tries: number;
  /** How many times a starting shelf rolls its pieces' connectors again before it settles for one that cannot be started. */
  shelfTries: number;
}

/** One piece a player owns. Several instances can share a definition. */
export interface PieceInstance {
  uid: string;
  def: string;
  owner: number;
}

/** A piece on the board. x and y are where the top-left of its bounding box sits. */
export interface Placed {
  uid: string;
  x: number;
  y: number;
  rot: Rot;
}

/** Where the spark enters: a cell on the board's edge, and the edge it comes in through. */
export interface Source {
  x: number;
  y: number;
  side: Side;
}

/** One board shared by the whole party. */
export interface Board {
  width: number;
  height: number;
  sources: Source[];
  pieces: Record<string, PieceInstance>;
  placed: Placed[];
  /** Spare pieces per player. */
  benches: string[][];
  /**
   * Copies made for this board, by id: an enemy's board keeps the copies on it
   * here, so they live and go with its fight. `defOf` looks here first. The
   * party's copies are kept by the run (`Run.generated`) instead.
   */
  defs?: Defs;
}

export type Defs = Record<string, PieceDef>;

/** Where an enemy turns up in a run. An enemy with no tier is an ordinary one. */
export type Tier = 'normal' | 'elite' | 'boss';

export interface EnemyDef {
  id: string;
  name: string;
  tier?: Tier;
  healthPerPlayer: number;
  /** How many pieces are on its board in round 1, against one player. */
  pieces: number;
  /** Pieces only this enemy has. At least one is always on its board. */
  unique: PieceDef[];
  /** The ordinary pieces it also builds its board from, by id. */
  pool: string[];
  /** The floors (from 1) where an ordinary or hard enemy can be met. Unset: every floor. A boss's floors are the run's. */
  floors?: number[];
}

/**
 * Which pieces count as simple: every effect is of one of `kinds`, and, unless
 * `flagged` is set, no effect carries a flag that changes how it works (such as
 * pierce, leech, grow, near, wounded or finish; several hits are not a flag) and
 * the piece is not anchored. In a run's first few fights an enemy builds its
 * board only from simple pieces, and none of its own.
 */
export interface SimpleRule {
  kinds: Effect['kind'][];
  flagged: boolean;
}

/** A line between two columns ('v') or two rows ('h'): after column or row `after`. */
/**
 * What the other side has done to a board so far this round. A piece with a
 * cell in a jammed column or row does not fire. A piece with a cell in a cut
 * column or row takes the spark with no Charge.
 */
export interface Marks {
  jamColumns: number[];
  jamRows: number[];
  cutColumns: number[];
  cutRows: number[];
}

/**
 * What a fight carries from one round to the next. Each side's countdowns: for each fused piece that has been on
 * its board, the rounds it has left before it fires (0: it fires this round). A piece not listed starts full.
 * And what Lasting effects left (`lasting`), by side; unset when nothing is carried.
 */
export interface Carry {
  fuses: Record<SideName, Record<string, number>>;
  lasting?: Record<SideName, Lasting>;
}

/**
 * What Lasting effects carry into a side's next round: the block it starts with, the burn on it (it takes this
 * whenever one of its pieces fires) and its thorns. Each is half of what Lasting effects left on that side at the end
 * of the round before, rounded down, so it wears off unless it is raised again.
 */
export interface Lasting {
  block: number;
  burn: number;
  thorns: number;
}

/** One of the enemy's threats as the screens mark it: an aimed effect of a piece on its board, and the lines it aims at on the party's board. */
export interface Threat {
  uid: string;
  kind: 'smash' | 'sever' | 'jam' | 'cut';
  line: Line;
  /** The columns or rows it aims at, on the party's board. */
  at: number[];
  /** A countdown piece: the rounds it has left before it fires (0: this round). Unset for a piece with no countdown. */
  fuse?: number;
}

export type FightResult = 'ongoing' | 'won' | 'lost';

/**
 * Fatigue: from round `from` of a fight, at the end of every round that the
 * fight is still going, each side loses a share of its full health: `percent`
 * in the first such round, and `percentPerRound` more in each round after it.
 * It is not a hit. Decided when the fight starts, by the enemy's tier.
 */
export interface Fatigue {
  from: number;
  percent: number;
  percentPerRound: number;
}

export interface Fight {
  board: Board;
  /** The enemy's board. Its pieces all belong to seat 0 and it keeps no spares. */
  foe: Board;
  /** The pieces the enemy added or moved before this round. */
  foeChanged: string[];
  /** The enemy's pieces are this percent as strong as written. */
  foePercent: number;
  /** The pieces the enemy builds from. */
  foePool: string[];
  /** How likely the enemy is to reach for a piece of each size when it adds one. Unset: every size alike. */
  foeSizes?: Record<string, number>;
  /** Set early in a run: the enemy builds and changes its board only with pieces simple by this rule, and none of its own. */
  foeSimple?: SimpleRule;
  /** Set when the fight has fatigue: when it starts and how much it takes. Unset: none (as in a fight saved before it existed). */
  fatigue?: Fatigue;
  /** How many threats the enemy keeps on its board (`Rules.foe.threats` by its tier). Unset or 0: none, as in a run's first fights. */
  foeThreats?: number;
  /** The enemy's smashes and heavy pieces are this percent as strong as written. Unset: its strength percent. */
  threatPercent?: number;
  /** What is carried from round to round: countdowns. Unset: nothing yet. */
  carry?: Carry;
  /** Decides how the enemy changes its board each round. */
  seed: number;
  enemyId: string;
  round: number;
  party: { health: number; maxHealth: number };
  enemy: { health: number; maxHealth: number };
  /** Adjustments left this round, per player. */
  movesLeft: number[];
  result: FightResult;
  /**
   * Set when pieces on the board cannot be moved: the pieces that were on the
   * board when the round began. They cannot be moved, turned or taken off; a
   * spare piece can still be put down.
   */
  locked?: string[];
}

/** What one effect of a piece came to once Charge was applied. */
export interface EffectResult {
  kind: Effect['kind'];
  /** Amount per hit, after Charge. 0 for a jam or a cut. */
  value: number;
  hits: number;
  /** A jam or a cut: which way it runs, and the columns or rows it names on the other board. */
  line?: Line;
  at?: number[];
  /** Damage that ignores block, and damage that heals its own side by what gets through. */
  pierce?: boolean;
  leech?: boolean;
  /** Block, burn or thorns that is Lasting: half of what it leaves carries into the next round. */
  lasting?: boolean;
  /** Doubled while its own side is at or below half health, or while the other side is. */
  wounded?: boolean;
  finish?: boolean;
  /** Set in a fight when one of those held, so `value` is twice what the piece would otherwise do. */
  doubled?: boolean;
  /** A smash that a guard stopped: the guard's uid. `value` is still what it would have done. */
  guard?: string;
  /** Damage doubled by a Prime before it on its branch, or because no other piece stands in its columns (Alone). `value` includes it. */
  primed?: boolean;
  alone?: boolean;
  /** Burn an attack added because an Ignite fired before it on its branch. */
  ignited?: boolean;
  /** Block that also deals this percent of itself as damage, from a Barb before it on its branch. */
  barb?: number;
}

/**
 * The record of a round (proposed, 2026-12-12): one entry for each firing on a side, in the order they fired. Pure
 * data, made afresh each round. Path-reading payoffs read it.
 */
export interface Fired {
  /** Its stop on the path. */
  index: number;
  uid: string;
  owner: number;
  /** What the piece mainly does (`mainEffect`), and every kind of effect it landed, an ignited burn included. */
  main: Effect['kind'];
  kinds: Effect['kind'][];
  /** The branch of the path it is on: the stop where that branch began (at an entry, or just after a split). */
  branch: number;
  /** Hits it landed (not warded). */
  hits: number;
  /** The spark looped back into it: it was reached again through another socket. */
  loop: boolean;
  /** It did everything twice, from an echo. */
  twice: boolean;
  time: number;
}

/** One firing: the spark entering one socket of a piece. A piece with two sockets can appear twice. */
export interface ChainStep {
  uid: string;
  fired: boolean;
  /** Why it did not fire. 'fuse': a countdown piece waiting; it passed its Charge on. */
  skipped?: 'jam' | 'stagger' | 'fuse';
  /** Set when a sever landed here: the piece fired as usual, and every piece below it on its branch fires with no Charge this round. */
  severed?: boolean;
  /** Charge the piece fired with. */
  charge: number;
  /** Set when Charge was reset on the way into this piece: by a cut on it, a jam on the piece before, or a sever above it. */
  broke?: 'cut' | 'jam' | 'sever';
  /** Set in a fight when the piece did everything twice, because of an echo before it. */
  twice?: boolean;
  results: EffectResult[];
}

/** Whose piece fired. */
export type SideName = 'party' | 'foe';

export type FightEvent =
  | {
      type: 'piece';
      side: SideName;
      step: ChainStep;
      /** When in the round the spark reached this piece, in beats: one beat for each cell it had crossed on its way. */
      time: number;
      /** How many beats the spark takes to cross this piece: one for each of its cells. What follows it fires then. */
      takes: number;
      /** Damage this piece sent at the other side, before block. */
      dealt: number;
      /** Damage this piece's side took from thorns for landing its hits. */
      thornsTaken: number;
      /** How many of this piece's hits a ward stopped. */
      warded: number;
      /** What this piece's side took from burn when the piece fired. */
      burnTaken: number;
      enemyHealth: number;
      enemyBlock: number;
      partyHealth: number;
      partyBlock: number;
      /** Jams and cuts on each board once this piece has fired. */
      partyMarks: Marks;
      foeMarks: Marks;
    }
  | {
      /** Fatigue at the end of a round: one event for each side, the enemy's first. */
      type: 'fatigue';
      side: SideName;
      /** What fatigue took from this side: its share of its full health. */
      amount: number;
      /** When it lands, in beats: once both sparks have finished. */
      time: number;
      enemyHealth: number;
      partyHealth: number;
    }
  | { type: 'result'; result: FightResult };

export type OpResult<T> = { ok: true; value: T } | { ok: false; reason: string };
