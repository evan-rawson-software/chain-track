// Whole runs with the real content, played by the automated party (scripts/play.ts), with every rule below
// checked after every action. Used by tests/runs.full.test.ts (about 20 runs to the end) and by one short run
// in the fast set (tests/runs.test.ts). No outcome is stored: the owner retunes daily, so a run is compared only
// with its own replay.

import { expect } from 'vitest';
import { applyAction, createRun, fightAtStart, findProblem, handleOf, isThreat, mayTake, onBoard, placePiece, playFight, runDefs } from '../src/rules';
import type { Action, Board, Content, Defs, Run } from '../src/rules';
import { playRun } from '../scripts/play';
import type { PlayOptions, PlayResult } from '../scripts/play';

/** Every value is one JSON keeps as it is: finite numbers, strings, booleans, null, plain arrays and objects. Undefined only as an object's field. */
function jsonProblem(value: unknown, at: string): string | null {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? null : `${at} is ${value}`;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      if (value[i] === undefined) return `${at}[${i}] is undefined`;
      const p = jsonProblem(value[i], `${at}[${i}]`);
      if (p) return p;
    }
    return null;
  }
  if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      const p = jsonProblem(v, `${at}.${k}`);
      if (p) return p;
    }
    return null;
  }
  return `${at} is not plain data (${typeof value})`;
}

/** A legal board: nothing overlaps or sticks out, every tab rule holds, and each placed piece also fits on its own on an empty copy. */
function boardProblem(board: Board, defs: Defs, name: string): string | null {
  const problem = findProblem(board, defs);
  if (problem) return `${name}: ${problem}`;
  const empty: Board = { ...board, placed: [], benches: board.benches.map(() => []) };
  for (const p of board.placed) {
    const at = handleOf(board, defs, p.uid)!;
    const alone = placePiece(empty, defs, p.uid, at.x, at.y, p.rot);
    if (!alone.ok) return `${name}: ${p.uid} does not fit on an empty board where it stands: ${alone.reason}`;
  }
  return null;
}

