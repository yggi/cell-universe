// The devices' MIDI, through @yggi/webmidi at a tag: access asked for with SysEx, the ports listed, and a driver's `Link`
// over one device's input and output (webmidi's MidiTransport, which reassembles SysEx and captures every message).
import { Session, type Transport } from '@yggi/ep133-sysex';
import { listPorts, MidiAccess, MidiTransport } from '@yggi/webmidi/web';
import { portLabel, type Found, type Link, type Port } from '../../core';

export interface Midi {
  readonly access: MidiAccess;
  ports(): { inputs: Port[]; outputs: Port[] };
  /** A link to a found device, or why there is none; `close` lets its input go. */
  linkTo(found: Found): (Link & { close(): void }) | string;
  /** An output by id, to play a score through. */
  output(id: string): MIDIOutput | undefined;
  /** Each message an input by id sends, as it arrives (a running status or a split SysEx as the browser hands it); a function that stops. */
  listen(id: string, take: (data: Uint8Array) => void): () => void;
  /**
   * Every message over the wire, both ways, for the log (decision 027): what any input brings, and what the app sends
   * through any output it hands out; each with the port's name and its time (`performance.now()`'s clock). A function that stops.
   */
  tap(take: (m: Tapped) => void): () => void;
}

export interface Tapped {
  readonly dir: 'tx' | 'rx';
  /** The port's label: its name, numbered where others share it (`L6max #2`, decision 081). */
  readonly port: string;
  /** The port's id: what tells a device's ports apart. */
  readonly id: string;
  readonly data: Uint8Array;
  readonly time: number;
}

/**
 * An output whose sends the taps also see: the browser's own, behind a proxy that only looks at `send`, so a driver's
 * transport and a score's player send as before (decision 027: the log never changes what goes on the wire).
 */
function tapped(output: MIDIOutput, taps: ReadonlySet<(m: Tapped) => void>, label: (id: string) => string): MIDIOutput {
  return new Proxy(output, {
    get(target, key) {
      if (key === 'send')
        return (data: number[] | Uint8Array, timestamp?: number) => {
          target.send(data, timestamp);
          if (taps.size) {
            const m = { dir: 'tx' as const, port: label(target.id), id: target.id, data: Uint8Array.from(data), time: timestamp ?? performance.now() };
            for (const t of taps) t(m);
          }
        };
      const v = Reflect.get(target, key, target) as unknown;
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v;
    },
  });
}

/**
 * The protocols a driver may name (`Driver.protocol`), each opened over a link's transport: ep133-sysex's `Session`, which
 * webmidi's transport meets by shape (`send`, `onMessage`), so the session's timers stay here and core stays pure.
 */
const PROTOCOLS: Readonly<Record<string, (transport: Transport) => { close(): void }>> = {
  'ep133-sysex': (transport) => new Session(transport),
};

/**
 * A driver's link over a transport (webmidi's MidiTransport, or ep133-sysex's FakeDevice in a test): a request is the
 * first reply that fits, or none in time; the session of the protocol its driver names, opened over the same transport.
 * The transport carries SysEx alone; `channel`, where given, hands a request the input's other messages too, so a reply
 * that is a program change (the MS-70CDR's current program, decision 126) is heard.
 */
