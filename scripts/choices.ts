// The choice report: which of the party's decisions move the result? It plays the same seeds once with the
// automated party (scripts/play.ts) and once for each decision made carelessly, one at a time (`Decision`), and
// compares runs won, bosses beaten and health lost per fight. A decision whose careless version does as well as
// the normal party, within the noise, is marked "empty". It is a report, never a pass or a fail, and the
// automated party only stands in for a player: an empty decision may show the bot's limits, not the game's.
//
//   npm run sim:choices                        (30 runs a variant, 1 player, pieces can move)
//   npm run sim:choices -- 50 1 keeper         (50 runs a variant, alone as a Keeper)
//   npm run sim:choices -- 50 2 fixed          (two players, pieces stay put)
//
// Arguments as for npm run sim:run. Seats with no class named take the classes in turn.

import type { Mode } from '../src/rules';
import { content } from '../src/rules/content';
import { DECISIONS, playRun } from './play';
import type { Decision, PlayResult } from './play';

const runs = Number(process.argv[2] ?? 30);
const players = Number(process.argv[3] ?? 1);
const extra = process.argv.slice(4);
const mode: Mode = extra.includes('fixed') ? 'fixed' : 'free';
const classes = (extra.find((arg) => arg !== 'fixed') ?? '').split(',').filter(Boolean);
for (const id of classes) if (!content.classes.some((c) => c.id === id)) throw new Error(`No class called "${id}". The classes are: ${content.classes.map((c) => c.id).join(', ')}.`);

/** What each careless variant does instead, for the table's notes. */
const CARELESS: Record<Decision, string> = {
  start: 'starting shop: buys random pieces it can afford from its shelf, no rerolls',
  shop: 'later shops: buys random pieces it can afford',
  rewards: 'rewards: takes a random offer (never skips)',
  path: 'map: a random place, never steering to a rest when hurt',
  arrange: 'arranging: one random arrangement that links, not the best of 60',
  adjust: 'fights: never adjusts',
  events: 'events: always the first choice it can pay for',
};

interface Summary {
  name: string;
  won: number;
  /** Bosses beaten in each run, 0 to 3. */
  bosses: number[];
  /** Health lost in each fight, over every run. */
  lost: number[];
  ms: number;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const variance = (xs: number[]) => {
  const m = mean(xs);
  return xs.length > 1 ? xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1) : 0;
};

function play(careless: Decision | null): Summary {
  const started = Date.now();
  const results: PlayResult[] = [];
  for (let i = 0; i < runs; i++) results.push(playRun(content, { players, mode, classes, careless }, 2000 + i));
  return {
    name: careless ?? 'normal',
    won: results.filter((r) => r.won).length,
    bosses: results.map((r) => r.bosses.filter((b) => b.won).length),
    lost: results.flatMap((r) => r.fights.map((f) => f.lost)),
    ms: Date.now() - started,
  };
}

const who = classes.length > 0 ? classes.join(', ') : content.classes.slice(0, players).map((c) => c.id).join(', ');
console.log(`Which decisions matter: ${runs} runs a variant (seeds 2000-${2000 + runs - 1}), ${players} player(s): ${who}; pieces ${mode === 'fixed' ? 'stay put' : 'can move'}`);
console.error('normal...');
const normal = play(null);
const rows: Summary[] = [];
for (const decision of DECISIONS) {
  console.error(`careless ${decision}...`);
  rows.push(play(decision));
}

const pct = (n: number) => `${Math.round((n * 100) / runs)}%`;
const signed = (x: number, digits = 0) => `${x >= 0 ? '+' : ''}${x.toFixed(digits)}`;
const p0 = normal.won / runs;
console.log('');
console.log('| Variant | Runs won | Change | Noise (2 SE) | Bosses beaten a run | Change | Noise (2 SE) | Health lost a fight | Verdict |');
console.log('|---|---|---|---|---|---|---|---|---|');
console.log(`| normal | ${normal.won} of ${runs} (${pct(normal.won)}) | | | ${mean(normal.bosses).toFixed(2)} | | | ${mean(normal.lost).toFixed(1)} | |`);
for (const row of rows) {
  const p = row.won / runs;
  const diff = (p - p0) * 100;
  // Two standard errors of the difference of two proportions, each from `runs` runs.
  const noise = 2 * Math.sqrt((p0 * (1 - p0) + p * (1 - p)) / runs) * 100;
  const bossDiff = mean(row.bosses) - mean(normal.bosses);
  const bossNoise = 2 * Math.sqrt((variance(row.bosses) + variance(normal.bosses)) / runs);
  const matters = Math.abs(diff) > noise || Math.abs(bossDiff) > bossNoise;
  const verdict = matters ? (diff < 0 || bossDiff < 0 ? 'matters' : 'careless does better') : 'empty (within noise)';
  console.log(
    `| careless ${row.name} | ${row.won} of ${runs} (${pct(row.won)}) | ${signed(diff)} pts | ±${noise.toFixed(0)} pts | ${mean(row.bosses).toFixed(2)} | ${signed(bossDiff, 2)} | ±${bossNoise.toFixed(2)} | ${mean(row.lost).toFixed(1)} | ${verdict} |`,
  );
}
console.log('');
for (const decision of DECISIONS) console.log(`- careless ${decision}: ${CARELESS[decision]}`);
console.log('- normal: the automated party of npm run sim:run (the piece that adds most when tried on its board against a typical enemy, best of 60 arrangements, adjusts two moves ahead, a random path but a rest when below half health, random events but no fights or health costs when hurt)');
console.log(`\nA decision is "empty" when its careless version is within two standard errors of the normal party on both runs won and bosses beaten. Time: ${Math.round((normal.ms + rows.reduce((n, r) => n + r.ms, 0)) / 1000)} s.`);
