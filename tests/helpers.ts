import { makeBoard, placePiece, playFight, sparkLength } from '../src/rules';
import type { Board, Defs, Effect, EnemyDef, Fight, PieceDef, PieceInstance, Port, Rot, Rules } from '../src/rules';

export const testRules: Rules = {
  boardWidth: 12,
  rowsBase: 2,
  rowsPerPlayer: 2,
  // A flat 20% a point, so the tests' sums stay simple. The real curve is tested on its own.
  chargeSteps: [{ upTo: null, percent: 20 }],
  partyHealthPerPlayer: 30,
  // Each player beyond the first adds the enemy's whole one-player health, as before 2026-12-12.
  enemyHealthExtraPlayerPercent: 100,
  weakenCap: 75,
  exposeCap: 100,
  // Fights with no rounds (2026-12-12): a spark takes at least 8 beats (most test pieces are two cells since
  // 2026-12-13, and a row of four of them takes 8), a stalled fight ends at beat 400, and what a side
  // holds lasts until its spark starts again.
  fight: { leastBeats: 8, mostBeats: 400, lasts: { landed: 1, own: 1 } },
  // Two of the same ordinary piece, as before 2026-12-11, so the older tests mean what they meant. Tests of the one-copy rule set 1.
  foe: { piecesPerExtraPlayer: 2, strengthPerExtraPlayerPercent: 0, copies: 2 },
  deal: { '1': 3, '2': 2, '3': 1, '4': 1 },
  rare: { percent: 0, perCell: 6, cornerPercent: 8, socketPercent: 40, tabBonusPercent: { '0': 75, '1': 0, '2': -30, '3': -50 }, cap: 120 },
  connectors: {
    generic: { ember: 1, tide: 1, gale: 1 },
    effects: [
      { kinds: ['damage', 'bash'], weights: { ember: 2, tide: 1, gale: 1 } },
      { kinds: ['block', 'ward'], weights: { ember: 1, tide: 2, gale: 1 } },
    ],
    otherEffects: { ember: 1, tide: 1, gale: 2 },
    tries: 60,
    shelfTries: 40,
  },
};

/** No fatigue in any tier, so the older tests mean what they meant. Tests of fatigue set the beat it starts at. */
export const noFatigue = { fromBeat: { normal: 0, elite: 0, boss: 0 }, everyBeats: 6, percent: 5, percentPerTick: 5 };

const port = (x: number, y: number, type: string, kind: 'tab' | 'socket'): Port => ({ x, y, type, kind }) as Port;
const piece = (id: string, cells: [number, number][], ports: Port[], effects: Effect[], anchor = false): PieceDef => ({
  id,
  name: id,
  cells,
  ports,
  effects,
  anchor,
});
const ONE: [number, number][] = [[0, 0]];
/**
 * Tabs and sockets as whole squares (2026-12-13). Most test pieces are two cells across: a socket square at the
 * handle and a tab square east of it, so a row of them passes the spark east, a piece every two columns.
 */
const TWO: [number, number][] = [[0, 0], [1, 0]];
const straight = (a: string, b: string) => [port(0, 0, a, 'socket'), port(1, 0, b, 'tab')];
const E = 'ember';
/** Three cells down, in by the middle, with a tab square above it and one below, in that order. */
const DOWN3: [number, number][] = [[0, 0], [0, -1], [0, 1]];
const forked = (): Port[] => [port(0, 0, E, 'socket'), port(0, -1, E, 'tab'), port(0, 1, E, 'tab')];

