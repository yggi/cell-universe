/**
 * A MIDI trace (decision 025): what went over the wire, both ways, in time, kept as a file so a fact about a device can
 * name the recording it came from (decision 004). Written as `midi-trace/1`; read too, as they are, KO-Multitool's
 * `ko133.trace/1` captures (yggi/ep133-sysex `traces/README.md` @ v0.3.0), whose messages are the same `{ t, dir, hex }`.
 */
import { fromHex, hex } from './describe';

export const TRACE_SCHEMA = 'midi-trace/1';

export interface TraceMessage {
  /** Milliseconds from the trace's start. */
  readonly t: number;
  /** `tx` sent by the app that recorded, `rx` received by it. */
  readonly dir: 'tx' | 'rx';
  /** The port's name, as the browser lists it. */
  readonly port?: string;
  readonly hex: string;
}

export interface Trace {
  readonly schema: string;
  readonly capturedAt: string;
  /** What recorded it: this app, a tap in a vendor's tool, KO-Multitool. */
  readonly app: string;
  /** The page it was recorded on, for a tap. */
  readonly origin?: string;
  readonly note?: string;
  readonly messages: readonly TraceMessage[];
}

export function newTrace(app: string, capturedAt: string, messages: readonly TraceMessage[], extra: { origin?: string; note?: string } = {}): Trace {
  return { schema: TRACE_SCHEMA, capturedAt, app, ...extra, messages };
}

export const writeTrace = (trace: Trace): string => `${JSON.stringify({ ...trace, messageCount: trace.messages.length }, null, 1)}\n`;

const HEX = /^[0-9a-fA-F]{2}( [0-9a-fA-F]{2})*$/;

/** A trace read from its file's text: either schema, every message checked; or what is wrong with it. */
export function readTrace(text: string): Trace | { readonly problem: string } {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return { problem: 'it is not JSON' };
  }
  if (!v || typeof v !== 'object') return { problem: 'it is not a trace' };
  const o = v as Record<string, unknown>;
  if (o.schema !== TRACE_SCHEMA && o.schema !== 'ko133.trace/1') return { problem: `its schema is ${String(o.schema)}, not ${TRACE_SCHEMA} or ko133.trace/1` };
  if (!Array.isArray(o.messages)) return { problem: 'it has no messages' };
  const messages: TraceMessage[] = [];
  for (const [i, m] of (o.messages as unknown[]).entries()) {
    const x = (m ?? {}) as Record<string, unknown>;
    if (typeof x.t !== 'number' || (x.dir !== 'tx' && x.dir !== 'rx') || typeof x.hex !== 'string' || !HEX.test(x.hex.trim()))
      return { problem: `message ${i + 1} is not { t, dir, hex }` };
    messages.push({ t: x.t, dir: x.dir, hex: x.hex.trim().toUpperCase(), ...(typeof x.port === 'string' ? { port: x.port } : {}) });
  }
  return {
    schema: o.schema,
    capturedAt: typeof o.capturedAt === 'string' ? o.capturedAt : '',
    app: typeof o.app === 'string' ? o.app : 'unknown',
    ...(typeof o.origin === 'string' ? { origin: o.origin } : {}),
    ...(typeof o.note === 'string' ? { note: o.note } : {}),
    messages,
  };
}

/** A message's bytes. */
export const bytesOf = (m: TraceMessage): Uint8Array => fromHex(m.hex);

/** A message as a trace keeps it, its time from the trace's start. */
export const traced = (dir: 'tx' | 'rx', data: ArrayLike<number>, t: number, port?: string): TraceMessage => ({
  t: Math.round(t * 10) / 10,
  dir,
  ...(port ? { port } : {}),
  hex: hex(data),
});
