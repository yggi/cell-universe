// A device described in the app (decision 213): added by hand with a name, its jacks and its channels, on a port here or
// at a cable of the loaded setup; and an entry of its page's four lists added, changed or taken out, each with an Undo.
import {
  describedPage,
  driverFor,
  goesWith,
  withEntry,
  withKey,
  withoutEntry,
  type DevicePage,
  type HandDevice,
  type Jack,
  type Route,
  type SaidEntry,
  type SaidKey,
  type SaidRow,
  type YamlValue,
} from '../../core';
import { change } from '../changes.svelte';
import { devices } from '../devices.svelte';
import { dialogs } from '../dialogs.svelte';
import { editPage } from '../pages.svelte';
import { hrefOf } from '../route.svelte';
import { now, session } from '../session.svelte';
import { setups } from '../setups.svelte';

/** What adding a device by hand is answered with: the device, and the cable that reaches it. */
export interface AddedByHand {
  readonly device: HandDevice;
  /** The jack of the loaded setup's device it is cabled to, and its own. */
  readonly cable?: { readonly from: string; readonly out: string; readonly in: string };
}

/** What an entry's dialog is given: the list, the page, and the entry changed, or what a new one starts as. */
export interface EntryOptions {
  readonly kind: 'said';
  readonly title: string;
  readonly key: SaidKey;
  readonly page: DevicePage;
  readonly row?: SaidRow;
  /** What a new entry starts from: a part of the driver's, by its id. */
  readonly from?: SaidEntry;
}

export const KEY_WORDS: Readonly<Record<SaidKey, string>> = { jacks: 'jack', parts: 'channel', programs: 'program', controls: 'control' };

/** The signals a jack carries one way, in words. */
export const carried = (v: YamlValue | undefined): string => (Array.isArray(v) ? v : [v]).map((s) => (s === 'midi' ? 'MIDI' : String(s))).join(', ');

/** The MIDI ports here no device kept speaks by and no driver of its own claims: those a device described by hand may be on. */
export const freePorts = (): string[] => [...new Set(devices.found.filter((f) => f.driver.generic && !devices.pageFor(f)).map((f) => f.name))];

const midiOut = (j: Jack) => !j.usb && j.modes.some((m) => m.streams.some((s) => s.signal === 'midi' && s.direction === 'out'));

/** The jacks MIDI leaves by on the loaded setup's devices, which a cable may go from: those with none on them yet first. */
export function cableEnds(): { readonly device: DevicePage; readonly jack: Jack; readonly used: boolean }[] {
  const setup = setups.loadedPage();
  if (!setup) return [];
  const { wires } = setups.graph(setups.folded(setup).setup);
  return setup.devices
    .flatMap((n) => devices.pages().filter((p) => p.name === n))
    .flatMap((device) =>
      (driverFor(device)?.jacks ?? []).filter(midiOut).map((jack) => ({ device, jack, used: wires.some((w) => w.from === device.name && w.out?.startsWith(`${jack.id}.`)) })),
    )
    .sort((a, b) => Number(a.used) - Number(b.used));
}

/** A device added by hand, asked for in a dialog; its page opened. */
export async function addByHand(): Promise<void> {
  const got = await dialogs.custom<AddedByHand>({ kind: 'device', title: 'Add a device', confirm: 'Add', wide: true });
  if (!got) return;
  const file = describedPage(got.device, (n) => !!session.library?.pages.has(n), now());
  const name = file.path.slice(0, -3);
  const setup = got.cable && setups.loadedPage();
  const ok = await change(`Adding ${got.device.title}…`, async () => {
    if (!got.cable || !setup) return { say: `Added ${got.device.title}.`, write: [file] };
    const route: Route = { from: got.cable.from, out: got.cable.out, to: name, in: got.cable.in, signal: 'midi' };
    const r = setups.routeAdded(setup, route).rule(await session.textOf(setup.name));
    if ('problem' in r) throw new Error(`${setup.title}: ${r.problem}`);
    return { say: `Added ${got.device.title}, and its cable to ${setup.title}.`, write: [file, { path: `${setup.name}.md`, data: r.text }] };
  });
  if (ok) location.hash = hrefOf('devices', name);
}

/** An entry of a page's lists asked for and written: a new one, or the one at `row` changed. */
export async function askEntry(page: DevicePage, key: SaidKey, row?: SaidRow, from?: SaidEntry): Promise<void> {
  const entry = await dialogs.custom<SaidEntry>({
    kind: 'said',
    title: row || from ? `${String((row?.entry ?? from)![key === 'jacks' ? 'label' : 'name'] ?? row?.entry.id ?? `A ${KEY_WORDS[key]}`)}` : `Add a ${KEY_WORDS[key]}`,
    confirm: row ? 'Keep' : 'Add',
    wide: true,
    key,
    page,
    ...(row ? { row } : {}),
    ...(from ? { from } : {}),
  } as EntryOptions & { readonly confirm: string; readonly wide: boolean });
  if (!entry) return;
  const name = String(entry[key === 'jacks' ? 'label' : 'name'] ?? KEY_WORDS[key]);
  await editPage(`Keeping ${name}…`, page, (t) => withEntry(t, key, entry, row), row ? `${name} on ${page.title} changed.` : `${name} added to ${page.title}.`);
}

/** An entry taken out; asked first where a channel's programs and controls go with it. */
export async function dropEntry(page: DevicePage, key: SaidKey, row: SaidRow): Promise<void> {
  const name = String(row.entry[key === 'jacks' ? 'label' : 'name'] ?? row.entry.id ?? KEY_WORDS[key]);
  // (a channel the driver has keeps what is named on it: only its own name goes)
  const own = key === 'parts' && row.entry.channel !== undefined && row.read;
  const n = own ? goesWith(page.meta, row) : { programs: 0, controls: 0 };
  const with_ = [n.programs && `${n.programs} program${n.programs === 1 ? '' : 's'}`, n.controls && `${n.controls} control${n.controls === 1 ? '' : 's'}`]
    .filter(Boolean)
    .join(' and ');
  if (with_ && !(await dialogs.ask({ title: `Take ${name} out?`, body: `The ${with_} named on it go with it.`, confirm: 'Take out' }))) return;
  await editPage(`Taking ${name} out…`, page, (t) => withoutEntry(t, key, row, !!with_), `${name} taken out of ${page.title}.`);
}

/** The port here a device described by hand is on, said or let go. */
export const setPort = (page: DevicePage, port: string | undefined) =>
  editPage('Keeping its port…', page, (t) => withKey(t, 'port', port), port ? `${page.title} is on ${port}.` : `${page.title} has no port here.`);
