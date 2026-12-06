// The drivers' providers (decisions 017 and 037): what each driver brings to the app, its blocks on its devices' pages and
// on the pages it reads, and its actions, declared as any provider's are. Keyed by the driver's id in core, so core stays
// pure. A driver with none gets the generic device blocks.
import { circuitTracks } from './circuit-tracks/provider';
import { ep133 } from './ep-133';

export const DRIVER_PROVIDERS = [circuitTracks, ep133];
