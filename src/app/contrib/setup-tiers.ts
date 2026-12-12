// A setup's sub-pages (decision 152): decision 147's tiers on a setup's page, decision 139's tiers its tables. Use's
// Settings (its loads in apply order and its captures) and Controls; Edit's Routes, Patch, Clock and Modes (where a jack
// of it has modes); Manage's Devices. Each a block of the Do side in its tier; the graph and its cards are the Overview.
import type { SetupPage } from '../../core';
import SetupBlock from '../blocks/SetupBlock.svelte';
import PatchBlock from '../setups/PatchBlock.svelte';
import SetupControls from '../setups/SetupControls.svelte';
import SetupDevices from '../setups/SetupDevices.svelte';
import SetupRoutes from '../setups/SetupRoutes.svelte';
import SetupSettings from '../setups/SetupSettings.svelte';
import { hasModes } from '../setups/tables.svelte';
import { block, type Provider } from './types';

const isSetup = (p: { kind: string }): p is SetupPage => p.kind === 'setup';
const page = (s: { page: unknown }) => ({ page: s.page as SetupPage });
const whole = (s: { page: unknown }) => ({ setup: s.page as SetupPage, page: s.page as SetupPage });

export const setupTiersProvider: Provider = {
  id: 'setup-tiers',
  blocks: [
    block({
      id: 'settings',
      side: 'do',
      do: { group: 'control', label: 'Settings', icon: 'list' },
      on: 'page',
      order: 1,
      when: (s) => isSetup(s.page),
      component: SetupSettings,
      props: page,
    }),
    block({
      id: 'controls',
      side: 'do',
      do: { group: 'control', label: 'Controls', icon: 'midi' },
      on: 'page',
      order: 2,
      when: (s) => isSetup(s.page),
      component: SetupControls,
      props: page,
    }),
    block({
      id: 'routes',
      side: 'do',
      do: { group: 'edit', label: 'Routes', icon: 'plug' },
      on: 'page',
      order: 1,
      when: (s) => isSetup(s.page),
      component: SetupRoutes,
      props: page,
    }),
    block({
      id: 'patch',
      side: 'do',
      do: { group: 'edit', label: 'Patch', icon: 'midi' },
      on: 'page',
      order: 2,
      when: (s) => isSetup(s.page),
      component: PatchBlock,
      props: whole,
    }),
    block({
      id: 'clock',
      side: 'do',
      do: { group: 'edit', label: 'Clock', icon: 'clock' },
      on: 'page',
      order: 3,
      when: (s) => isSetup(s.page),
      component: SetupBlock,
      props: (s) => ({ ...whole(s), part: 'clock' }),
    }),
    block({
      id: 'modes',
      side: 'do',
      do: { group: 'edit', label: 'Modes', icon: 'settings' },
      on: 'page',
      order: 4,
      when: (s) => isSetup(s.page) && hasModes(s.page),
      component: SetupBlock,
      props: (s) => ({ ...whole(s), part: 'modes' }),
    }),
    block({
      id: 'devices',
      side: 'do',
      do: { group: 'manage', label: 'Devices', icon: 'device' },
      on: 'page',
      order: 1,
      when: (s) => isSetup(s.page),
      component: SetupDevices,
      props: page,
    }),
  ],
};
