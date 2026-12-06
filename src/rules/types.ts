// Shared data types for the rules. No DOM, no browser APIs, no wall clock:
// everything here is plain data so the rules can be ported or run headless.

export type Connector = 'ember' | 'tide' | 'gale';
export const CONNECTORS: Connector[] = ['ember', 'tide', 'gale'];

export type Side = 'N' | 'E' | 'S' | 'W';
export const SIDES: Side[] = ['N', 'E', 'S', 'W'];
/** 0 is as written in content; each step turns the piece a quarter turn clockwise. */
export type Rot = 0 | 1 | 2 | 3;

/** What a piece does when it fires. Amounts are scaled by Charge unless noted. */
export type Effect =
  | { kind: 'damage'; amount: number; hits?: number }
  | { kind: 'block'; amount: number }
  | { kind: 'heal'; amount: number }
  /** Lowers the enemy's attack this round. */
  | { kind: 'weaken'; amount: number }
  /** Adds extra Charge for the pieces after this one. Not scaled. */
  | { kind: 'charge'; amount: number };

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
  name: string;
  /** The cells the piece covers, as [x, y]. Always includes [0, 0], the handle. */
  cells: [number, number][];
  ports: Port[];
  effects: Effect[];
  /** An anchored piece ignores jams. */
  anchor?: boolean;
  /** A rare piece: an odd shape of 5 to 8 cells, generated for the deal and dealt only now and then. */
  rare?: boolean;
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
}

export type Defs = Record<string, PieceDef>;

export type RowRef = 'top' | 'middle' | 'bottom';

/** An enemy move as written in content. Attack and guard are per player. */
export interface Intent {
  name: string;
  attack?: number;
  guard?: number;
  /** Whole columns (0-based) or rows that are jammed this round. */
  jam?: { columns?: number[]; rows?: RowRef[] };
  /** Lines across the board. Charge resets for a link that crosses one. */
  sever?: { afterColumns?: number[]; afterRows?: RowRef[] };
  /** The party takes this much damage for every hit it lands this round. */
  thorns?: number;
  /** The enemy takes double damage this round. */
  exposed?: boolean;
}

/** Where an enemy turns up in a run. An enemy with no tier is an ordinary one. */
export type Tier = 'normal' | 'elite' | 'boss';

export interface EnemyDef {
  id: string;
  name: string;
  blurb: string;
  tier?: Tier;
  healthPerPlayer: number;
  /** Played in order, then repeated. */
  intents: Intent[];
  /** Each time the list repeats, attacks grow by this much per player. */
  ramp: number;
}

/** A line between two columns ('v') or two rows ('h'): after column or row `after`. */
export interface Cut {
  axis: 'v' | 'h';
  after: number;
}

/** An intent with its numbers worked out for this fight and round. */
export interface ResolvedIntent {
  name: string;
  attack: number;
  guard: number;
  /** Jammed cells, as y * width + x. */
  jammed: number[];
  jamColumns: number[];
  jamRows: number[];
  cuts: Cut[];
  thorns: number;
  exposed: boolean;
}

export type FightResult = 'ongoing' | 'won' | 'lost';

export interface Fight {
  board: Board;
  enemyId: string;
  round: number;
  party: { health: number; maxHealth: number };
  enemy: { health: number; maxHealth: number; block: number };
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
  /** Amount per hit, after Charge. */
  value: number;
  hits: number;
}

/** One firing: the spark entering one socket of a piece. A piece with two sockets can appear twice. */
export interface ChainStep {
  uid: string;
  /** The piece the spark came from, or null when it came from a source. */
  from: string | null;
  fired: boolean;
  /** Why it did not fire. */
  skipped?: 'jam';
  /** Charge the piece fired with. */
  charge: number;
  /** Set when Charge was reset on the way into this piece. */
  broke?: 'cut' | 'jam';
  results: EffectResult[];
}

export type FightEvent =
  | {
      type: 'piece';
      step: ChainStep;
      /** Damage that reached the enemy's health or block from this piece. */
      dealt: number;
      thornsTaken: number;
      enemyHealth: number;
      enemyBlock: number;
      partyHealth: number;
      partyBlock: number;
    }
  | {
      type: 'enemy';
      intent: ResolvedIntent;
      /** Attack after weaken. */
      attack: number;
      blocked: number;
      damage: number;
      partyHealth: number;
      enemyBlock: number;
    }
  | { type: 'result'; result: FightResult };

export type OpResult<T> = { ok: true; value: T } | { ok: false; reason: string };
