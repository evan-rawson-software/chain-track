// Plain-language descriptions of pieces and intents.

import type { Board, Effect, ResolvedIntent } from '../rules';

export function effectText(e: Effect): string {
  switch (e.kind) {
    case 'damage':
      return (e.hits ?? 1) > 1 ? `Deal ${e.amount} damage ${e.hits} times` : `Deal ${e.amount} damage`;
    case 'block':
      return `Gain ${e.amount} block`;
    case 'heal':
      return `Heal ${e.amount}`;
    case 'weaken':
      return `Lower the enemy's attack by ${e.amount} this round`;
    case 'charge':
      return `Add ${e.amount} extra Charge for the pieces after it`;
  }
}

/** "4", "4 and 5", "4, 5 and 6" */
function list(numbers: number[]): string {
  const parts = numbers.map(String);
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

function sectionPhrase(board: Board, bySection: number[][], describe: (local: number[]) => string): string[] {
  const players = board.sections.length;
  const hit = bySection.map((slots, i) => ({ i, slots })).filter((s) => s.slots.length > 0);
  if (hit.length === 0) return [];
  const same = hit.length === players && hit.every((s) => s.slots.join() === hit[0].slots.join());
  if (players === 1) return [describe(hit[0].slots)];
  if (same) return [`${describe(hit[0].slots)} in every section`];
  return hit.map((s) => `${describe(s.slots)} in Player ${s.i + 1}'s section`);
}

export interface IntentLine {
  icon: 'damage' | 'block' | 'jam' | 'cut' | 'thorns' | 'exposed';
  text: string;
}

export function intentLines(intent: ResolvedIntent, board: Board): IntentLine[] {
  const len = board.sectionLength;
  const lines: IntentLine[] = [];
  const split = (globals: number[]) => {
    const out: number[][] = board.sections.map(() => []);
    for (const g of globals) out[Math.floor(g / len)].push((g % len) + 1);
    return out;
  };

  for (const text of sectionPhrase(board, split(intent.jammed), (s) => `Jams slot${s.length > 1 ? 's' : ''} ${list(s)}`)) {
    lines.push({ icon: 'jam', text: `${text}. A piece touching a jammed slot does not fire.` });
  }

  const seamCuts = intent.cuts.filter((k) => k % len === len - 1);
  const innerCuts = intent.cuts.filter((k) => k % len !== len - 1);
  for (const text of sectionPhrase(board, split(innerCuts), (s) => `Cuts the chain after slot${s.length > 1 ? 's' : ''} ${list(s)}`)) {
    lines.push({ icon: 'cut', text: `${text}. Charge resets there unless one piece lies across the cut.` });
  }
  if (seamCuts.length > 0) {
    lines.push({ icon: 'cut', text: 'Cuts the seam between players. Charge resets there.' });
  }
  if (intent.thorns > 0) {
    lines.push({ icon: 'thorns', text: `Thorns: you take ${intent.thorns} for every hit you land.` });
  }
  if (intent.exposed) lines.push({ icon: 'exposed', text: 'Exposed: it takes double damage this round.' });
  if (intent.attack > 0) lines.push({ icon: 'damage', text: `Then attacks for ${intent.attack}.` });
  if (intent.guard > 0) {
    lines.push({ icon: 'block', text: `Then guards: the next ${intent.guard} damage you deal is blocked.` });
  }
  if (lines.length === 0) lines.push({ icon: 'block', text: 'Does nothing this round.' });
  return lines;
}
