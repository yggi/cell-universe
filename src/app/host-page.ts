// This computer as a device page (decisions 150 and 167): a page of the library of driver `local` where the person kept
// one, shared by every machine the library is on, else made here; its address `#/devices/computer` either way, and drawn
// from its driver (`local`, decision 149) by decision 147's tiers like any device's.
import { COMPUTER, driverOf, hostWords, isNow, LOCAL_DRIVER, type DevicePage, type LibraryPage } from '../core';
import { session } from './session.svelte';

/** This computer's page as the app draws it where the library keeps none: no file, no tags, no properties. */
export const HOST_PAGE: DevicePage = { kind: 'device', name: COMPUTER, title: hostWords(), tags: [], meta: {}, body: '', driver: LOCAL_DRIVER.id };

/** Where a kept page of this computer is written (decision 167). */
export const HOST_PAGE_PATH = 'devices/this-computer.md';

/** Whether a page is a device page of this computer's driver: kept in the library or drawn by the app. */
export const isHostDevice = (p: LibraryPage | undefined): boolean => p?.kind === 'device' && !!driverOf((p as DevicePage).driver)?.host;

/** This computer's page: the library's of driver `local` where one is kept (the first by name), else the app's (decision 167). */
export const hostPage = (): DevicePage => (session.pages.filter(isHostDevice) as DevicePage[]).sort((a, b) => a.name.localeCompare(b.name))[0] ?? HOST_PAGE;

/** A device page's name as a setup's routes, clock and patch name it: `computer` for this computer's, kept or not (decision 167). */
export const endOf = (p: DevicePage): string => (isHostDevice(p) ? COMPUTER : p.name);

/**
 * Whether a page is one the library keeps, a file: the pages the app draws are not, this computer's (decision 167) and
 * the current setup's (`#/setups/now`), so they have no name to change, no path, no tags or properties.
 */
export const isKept = (p: LibraryPage): boolean => p !== HOST_PAGE && !(p.kind === 'setup' && isNow(p.name));
