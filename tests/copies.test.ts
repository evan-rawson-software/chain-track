import { describe, expect, it } from 'vitest';
import {
  buy,
  baseOf,
  canLinkAll,
  canStart,
  classOfPiece,
  createRun,
  drawType,
  leave,
  makeCopy,
  makeRng,
  mayTake,
  outerEdges,
  portCounts,
  runDefs,
  shelfStarts,
} from '../src/rules';
import type { Leaning, PieceDef, Port } from '../src/rules';
import { content, pieceList, rules, uniqueList } from '../src/rules/content';
import { testDefs, testRules } from './helpers';

const EVEN: Leaning = { ember: 1, tide: 1, gale: 1 };
const edgeKey = (p: { x: number; y: number; side: string }) => `${p.x},${p.y},${p.side}`;
const copyOfReal = (def: PieceDef, seed: number) => makeCopy(makeRng(seed), def, `${def.id}~${seed}`, EVEN, rules);

describe('a copy of a piece', () => {
  const real = [...pieceList, ...uniqueList];

  it('keeps the name, cells and effects, and records which piece it copies', () => {
    const copy = copyOfReal(content.defs.firebrand, 3);
    expect(copy).toMatchObject({ id: 'firebrand~3', base: 'firebrand', name: 'Firebrand', cells: content.defs.firebrand.cells, effects: content.defs.firebrand.effects });
    expect(baseOf(copy.id)).toBe('firebrand');
    expect(baseOf('firebrand')).toBe('firebrand');
  });

  it('has as many sockets and tabs as the piece it copies, on its outer edges, never two on one edge', () => {
    for (const def of real) {
      const edges = new Set(outerEdges(def.cells).map(edgeKey));
      for (let seed = 1; seed <= 20; seed++) {
        const copy = copyOfReal(def, seed);
        expect(portCounts(copy), def.id).toEqual(portCounts(def));
        for (const port of copy.ports) expect(edges.has(edgeKey(port)), def.id).toBe(true);
        expect(new Set(copy.ports.map(edgeKey)).size).toBe(copy.ports.length);
      }
    }
  });

  it('can always start a board: turned some way, a socket takes the spark at the entry of the smallest board', () => {
    for (const def of real) for (let seed = 1; seed <= 30; seed++) expect(canStart(copyOfReal(def, seed), rules), `${def.id} ${seed}`).toBe(true);
    // As written, a hook's tab points into the wall at an entry; its copies never do.
    const hook: PieceDef = { ...content.defs.firebrand, id: 'hook', cells: [[0, 0], [0, 1]], ports: [{ x: 0, y: 0, side: 'W', type: 'ember', kind: 'socket' }, { x: 0, y: 1, side: 'W', type: 'gale', kind: 'tab' }] };
    expect(canStart(hook, rules)).toBe(false);
    for (let seed = 1; seed <= 30; seed++) expect(canStart(copyOfReal(hook, seed), rules)).toBe(true);
  });

  it('is the same for the same seed, and two copies of one piece can differ', () => {
    for (const def of real) expect(copyOfReal(def, 9)).toEqual(copyOfReal(def, 9));
    const rolls = new Set(Array.from({ length: 20 }, (_, seed) => JSON.stringify(copyOfReal(content.defs.firebrand, seed + 1).ports)));
    expect(rolls.size).toBeGreaterThan(5);
  });

  it('puts its connectors on every outer edge, not only where the written piece has them', () => {
    // A three-cell bar has eight outer edges; its sockets and tabs turn up on all of them.
    const bar: PieceDef = { ...content.defs.firebrand, id: 'bar3', cells: [[0, 0], [1, 0], [2, 0]] };
    const seen = new Set(Array.from({ length: 200 }, (_, seed) => copyOfReal(bar, seed + 1).ports.map(edgeKey)).flat());
    expect(seen.size).toBe(outerEdges(bar.cells).length);
  });

  it('draws each connector\'s shape by the pool\'s leaning times the effect\'s', () => {
    // All the weight on one shape, from the pool or from the effect: every connector is that shape.
    const only = (c: 'ember' | 'tide' | 'gale'): Leaning => ({ ember: 0, tide: 0, gale: 0, [c]: 1 });
    const types = (def: PieceDef, pool: Leaning, r = rules) =>
      Array.from({ length: 30 }, (_, seed) => makeCopy(makeRng(seed), def, 'x~1', pool, r).ports.map((p: Port) => p.type)).flat();
    expect(new Set(types(content.defs.firebrand, only('tide')))).toEqual(new Set(['tide']));
    const allGale = { ...rules, connectors: { ...rules.connectors, effects: [], otherEffects: only('gale') } };
    expect(new Set(types(content.defs.firebrand, EVEN, allGale))).toEqual(new Set(['gale']));
    // Weights that cannot be met by both fall back on an even draw rather than failing.
    expect(['ember', 'tide', 'gale']).toContain(drawType(makeRng(1), only('ember'), only('tide')));
  });

  it('leans as the weights say, over many draws', () => {
    // Pool 60/20/20 for ember, effect 50/25/25 for ember: 3000/500/500, so ember three draws in four.
    const rng = makeRng(77);
    const counts = { ember: 0, tide: 0, gale: 0 };
    for (let i = 0; i < 4000; i++) counts[drawType(rng, { ember: 60, tide: 20, gale: 20 }, { ember: 50, tide: 25, gale: 25 })] += 1;
    expect(counts.ember / 4000).toBeGreaterThan(0.7);
    expect(counts.ember / 4000).toBeLessThan(0.8);
    expect(Math.abs(counts.tide - counts.gale)).toBeLessThan(200);
  });

  it('leans by its class in the real content: a Stoker\'s attack is mostly ember, a Keeper\'s block mostly tide', () => {
    const share = (id: string, c: 'ember' | 'tide') => {
      const def = content.defs[id];
      const lean = classOfPiece(content, id)!.connectors!;
      const all = Array.from({ length: 200 }, (_, seed) => makeCopy(makeRng(seed), def, 'x~1', lean, rules).ports.map((p) => p.type)).flat();
      return all.filter((t) => t === c).length / all.length;
    };
    expect(share('inferno', 'ember')).toBeGreaterThan(0.6);
    expect(share('seawall', 'tide')).toBeGreaterThan(0.6);
  });
});