/** A small fixed set, so tests do not move when the real content is tuned. */
export const testDefs: Defs = Object.fromEntries(
  [
    piece('ee', TWO, straight(E, E), [{ kind: 'damage', amount: 10 }]),
    piece('et', TWO, straight(E, 'tide'), [{ kind: 'damage', amount: 10 }]),
    piece('tt', TWO, straight('tide', 'tide'), [{ kind: 'block', amount: 10 }]),
    piece('blk', TWO, straight(E, E), [{ kind: 'block', amount: 10 }]),
    // Two cells down: a socket square at the top, a tab square below it.
    piece('bend', [[0, 0], [0, 1]], [port(0, 0, E, 'socket'), port(0, 1, E, 'tab')], [{ kind: 'damage', amount: 10 }]),
    // Three cells down, in by the middle, then a tab square at the top and one at the bottom, in that order.
    piece('fork', DOWN3, forked(), [{ kind: 'damage', amount: 10 }]),
    // Two socket squares side by side (down) and a tab square east of the top one: it can fire twice.
    piece('twin', [[0, 0], [0, 1], [1, 0]], [port(0, 0, E, 'socket'), port(0, 1, E, 'socket'), port(1, 0, E, 'tab')], [{ kind: 'damage', amount: 10 }]),
    // A hook: a socket square, and below it and to the west a tab square, to bring the spark back round.
    piece('hook', [[0, 0], [0, 1], [-1, 1]], [port(0, 0, E, 'socket'), port(-1, 1, E, 'tab')], [{ kind: 'damage', amount: 10 }]),
    // Three cells tall with a socket square at the top and one at the bottom (a test piece: not side by side).
    piece('merge', [[0, 0], [0, 1], [0, 2]], [port(0, 0, E, 'socket'), port(0, 2, E, 'socket')], [{ kind: 'damage', amount: 10 }]),
    // A socket and nothing else, one cell: the spark stops here.
    piece('end', ONE, [port(0, 0, E, 'socket')], [{ kind: 'damage', amount: 10 }]),
    // Two tab squares and no socket, for testing what a tab may touch. No spark can reach it, so test runs leave it out (`runPieces`).
    piece('tabs', TWO, [port(0, 0, E, 'tab'), port(1, 0, E, 'tab')], [{ kind: 'damage', amount: 10 }]),
    // A block piece that splits the spark, like "fork". The generic piece with two tabs in test runs.
    piece('split', DOWN3, forked(), [{ kind: 'block', amount: 10 }]),
    // For the spark's spread through a piece (2026-12-12): three cells in a row, in at the west end, with a tab
    // square at the east end listed first, and a fourth cell above the socket square that is a tab square too.
    // Three cells tall, in at the middle, with a tab square at the top and one at the bottom.
    piece('tee', [[0, 0], [1, 0], [2, 0], [0, -1]], [port(0, 0, E, 'socket'), port(2, 0, E, 'tab'), port(0, -1, E, 'tab')], [{ kind: 'damage', amount: 10 }]),
    piece('cross', DOWN3, forked(), [{ kind: 'damage', amount: 10 }]),
    piece('bar', [[0, 0], [1, 0], [2, 0]], [port(0, 0, E, 'socket'), port(2, 0, E, 'tab')], [{ kind: 'damage', amount: 10 }]),
    piece('ell', [[0, 0], [1, 0], [1, 1]], [port(0, 0, E, 'socket'), port(1, 1, E, 'tab')], [{ kind: 'damage', amount: 5, hits: 3 }]),
    piece('amp', TWO, straight(E, E), [{ kind: 'charge', amount: 2 }]),
    piece('anchor', TWO, straight(E, E), [{ kind: 'damage', amount: 10 }], true),
    piece('heal', TWO, straight(E, E), [{ kind: 'heal', amount: 10 }]),
    piece('weak', TWO, straight(E, E), [{ kind: 'weaken', amount: 50 }]),
    piece('thorn', TWO, straight(E, E), [{ kind: 'thorns', amount: 2 }]),
    piece('jamc', TWO, straight(E, E), [{ kind: 'jam', line: 'columns' }]),
    piece('jamr', TWO, straight(E, E), [{ kind: 'jam', line: 'rows' }]),
    piece('cutc', TWO, straight(E, E), [{ kind: 'cut', line: 'columns' }]),
    piece('cutr', TWO, straight(E, E), [{ kind: 'cut', line: 'rows' }]),
    // Three cells across, so it stands in three columns.
    piece('jamwide', [[0, 0], [1, 0], [2, 0]], [port(0, 0, E, 'socket'), port(2, 0, E, 'tab')], [{ kind: 'jam', line: 'columns' }]),
    piece('pierce', TWO, straight(E, E), [{ kind: 'damage', amount: 10, pierce: true }]),
    piece('leech', TWO, straight(E, E), [{ kind: 'damage', amount: 10, leech: true }]),
    piece('strip', TWO, straight(E, E), [{ kind: 'strip', amount: 8 }]),
    piece('stag', TWO, straight(E, E), [{ kind: 'stagger' }]),
    piece('clr', TWO, straight(E, E), [{ kind: 'clear' }]),
    piece('wild', TWO, straight(E, E), [{ kind: 'damage', amount: 20 }, { kind: 'backlash', amount: 5 }]),
    piece('bash', TWO, straight(E, E), [{ kind: 'bash', amount: 100 }]),
    // Gains block, then bashes with all of its side's block.
    piece('blkbash', TWO, straight(E, E), [{ kind: 'block', amount: 10 }, { kind: 'bash', amount: 100 }]),
    piece('grow', TWO, straight(E, E), [{ kind: 'damage', amount: 10, grow: 3 }]),
    piece('near', TWO, straight(E, E), [{ kind: 'block', amount: 10, near: 4 }]),
    piece('ward', TWO, straight(E, E), [{ kind: 'ward', amount: 1 }]),
    piece('ward2', TWO, straight(E, E), [{ kind: 'ward', amount: 2 }]),
    piece('expo', TWO, straight(E, E), [{ kind: 'expose', amount: 50 }]),
    piece('burn', TWO, straight(E, E), [{ kind: 'burn', amount: 2 }]),
    piece('steal', TWO, straight(E, E), [{ kind: 'steal', amount: 8 }]),
    piece('echo', TWO, straight(E, E), [{ kind: 'echo' }]),
    piece('wnd', TWO, straight(E, E), [{ kind: 'damage', amount: 10, wounded: true }]),
    piece('wblk', TWO, straight(E, E), [{ kind: 'block', amount: 10, wounded: true }]),
    piece('fin', TWO, straight(E, E), [{ kind: 'damage', amount: 10, finish: true }]),
    // Threats (2026-12-12): a smash down the columns or across the rows, a sever each way, a countdown piece and a heavy piece.
    piece('smashc', TWO, straight(E, E), [{ kind: 'smash', amount: 50, line: 'columns' }]),
    piece('smashr', TWO, straight(E, E), [{ kind: 'smash', amount: 50, line: 'rows' }]),
    piece('sevc', TWO, straight(E, E), [{ kind: 'sever', line: 'columns' }]),
    piece('sevr', TWO, straight(E, E), [{ kind: 'sever', line: 'rows' }]),
    { ...piece('fuse2', TWO, straight(E, E), [{ kind: 'damage', amount: 10 }]), fuse: 2 },
    { ...piece('big', TWO, straight(E, E), [{ kind: 'damage', amount: 10 }]), heavy: true },
    // Path-reading pieces (2026-12-12): three set-ups, payoffs that count each thing, and a piece that wants its columns alone.
    piece('ign', TWO, straight(E, E), [{ kind: 'ignite', amount: 5 }]),
    piece('prm', TWO, straight(E, E), [{ kind: 'prime' }]),
    piece('barbp', TWO, straight(E, E), [{ kind: 'barb', amount: 50 }]),
    piece('perburn', TWO, straight(E, E), [{ kind: 'damage', amount: 10, per: { count: 'burn', amount: 5 } }]),
    piece('perblk', TWO, straight(E, E), [{ kind: 'damage', amount: 10, per: { count: 'block', amount: 5 } }]),
    piece('peratk', TWO, straight(E, E), [{ kind: 'block', amount: 10, per: { count: 'attack', amount: 5 } }]),
    piece('persteal', TWO, straight(E, E), [{ kind: 'damage', amount: 10, per: { count: 'steal', amount: 5 } }]),
    piece('perback', TWO, straight(E, E), [{ kind: 'damage', amount: 10, per: { count: 'backlash', amount: 5 } }]),
    piece('perhit', TWO, straight(E, E), [{ kind: 'damage', amount: 10, per: { count: 'hit', amount: 5 } }]),
    piece('pertwice', TWO, straight(E, E), [{ kind: 'damage', amount: 10, per: { count: 'twice', amount: 5 } }]),
    piece('pertwin', [[0, 0], [0, 1], [1, 0]], [port(0, 0, E, 'socket'), port(0, 1, E, 'socket'), port(1, 0, E, 'tab')], [{ kind: 'damage', amount: 10, per: { count: 'twice', amount: 5 } }]),
    piece('perwall', TWO, straight(E, E), [{ kind: 'damage', amount: 10, per: { count: 'wall', amount: 5 } }]),
    piece('alone', TWO, straight(E, E), [{ kind: 'damage', amount: 10, alone: true }]),
    // A piece only the test enemy has.
    { ...piece('own', TWO, straight(E, E), [{ kind: 'jam', line: 'columns' }, { kind: 'block', amount: 5 }]), enemy: 'dummy' },
    // A threat only the threat enemy has: a smash across the rows that ends its branch, so it can always be moved.
    { ...piece('ownsmash', ONE, [port(0, 0, E, 'socket')], [{ kind: 'smash', amount: 50, line: 'rows' }]), enemy: 'threat' },
  ].map((p) => [p.id, p]),
);

