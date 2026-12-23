// The drivers' providers (decisions 017, 037 and 047): what each driver brings to the app, its blocks on its devices'
// pages and on the pages it reads, and its actions, declared as any provider's are; what every sampler brings, from what
// its driver declares, written once (`samples.ts`). Keyed by the driver's id in core, so core stays pure. A driver with
// none gets the generic device blocks.
import { circuitTracks } from './circuit-tracks/provider';
import { ep133 } from './ep-133/provider';
import { liveTrak } from './livetrak/provider';
import { microcell } from './microcell/provider';
import { nts1 } from './nts-1/provider';
import { samplers } from './samples';
import { zoomMs } from './zoom-ms/provider';

export const DRIVER_PROVIDERS = [circuitTracks, ep133, liveTrak, microcell, nts1, samplers, zoomMs];
