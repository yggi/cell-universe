// The views a driver gives its devices (decision 017): a panel by the driver's id, shown in the device's page and on the
// devices view, fed what the device holds (read this session, or as last saved). A driver with none gets the generic
// list of its slots. Views live in the app, keyed by the driver's id in core, so core stays pure.
import type { Component } from 'svelte';
import type { DevicePage, Placement } from '../../core';
import CircuitTracks from './CircuitTracks.svelte';
import Ep133 from './Ep133.svelte';

export interface Holding {
  readonly facts: readonly (readonly [string, string])[];
  readonly placements: readonly Placement[];
}

export interface DriverViewProps {
  readonly page: DevicePage;
  readonly holding: Holding | null;
  readonly compact: boolean;
}

export const DRIVER_VIEWS: { readonly [driver: string]: Component<DriverViewProps> } = {
  'circuit-tracks': CircuitTracks,
  'ep-133': Ep133,
};
