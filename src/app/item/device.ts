// A device at a glance (decision 081, after 072): what its card and its pill show, from its page, what is found of it on
// the ports, and its driver: whether it is there, the ports it speaks by and its other ones by their labels, its audio,
import { readHost } from '../../web/local/host';
// the firmware it is taken to run, what it can do, and when it was last read. One model, two sizes, as `facts.ts` is
// for the other kinds.
import { driverFor, driverWords, firmwareKnown, saysHow, type AudioFound, type FirmwareKnown, type DevicePage, type Driver, type Found } from '../../core';
import { devices } from '../devices.svelte';

/** A port as a face shows it: what it is to the device, its label, which ways it goes. */
export interface PortChip {
  /** `speaks` for the one it speaks by, else its role (`jacks`, `editor`, `more`). */
  readonly role: string;
  readonly label: string;
  readonly ways: string;
  /** What the role is, in words, for its title. */
  readonly about: string;
}

export interface DeviceAtAGlance {
  readonly title: string;
  /** Its maker's and its model's names, or what a generic device is. */
  readonly what: string;
  readonly driver: Driver | undefined;
  /** What is found of it on the MIDI ports now, for its icon. */
  readonly midi?: Found;
  readonly online: boolean;
  readonly reading: boolean;
  /** Where it is, in a word or two: its port's label, or why it isn't there. */
  readonly where: string;
  readonly ports: readonly PortChip[];
  /** The audio interface it is, by its name and ways. */
  readonly audio?: string;
  /** Its firmware's chain from MIDI 1.0, its driver's fold (decision 077). */
  readonly firmware?: string;
  /** The release it runs and how that is known: read this visit, said or last read on its page, else assumed (decision 077). */
  readonly runs?: FirmwareKnown;
  /** The releases its driver knows, to offer when the person says what it runs. */
  readonly releases: readonly string[];
  /** What it can do now, and in all, as its driver says. */
  readonly can: { readonly done: number; readonly all: number; readonly list: string };
  /** When it was last read, `never read`, or nothing where its driver reads nothing. */
  readonly read?: string;
  /** Which of its ports of one name it speaks by, and how many there are, where there are more than one. */
  readonly speaks?: { readonly n: number; readonly of: number };
}

const ways = (p: { input?: unknown; output?: unknown }) => (p.input && p.output ? 'in · out' : p.input ? 'in' : 'out');
const labelOf = (p: { input?: { id: string }; output?: { id: string } }) => (p.output ? devices.portLabel('tx', p.output.id) : devices.portLabel('rx', p.input?.id));

/** This computer in a line: the browser the app runs in, and on what. */
const hostWhat = (): string => {
  const h = readHost();
  return `${h.browser} · ${h.platform}`;
};

/** A device's face: its page's, with what is found of it now; or a device found and not yet added. */
export function deviceAtAGlance(page: DevicePage | undefined, found: { readonly midi?: Found; readonly audio?: AudioFound } = {}): DeviceAtAGlance {
  const midi = found.midi ?? (page ? devices.foundFor(page) : undefined);
  const audio = found.audio ?? (page ? devices.audioFor(page) : undefined);
  const driver = page ? driverFor(page) : (midi ?? audio)?.driver;
  // this computer is always here: the app runs on it (decision 150)
  const host = !!driver?.host;
  // one with no port of its own, reached through a cable (decision 213)
  const reach = page && !midi && !audio ? (devices.reach(page, 'to') ?? devices.reach(page, 'from')) : undefined;
  const online = host || !!midi || !!audio || !!reach;
  const ports: PortChip[] = midi
    ? [
        { role: 'speaks', label: labelOf(midi), ways: ways(midi), about: 'the port it is spoken to and heard by' },
        ...(midi.others ?? []).map((o) => ({ role: o.role, label: labelOf(o), ways: ways(o), about: o.label })),
      ]
    : [];
  const more = midi ? ports.filter((p) => p.role === 'speaks' || p.role === 'more').length : 0;
  const snap = page ? devices.lastSnapshot(page) : undefined;
  const capabilities = driver?.capabilities ?? [];
  return {
    title: page?.title ?? driver?.title ?? (midi ?? audio)?.name ?? '?',
    // this computer is what the browser says it is: its browser and its platform (decision 167)
    what: host
      ? hostWhat()
      : driver
        ? driver.generic && page && Object.values(saysHow(page)).some(Boolean)
          ? 'described on its page'
          : driver.fallback || driver.generic
            ? driverWords(driver)
            : `${driver.maker} ${driver.name}`
        : `driver ${page?.driver ?? '?'} (unknown)`,
    driver,
    ...(midi ? { midi } : {}),
    online,
    reading: !!page && devices.reading === page.name,
    where: host
      ? 'always here'
      : midi
        ? labelOf(midi)
        : audio
          ? `audio ${audio.name}`
          : reach
            ? `through ${reach.at}`
            : devices.midi || page?.audio
              ? 'not plugged in'
              : 'MIDI not connected',
    ports,
    ...(audio ? { audio: `${audio.name} · ${ways(audio)}` } : {}),
    ...(driver?.firmware ? { firmware: driver.firmware.chain.join(' → ') } : {}),
    ...(() => {
      const runs = driver && page ? firmwareKnown(driver, page, devices.live[page.name]?.state.firmware) : null;
      return runs ? { runs } : {};
    })(),
    releases: driver?.firmware && driver.firmware.version !== 'unread' ? [driver.firmware.id] : [],
    can: {
      done: capabilities.filter((c) => c.standing === 'done').length,
      all: capabilities.length,
      list: capabilities.map((c) => `${c.standing === 'done' ? '✓' : '·'} ${c.what}`).join('\n'),
    },
    ...(snap ? { read: `read ${snap.taken.slice(0, 16).replace('T', ' ')}` } : driver?.read ? { read: 'never read' } : {}),
    ...(midi && more > 1 ? { speaks: { n: devices.speaksBy(midi), of: more } } : {}),
  };
}
