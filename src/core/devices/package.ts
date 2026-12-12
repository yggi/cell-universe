/**
 * A driver package (decision 143): what a driver's folder gives the app, from its `index.ts` alone, as a package of its
 * own would: its id, its drivers (a model each, decision 126) and, beside them, whatever else it exports for its views.
 * The registry (`packages.ts`) lists the packages; nothing else names a driver's folder. Pure.
 */
import type { Driver } from './driver';
import type { Identity } from './identity';

export interface DriverPackage {
  /** Its id: its folder's name, and its repository's when it is lifted (`zoom-ms`). */
  readonly id: string;
  /** What it is, in words: its maker and its family or model (`Zoom MultiStomp`). */
  readonly label: string;
  /** Its drivers, one a model; the first is the one its docs and tests speak of first. */
  readonly drivers: readonly Driver[];
}

/** A package, checked as it is declared: it brings a driver at least. */
export function driverPackage(p: DriverPackage): DriverPackage {
  if (!p.drivers.length) throw new Error(`${p.id}: a package brings a driver`);
  return p;
}

/**
 * The identity a driver's device answers the Universal Device Inquiry with (decision 126): its maker's id, its family
 * and, where its maker numbers them, its model, as `readIdentity` reads them; where that was read or seen.
 */
export interface IdentityMatch {
  readonly manufacturer: readonly number[];
  readonly family: number;
  readonly model?: number;
  readonly seen: string;
}

/** Whether an identity reply is a driver's. */
export const answersAs = (m: IdentityMatch, id: Identity): boolean =>
  m.manufacturer.length === id.manufacturer.length &&
  m.manufacturer.every((b, i) => b === id.manufacturer[i]) &&
  m.family === id.family &&
  (m.model === undefined || m.model === id.model);