/** The test pieces for threats, the spark timers and the spark's spread, left out of test runs so the older run tests deal and sell what they always did. */
const THREAT_PIECES = ['tee', 'cross', 'smashc', 'smashr', 'sevc', 'sevr', 'fuse2', 'big',
  // And the path-reading pieces (2026-12-12), for the same reason.
  'ign', 'prm', 'barbp', 'perburn', 'perblk', 'peratk', 'persteal', 'perback', 'perhit', 'pertwice', 'pertwin', 'perwall', 'alone'];

/**
 * The pieces a test run deals, sells and finds: every test piece but an enemy's own, and but "tabs", which no spark
 * can reach. So a starting shelf's piece with two tabs can link up ("split", or a class's "fork"), and a shelf seldom
 * needs its connectors rolled again.
 */
export const runPieces: PieceDef[] = Object.values(testDefs).filter((p) => !p.enemy && p.id !== 'tabs' && !THREAT_PIECES.includes(p.id));

/** An enemy whose own piece is "own" and which builds from a few plain ember pieces. */
export function testEnemy(healthPerPlayer = 1000, pieces = 3, id = 'dummy', tier?: EnemyDef['tier']): EnemyDef {
  return {
    id,
    name: id,
    tier,
    healthPerPlayer,
    pieces,
    unique: [{ ...testDefs.own, enemy: id }],
    pool: ['ee', 'blk', 'bend', 'fork', 'bar', 'end', 'heal'],
  };
}

