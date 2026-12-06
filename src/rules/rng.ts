// A small seeded generator (mulberry32). Integer state only, so a seed gives
// the same deal on every machine.

export interface Rng {
  /** A whole number from 0 up to, but not including, n. */
  int(n: number): number;
}

export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
  return { int: (n: number) => next() % n };
}
