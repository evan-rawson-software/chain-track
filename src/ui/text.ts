// Plain-language descriptions of what pieces do.

import type { Effect, EffectResult, PieceDef } from '../rules';

/**
 * A keyword is one word on a piece that stands for a rule. A piece's facts show
 * only the word, as a chip beside its connectors; resting the pointer on the
 * chip, or tapping it, says what it means (the owner's request).
 */
export interface Keyword {
  name: string;
  about: string;
}

export const KEYWORDS = {
  anchored: { name: 'Anchored', about: 'Cannot be jammed or staggered.' },
  fixed: { name: 'Fixed', about: 'It has been through a fight on the board, and stays where it is.' },
} satisfies Record<string, Keyword>;

/** The keywords a piece has by what it is. One it has by where it stands, like Fixed, is added by the screen. */
export const keywordsOf = (def: PieceDef): Keyword[] => (def.anchor ? [KEYWORDS.anchored] : []);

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
      // The owner's wording. It takes no more than the other side has; the round's log says what it got.
      return `Steal ${e.amount} block`;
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
export function list(items: (string | number)[]): string {
  const parts = items.map(String);
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** What one effect came to, in a few words. Lines on a board are counted from 1, as the board numbers them. */
export function resultText(r: EffectResult, fired = false): string {
  // Once a piece has fired, say whether it was doubled. Before that, say when it would be.
  const doubling = (x: EffectResult) =>
    fired
      ? x.doubled
        ? ', doubled'
        : ''
      : `${x.finish ? ', doubled while the other side is at or below half health' : ''}${x.wounded ? ', doubled while its side is at or below half health' : ''}`;
  const lines = (word: string) => `${word}${(r.at ?? []).length > 1 ? 's' : ''} ${list((r.at ?? []).map((n) => n + 1))}`;
  switch (r.kind) {
    case 'damage':
      return `hits ${r.hits > 1 ? `${r.hits} times ` : ''}for ${r.value}${r.pierce ? ', ignoring block' : ''}${r.leech ? ', and heals by what gets through' : ''}${doubling(r)}`;
    case 'block':
      return `+${r.value} block${doubling(r)}`;
    case 'ward':
      return r.value === 1 ? 'wards off the next hit' : `wards off the next ${r.value} hits`;
    case 'expose':
      return `every hit on the other side does ${r.value}% more`;
    case 'burn':
      return `the other side takes ${r.value} each time one of its pieces fires`;
    case 'steal':
      return fired && r.value === 0 ? 'finds no block to steal' : `steals ${r.value} block`;
    case 'echo':
      return 'the next piece on its side fires twice';
    case 'heal':
      return `heals ${r.value}`;
    case 'weaken':
      return `the other side's hits do ${r.value}% less`;
    case 'strip':
      return `takes ${r.value} block off the other side`;
    case 'stagger':
      return "staggers the other side's next piece";
    case 'clear':
      return 'undoes what the other side has done to its board';
    case 'backlash':
      return `costs its own side ${r.value}`;
    case 'bash':
      return fired ? `bashes with its block for ${r.value}` : `bashes with ${r.value}% of its block`;
    case 'charge':
      return `+${r.value} extra Charge`;
    case 'thorns':
      return `raises thorns of ${r.value}`;
    case 'jam':
      return `stops ${lines(r.line === 'rows' ? 'row' : 'column')} of the other board firing`;
    case 'cut':
      return `takes the Charge from ${lines(r.line === 'rows' ? 'row' : 'column')} of the other board`;
  }
}
