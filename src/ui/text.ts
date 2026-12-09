// Plain-language descriptions of what pieces do.

import type { Effect } from '../rules';

export function effectText(e: Effect): string {
  // What a piece gains from a long fight or a crowded board, said after its amount.
  const more = (x: { grow?: number; near?: number }) =>
    `${x.grow ? `, and ${x.grow} more for each round the fight has lasted` : ''}${x.near ? `, and ${x.near} more for each piece touching it` : ''}`;
  switch (e.kind) {
    case 'damage': {
      const times = (e.hits ?? 1) > 1 ? ` ${e.hits} times` : '';
      const kind = e.pierce ? ' that ignores block' : '';
      const heal = e.leech ? '. Heal by what gets through' : '';
      const doubled = `${e.finish ? ', doubled while the other side is at or below half health' : ''}${e.wounded ? ', doubled while your side is at or below half health' : ''}`;
      return `Deal ${e.amount} damage${kind}${times}${more(e)}${doubled}${heal}`;
    }
    case 'block':
      return `Gain ${e.amount} block${more(e)}${e.wounded ? ', doubled while your side is at or below half health' : ''}`;
    case 'ward':
      return e.amount === 1 ? 'The next hit on your side this round does nothing' : `The next ${e.amount} hits on your side this round do nothing`;
    case 'expose':
      return `For the rest of the round, every hit on the other side does ${e.amount}% more`;
    case 'burn':
      return `For the rest of the round, the other side takes ${e.amount} each time one of its pieces fires`;
    case 'steal':
      return `Take up to ${e.amount} block from the other side and keep it`;
    case 'echo':
      return 'Your next piece to fire does everything twice';
    case 'heal':
      return `Heal ${e.amount}`;
    case 'weaken':
      return `For the rest of the round, the other side's hits do ${e.amount}% less`;
    case 'charge':
      return `Add ${e.amount} extra Charge for the pieces after it`;
    case 'thorns':
      return `For the rest of the round, the other side takes ${e.amount} for every hit it lands`;
    case 'strip':
      return `The other side loses up to ${e.amount} block`;
    case 'stagger':
      return "The other side's next piece does not fire";
    case 'clear':
      return 'Takes every jam and cut off your own board';
    case 'backlash':
      return `Your own side takes ${e.amount}`;
    case 'bash':
      return e.amount === 100 ? 'Deal damage equal to the block you have at that moment' : `Deal damage equal to ${e.amount}% of the block you have at that moment`;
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
