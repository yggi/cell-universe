// This computer's browser as a driver needs it (cell-universe#80): which APIs it has, the browser and the platform,
// read once. Each check is the API's presence, never a guess from the browser's name; the name and platform are said
// as the browser says them (User-Agent Client Hints where it has them, else the user agent's words).
import type { Host } from '../../core';

type Hints = { userAgentData?: { brands?: { brand: string; version: string }[]; platform?: string; mobile?: boolean } };

/** The browser's name and major version, from its hints, else its user agent's words; "unknown" where neither says. */
function browserOf(nav: Navigator & Hints): string {
  const brand = nav.userAgentData?.brands?.find((b) => !/not.?a.?brand|chromium/i.test(b.brand));
  if (brand) return `${brand.brand} ${brand.version}`;
  const ua = nav.userAgent;
  const m = /(Firefox|Edg|OPR|Chrome|Version)\/(\d+)/.exec(ua);
  if (!m) return 'unknown';
  const name = { Edg: 'Edge', OPR: 'Opera', Version: /Safari/.test(ua) ? 'Safari' : 'unknown' }[m[1]!] ?? m[1]!;
  return `${name} ${m[2]}`;
}

export function readHost(): Host {
  const nav = (typeof navigator === 'undefined' ? {} : navigator) as Navigator & Hints & Record<string, unknown>;
  const has = (k: string) => typeof nav === 'object' && k in nav;
  return {
    apis: {
      midi: typeof nav.requestMIDIAccess === 'function',
      'audio-in': !!nav.mediaDevices?.getUserMedia,
      'audio-out-choice': typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype,
      folder: typeof (globalThis as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function',
      usb: has('usb'),
      serial: has('serial'),
      hid: has('hid'),
    },
    browser: typeof navigator === 'undefined' ? 'none' : browserOf(nav),
    platform: nav.userAgentData?.platform || (typeof navigator === 'undefined' ? 'none' : navigator.platform) || 'unknown',
    touch: typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0,
  };
}
