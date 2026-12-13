// This computer as a device page (decision 150): no page of the library, so it is made here, its address
// `#/devices/computer`, and drawn from its driver (`local`, decision 149) by decision 147's tiers like any device's.
import { COMPUTER, hostWords, LOCAL_DRIVER, type DevicePage, type LibraryPage } from '../core';

export const HOST_PAGE: DevicePage = { kind: 'device', name: COMPUTER, title: hostWords(), tags: [], meta: {}, body: '', driver: LOCAL_DRIVER.id };

/** Whether a page is one the library keeps, a file: this computer's, drawn by the app, is not (decision 167), so it has no name to change, no path, no tags or properties. */
export const isKept = (p: LibraryPage): boolean => p !== HOST_PAGE;
