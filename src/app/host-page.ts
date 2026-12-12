// This computer as a device page (decision 150): no page of the library, so it is made here, its address
// `#/devices/computer`, and drawn from its driver (`local`, decision 149) by decision 147's tiers like any device's.
import { COMPUTER, hostWords, isHost, LOCAL_DRIVER, type DevicePage } from '../core';

export const HOST_PAGE: DevicePage = { kind: 'device', name: COMPUTER, title: hostWords(), tags: [], meta: {}, body: '', driver: LOCAL_DRIVER.id };

/** Whether a page is this computer's: drawn from the app, never written. */
export const isHostPage = (p: { readonly kind: string; readonly name: string }): boolean => p.kind === 'device' && isHost(p.name);
