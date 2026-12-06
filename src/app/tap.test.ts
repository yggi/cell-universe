import { afterEach, describe, expect, it } from 'vitest';
import { readTrace } from '../core';
import { tapScript } from './tap';

/** A fake page: Web MIDI with one output and one input, and the globals the script reaches for. */
function page() {
  const sent: number[][] = [];
  class Output {
    name = 'Circuit Tracks MIDI';
    id = 'out-1';
    send(data: number[]) {
      sent.push([...data]);
    }
  }
  const listeners: ((e: { data: Uint8Array; timeStamp: number }) => void)[] = [];
  const input = {
    name: 'Circuit Tracks MIDI',
    id: 'in-1',
    addEventListener: (_: string, h: (typeof listeners)[number]) => listeners.push(h),
    removeEventListener: (_: string, h: (typeof listeners)[number]) => listeners.splice(listeners.indexOf(h), 1),
  };
  const access = { inputs: new Map([['in-1', input]]), addEventListener: () => {} };
  const g = globalThis as Record<string, unknown>;
  g.MIDIOutput = Output;
  g.window = g;
  Object.defineProperty(globalThis, 'navigator', { value: { requestMIDIAccess: async () => access }, configurable: true });
  g.location = { origin: 'https://components.novationmusic.com', pathname: '/circuit-tracks' };
  return { Output, sent, listeners };
}

afterEach(() => {
  const g = globalThis as Record<string, unknown>;
  for (const k of ['MIDIOutput', 'window', 'location', 'midiTrace']) delete g[k];
});

describe('the tap', () => {
  it('records what the tool sends, unchanged, and what the device answers, as a trace the library reads', async () => {
    const { Output, sent, listeners } = page();
    new Function(tapScript())();
    await Promise.resolve();
    await Promise.resolve();
    const out = new Output();
    out.send([0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7]);
    listeners[0]!({ data: Uint8Array.from([0xf0, 0x7e, 0x00, 0x06, 0x02, 0x00, 0x20, 0x29, 0xf7]), timeStamp: performance.now() });
    expect(sent).toEqual([[0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7]]);
    const tap = (globalThis as unknown as { midiTrace: { trace(note?: string): unknown; stop(): void; count(): number } }).midiTrace;
    expect(tap.count()).toBe(2);
    const read = readTrace(JSON.stringify(tap.trace('identity')));
    expect(read).toMatchObject({ schema: 'midi-trace/1', app: 'tap', origin: 'https://components.novationmusic.com/circuit-tracks', note: 'identity' });
    expect('messages' in read && read.messages.map((m) => m.dir)).toEqual(['tx', 'rx']);
    tap.stop();
    out.send([0x90, 60, 100]);
    expect(tap.count()).toBe(2);
    expect(listeners).toHaveLength(0);
  });
});