/**
 * Build a board for `players` from entries like "ee@0,1", "bend#2@3,1:1" or "2.tt":
 *   [player.]name[@x,y[:turns]]
 * The name is the uid; the part before "#" is the piece. With no "@" the piece
 * starts on its owner's bench. x,y is where the piece's handle goes.
 * One player: 12 by 4, spark enters at 0,1. Two players: 12 by 6, spark enters at 0,2.
 */
export function board(players: number, entries: string[], defs: Defs = testDefs): Board {
  const hands: PieceInstance[][] = Array.from({ length: players }, () => []);
  const todo: { uid: string; x: number; y: number; rot: Rot }[] = [];
  for (const entry of entries) {
    const m = /^(?:(\d)\.)?([^@]+)(?:@(\d+),(\d+)(?::(\d))?)?$/.exec(entry);
    if (!m) throw new Error(`Bad test entry ${entry}`);
    const owner = m[1] ? Number(m[1]) - 1 : 0;
    const uid = m[2];
    hands[owner].push({ uid, def: uid.split('#')[0], owner });
    if (m[3] !== undefined) todo.push({ uid, x: Number(m[3]), y: Number(m[4]), rot: Number(m[5] ?? 0) as Rot });
  }
  let b = makeBoard(testRules, hands);
  for (const t of todo) {
    const r = placePiece(b, defs, t.uid, t.x, t.y, t.rot);
    if (!r.ok) throw new Error(`Bad test layout: ${r.reason}`);
    b = r.value;
  }
  return b;
}

/**
 * The first spark of each side of a fight (2026-12-12: fights have no rounds; each side's spark starts again on its
 * own timer): the fight played until the longer of the two first sparks has finished. With both boards' paths at most
 * `leastBeats` long (8), as in most tests, each side fires once, as in a round before.
 */
export function firstSparks(f: Fight, defs: Defs = testDefs, rules: Rules = testRules) {
  return playFight(f, defs, rules, Math.max(sparkLength(f.board, defs, rules), sparkLength(f.foe, defs, rules)));
}
