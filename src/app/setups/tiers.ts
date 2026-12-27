// A setup's tiers (decision 156): what a setup is made of, its Devices, its Cables and its Settings, in place of decision
// 152's Use, Edit and Manage. Each tier is its first sub-page (one view, one address): Devices its table of who is in it,
// then a sub-page a device, that device in this setup; Cables its table, then Patch and Clock; Settings its loads and
// what is checked by hand, then Controls and Modes (where a jack of it has modes). The tabs and the tree read this alone.
import type { SetupPage } from '../../core';
import type { IconName } from '../icons';
import { session } from '../session.svelte';
import { setups } from '../setups.svelte';
import { hasModes } from './tables.svelte';

export type SetupTier = 'devices' | 'cables' | 'settings';

export interface SetupSub {
  /** Its address under its tier (`patch`, or a device's page name). */
  readonly id: string;
  readonly label: string;
  readonly icon?: IconName;
  /** A device's page name, where the sub-page is a device in this setup. */
  readonly device?: string;
}

export interface SetupTierInfo {
  readonly id: SetupTier;
  readonly label: string;
  readonly icon: IconName;
  /** What it holds, for its tab's title. */
  readonly hint: string;
}

export const SETUP_TIERS: readonly SetupTierInfo[] = [
  { id: 'devices', label: 'Devices', icon: 'device', hint: 'who is in it, and each one in it' },
  { id: 'cables', label: 'Cables', icon: 'plug', hint: 'how its devices are cabled, its patch and its clock' },
  { id: 'settings', label: 'Settings', icon: 'settings', hint: 'what each device loads, its controls, its ranges and its modes' },
];

/** A tier's sub-pages after its first (the tier itself), in their order. */
export function setupSubs(page: SetupPage, tier: SetupTier): SetupSub[] {
  if (tier === 'devices')
    return setups
      .folded(page)
      .setup.devices.filter((n) => session.library?.pages.get(n)?.kind === 'device')
      .map((n) => ({ id: n, label: setups.title(n), device: n }));
  if (tier === 'cables')
    return [
      { id: 'patch', label: 'Patch', icon: 'midi' },
      { id: 'clock', label: 'Clock', icon: 'clock' },
    ];
  return [
    { id: 'controls', label: 'Controls', icon: 'midi' },
    { id: 'ranges', label: 'Ranges', icon: 'gain' },
    ...(hasModes(page) ? [{ id: 'modes', label: 'Modes', icon: 'settings' as const }] : []),
  ];
}

export const isSetupTier = (t: string): t is SetupTier => t === 'devices' || t === 'cables' || t === 'settings';

/** Decision 152's and 156's addresses, each where it went (kept as redirects, so a link in a page never breaks). */
const MOVED: Readonly<Record<string, string>> = {
  manage: 'devices',
  'manage/devices': 'devices',
  edit: 'cables',
  'edit/routes': 'cables',
  'edit/patch': 'cables/patch',
  'edit/clock': 'cables/clock',
  // decision 207's words: a route is a cable
  routes: 'cables',
  'routes/patch': 'cables/patch',
  'routes/clock': 'cables/clock',
  'edit/modes': 'settings/modes',
  control: 'settings',
  'control/settings': 'settings',
  'control/controls': 'settings/controls',
};

/** Where an address of a setup's page went. */
export const movedSetupTier = (tier: string): string => MOVED[tier] ?? tier;