/** What is wrong with the run after an action, or null. */
export function runProblem(content: Content, run: Run): string | null {
  const defs = runDefs(run, content);
  const json = jsonProblem(run, 'run');
  if (json) return json;
  const boards: [Board, string][] = [[run.board, "the party's board"]];
  if (run.encounter) boards.push([run.encounter.foe, "the enemy's opening board"]);
  if (run.fight) boards.push([run.fight.board, "the party's board in the fight"], [run.fight.foe, "the enemy's board in the fight"]);
  for (const [board, name] of boards) {
    for (const piece of Object.values(board.pieces)) if (!defs[piece.def]) return `${name}: piece ${piece.uid} names ${piece.def}, which runDefs does not know`;
    const problem = boardProblem(board, defs, name);
    if (problem) return problem;
  }
  // Before and in a fight, the enemy's board is the party's size, rows gained included. (After a boss the party's
  // board has grown, and the fight just finished keeps its own size until the next one.)
  for (const [board, name] of run.phase === 'arrange' || run.phase === 'fight' ? boards.slice(1) : []) {
    if (board.width !== run.board.width || board.height !== run.board.height) return `${name} is ${board.width} by ${board.height}, the party's ${run.board.width} by ${run.board.height}`;
  }
  for (const [i, coins] of run.purses.entries()) if (!Number.isInteger(coins) || coins < 0) return `Player ${i + 1} has ${coins} coins`;
  if (run.health < 0 || run.health > run.maxHealth) return `health ${run.health} of ${run.maxHealth}`;
  if (run.fight) {
    const { party, enemy } = run.fight;
    if (party.health < 0 || party.health > party.maxHealth || party.maxHealth !== run.maxHealth) return `health in the fight ${party.health} of ${party.maxHealth}`;
    if (enemy.health < 0 || enemy.health > enemy.maxHealth) return `the enemy's health ${enemy.health} of ${enemy.maxHealth}`;
  }
  for (const piece of Object.values(run.board.pieces)) {
    if (!mayTake(run, content, piece.def, piece.owner)) return `Player ${piece.owner + 1} (${run.classes[piece.owner]}) owns ${piece.def}, another class's piece`;
  }
  // Threats (2026-12-12): none on an enemy's board in a run's first fights, where the big plain hit is instead; later,
  // no more of its own threats than its tier keeps; and every countdown between 0 and its whole length.
  if (run.encounter) {
    const keeps = run.encounter.early ? 0 : content.rules.foe.threats?.[run.encounter.tier] ?? 0;
    const big = content.run.earlyFights.bigHit?.id;
    for (const [board, name] of boards.filter(([, name]) => name.startsWith("the enemy's"))) {
      const own = onBoard(board, defs).filter((p) => isThreat(p.def) && p.def.enemy !== undefined);
      if (run.encounter.early && onBoard(board, defs).some((p) => isThreat(p.def))) return `${name} has a threat in one of the run's first fights`;
      if (keeps > 0 && own.length > keeps) return `${name} has ${own.length} threats of its own, more than the ${keeps} its tier keeps`;
      if (run.encounter.early && big && board.placed.length > 0 && !onBoard(board, defs).some((p) => p.def.heavy)) return `${name} has no big plain hit in one of the run's first fights`;
    }
  }
  // A fight with no rounds (2026-12-12): the rules play it to its end as it starts, so a run never holds one still going;
  // nothing on either board changed in it; and played again from its start it comes out the same (a saved or sent fight).
  const fight = run.fight;
  if (fight) {
    if (fight.result === 'ongoing') return 'the run holds a fight that is still going';
    if (!Number.isInteger(fight.beats) || fight.beats! < 0 || fight.beats! > content.rules.fight.mostBeats) return `the fight ended at beat ${fight.beats}`;
    if (!fight.sparks || fight.sparks.party < 1 || fight.sparks.foe < 1) return 'the fight does not say how many sparks each side had';
    if (run.encounter && JSON.stringify(fight.foe) !== JSON.stringify(run.encounter.foe)) return "the enemy's board changed from the one the party was shown";
    const again = playFight(fightAtStart(fight), defs, content.rules).fight;
    if (JSON.stringify(again) !== JSON.stringify(fight)) return 'the fight comes out differently when it is played again from its start';
  }
  // A floor (2026-12-12): the stops the rules ask for (six), then the boss alone; the stop before the boss always a rest or a shop.
  const stops = content.run.map.stops;
  if (run.map.stops.length > 0) {
    if (run.map.stops.length !== stops + 1) return `floor ${run.floor}'s map has ${run.map.stops.length - 1} stops, not ${stops}`;
    if (run.map.stops[stops].length !== 1 || run.map.stops[stops][0].kind !== 'boss') return `floor ${run.floor}'s map does not end in its boss alone`;
    if (!run.map.stops[stops - 1].every((n) => n.kind === 'rest' || n.kind === 'shop')) return `floor ${run.floor}'s stop before the boss is not all rests and shops`;
  }
  const offered = [...(run.shop?.stock ?? []).flatMap((item) => (item ? [item.def] : [])), ...(run.offers ?? []).flatMap((list) => list ?? []), ...(run.encounter?.rare ? [run.encounter.rare] : [])];
  for (const id of offered) if (!defs[id]) return `${id} is offered, and runDefs does not know it`;
  return null;
}

export interface Checked {
  result: PlayResult;
  steps: number;
}

/**
 * Play a run with every rule checked after every action, and the same action applied to a JSON copy of the run
 * before it giving the same run (what saving and playing online rely on). Then replay the recorded actions on a
 * fresh run from the same seed and compare.
 */
export function playChecked(content: Content, options: Omit<PlayOptions, 'onStep'>, seed: number): Checked {
  const where = `seed ${seed}, ${options.players} player(s), ${options.mode}, ${(options.classes ?? []).join(',') || 'classes in turn'}`;
  const first = runProblem(content, createRun(content, options.players, seed, options.mode, options.classes));
  if (first) throw new Error(`${where}, the new run: ${first}`);
  const onStep = (before: Run, action: Action, after: Run, step: number) => {
    const problem = runProblem(content, after);
    if (problem) throw new Error(`${where}, after action ${step + 1} (${JSON.stringify(action)}): ${problem}`);
    const copy = applyAction(JSON.parse(JSON.stringify(before)) as Run, content, action);
    if (!copy.ok || JSON.stringify(copy.value.run) !== JSON.stringify(after)) {
      throw new Error(`${where}, action ${step + 1} (${JSON.stringify(action)}) gave a different run when applied to a JSON copy of the run`);
    }
  };
  const result = playRun(content, { ...options, onStep }, seed);
  let replay = createRun(content, options.players, seed, options.mode, options.classes);
  for (const [i, action] of result.actions.entries()) {
    const r = applyAction(replay, content, action);
    if (!r.ok) throw new Error(`${where}: replaying action ${i + 1} (${JSON.stringify(action)}) was refused: ${r.reason}`);
    replay = r.value.run;
  }
  expect(JSON.stringify(replay), `${where}: the replay of ${result.actions.length} actions`).toBe(JSON.stringify(result.run));
  // The recorded actions are plain data too.
  expect(JSON.parse(JSON.stringify(result.actions))).toEqual(result.actions);
  return { result, steps: result.actions.length };
}