export function linkOver(
  transport: Transport & { close?(): void },
  protocol?: string,
  channel?: (take: (m: Uint8Array) => void) => () => void,
): (Link & { close(): void }) | string {
  const open = protocol === undefined ? undefined : PROTOCOLS[protocol];
  if (protocol !== undefined && !open) return `this app does not speak ${protocol}`;
  const session = open?.(transport);
  return {
    send: (b) => transport.send(b),
    pause: (ms) => new Promise((r) => setTimeout(r, ms)),
    request(bytes, fits, ms) {
      return new Promise((resolve) => {
        const take = (m: Uint8Array) => {
          if (!fits(m)) return;
          clearTimeout(timer);
          stop();
          resolve(m);
        };
        const stops = [transport.onMessage(take), ...(channel ? [channel(take)] : [])];
        const stop = () => stops.forEach((s) => s());
        const timer = setTimeout(() => {
          stop();
          resolve(null);
        }, ms);
        transport.send(bytes);
      });
    },
    gather(bytes, take, first, gap = first) {
      return new Promise((resolve) => {
        const kept: Uint8Array[] = [];
        let timer = setTimeout(() => end(null), first);
        const stop = transport.onMessage((m) => {
          const said = take(m);
          if (said === 'skip') return;
          kept.push(m);
          if (said === 'done') return end(kept);
          clearTimeout(timer);
          timer = setTimeout(() => end(null), gap);
        });
        const end = (out: Uint8Array[] | null) => {
          clearTimeout(timer);
          stop();
          resolve(out);
        };
        transport.send(bytes);
      });
    },
    ...(session ? { session } : {}),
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
  const taps = new Set<(m: Tapped) => void>();
  const ports = () => {
    const all = listPorts(raw);
    const live = (p: { state: string }) => p.state !== 'disconnected';
    const port = (p: { id: string; name: string; manufacturer: string }): Port => ({ id: p.id, name: p.name, manufacturer: p.manufacturer });
    return { inputs: all.inputs.filter(live).map(port), outputs: all.outputs.filter(live).map(port) };
  };
  // each port's label, kept until the ports change
  let labels: { inputs: Map<string, string>; outputs: Map<string, string> } | null = null;
  const labelOf = (kind: 'inputs' | 'outputs', id: string): string => {
    if (!labels) {
      const p = ports();
      labels = { inputs: new Map(p.inputs.map((q) => [q.id, portLabel(p.inputs, q.id)])), outputs: new Map(p.outputs.map((q) => [q.id, portLabel(p.outputs, q.id)])) };
    }
    return labels[kind].get(id) ?? id;
  };
  raw.addEventListener('statechange', () => (labels = null));
  const out = (id: string) => {
    const o = raw.outputs.get(id);
    return o && tapped(o, taps, (i) => labelOf('outputs', i));
  };
  return {
    access,
    ports,
    output: out,
    listen(id, take) {
      const input = raw.inputs.get(id);
      if (!input) return () => {};
      const handler = (e: MIDIMessageEvent) => e.data && take(e.data);
      input.addEventListener('midimessage', handler);
      return () => input.removeEventListener('midimessage', handler);
    },
    tap(take) {
      taps.add(take);
      const heard = new Map<MIDIInput, (e: MIDIMessageEvent) => void>();
      const follow = () => {
        for (const input of raw.inputs.values()) {
          if (heard.has(input) || input.state === 'disconnected') continue;
          const handler = (e: MIDIMessageEvent) => e.data && take({ dir: 'rx', port: labelOf('inputs', input.id), id: input.id, data: e.data, time: e.timeStamp });
          input.addEventListener('midimessage', handler);
          heard.set(input, handler);
        }
      };
      follow();
      raw.addEventListener('statechange', follow);
      return () => {
        taps.delete(take);
        raw.removeEventListener('statechange', follow);
        for (const [input, handler] of heard) input.removeEventListener('midimessage', handler);
      };
    },
    linkTo(found) {
      const input = found.input && raw.inputs.get(found.input.id);
      const output = found.output && out(found.output.id);
      if (!input || !output) return `${found.name} needs an input and an output to be read`;
      // the input's messages but SysEx, which the transport assembles itself
      const channel = (take: (m: Uint8Array) => void) => {
        const handler = (e: MIDIMessageEvent) => e.data && e.data[0] !== 0xf0 && e.data[0]! < 0xf8 && (e.data[0]! & 0x80) !== 0 && take(e.data);
        input.addEventListener('midimessage', handler as EventListener);
        return () => input.removeEventListener('midimessage', handler as EventListener);
      };
      return linkOver(new MidiTransport(input, output), found.driver.protocol, channel);
    },
  };
}
