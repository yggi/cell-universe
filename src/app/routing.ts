// Who chooses where the app's sound goes, as this computer's driver says (decision 046, `outputRouting` in core): read
// from this browser, the outputs it lists and the devices online, for the audio tab and Settings to show.
import { outputRouting, type OutputRouting } from '../core';
import { readHost } from '../web/local/host';
import { devices } from './devices.svelte';
import { output } from './output.svelte';

const host = readHost();

/** The routing now; read inside a `$derived`, it follows the outputs listed and the devices plugged in. */
export function routing(): OutputRouting {
  const online = [
    ...devices.found.map((f) => ({ title: devices.pageFor(f)?.title ?? f.name, driver: f.driver })),
    ...devices.audio.filter((a) => a.output && !devices.companionOf(a)).map((a) => ({ title: devices.pageForAudio(a)?.title ?? a.name, driver: a.driver })),
  ];
  return outputRouting(host, { outputs: output.devices.length, unnamed: output.unnamed }, online);
}
