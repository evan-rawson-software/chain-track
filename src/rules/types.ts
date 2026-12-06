// Shared data types for the rules. No DOM, no browser APIs, no wall clock:
// everything here is plain data so the rules can be ported or run headless.

export type Connector = 'ember' | 'tide' | 'gale';

export const CONNECTORS: Connector[] = ['ember', 'tide', 'gale'];

/** What a piece does when it fires. Amounts are scaled by Charge unless noted. */
export type Effect =
  | { kind: 'damage'; amount: number; hits?: number }
  | { kind: 'block'; amount: number }
  | { kind: 'heal'; amount: number }
  /** Lowers the enemy's attack this round. */
  | { kind: 'weaken'; amount: number }
  /** Adds extra Charge for the pieces after this one. Not scaled. */
  | { kind: 'charge'; amount: number };

export interface PieceDef {
  id: string;
  name: string;
  /** How many slots the piece takes. */
  length: number;
  /** Connector on the left end and on the right end. */
  left: Connector;
  right: Connector;
  effects: Effect[];
  /** An anchored piece ignores jams. */
  anchor?: boolean;
}

export interface Rules {
  /** Slots in each player's section. */
  sectionLength: number;
  /** Adjustments each player may make between rounds. */
  adjustmentsPerRound: number;
  /** Each point of Charge adds this many percent to a piece's amounts. */
  chargePercent: number;
  /** Shared party health is this times the number of players. */
  partyHealthPerPlayer: number;
  /** How many pieces of each length a player is dealt, keyed by length. */
  deal: Record<string, number>;
}

/** One piece a player owns. Several instances can share a definition. */
export interface PieceInstance {
  uid: string;
  def: string;
  owner: number;
}

export interface SectionState {
  /** Pieces on the track: uid and the local slot (0-based) the piece starts at. */
  placed: { uid: string; start: number }[];
  /** Spare pieces, not on the track. */
  bench: string[];
}

export interface Board {
  sectionLength: number;
  pieces: Record<string, PieceInstance>;
  /** One section per player, in play order. */
  sections: SectionState[];
}

export type Defs = Record<string, PieceDef>;

/** Which sections a slot-targeting intent lands on. */
export type SectionTarget = 'all' | 'rotate';

/** An enemy move as written in content. Attack and guard are per player. */
export interface Intent {
  name: string;
  attack?: number;
  guard?: number;
  /** Pieces touching these local slots (0-based) do not fire this round. */
  jam?: { slots: number[]; sections: SectionTarget };
  /**
   * Charge resets where two pieces meet just after these local slots (0-based).
   * The last slot of a section means the seam to the next section.
   * A single piece lying across the cut is not affected.
   */
  sever?: { after: number[]; sections: SectionTarget };
  /** The party takes this much damage for every hit it lands this round. */
  thorns?: number;
  /** The enemy takes double damage this round. */
  exposed?: boolean;
}

export interface EnemyDef {
  id: string;
  name: string;
  blurb: string;
  healthPerPlayer: number;
  /** Played in order, then repeated. */
  intents: Intent[];
  /** Each time the list repeats, attacks grow by this much per player. */
  ramp: number;
}

/** An intent with its numbers worked out for this fight and round. */
export interface ResolvedIntent {
  name: string;
  attack: number;
  guard: number;
  /** Global slot indexes that are jammed. */
  jammed: number[];
  /** Global slot indexes k: Charge resets between slot k and slot k + 1. */
  cuts: number[];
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
}

/** What one effect of a piece came to once Charge was applied. */
export interface EffectResult {
  kind: Effect['kind'];
  /** Amount per hit, after Charge. */
  value: number;
  hits: number;
}

/** One piece's part in the chain, before the enemy's health and block are involved. */
export interface ChainStep {
  uid: string;
  /** Global slot the piece starts at. */
  slot: number;
  fired: boolean;
  /** Why it did not fire. */
  skipped?: 'jam';
  /** Charge the piece fired with. */
  charge: number;
  /** True when the run was broken just before this piece. */
  broke?: 'gap' | 'cut' | 'jam';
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
