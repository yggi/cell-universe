// The blocks a device's page may be given (decision 221): every one any of its pages has as it is first drawn, its
// outside, and each thing done with it that is a block of its own, by its id.
import { blockSays, fencedParts, type DevicePage, type TierBlock, type TierText } from '../../core';
import { activitiesHere, FENCE_NAMES, type Subject } from '../contrib';

export interface OfferedBlock {
  readonly label: string;
  readonly block: TierBlock;
}

export function blocksOf(page: DevicePage): OfferedBlock[] {
  const subject = { type: 'page' as const, page };
  const out = new Map<string, TierBlock>([['graph of outside', { fence: 'graph', says: { of: 'outside' } }]]);
  for (const a of activitiesHere(subject)) {
    if (!a.block) continue;
    const laid = a.block.laid as ((s: Subject) => TierText) | undefined;
    if (!laid) out.set(`block of ${a.id}`, { fence: 'block', says: { of: a.id } });
    else
      for (const p of fencedParts(laid(subject).body, FENCE_NAMES)) {
        if (!('fence' in p)) continue;
        const says = blockSays(p.text);
        // (its place on the page it is from is that page's)
        out.set(says.of ? `${p.fence} of ${says.of}` : p.fence, { fence: p.fence, says });
      }
  }
  return [...out].map(([label, block]) => ({ label, block })).sort((a, b) => a.label.localeCompare(b.label));
}
