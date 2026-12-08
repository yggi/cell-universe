/**
 * The soundcard's model (decision 112): any audio interface, listed by the label it is given, its input what reaches its
 * inputs and its outputs what the computer plays, as the soundcard's `through` says of any interface (decision 046). It
 * speaks no MIDI and holds nothing. What reaches its inputs is a setup's cables, which a harness wires to other models'
 * outputs: the model says only what an interface is.
 */
import type { Driver } from './driver';
import { parameterModel, type DeviceModel } from './model';

/** Its model, listed as `label` (`Scarlett 2i2 USB` by default) with `inputs` and `outputs` channels (2 each). */
export function soundcardModel(driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel {
  const label = typeof options.label === 'string' ? options.label : 'Scarlett 2i2 USB';
  const count = (v: unknown) => (typeof v === 'number' && v > 0 ? v : 2);
  return parameterModel(driver, {
    ports: [],
    audio: [{ label, system: 'macos', inputs: count(options.inputs), outputs: count(options.outputs), seen: 'any audio interface the browser lists that no other driver claims' }],
    behaviours: [
      { what: 'Its inputs recorded by the computer, its input one stream of them', seen: "the soundcard's through: what an audio interface is (decision 046)" },
      { what: 'What the computer plays comes out of its outputs', seen: "the soundcard's through: what an audio interface is (decision 046)" },
    ],
    unmodelled: ['its own jacks, gains and direct monitoring, none named', 'its MIDI, where it has any', 'its latency and its noise'],
  });
}
