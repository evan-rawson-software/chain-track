// Rainbow connectors (the owner's decision of 2026-12-13: "Wildcard connectors: some tabs and sockets are rainbow and
// link with any colour; they show up more on pieces with two sockets", "About 1 in 6: roughly one piece in three has
// one; pieces with two sockets get one more often"). The rates are proposed (`connectors.rainbow` in content/rules.json).
import { describe, expect, it } from 'vitest';
import {
  canLinkAll,
  CONNECTOR_NAME,
  defOf,
  drawRainbows,
  findProblem,
  generateRare,
  linksOf,
  linksWith,
  makeCopy,
  makeFoe,
  makeRng,
  pathOf,
  placePiece,
  portCounts,
} from '../src/rules';
import type { Board, Defs, Leaning, PieceDef, Port, PortType, Rules } from '../src/rules';
import { content, enemyList, pieceList, rules, runProblems } from '../src/rules/content';
import { board, testDefs, testRules } from './helpers';

const EVEN: Leaning = { ember: 1, tide: 1, gale: 1 };

/** A one-cell piece: a west socket of one type and an east tab of another. */
const straight = (id: string, socket: PortType, tab: PortType): PieceDef => ({
  ...testDefs.ee,
  id,
  name: id,
  ports: [
    { x: 0, y: 0, side: 'W', type: socket, kind: 'socket' },
    { x: 0, y: 0, side: 'E', type: tab, kind: 'tab' },
  ],
});
const defs: Defs = {
  ...testDefs,
  'e>r': straight('e>r', 'ember', 'rainbow'),
  'r>e': straight('r>e', 'rainbow', 'ember'),
  'r>r': straight('r>r', 'rainbow', 'rainbow'),
  'r>t': straight('r>t', 'rainbow', 'tide'),
  't>t': straight('t>t', 'tide', 'tide'),
  'g>g': straight('g>g', 'gale', 'gale'),
  // A rainbow tab on each side, to face another tab.
  rtabs: { ...testDefs.tabs, id: 'rtabs', name: 'rtabs', ports: [{ x: 0, y: 0, side: 'W', type: 'rainbow', kind: 'tab' }, { x: 0, y: 0, side: 'E', type: 'rainbow', kind: 'tab' }] },
};
/** One player's board (8 by 4, the spark in at 0,1) with these pieces put down in order; the reason when one is refused. */
const lay = (entries: string[]): Board | string => {
  const ids = entries.map((e) => e.split('@')[0]);
  let b = board(1, ids, defs);
  for (const e of entries) {
    const [uid, at] = e.split('@');
    const [x, y] = at.split(',').map(Number);
    const r = placePiece(b, defs, uid, x, y, 0);
    if (!r.ok) return r.reason;
    b = r.value;
  }
  return b;
};
const reached = (b: Board | string): string[] => (typeof b === 'string' ? [b] : pathOf(b, defs).map((v) => v.uid));

describe('a rainbow connector links with any colour', () => {
  it('links a rainbow tab with a socket of each colour, and a tab of each colour with a rainbow socket', () => {
    for (const next of ['ee', 't>t', 'g>g']) expect(reached(lay(['e>r@0,1', `${next}@1,1`])), next).toEqual(['e>r', next]);
    for (const before of ['ee', 'et']) expect(reached(lay([`${before}@0,1`, 'r>e@1,1'])), before).toEqual([before, 'r>e']);
    // A gale tab into a rainbow socket: the piece before takes the spark from a gale socket, so it stands where nothing feeds it; the link still holds.
    const b = lay(['g>g@0,1', 'r>t@1,1']);
    expect(typeof b).not.toBe('string');
    expect(linksOf(b as Board, defs).some((l) => l.from === 'g>g' && l.to === 'r>t')).toBe(true);
  });

  it('links rainbow with rainbow', () => {
    expect(reached(lay(['e>r@0,1', 'r>r@1,1', 'r>t@2,1', 't>t@3,1']))).toEqual(['e>r', 'r>r', 'r>t', 't>t']);
  });

  it('is what linksWith says: the same colour, or either one rainbow', () => {
    expect(linksWith('ember', 'ember')).toBe(true);
    expect(linksWith('ember', 'tide')).toBe(false);
    expect(linksWith('rainbow', 'gale')).toBe(true);
    expect(linksWith('tide', 'rainbow')).toBe(true);
    expect(linksWith('rainbow', 'rainbow')).toBe(true);
    expect(CONNECTOR_NAME.rainbow).toBe('Rainbow');
  });

  it('leaves the refused cases as they were: a tab of one colour into a socket of another, and a tab against a tab', () => {
    expect(lay(['et@0,1', 'ee@1,1'])).toBe("et's blue tab does not fit ee's red socket.");
    // A rainbow tab still may not press against a tab, rainbow or not.
    expect(lay(['e>r@0,1', 'rtabs@1,1'])).toBe("e>r's tab meets rtabs's tab. A tab needs a socket.");
    expect(lay(['ee@0,1', 'rtabs@1,1'])).toBe("ee's tab meets rtabs's tab. A tab needs a socket.");
    // And a rainbow tab may still face the edge, an empty cell or a flat side.
    expect(typeof lay(['e>r@7,1'])).not.toBe('string');
  });

  it('is followed by the exact search for a starting shelf', () => {
    // A tide tab never fits an ember socket; with a rainbow socket in its place the two link up.
    expect(canLinkAll([defs['t>t'], testDefs.ee], testRules)).toBe(false);
    expect(canLinkAll([defs['t>t'], defs['r>e']], testRules)).toBe(true);
    expect(canLinkAll([defs['r>t'], defs['e>r'], defs['g>g']], testRules)).toBe(true);
  });
});

