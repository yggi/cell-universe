/**
 * A setup's patch as webmidi's matrix reads it (decisions 095 and 106): a book of one setup, made from the page and read
 * back from it, so `PatchMatrix` draws and edits it as it is. Its outputs are the devices this computer sends MIDI to,
 * keyed by page, each with its profile from its page's `midi`; its rows are this computer's keys, then the devices whose
 * MIDI comes in, keyed by title (webmidi keys an input by its port's name); its clock row is the setup's clock
 * followers. The page keeps devices by page, never ports.
 */
import { activeSetup, DEFAULT_PROFILE, inputRow, type DeviceProfile, type Routes, type SetupBook } from '@yggi/webmidi/core';
import { COMPUTER, isHost, type DeviceMidi, type PatchRoute } from '../format/library';

/** The routes' context in the book: this app's one. */
export const PATCH_CONTEXT = 'universe';
/** The row of what is played on this computer's own keys: `COMPUTER` on the page. */
export const KEYS_ROW = 'keys';

/** A device at one end of the patch: its page, its title, its port's id where it is plugged in, and its profile. */
export interface PatchEnd {
  readonly page: string;
  readonly title: string;
  readonly port?: string | undefined;
  readonly midi?: DeviceMidi | undefined;
}

const rowOf = (e: PatchEnd) => inputRow({ id: e.port ?? e.page, name: e.title });

/** A device's `midi` as webmidi's profile, its defaults where it says nothing. */
export const profileFrom = (m: DeviceMidi | undefined): DeviceProfile => ({
  drums: m?.drums ?? {},
  bend: m?.bend ?? DEFAULT_PROFILE.bend,
  mpe: m?.mpe ? { from: m.mpe[0], to: m.mpe[1] } : null,
  latency: m?.latency ?? 0,
});

/** webmidi's profile as a device's `midi`, only what differs from the defaults; undefined where nothing does. */
export function midiFrom(p: DeviceProfile | undefined): DeviceMidi | undefined {
  if (!p) return undefined;
  const m: { -readonly [K in keyof DeviceMidi]: DeviceMidi[K] } = {};
  if (Object.keys(p.drums).length) m.drums = { ...p.drums };
  if (p.bend !== DEFAULT_PROFILE.bend) m.bend = p.bend;
  if (p.mpe) m.mpe = [p.mpe.from, p.mpe.to];
  if (p.latency) m.latency = p.latency;
  return Object.keys(m).length ? m : undefined;
}

/** The book `PatchMatrix` draws: one setup, its outputs `to`, its routes the patch's, its clock row `clock`. */
export function bookOf(patch: readonly PatchRoute[], clock: readonly string[], outputs: readonly PatchEnd[], inputs: readonly PatchEnd[]): SetupBook {
  const routes: Record<string, Record<string, number | readonly number[]>> = {};
  for (const r of patch) {
    const from = isHost(r.from) ? KEYS_ROW : inputs.find((i) => i.page === r.from);
    if (!from || !outputs.some((o) => o.page === r.to)) continue;
    (routes[typeof from === 'string' ? from : rowOf(from)] ??= {})[r.to] = r.channel;
  }
  const setup = {
    id: 'patch',
    name: 'Patch',
    outputs: outputs.map((o) => ({ key: o.page, id: o.port ?? `page:${o.page}`, name: o.title })),
    plays: {},
    routes: { [PATCH_CONTEXT]: routes as Routes },
    clock: clock.filter((c) => outputs.some((o) => o.page === c)),
  };
  const devices = Object.fromEntries(outputs.flatMap((o) => (o.midi ? [[o.title, profileFrom(o.midi)] as const] : [])));
  return { version: 1, devices, defaults: DEFAULT_PROFILE, setups: [setup], active: setup.id };
}

/** What `PatchMatrix` handed back, as the page reads it. */
export interface PatchRead {
  readonly patch: PatchRoute[];
  readonly clock: string[];
  /** The devices it sends MIDI to now, by page: those added from the devices plugged in, and none taken out. */
  readonly outputs: string[];
  /** Each output's profile as the matrix left it, by page (undefined: nothing but the defaults). */
  readonly midi: Readonly<Record<string, DeviceMidi | undefined>>;
}

/**
 * A book `PatchMatrix` handed back, read as the page's patch, clock row, outputs and their profiles. `known` are the
 * devices it could add (the setup's own and those plugged in), matched by page or by port; rows and outputs it doesn't
 * know are passed by.
 */
export function patchFromBook(book: SetupBook, known: readonly PatchEnd[], inputs: readonly PatchEnd[]): PatchRead {
  const setup = activeSetup(book);
  const pageOf = new Map<string, PatchEnd>();
  for (const o of setup.outputs) {
    // (a lone output taken out stays as an output with no device, under its key: no device is there)
    if (o.id === 'none') continue;
    const end = known.find((k) => k.page === o.key) ?? known.find((k) => k.port !== undefined && k.port === o.id);
    if (end) pageOf.set(o.key, end);
  }
  const routes = setup.routes[PATCH_CONTEXT] ?? {};
  const patch: PatchRoute[] = [];
  for (const [row, crossings] of Object.entries(routes)) {
    const from = row === KEYS_ROW ? COMPUTER : inputs.find((i) => rowOf(i) === row)?.page;
    if (!from) continue;
    for (const [key, channel] of Object.entries(crossings)) {
      const to = pageOf.get(key)?.page;
      if (to) patch.push({ from, to, channel });
    }
  }
  const ends = [...pageOf.values()];
  return {
    patch,
    clock: setup.clock.flatMap((c) => pageOf.get(c)?.page ?? []),
    outputs: ends.map((e) => e.page),
    midi: Object.fromEntries(ends.map((e) => [e.page, midiFrom(book.devices[e.title])])),
  };
}

/** The row a device's input is in the book: what `forwardsOf` takes for a message it plays. */
export const patchRow = (e: PatchEnd): string => rowOf(e);
