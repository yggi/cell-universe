// Where a driver's pages are loaded whole into a part (cell-universe#93): the driver says which pages fit in core
// (`Driver.wholePresets`); its app half registers here how it loads one and how it goes back, so a setup's load needs
// no driver's code of its own. Each run after the person said yes once, for the whole setup.
import type { DevicePage, ItemPage } from '../../core';

export interface WholeLoader {
  /** The page loaded whole into the part, what the part held kept first; whether it went through. */
  load(device: DevicePage, part: string, preset: ItemPage): Promise<boolean>;
  /** The part given back what it held before the last load here; whether it went through. */
  back(device: DevicePage, part: string): Promise<boolean>;
}

const loaders = new Map<string, WholeLoader>();

export const registerWhole = (driver: string, loader: WholeLoader): void => void loaders.set(driver, loader);
export const wholeLoaderOf = (driver: string): WholeLoader | undefined => loaders.get(driver);
