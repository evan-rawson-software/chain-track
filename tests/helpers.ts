import { makeBoard, placePiece, playFight, sparkLength } from '../src/rules';
import type { Board, Defs, Effect, EnemyDef, Fight, PieceDef, PieceInstance, Port, Rot, Rules, Side } from '../src/rules';

export const testRules: Rules = {
  boardWidth: 8,
  rowsBase: 2,
  rowsPerPlayer: 2,
  // A flat 20% a point, so the tests' sums stay simple. The real curve is tested on its own.
  chargeSteps: [{ upTo: null, percent: 20 }],
  partyHealthPerPlayer: 30,
  // Each player beyond the first adds the enemy's whole one-player health, as before 2026-12-12.
  enemyHealthExtraPlayerPercent: 100,
  weakenCap: 75,
  exposeCap: 100,
  // Fights with no rounds (2026-12-12): a spark takes at least 4 beats, a stalled fight ends at beat 400, and what a side
  // holds lasts until its spark starts again.
  fight: { leastBeats: 4, mostBeats: 400, lasts: { landed: 1, own: 1 } },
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

const port = (x: number, y: number, side: Side, type: string, kind: 'tab' | 'socket'): Port => ({ x, y, side, type, kind }) as Port;
const piece = (id: string, cells: [number, number][], ports: Port[], effects: Effect[], anchor = false): PieceDef => ({
  id,
  name: id,
  cells,
  ports,
  effects,
  anchor,
});
const ONE: [number, number][] = [[0, 0]];
/** One cell: a socket on the west side, a tab on the east. */
const straight = (a: string, b: string) => [port(0, 0, 'W', a, 'socket'), port(0, 0, 'E', b, 'tab')];
const E = 'ember';

/** A small fixed set, so tests do not move when the real content is tuned. */
export const testDefs: Defs = Object.fromEntries(
  [
    piece('ee', ONE, straight(E, E), [{ kind: 'damage', amount: 10 }]),
    piece('et', ONE, straight(E, 'tide'), [{ kind: 'damage', amount: 10 }]),
    piece('tt', ONE, straight('tide', 'tide'), [{ kind: 'block', amount: 10 }]),
    piece('blk', ONE, straight(E, E), [{ kind: 'block', amount: 10 }]),
    // West socket, south tab.
    piece('bend', ONE, [port(0, 0, 'W', E, 'socket'), port(0, 0, 'S', E, 'tab')], [{ kind: 'damage', amount: 10 }]),
    // West socket, then a north tab and a south tab, in that order.
    piece('fork', ONE, [port(0, 0, 'W', E, 'socket'), port(0, 0, 'N', E, 'tab'), port(0, 0, 'S', E, 'tab')], [{ kind: 'damage', amount: 10 }]),
    // Takes the spark from above, or from below, and passes it east.
    piece('ne', ONE, [port(0, 0, 'N', E, 'socket'), port(0, 0, 'E', E, 'tab')], [{ kind: 'damage', amount: 10 }]),
    piece('se', ONE, [port(0, 0, 'S', E, 'socket'), port(0, 0, 'E', E, 'tab')], [{ kind: 'damage', amount: 10 }]),
    // Two sockets, west and south, and a tab on the east: it can fire twice.
    piece('twin', ONE, [port(0, 0, 'W', E, 'socket'), port(0, 0, 'S', E, 'socket'), port(0, 0, 'E', E, 'tab')], [{ kind: 'damage', amount: 10 }]),
    // Three cells tall with a socket at the top and one at the bottom, both on the west.
    piece('merge', [[0, 0], [0, 1], [0, 2]], [port(0, 0, 'W', E, 'socket'), port(0, 2, 'W', E, 'socket')], [{ kind: 'damage', amount: 10 }]),
    // A socket and nothing else: the spark stops here.
    piece('end', ONE, [port(0, 0, 'W', E, 'socket')], [{ kind: 'damage', amount: 10 }]),
    // Two tabs back to back, for testing what a tab may touch. No spark can reach it, so test runs leave it out (`runPieces`).
    piece('tabs', ONE, [port(0, 0, 'W', E, 'tab'), port(0, 0, 'E', E, 'tab')], [{ kind: 'damage', amount: 10 }]),
    // A block piece that splits the spark: west socket, north and south tabs. The generic piece with two tabs in test runs.
    piece('split', ONE, [port(0, 0, 'W', E, 'socket'), port(0, 0, 'N', E, 'tab'), port(0, 0, 'S', E, 'tab')], [{ kind: 'block', amount: 10 }]),
    // For the spark's spread through a piece (2026-12-12): three cells in a row, in at the west end, with a tab on the
    // far east end listed first and a tab on the north of the socket's own cell. Three cells tall, in at the middle,
    // with a tab at the top and one at the bottom, on the same side.
    piece('tee', [[0, 0], [1, 0], [2, 0]], [port(0, 0, 'W', E, 'socket'), port(2, 0, 'E', E, 'tab'), port(0, 0, 'N', E, 'tab')], [{ kind: 'damage', amount: 10 }]),
    piece('cross', [[0, 0], [0, 1], [0, 2]], [port(0, 1, 'W', E, 'socket'), port(0, 0, 'E', E, 'tab'), port(0, 2, 'E', E, 'tab')], [{ kind: 'damage', amount: 10 }]),
    piece('bar', [[0, 0], [1, 0]], [port(0, 0, 'W', E, 'socket'), port(1, 0, 'E', E, 'tab')], [{ kind: 'damage', amount: 10 }]),
    piece('ell', [[0, 0], [1, 0], [1, 1]], [port(0, 0, 'W', E, 'socket'), port(1, 1, 'S', E, 'tab')], [{ kind: 'damage', amount: 5, hits: 3 }]),
    piece('amp', ONE, straight(E, E), [{ kind: 'charge', amount: 2 }]),
    piece('anchor', ONE, straight(E, E), [{ kind: 'damage', amount: 10 }], true),
    piece('heal', ONE, straight(E, E), [{ kind: 'heal', amount: 10 }]),
    piece('weak', ONE, straight(E, E), [{ kind: 'weaken', amount: 50 }]),
    piece('thorn', ONE, straight(E, E), [{ kind: 'thorns', amount: 2 }]),
    piece('jamc', ONE, straight(E, E), [{ kind: 'jam', line: 'columns' }]),
    piece('jamr', ONE, straight(E, E), [{ kind: 'jam', line: 'rows' }]),
    piece('cutc', ONE, straight(E, E), [{ kind: 'cut', line: 'columns' }]),
    piece('cutr', ONE, straight(E, E), [{ kind: 'cut', line: 'rows' }]),
    // Two cells across, so it stands in two columns.
    piece('jamwide', [[0, 0], [1, 0]], [port(0, 0, 'W', E, 'socket'), port(1, 0, 'E', E, 'tab')], [{ kind: 'jam', line: 'columns' }]),
    piece('pierce', ONE, straight(E, E), [{ kind: 'damage', amount: 10, pierce: true }]),
    piece('leech', ONE, straight(E, E), [{ kind: 'damage', amount: 10, leech: true }]),
    piece('strip', ONE, straight(E, E), [{ kind: 'strip', amount: 8 }]),
    piece('stag', ONE, straight(E, E), [{ kind: 'stagger' }]),
    piece('clr', ONE, straight(E, E), [{ kind: 'clear' }]),
    piece('wild', ONE, straight(E, E), [{ kind: 'damage', amount: 20 }, { kind: 'backlash', amount: 5 }]),
    piece('bash', ONE, straight(E, E), [{ kind: 'bash', amount: 100 }]),
    // Gains block, then bashes with all of its side's block.
    piece('blkbash', ONE, straight(E, E), [{ kind: 'block', amount: 10 }, { kind: 'bash', amount: 100 }]),
    piece('grow', ONE, straight(E, E), [{ kind: 'damage', amount: 10, grow: 3 }]),
    piece('near', ONE, straight(E, E), [{ kind: 'block', amount: 10, near: 4 }]),
    piece('ward', ONE, straight(E, E), [{ kind: 'ward', amount: 1 }]),
    piece('ward2', ONE, straight(E, E), [{ kind: 'ward', amount: 2 }]),
    piece('expo', ONE, straight(E, E), [{ kind: 'expose', amount: 50 }]),
    piece('burn', ONE, straight(E, E), [{ kind: 'burn', amount: 2 }]),
    piece('steal', ONE, straight(E, E), [{ kind: 'steal', amount: 8 }]),
    piece('echo', ONE, straight(E, E), [{ kind: 'echo' }]),
    piece('wnd', ONE, straight(E, E), [{ kind: 'damage', amount: 10, wounded: true }]),
    piece('wblk', ONE, straight(E, E), [{ kind: 'block', amount: 10, wounded: true }]),
    piece('fin', ONE, straight(E, E), [{ kind: 'damage', amount: 10, finish: true }]),
    // Threats (2026-12-12): a smash down the columns or across the rows, a sever each way, a countdown piece and a heavy piece.
    piece('smashc', ONE, straight(E, E), [{ kind: 'smash', amount: 50, line: 'columns' }]),
    piece('smashr', ONE, straight(E, E), [{ kind: 'smash', amount: 50, line: 'rows' }]),
    piece('sevc', ONE, straight(E, E), [{ kind: 'sever', line: 'columns' }]),
    piece('sevr', ONE, straight(E, E), [{ kind: 'sever', line: 'rows' }]),
    { ...piece('fuse2', ONE, straight(E, E), [{ kind: 'damage', amount: 10 }]), fuse: 2 },
    { ...piece('big', ONE, straight(E, E), [{ kind: 'damage', amount: 10 }]), heavy: true },
    // Path-reading pieces (2026-12-12): three set-ups, payoffs that count each thing, and a piece that wants its columns alone.
    piece('ign', ONE, straight(E, E), [{ kind: 'ignite', amount: 5 }]),
    piece('prm', ONE, straight(E, E), [{ kind: 'prime' }]),
    piece('barbp', ONE, straight(E, E), [{ kind: 'barb', amount: 50 }]),
    piece('perburn', ONE, straight(E, E), [{ kind: 'damage', amount: 10, per: { count: 'burn', amount: 5 } }]),
    piece('perblk', ONE, straight(E, E), [{ kind: 'damage', amount: 10, per: { count: 'block', amount: 5 } }]),
    piece('peratk', ONE, straight(E, E), [{ kind: 'block', amount: 10, per: { count: 'attack', amount: 5 } }]),
    piece('persteal', ONE, straight(E, E), [{ kind: 'damage', amount: 10, per: { count: 'steal', amount: 5 } }]),
    piece('perback', ONE, straight(E, E), [{ kind: 'damage', amount: 10, per: { count: 'backlash', amount: 5 } }]),
    piece('perhit', ONE, straight(E, E), [{ kind: 'damage', amount: 10, per: { count: 'hit', amount: 5 } }]),
    piece('pertwice', ONE, straight(E, E), [{ kind: 'damage', amount: 10, per: { count: 'twice', amount: 5 } }]),
    piece('pertwin', ONE, [port(0, 0, 'W', E, 'socket'), port(0, 0, 'S', E, 'socket'), port(0, 0, 'E', E, 'tab')], [{ kind: 'damage', amount: 10, per: { count: 'twice', amount: 5 } }]),
    piece('perwall', ONE, straight(E, E), [{ kind: 'damage', amount: 10, per: { count: 'wall', amount: 5 } }]),
    piece('alone', ONE, straight(E, E), [{ kind: 'damage', amount: 10, alone: true }]),
    // A piece only the test enemy has.
    { ...piece('own', ONE, straight(E, E), [{ kind: 'jam', line: 'columns' }, { kind: 'block', amount: 5 }]), enemy: 'dummy' },
    // A threat only the threat enemy has: a smash across the rows that ends its branch, so it can always be moved.
    { ...piece('ownsmash', ONE, [port(0, 0, 'W', E, 'socket')], [{ kind: 'smash', amount: 50, line: 'rows' }]), enemy: 'threat' },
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
 * One player: 8 by 4, spark enters at 0,1. Two players: 8 by 6, spark enters at 0,2.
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
 * `leastBeats` long (4), as in most tests, each side fires once, as in a round before.
 */
export function firstSparks(f: Fight, defs: Defs = testDefs, rules: Rules = testRules) {
  return playFight(f, defs, rules, Math.max(sparkLength(f.board, defs, rules), sparkLength(f.foe, defs, rules)));
}
