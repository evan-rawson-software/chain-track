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
      return 'Your next piece fires twice';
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
      return 'Undoes what the other side has done to your board this round: your pieces fire and keep their Charge';
    case 'backlash':
      return `Your own side takes ${e.amount}`;
    case 'bash':
      return e.amount === 100 ? 'Deal damage equal to the block you have at that moment' : `Deal damage equal to ${e.amount}% of the block you have at that moment`;
    case 'jam':
      return `Pieces on the other board in the same ${e.line} as this one do not fire, for the rest of the round`;
    case 'cut':
      return `Pieces on the other board in the same ${e.line} as this one lose their Charge, for the rest of the round`;
  }
}

/** "4", "4 and 5", "4, 5 and 6" */
export function list(numbers: number[]): string {
  const parts = numbers.map(String);
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}
