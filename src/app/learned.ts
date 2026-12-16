// Drivers learned from what a device brought (decision 172): a microcell unit that runs controls its driver doesn't
// keep says the manifest it runs, and its driver is built from it. Kept in this browser (`kept.ts`), one manifest a
// driver, so the next visit knows the unit before it is read again, and a read finds it by the hash its hello says.
import { DRIVERS, forgetDriver, learnDriver, type DeviceState, type Driver } from '../core';
import { keepText, keptJson } from './kept';

const NAME = 'learned-manifests';

/** The manifests kept, by the id of the driver each was learned for. */
function kept(): Record<string, string> {
  const v = keptJson(NAME);
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, string>) : {};
}

/** The package's driver of an id: the one a manifest is learned on, never a learned one. */
const packaged = (id: string): Driver | undefined => DRIVERS.find((d) => d.id === id);

/** A manifest kept for this driver whose hash is this one (FNV-1a, as a microcell hello says it). */
export function keptManifest(driverId: string, hash: (text: string) => number): (h: number) => string | undefined {
  return (h) => {
    const text = kept()[driverId];
    return text !== undefined && hash(text) === h ? text : undefined;
  };
}

/** The driver a read's own manifest builds, learned in place of its package's and kept; undefined where none. */
export function learnFrom(driverId: string, state: DeviceState): Driver | undefined {
  if (!state.manifest) return undefined;
  const learned = packaged(driverId)?.learn?.(state.manifest);
  if (!learned) return undefined;
  learnDriver(learned);
  keepText(NAME, JSON.stringify({ ...kept(), [driverId]: state.manifest }));
  return learned;
}

/** Forgets what was learned for a driver: its package's driver again. */
export function forgetLearned(driverId: string): void {
  forgetDriver(driverId);
  const { [driverId]: _gone, ...rest } = kept();
  keepText(NAME, JSON.stringify(rest));
}

/** The drivers learned on an earlier visit, learned again: called once as the app starts. */
export function learnKept(): void {
  for (const [id, text] of Object.entries(kept())) {
    const learned = packaged(id)?.learn?.(text);
    if (learned) learnDriver(learned);
  }
}
