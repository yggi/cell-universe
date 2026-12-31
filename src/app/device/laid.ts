// What each page of a device is as text until the person keeps their own (decision 221): its blocks, made from what the
// device is. A thing with a component of its own (its Firmware, its History) is one block, ```block of: firmware.
import { blocksText, driverFor, driverOf, type DevicePage, type TierBlock, type TierText } from '../../core';
import { blocksHere } from '../contrib';
import { devicePlayable } from './play.svelte';
import { voicesSkips } from './tiers';

const text = (blocks: readonly (TierBlock | false | undefined)[], layout?: string): TierText => ({
  ...(layout ? { layout } : {}),
  body: blocksText(blocks.filter((b): b is TierBlock => !!b)),
});
const of = (fence: string, what: string, area?: string): TierBlock => ({ fence, says: { of: what }, ...(area ? { area } : {}) });

/** Play (decision 214): its inside, the face pressed on it, its keys and the knobs no face has. */
export function playLaid(page: DevicePage): TierText {
  const graph = driverFor(page)?.graph;
  const plays = !!devicePlayable(page);
  return text([graph && of('graph', 'inside'), graph && graph !== 'setup' && of('face', 'chosen'), plays && { fence: 'keys' }, plays && { fence: 'knobs' }]);
}

/** Edit › Voices (decisions 215 and 219): what is on it beside what is for it, its programs by name, first where no driver knows it. */
export function voicesLaid(page: DevicePage): TierText {
  const plain = !!driverOf(page.driver)?.generic;
  const skip = voicesSkips(page);
  const on = blocksHere({ type: 'page', page }).some((b) => b.side === 'on' && !skip.includes(b.id));
  const programs = of('names', 'programs', 'wide');
  return text([plain && programs, on && of('library', 'on'), of('library', 'for'), !plain && programs], 'columns');
}

/** Edit › Controls (decision 215): what is mapped first, then its controls by name, what each does, what is configurable. */
export function controlsLaid(page: DevicePage): TierText {
  return text([of('controls', 'mapped'), !driverFor(page)?.host && of('names', 'controls'), of('controls', 'turns'), of('controls', 'templates')]);
}

/** Manage (decisions 147, 167 and 215): what it is, a card each. */
export function manageLaid(page: DevicePage): TierText {
  const driver = driverFor(page);
  return text(
    [
      of('about', 'facts', 'bare'),
      driver?.host && of('about', 'keep', 'bare'),
      !driver?.host && of('names', 'parts, jacks', 'wide'),
      of('about', 'driver'),
      of('about', 'setups'),
      driver?.host && of('about', 'browser'),
      !!driver?.capabilities?.length && !driver.firmware && of('about', 'abilities'),
      of('about', 'actions'),
      of('about', 'delete', 'bare'),
    ],
    'cards',
  );
}
