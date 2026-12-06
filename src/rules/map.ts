// The map of a run: floors of places joined by paths, ending at one boss. The
// party starts at any place on the first floor and then follows the paths.

import type { Rng } from './rng';

export type NodeKind = 'fight' | 'elite' | 'event' | 'shop' | 'rest' | 'boss';

export interface MapNode {
  /** 0-based floor. */
  floor: number;
  /** Position on its floor, left to right. */
  index: number;
  kind: NodeKind;
  /** The places on the next floor this one leads to. Empty for the boss. */
  next: number[];
}

export interface RunMap {
  /** floors[0] is where the run starts. The last floor is the boss alone. */
  floors: MapNode[][];
}

export interface MapRules {
  /** Floors before the boss. */
  floors: number;
  nodesMin: number;
  nodesMax: number;
  /** Floors (1-based, as text) whose places are set: they take these kinds in turn, left to right. */
  fixed: Record<string, NodeKind[]>;
  /** How likely each kind is on the other floors. */
  weights: Partial<Record<NodeKind, number>>;
  /** The first floor (1-based) a kind may appear on. */
  minFloor: Partial<Record<NodeKind, number>>;
  /** Kinds that never come twice running along a path, nor twice on one floor. */
  noRepeat: NodeKind[];
}

/**
 * Join two floors so that every place leads somewhere, every place can be
 * reached, and no two paths cross: walk from the left end of both floors to
 * the right end, stepping along one floor, the other, or both. A place gets a
 * third way on, or a third way in, only when the floors' sizes leave no choice.
 */
function joinFloors(a: number, b: number, rng: Rng): number[][] {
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
      // Stepping along one floor only gives the place we stay on another path.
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

export function generateMap(rules: MapRules, rng: Rng): RunMap {
  const counts: number[] = [];
  for (let f = 0; f < rules.floors; f++) counts.push(rules.nodesMin + rng.int(rules.nodesMax - rules.nodesMin + 1));
  counts.push(1);

  const floors: MapNode[][] = counts.map((n, floor) =>
    Array.from({ length: n }, (_, index): MapNode => ({ floor, index, kind: floor === rules.floors ? 'boss' : 'fight', next: [] })),
  );
  for (let f = 0; f < rules.floors; f++) {
    const next = joinFloors(counts[f], counts[f + 1], rng);
    floors[f].forEach((node, i) => (node.next = next[i]));
  }

  for (let f = 0; f < rules.floors; f++) {
    const fixed = rules.fixed[String(f + 1)];
    if (fixed && fixed.length > 0) {
      floors[f].forEach((node, i) => (node.kind = fixed[i % fixed.length]));
      continue;
    }
    const ahead = rules.fixed[String(f + 2)] ?? [];
    for (const node of floors[f]) {
      const before = f === 0 ? [] : floors[f - 1].filter((p) => p.next.includes(node.index)).map((p) => p.kind);
      const beside = floors[f].slice(0, node.index).map((p) => p.kind);
      const kinds = (Object.keys(rules.weights) as NodeKind[]).filter((kind) => {
        if ((rules.weights[kind] ?? 0) <= 0 || f + 1 < (rules.minFloor[kind] ?? 1)) return false;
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
  return { floors };
}

/** The places the party may go next: the whole first floor, then wherever the last place leads. */
export function reachable(map: RunMap, path: number[]): number[] {
  if (path.length >= map.floors.length) return [];
  if (path.length === 0) return map.floors[0].map((n) => n.index);
  return map.floors[path.length - 1][path[path.length - 1]].next;
}
