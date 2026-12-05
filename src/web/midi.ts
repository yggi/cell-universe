// The devices' MIDI, through @yggi/webmidi at a tag: access asked for with SysEx, the ports listed, and a driver's `Link`
// over one device's input and output (webmidi's MidiTransport, which reassembles SysEx and captures every message).
import { Session, type Transport } from '@yggi/ep133-sysex';
import { listPorts, MidiAccess, MidiTransport } from '@yggi/webmidi/web';
import type { Found, Link, Port } from '../core';

export interface Midi {
  readonly access: MidiAccess;
  ports(): { inputs: Port[]; outputs: Port[] };
  /** A link to a found device, or why there is none; `close` lets its input go. */
  linkTo(found: Found): (Link & { close(): void }) | string;
  /** An output by id, to play a score through. */
  output(id: string): MIDIOutput | undefined;
  /** Each message an input by id sends, as it arrives (a running status or a split SysEx as the browser hands it); a function that stops. */
  listen(id: string, take: (data: Uint8Array) => void): () => void;
}

/**
 * A driver's link over a transport (webmidi's MidiTransport, or ep133-sysex's FakeDevice in a test): a request is the
 * first reply that fits, or none in time. For the EP-133 it opens ep133-sysex's `Session` over the same transport, which
 * webmidi's transport meets by shape (`send`, `onMessage`), so the session's timers stay here and core stays pure.
 */
export function linkOver(transport: Transport & { close?(): void }, options: { readonly ep133?: boolean } = {}): Link & { close(): void } {
  const session = options.ep133 ? new Session(transport) : undefined;
  return {
    send: (b) => transport.send(b),
    pause: (ms) => new Promise((r) => setTimeout(r, ms)),
    request(bytes, fits, ms) {
      return new Promise((resolve) => {
        const stop = transport.onMessage((m) => {
          if (!fits(m)) return;
          clearTimeout(timer);
          stop();
          resolve(m);
        });
        const timer = setTimeout(() => {
          stop();
          resolve(null);
        }, ms);
        transport.send(bytes);
      });
    },
    ...(session ? { ep133: session } : {}),
    close: () => {
      session?.close();
      transport.close?.();
    },
  };
}

/** Whether MIDI with SysEx was granted before, so the page may connect with no prompt. */
export const midiGranted = (): Promise<boolean> => MidiAccess.granted({ sysex: true });

export async function connectMidi(onChange: () => void): Promise<Midi | string> {
  const access = await MidiAccess.connect({ onChange }, { sysex: true });
  if (typeof access === 'string') return access;
  const raw = access.access;
  return {
    access,
    ports() {
      const all = listPorts(raw);
      const live = (p: { state: string }) => p.state !== 'disconnected';
      const port = (p: { id: string; name: string; manufacturer: string }): Port => ({ id: p.id, name: p.name, manufacturer: p.manufacturer });
      return { inputs: all.inputs.filter(live).map(port), outputs: all.outputs.filter(live).map(port) };
    },
    output: (id) => raw.outputs.get(id),
    listen(id, take) {
      const input = raw.inputs.get(id);
      if (!input) return () => {};
      const handler = (e: MIDIMessageEvent) => e.data && take(e.data);
      input.addEventListener('midimessage', handler);
      return () => input.removeEventListener('midimessage', handler);
    },
    linkTo(found) {
      const input = found.input && raw.inputs.get(found.input.id);
      const output = found.output && raw.outputs.get(found.output.id);
      if (!input || !output) return `${found.name} needs an input and an output to be read`;
      return linkOver(new MidiTransport(input, output), { ep133: found.driver.id === 'ep-133' });
    },
  };
}
