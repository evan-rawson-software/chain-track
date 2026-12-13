// A rough check of a whole run. An automated party (scripts/play.ts) climbs the three floors,
// taking a random path up each floor's map (but resting when it is hurt),
// arranging before each fight, which then plays to its end. It shows
// how often a run is won, how many runs reach and beat each boss, where runs
// end, how long fights last along the run and how full the board gets.
//
//   npm run sim:run                 (30 runs, 2 players, pieces can move)
//   npm run sim:run -- 60 4 fixed   (60 runs, 4 players, pieces stay put)
//   npm run sim:run -- 60 1 keeper  (60 runs alone as a Keeper; "keeper,weaver" names the first two seats)
//
// Seats with no class named take the classes in turn.

import { floorCount } from '../src/rules';
import type { Mode } from '../src/rules';
import { content } from '../src/rules/content';
import { PIECE_BEAT } from '../src/ui/stage/director';
import { playRun } from './play';
import type { FightNote } from './play';

const runs = Number(process.argv[2] ?? 30);
const players = Number(process.argv[3] ?? 2);
const extra = process.argv.slice(4);
const mode: Mode = extra.includes('fixed') ? 'fixed' : 'free';
const classes = (extra.find((arg) => arg !== 'fixed') ?? '').split(',').filter(Boolean);
for (const id of classes) if (!content.classes.some((c) => c.id === id)) throw new Error(`No class called "${id}". The classes are: ${content.classes.map((c) => c.id).join(', ')}.`);

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0).toFixed(1);
const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : 0);
const results = Array.from({ length: runs }, (_, i) => playRun(content, { players, mode, classes }, 2000 + i));
const won = results.filter((r) => r.won);
const floors = floorCount(content);
const stops = content.run.map.stops;

console.log(`${runs} runs, ${players} player(s): ${results[0].classes.join(', ')}; pieces ${mode === 'fixed' ? 'stay put' : 'can move'}\n`);
console.log(`Runs won: ${won.length} of ${runs} (${Math.round((won.length * 100) / runs)}%)`);
console.log('\nboss  reached  beat   rows  board cells  owned cells  on the board');
for (let b = 0; b < floors; b++) {
  const here = results.map((r) => r.bosses[b]).filter(Boolean);
  if (here.length === 0) {
    console.log(String(b + 1).padStart(4), '      0      0');
    continue;
  }
  const cells = avg(here.map((x) => x.boardCells));
  console.log(
    String(b + 1).padStart(4),
    String(here.length).padStart(8),
    String(here.filter((x) => x.won).length).padStart(6),
    avg(here.map((x) => x.rows)).padStart(6),
    cells.padStart(12),
    `${avg(here.map((x) => x.owned))} (${Math.round((Number(avg(here.map((x) => x.owned))) * 100) / Number(cells))}%)`.padStart(12),
    `${avg(here.map((x) => x.placed))} (${Math.round((Number(avg(here.map((x) => x.placed))) * 100) / Number(cells))}%)`.padStart(13),
  );
}
const ends = results.filter((r) => !r.won).map((r) => `${r.floor}-${r.stop > stops ? 'boss' : r.stop}`);
console.log(`Where lost runs ended (floor-stop): ${[...new Set(ends)].sort().map((e) => `${e}: ${ends.filter((x) => x === e).length}`).join(', ') || 'none'}\n`);
console.log(`Health left after a win: ${avg(won.map((r) => r.health))} of ${avg(won.map((r) => r.maxHealth))}`);
const bought = results.flatMap((r) => r.start.bought);
const spread = [...new Set(bought)].sort((a, b) => a - b).map((n) => `${n}: ${bought.filter((b) => b === n).length}`).join(', ');
console.log(`Starting shop: ${avg(bought)} pieces bought a player (${spread}), ${avg(results.map((r) => r.start.rerolls / players))} rerolls a player, ${avg(results.map((r) => r.start.coinsLeft))} coins left`);
const firsts = results.map((r) => r.fights[0]).filter(Boolean);
const lasts = results.map((r) => r.fights[r.fights.length - 1]).filter(Boolean);
console.log(
  `Pieces the spark reaches as a fight begins: first fight ${avg(firsts.map((f) => f.connected))} of ${avg(firsts.map((f) => f.owned))} owned, last fight ${avg(lasts.map((f) => f.connected))} of ${avg(lasts.map((f) => f.owned))}`,
);
console.log(`At the end: ${avg(results.map((r) => r.pieces / players))} pieces a player, ${avg(results.map((r) => r.cells))} cells owned for a board of ${avg(results.map((r) => r.boardCells))}, board ${avg(results.map((r) => r.fill))}% full in the last fight, ${avg(results.map((r) => r.coins))} coins unspent\n`);
const secs = (f: FightNote) => (f.beats * PIECE_BEAT) / 1000;
console.log('floor  stops  fights  won   seconds  health lost');
// Each floor in three parts: stops 1-4, stops 5-8 and its boss.
const parts: [string, number, number][] = [['1-4', 1, 4], [`5-${stops}`, 5, stops], ['boss', stops + 1, stops + 1]];
for (let floor = 1; floor <= floors; floor++) for (const [name, from, to] of parts) {
  const here = results.flatMap((r) => r.fights.filter((f) => f.floor === floor && f.stop >= from && f.stop <= to));
  if (here.length === 0) continue;
  console.log(
    String(floor).padStart(5),
    name.padStart(6),
    String(here.length).padStart(7),
    `${Math.round((here.filter((f) => f.won).length * 100) / here.length)}%`.padStart(5),
    avg(here.map(secs)).padStart(8),
    avg(here.map((f) => f.lost)).padStart(11),
  );
}
for (const kind of ['fight', 'elite', 'boss']) {
  const here = results.flatMap((r) => r.fights.filter((f) => f.kind === kind));
  if (here.length === 0) continue;
  const share = (n: number) => `${Math.round((n * 100) / here.length)}%`;
  console.log(
    `${kind}: ${here.length} fights, ${share(here.filter((f) => f.won).length)} won, ${avg(here.map(secs))} s (median ${median(here.map(secs)).toFixed(1)}), ` +
      `${avg(here.map((f) => f.sparks))} party sparks and ${avg(here.map((f) => f.foeSparks))} enemy sparks, fatigue started in ${share(here.filter((f) => f.fatigue).length)} and dealt the last blow in ${share(here.filter((f) => f.fatigueDecided).length)}`,
  );
}
console.log('\nenemy            fights  won   seconds  health lost  its pieces');
for (const enemy of content.enemies) {
  const here = results.flatMap((r) => r.fights.filter((f) => f.enemy === enemy.id));
  if (here.length === 0) continue;
  console.log(
    enemy.name.padEnd(16),
    String(here.length).padStart(6),
    `${Math.round((here.filter((f) => f.won).length * 100) / here.length)}%`.padStart(5),
    avg(here.map(secs)).padStart(8),
    avg(here.map((f) => f.lost)).padStart(11),
    avg(here.map((f) => f.foe)).padStart(8),
  );
}
