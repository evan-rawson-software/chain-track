// Plain-language descriptions of pieces and intents.

import type { Effect, ResolvedIntent } from '../rules';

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

export interface IntentLine {
  icon: 'damage' | 'block' | 'jam' | 'cut' | 'thorns' | 'exposed';
  text: string;
}

export function intentLines(intent: ResolvedIntent): IntentLine[] {
  const lines: IntentLine[] = [];
  const named = (word: string, zeroBased: number[]) => `${word}${zeroBased.length > 1 ? 's' : ''} ${list(zeroBased.map((n) => n + 1))}`;

  const jams = [
    intent.jamColumns.length > 0 ? named('column', intent.jamColumns) : '',
    intent.jamRows.length > 0 ? named('row', intent.jamRows) : '',
  ].filter(Boolean);
  if (jams.length > 0) {
    lines.push({
      icon: 'jam',
      text: `Jams ${jams.join(' and ')}. A piece touching a jammed cell does not fire, and the spark leaves it with no Charge.`,
    });
  }
  const v = intent.cuts.filter((c) => c.axis === 'v').map((c) => c.after);
  const h = intent.cuts.filter((c) => c.axis === 'h').map((c) => c.after);
  const cuts = [v.length > 0 ? `after ${named('column', v)}` : '', h.length > 0 ? `after ${named('row', h)}` : ''].filter(Boolean);
  if (cuts.length > 0) {
    lines.push({
      icon: 'cut',
      text: `Cuts the board ${cuts.join(' and ')}. Charge resets for a link that crosses the line. A piece lying across it is safe.`,
    });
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