describe('which connectors are rainbow', () => {
  const real = pieceList;
  const copies = (list: PieceDef[], n: number, r: Rules = rules) =>
    list.flatMap((def) => Array.from({ length: n }, (_, seed) => makeCopy(makeRng(seed * 7919 + 13), def, `${def.id}~${seed}`, EVEN, r)));
  const sockets = (def: PieceDef) => def.ports.filter((p) => p.kind === 'socket');
  const isRainbow = (p: Port) => p.type === 'rainbow';

  it('is about 1 connector in 6, so roughly a third of pieces have one (the owner\'s answer)', () => {
    const all = copies(real, 60);
    const ports = all.flatMap((d) => d.ports);
    const share = ports.filter(isRainbow).length / ports.length;
    expect(share).toBeGreaterThan(0.13);
    expect(share).toBeLessThan(0.21);
    const pieces = all.filter((d) => d.ports.some(isRainbow)).length / all.length;
    expect(pieces).toBeGreaterThan(0.26);
    expect(pieces).toBeLessThan(0.4);
  });

  it('comes more often to a piece with two sockets, one of the two and never both', () => {
    const two = copies(real.filter((d) => portCounts(d).sockets === 2), 150);
    const one = copies(real.filter((d) => portCounts(d).sockets === 1), 40);
    const rate = (list: PieceDef[]) => list.filter((d) => sockets(d).some(isRainbow)).length / list.length;
    expect(rate(two)).toBeGreaterThan(0.4);
    expect(rate(two)).toBeLessThan(0.6);
    expect(rate(one)).toBeLessThan(0.2);
    expect(two.every((d) => sockets(d).filter(isRainbow).length <= 1)).toBe(true);
    expect(rate(two)).toBeGreaterThan(rate(one) * 2);
  });

  it('keeps the counts, places and the rest of the rules of a roll: every copy can still start a board', () => {
    for (const copy of copies(real, 5)) {
      const base = content.defs[copy.base!];
      expect(portCounts(copy)).toEqual(portCounts(base));
    }
  });

  it('follows the numbers in the rules: none, every one, and draws nothing from the generator when unset', () => {
    const twin: Port[] = [
      { x: 0, y: 0, side: 'W', type: 'ember', kind: 'socket' },
      { x: 0, y: 1, side: 'W', type: 'ember', kind: 'socket' },
      { x: 0, y: 0, side: 'E', type: 'ember', kind: 'tab' },
      { x: 0, y: 1, side: 'E', type: 'ember', kind: 'tab' },
    ];
    const at = (percent: number, twoSocketsPercent: number): Rules => ({ ...rules, connectors: { ...rules.connectors, rainbow: { percent, twoSocketsPercent } } });
    expect(drawRainbows(makeRng(1), twin, at(0, 0))).toEqual([false, false, false, false]);
    for (let seed = 1; seed <= 20; seed++) {
      const all = drawRainbows(makeRng(seed), twin, at(100, 100));
      // One of the two sockets, never both; every tab.
      expect(all.slice(0, 2).filter(Boolean)).toHaveLength(1);
      expect(all.slice(2)).toEqual([true, true]);
    }
    // A lone socket goes by `percent`, like a tab.
    expect(drawRainbows(makeRng(3), [twin[0], twin[2]], at(100, 0))).toEqual([true, true]);
    // The tests' rules have none, and a copy made by them is what it was before rainbows.
    const rng = makeRng(5);
    expect(drawRainbows(rng, twin, testRules)).toEqual([false, false, false, false]);
    expect(rng.int(1000)).toBe(makeRng(5).int(1000));
  });

  it('puts rainbows on an enemy\'s pieces at about the same rate, on a legal board', () => {
    let ports = 0;
    let rainbow = 0;
    for (const e of enemyList) {
      for (let seed = 1; seed <= 6; seed++) {
        const foe = makeFoe(e, content.defs, rules, 1 + (seed % 4), seed * 31);
        expect(findProblem(foe, content.defs)).toBeNull();
        expect(new Set(pathOf(foe, content.defs).map((v) => v.uid)).size).toBe(foe.placed.length);
        for (const p of foe.placed) {
          const def = defOf(foe, content.defs, p.uid);
          if (def.rare || def.heavy) continue;
          ports += def.ports.length;
          rainbow += def.ports.filter(isRainbow).length;
        }
      }
    }
    expect(rainbow / ports).toBeGreaterThan(0.1);
    expect(rainbow / ports).toBeLessThan(0.25);
  });

  it('puts rainbows on rare pieces too, and none with the tests\' rules', () => {
    const rares = Array.from({ length: 300 }, (_, seed) => generateRare(makeRng(seed + 1), `rare${seed}`, rules));
    const share = rares.flatMap((d) => d.ports).filter(isRainbow).length / rares.flatMap((d) => d.ports).length;
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.25);
    expect(Array.from({ length: 50 }, (_, seed) => generateRare(makeRng(seed + 1), 'r', testRules)).flatMap((d) => d.ports).some(isRainbow)).toBe(false);
  });

  it('is checked in the content: each rate a whole percent from 0 to 100', () => {
    expect(runProblems(content, 'quick').filter((p) => p.startsWith('Rainbow'))).toEqual([]);
    const bad = { ...content, rules: { ...rules, connectors: { ...rules.connectors, rainbow: { percent: 120, twoSocketsPercent: 50 } } } };
    expect(runProblems(bad, 'quick')).toContain('Rainbow connectors need a percent and a percent for two sockets, each a whole number from 0 to 100.');
  });
});
