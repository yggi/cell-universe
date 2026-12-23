// Where a drum score's drums land on a device (decision 070), kept in this browser by the device page's name as its
// channels are (`channels.ts`): for each voice of drums, which pad each General MIDI drum finds, or that it is not
// played; and what its pads were last read to hold, where its driver reads them, so they are named while it is away.
import { drumMapOf, driverOf, type DevicePage, type DeviceVoice, type DrumMap, type PadHeld } from '../../core';
import { devices } from '../devices.svelte';
import { keepJson, keptJson } from '../kept';

const MAPS = (page: string) => `drums.${page}`;
const HELD = (page: string) => `pads.${page}`;

const record = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** What a kept list of pads is, each entry a pad with a key and a label; anything else passed by. */
function heldOf(v: unknown): Record<string, PadHeld[]> {
  const out: Record<string, PadHeld[]> = {};
  for (const [voice, pads] of Object.entries(record(v))) {
    if (!Array.isArray(pads)) continue;
    out[voice] = pads.flatMap((p: unknown) => {
      const { key, label, slot, name, level, pan, mode } = record(p);
      return typeof key === 'number' && typeof label === 'string'
        ? [
            {
              key,
              label,
              ...(typeof slot === 'string' ? { slot } : {}),
              ...(typeof name === 'string' ? { name } : {}),
              ...(typeof level === 'number' ? { level } : {}),
              ...(typeof pan === 'number' ? { pan } : {}),
              ...(typeof mode === 'string' ? { mode } : {}),
            },
          ]
        : [];
    });
  }
  return out;
}

class Drums {
  // (read from this browser once each, a plain cache, so a view's derivations read them; what changes is told by `#changed`)
  #maps: Record<string, Record<string, unknown>> = {};
  #held: Record<string, { held: Record<string, PadHeld[]>; from?: string }> = {};
  #changed = $state(0);
  /** The device whose pads are being read, and what the last read said went wrong, by page. */
  reading = $state<string | null>(null);
  problems = $state<Record<string, readonly string[]>>({});

  #mapsOf(page: string): Record<string, unknown> {
    void this.#changed;
    if (!(page in this.#maps)) this.#maps[page] = record(keptJson(MAPS(page)));
    return this.#maps[page]!;
  }

  /** A voice's map, only drums on its own pads. */
  mapOf(page: string, voice: Pick<DeviceVoice, 'id' | 'pads'>): DrumMap {
    return drumMapOf(this.#mapsOf(page)[voice.id], voice.pads ?? []);
  }

  /** A voice's map set; an empty one forgets it, every drum as placed. */
  setMap(page: string, voice: string, map: DrumMap): void {
    const { [voice]: _, ...rest } = this.#mapsOf(page);
    const next = Object.keys(map).length ? { ...rest, [voice]: map } : rest;
    this.#maps[page] = next;
    keepJson(MAPS(page), Object.keys(next).length ? next : undefined);
    this.#changed++;
  }

  /** What a device's pads were last read to hold, by voice, and what from. */
  heldOf(page: string): { readonly held: Readonly<Record<string, readonly PadHeld[]>>; readonly from?: string } {
    void this.#changed;
    if (!(page in this.#held)) {
      const kept = record(keptJson(HELD(page)));
      this.#held[page] = { held: heldOf(kept.held), ...(typeof kept.from === 'string' ? { from: kept.from } : {}) };
    }
    return this.#held[page]!;
  }

  /** A voice's pads, named by what they were last read to hold. */
  padsOf(page: string, voice: Pick<DeviceVoice, 'id' | 'pads'>): PadHeld[] {
    const read = this.heldOf(page).held[voice.id] ?? [];
    return (voice.pads ?? []).map((p) => read.find((r) => r.key === p.key) ?? p);
  }

  /** Whether a device's driver reads its pads, and it is plugged in. */
  canRead(page: DevicePage): boolean {
    return !!driverOf(page.driver)?.pads && !!devices.foundFor(page);
  }

  /** What a device's pads hold, read by its driver and kept; says why not, in words, or nothing. */
  async read(page: DevicePage): Promise<string | null> {
    const pads = driverOf(page.driver)?.pads;
    if (!pads) return `${page.title}'s driver reads no pads`;
    if (devices.reading || devices.pull) return `${page.title} is busy being read`;
    this.reading = page.name;
    try {
      const got = await devices.withLink(page, pads);
      if (typeof got === 'string') return got;
      const kept = { held: { ...got.held } as Record<string, PadHeld[]>, ...(got.from ? { from: got.from } : {}) };
      this.#held[page.name] = kept;
      keepJson(HELD(page.name), kept);
      this.#changed++;
      this.problems = { ...this.problems, [page.name]: got.problems };
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    } finally {
      this.reading = null;
    }
  }
}

export const drums = new Drums();
