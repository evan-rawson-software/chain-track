// The map of one floor of a run: stops of places joined by paths, ending at the
// floor's boss. A run is three floors, each with a map of its own, made when
// the party reaches it. The party starts at any place of the first stop and
// then follows the paths.
//
// Words: a "floor" is one of the big parts of a run (it ends in a boss); a
// "stop" is one row of a floor's map, the places the party chooses between at
// that point. The boss is the stop after the last.

import type { Rng } from './rng';

export type NodeKind = 'fight' | 'elite' | 'event' | 'shop' | 'rest' | 'boss';

export interface MapNode {
  /** 0-based stop on its floor's map. The boss is at stop `MapRules.stops`. */
  stop: number;
  /** Position at its stop, left to right. */
  index: number;
  kind: NodeKind;
  /** The places at the next stop this one leads to. Empty for the boss. */
  next: number[];
}

/** The map of one floor. */
export interface RunMap {
  /** stops[0] is where the floor starts. The last is the boss alone. */
  stops: MapNode[][];
}

/** Which stops are set, and the first stop each kind may appear at. */
export interface StopLimits {
  /** Stops (1-based, as text) whose places are set: they take these kinds in turn, left to right. */
  fixed: Record<string, NodeKind[]>;
  /** The first stop (1-based) a kind may appear at. */
  minStop: Partial<Record<NodeKind, number>>;
}

export interface MapRules extends StopLimits {
  /** Stops on each floor before its boss. */
  stops: number;
  nodesMin: number;
  nodesMax: number;
  /** How likely each kind is at the other stops. */
  weights: Partial<Record<NodeKind, number>>;
  /** Kinds that never come twice running along a path, nor twice at one stop. */
  noRepeat: NodeKind[];
  /**
   * The floors after the first, which can set other stops and let kinds in
   * earlier. Unset: as the first floor. `fixed` and `minStop` above are the first floor's.
   */
  laterFloors?: StopLimits;
}

/** The stops set and the earliest stops on this floor (1-based). */
export function limitsOn(rules: MapRules, floor: number): StopLimits {
  return floor > 1 && rules.laterFloors ? rules.laterFloors : rules;
}

/**
 * Join two stops so that every place leads somewhere, every place can be
 * reached, and no two paths cross: walk from the left end of both stops to
 * the right end, stepping along one, the other, or both. A place gets a third
 * way on, or a third way in, only when the stops' sizes leave no choice.
 */
function joinStops(a: number, b: number, rng: Rng): number[][] {
  const next: number[][] = Array.from({ length: a }, () => []);
  const into: number[] = new Array(b).fill(0);
  let i = 0;
  let j = 0;
  const link = () => {
    next[i].push(j);
    into[j] += 1;
  };
  link();
  while (i < a - 1 || j < b - 1) {
    if (i < a - 1 && j < b - 1) {
      // Stepping along one stop only gives the place we stay on another path.
      const mayStay = into[j] < 2 && a - 1 - i > b - 1 - j - 1;
      const mayFan = next[i].length < 2 && b - 1 - j > a - 1 - i - 1;
      const roll = rng.int(10);
      if (roll < 2 && mayStay) i += 1;
      else if (roll < 4 && mayFan) j += 1;
      else {
        i += 1;
        j += 1;
      }
    } else if (i < a - 1) i += 1;
    else j += 1;
    link();
  }
  return next;
}

/** The map of one floor (1-based), from the rules and a generator. */
export function generateMap(rules: MapRules, rng: Rng, floor = 1): RunMap {
  const { fixed, minStop } = limitsOn(rules, floor);
  const counts: number[] = [];
  for (let s = 0; s < rules.stops; s++) counts.push(rules.nodesMin + rng.int(rules.nodesMax - rules.nodesMin + 1));
  counts.push(1);

  const stops: MapNode[][] = counts.map((n, stop) =>
    Array.from({ length: n }, (_, index): MapNode => ({ stop, index, kind: stop === rules.stops ? 'boss' : 'fight', next: [] })),
  );
  for (let s = 0; s < rules.stops; s++) {
    const next = joinStops(counts[s], counts[s + 1], rng);
    stops[s].forEach((node, i) => (node.next = next[i]));
  }

  for (let s = 0; s < rules.stops; s++) {
    const set = fixed[String(s + 1)];
    if (set && set.length > 0) {
      stops[s].forEach((node, i) => (node.kind = set[i % set.length]));
      continue;
    }
    const ahead = fixed[String(s + 2)] ?? [];
    for (const node of stops[s]) {
      const before = s === 0 ? [] : stops[s - 1].filter((p) => p.next.includes(node.index)).map((p) => p.kind);
      const beside = stops[s].slice(0, node.index).map((p) => p.kind);
      const kinds = (Object.keys(rules.weights) as NodeKind[]).filter((kind) => {
        if ((rules.weights[kind] ?? 0) <= 0 || s + 1 < (minStop[kind] ?? 1)) return false;
        if (!rules.noRepeat.includes(kind)) return true;
        return !before.includes(kind) && !beside.includes(kind) && !ahead.includes(kind);
      });
      const total = kinds.reduce((n, kind) => n + rules.weights[kind]!, 0);
      if (total <= 0) continue;
      let roll = rng.int(total);
      for (const kind of kinds) {
        roll -= rules.weights[kind]!;
        if (roll < 0) {
          node.kind = kind;
          break;
        }
      }
    }
  }
  return { stops };
}

/** The places the party may go next: the whole first stop, then wherever the last place leads. */
export function reachable(map: RunMap, path: number[]): number[] {
  if (path.length >= map.stops.length) return [];
  if (path.length === 0) return map.stops[0].map((n) => n.index);
  return map.stops[path.length - 1][path[path.length - 1]].next;
}
