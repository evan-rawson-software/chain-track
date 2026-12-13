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
  reroll,
  portCounts,
  runDefs,
  shelfStarts,
  socketPairs,
  socketsSideBySide,
  firstStartable,
  generateRare,
} from '../src/rules';
import type { Leaning, PieceDef, Port } from '../src/rules';
import { content, pieceList, rules, uniqueList } from '../src/rules/content';
import { testDefs, testRules } from './helpers';

const EVEN: Leaning = { ember: 1, tide: 1, gale: 1 };
const cellKey = (p: { x: number; y: number }) => `${p.x},${p.y}`;
const copyOfReal = (def: PieceDef, seed: number) => makeCopy(makeRng(seed), def, `${def.id}~${seed}`, EVEN, rules);

describe('a copy of a piece', () => {
  const real = [...pieceList, ...uniqueList];

  it('keeps the name, cells and effects, and records which piece it copies', () => {
    const copy = copyOfReal(content.defs.firebrand, 3);
    expect(copy).toMatchObject({ id: 'firebrand~3', base: 'firebrand', name: 'Firebrand', cells: content.defs.firebrand.cells, effects: content.defs.firebrand.effects });
    expect(baseOf(copy.id)).toBe('firebrand');
    expect(baseOf('firebrand')).toBe('firebrand');
  });

  it('has as many socket and tab squares as the piece it copies, each a cell of its own (2026-12-13)', () => {
    for (const def of real) {
      const cells = new Set(def.cells.map(([x, y]) => `${x},${y}`));
      for (let seed = 1; seed <= 20; seed++) {
        const copy = copyOfReal(def, seed);
        expect(portCounts(copy), def.id).toEqual(portCounts(def));
        for (const port of copy.ports) expect(cells.has(cellKey(port)), def.id).toBe(true);
        expect(new Set(copy.ports.map(cellKey)).size).toBe(copy.ports.length);
      }
    }
  });

  it('puts a piece\'s two sockets side by side: on two neighbouring cells (the owner\'s decision, 2026-12-12, read for squares)', () => {
    const twos = real.filter((def) => portCounts(def).sockets === 2);
    expect(twos.length).toBeGreaterThan(5);
    for (const def of twos) {
      expect(socketPairs(def.cells).length, def.id).toBeGreaterThan(0);
      for (let seed = 1; seed <= 30; seed++) expect(socketsSideBySide(copyOfReal(def, seed).ports), `${def.id} ${seed}`).toBe(true);
      // The fallback a roll leans on keeps them side by side too.
      expect(socketsSideBySide(firstStartable(def, rules)!), def.id).toBe(true);
    }
    // Every pair it may choose is two cells next to each other, side to side.
    expect(socketPairs([[0, 0], [1, 0], [1, 1]]).map(([a, b]) => `${cellKey(a)} ${cellKey(b)}`).sort()).toEqual(['0,0 1,0', '1,0 1,1']);
    expect(socketsSideBySide([{ x: 0, y: 0, type: 'ember', kind: 'socket' }, { x: 1, y: 1, type: 'ember', kind: 'socket' }])).toBe(false);
    expect(socketsSideBySide([{ x: 0, y: 0, type: 'ember', kind: 'socket' }, { x: 0, y: 1, type: 'ember', kind: 'socket' }])).toBe(true);
  });

  it('gives a rare piece with several sockets them side by side, down the west of its first column', () => {
    let several = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const rare = generateRare(makeRng(seed), `rare${seed}`, rules);
      const sockets = rare.ports.filter((p) => p.kind === 'socket');
      if (sockets.length < 2) continue;
      several += 1;
      expect(sockets.every((p) => p.x === 0)).toBe(true);
      const ys = sockets.map((p) => p.y).sort((a, b) => a - b);
      expect(ys.at(-1)! - ys[0]).toBe(ys.length - 1);
    }
    expect(several).toBeGreaterThan(30);
  });

  it('can always start a board: turned some way, a socket square lies on the entry cell of the smallest board', () => {
    for (const def of real) for (let seed = 1; seed <= 30; seed++) expect(canStart(copyOfReal(def, seed), rules), `${def.id} ${seed}`).toBe(true);
    // A socket square in the middle of a plus can never be at the board's west edge: such a piece cannot start.
    const plus: PieceDef = { ...content.defs.firebrand, id: 'plus', cells: [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]], ports: [{ x: 0, y: 0, type: 'ember', kind: 'socket' }] };
    expect(canStart(plus, rules)).toBe(false);
    expect(canStart({ ...plus, ports: [{ x: 1, y: 0, type: 'ember', kind: 'socket' }] }, rules)).toBe(true);
  });

  it('is the same for the same seed, and two copies of one piece can differ', () => {
    for (const def of real) expect(copyOfReal(def, 9)).toEqual(copyOfReal(def, 9));
    const rolls = new Set(Array.from({ length: 20 }, (_, seed) => JSON.stringify(copyOfReal(content.defs.firebrand, seed + 1).ports)));
    expect(rolls.size).toBeGreaterThan(5);
  });

  it('puts its connectors on every cell, not only where the written piece has them', () => {
    // A three-cell bar: its socket and its tab turn up on all three cells, each as both.
    const bar: PieceDef = { ...content.defs.firebrand, id: 'bar3', cells: [[0, 0], [1, 0], [2, 0]] };
    const seen = new Set(Array.from({ length: 200 }, (_, seed) => copyOfReal(bar, seed + 1).ports.map((p) => `${p.kind} ${cellKey(p)}`)).flat());
    expect(seen.size).toBe(6);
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
    // A blue tab square never feeds a red socket square, so "et" cannot feed "ee"; "ee" can feed "et" (red into red).
    expect(canLinkAll([testDefs.et, testDefs.ee], testRules)).toBe(true);
    expect(canLinkAll([testDefs.tt, ember], testRules)).toBe(false);
    // Two pieces with no tab cannot both be reached from one entry.
    expect(canLinkAll([testDefs.end, { ...testDefs.end, id: 'end2' }], testRules)).toBe(false);
    // A fork (a tab square above its socket square and one below) feeds two pieces with no tab.
    expect(canLinkAll([testDefs.end, testDefs.fork, { ...testDefs.end, id: 'end2' }], testRules)).toBe(true);
    // A tab square beside nothing of its colour feeds nothing: a blue end cannot hang from the fork.
    expect(canLinkAll([{ ...testDefs.end, id: 'blue', ports: [{ x: 0, y: 0, type: 'tide', kind: 'socket' }] }, testDefs.fork, testDefs.end], testRules)).toBe(false);
  });

  it('always has the class\'s signature piece for sale, after a reroll too (2026-12-12)', () => {
    for (let seed = 1; seed <= 12; seed++) {
      for (const cls of content.classes) {
        let run = createRun(content, 2, seed, 'free', [cls.id, content.classes[(seed + 1) % 4].id]);
        const mine = (r: typeof run, player: number) => r.shop!.stock.filter((item) => item && item.player === player).map((item) => baseOf(item!.def));
        expect(mine(run, 0), `${cls.id} ${seed}`).toContain(cls.signature);
        expect(mine(run, 0).filter((id) => id === cls.signature)).toHaveLength(1);
        const rerolled = reroll(run, content, 0);
        if (!rerolled.ok) throw new Error(rerolled.reason);
        expect(mine(rerolled.value, 0)).toContain(cls.signature);
        // Once bought it is no longer put on the shelf by force (it may still be drawn as any piece of the pool is), and the shelf can still be started.
        const at = run.shop!.stock.findIndex((item) => item && item.player === 0 && baseOf(item.def) === cls.signature);
        const bought = buy(run, content, at, 0);
        if (!bought.ok) throw new Error(bought.reason);
        run = bought.value;
        const again = reroll(run, content, 0);
        if (!again.ok) throw new Error(again.reason);
        const defs = runDefs(again.value, content);
        expect(shelfStarts(again.value.shop!.stock.filter((item) => item && item.player === 0).map((item) => defs[item!.def]), rules)).toBe(true);
      }
    }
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