describe('which piece a copy is', () => {
  it('is its base, for its class and for whether a player may take it', () => {
    const stoker = content.classes.find((c) => c.id === 'stoker')!;
    const copy = `${stoker.pool[0]}~12`;
    expect(classOfPiece(content, copy)?.id).toBe('stoker');
    const run = createRun(content, 2, 5, 'free', ['stoker', 'keeper']);
    expect(mayTake(run, content, copy, 0)).toBe(true);
    // Another class's copy is still refused.
    expect(mayTake(run, content, copy, 1)).toBe(false);
  });
});

describe('the starting shelf', () => {
  it('can be started: its attack, block piece and piece with two tabs link up on the smallest board', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const run = createRun(content, 1, seed, 'free', [content.classes[seed % 4].id]);
      const defs = runDefs(run, content);
      const shelf = run.shop!.stock.map((item) => defs[item!.def]);
      expect(shelf.every((p) => p.base && p.id !== p.base)).toBe(true);
      expect(shelfStarts(shelf, rules), `seed ${seed}`).toBe(true);
    }
  });

  it('is judged by an exact search: pieces whose connectors cannot meet do not link', () => {
    const ember = testDefs.ee;
    // A tide tab never fits an ember socket, so "et" cannot feed "ee"; "ee" can feed "et" (ember into ember).
    expect(canLinkAll([testDefs.et, testDefs.ee], testRules)).toBe(true);
    expect(canLinkAll([testDefs.tt, ember], testRules)).toBe(false);
    // Two pieces with no tab cannot both be reached from one entry.
    expect(canLinkAll([testDefs.end, { ...testDefs.end, id: 'end2' }], testRules)).toBe(false);
    // A fork (tabs north and south) feeds two pieces that take the spark from below and from above.
    const from = (side: 'N' | 'S'): PieceDef => ({ ...testDefs.end, id: `end-${side}`, ports: [{ x: 0, y: 0, side, type: 'ember', kind: 'socket' }] });
    expect(canLinkAll([from('S'), testDefs.fork, from('N')], testRules)).toBe(true);
    // Pieces are tried every way round: "end" turned a quarter takes the spark from above as well.
    expect(canLinkAll([from('S'), testDefs.fork, testDefs.end], testRules)).toBe(true);
  });

  it('forgets copies that nobody bought once the party sets out', () => {
    const run = createRun(content, 1, 4, 'free');
    expect(Object.keys(run.generated).length).toBe(content.run.startShop.stock);
    const bought = buy(run, content, 0, 0);
    if (!bought.ok) throw new Error(bought.reason);
    const left = leave(bought.value, content);
    expect(left.ok && Object.keys(left.value.generated)).toEqual([run.shop!.stock[0]!.def]);
  });
});
