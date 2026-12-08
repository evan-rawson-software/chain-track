// Plain-language descriptions of what pieces do.

import type { Effect } from '../rules';

export function effectText(e: Effect): string {
  switch (e.kind) {
    case 'damage':
      return (e.hits ?? 1) > 1 ? `Deal ${e.amount} damage ${e.hits} times` : `Deal ${e.amount} damage`;
    case 'block':
      return `Gain ${e.amount} block`;
    case 'heal':
      return `Heal ${e.amount}`;
    case 'weaken':
      return `For the rest of the round, the other side's hits do ${e.amount}% less`;
    case 'charge':
      return `Add ${e.amount} extra Charge for the pieces after it`;
    case 'thorns':
      return `For the rest of the round, the other side takes ${e.amount} for every hit it lands`;
    case 'jam':
      return e.line === 'columns'
        ? 'Jams, on the other board, every column this piece stands in, for the rest of the round'
        : 'Jams, on the other board, every row this piece stands in, for the rest of the round';
    case 'cut':
      return e.line === 'columns'
        ? 'Cuts the other board from top to bottom, level with this piece\'s right edge, for the rest of the round'
        : 'Cuts the other board from side to side, level with this piece\'s bottom edge, for the rest of the round';
  }
}

/** "4", "4 and 5", "4, 5 and 6" */
export function list(numbers: number[]): string {
  const parts = numbers.map(String);
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}
