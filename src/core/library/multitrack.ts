/**
 * A multitrack recording as the library keeps it (decision 084): a bundle of layout `multitrack`, its `tracks` the
 * recordings of each channel in order and `master` the device's own stereo mix where it made one, its `mix` the
 * person's, mutable, bounced into a stereo recording of its own.
 *
 * A device's files are told apart by their names. The Zoom LiveTrak L6max writes, per project folder
 * `RECORDER/yymmdd_hhmmss/`, `TRACK01_01.wav` to `TRACK04_01.wav` (mono), `TRACK05_ST_01.wav` to `TRACK08_ST_01.wav`
 * (stereo) and `MASTER_01.wav`, the last number the take, all 48 kHz 32-bit float, beside `L6maxPRJDATA.l6maxprj`,
 * whose contents Zoom does not document (read from Zoom's L6max Operation Manual, pp. 87, 97–99; not run on hardware).
 * The L6 writes `TRACK01.WAV` to `TRACK06_ST.WAV` and `MASTER.WAV` (Zoom's L6 Operation Manual, pp. 74–76; read).
 * Any other set of WAVs is tracks in the order of their names.
 */
import { writePage } from '../format/page';
import type { YamlValue } from '../format/yaml';
import { linkTo, type BundlePage, type Mix, type MixTrack } from '../format/library';
import { freeName, slug, type LibraryFile } from '../format/names';

export const MULTITRACK_LAYOUT = 'multitrack';

/** One file of a multitrack, as its name says: a channel's track (its number, whether stereo, its take) or the device's master. */
export interface TrackFile {
  readonly name: string;
  readonly role: 'track' | 'master';
  /** The channel's number, where the name gives one. */
  readonly channel?: number;
  readonly stereo?: boolean;
  /** The take, where the name gives one (`_01`). */
  readonly take?: number;
  /** What the track is called. */
  readonly title: string;
}

const ZOOM = /^(TRACK(\d{2})(?:_(ST|L|R))?|MASTER)(?:_(\d{2}))?\.wav$/i;

/** The files of a multitrack told apart by their names, tracks in channel order then by name, the master last; and which device's names they are. */
export function trackFiles(names: readonly string[]): { readonly files: TrackFile[]; readonly by?: 'zoom-livetrak' } {
  const wavs = names.filter((n) => /\.wav$/i.test(n));
  const zoom = wavs.length > 0 && wavs.every((n) => ZOOM.test(n.split('/').pop()!));
  const files = wavs.map((path): TrackFile => {
    const base = path.split('/').pop()!;
    const m = zoom ? ZOOM.exec(base) : null;
    if (m && /^MASTER/i.test(m[1]!)) return { name: path, role: 'master', ...(m[4] ? { take: Number(m[4]) } : {}), title: 'Master' };
    if (m) {
      const channel = Number(m[2]);
      const side = m[3]?.toUpperCase();
      return {
        name: path,
        role: 'track',
        channel,
        ...(side === 'ST' ? { stereo: true } : {}),
        ...(m[4] ? { take: Number(m[4]) } : {}),
        title: `Track ${channel}${side === 'ST' ? ' (stereo)' : side ? ` ${side}` : ''}`,
      };
    }
    return { name: path, role: 'track', title: base.replace(/\.wav$/i, '') };
  });
  const order = (f: TrackFile) => (f.role === 'master' ? 1e6 : (f.channel ?? 1e5));
  files.sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  return { files, ...(zoom ? { by: 'zoom-livetrak' as const } : {}) };
}

/** A multitrack's bundle page: its tracks and master as slots, a mix of each track at 0 dB in the centre. */
export function multitrackPage(
  title: string,
  dir: string,
  tracks: readonly string[],
  master: string | undefined,
  options: { readonly taken: (name: string) => boolean; readonly added?: string; readonly tags?: readonly string[]; readonly source?: string },
): LibraryFile {
  const name = freeName(`${dir}/${slug(title, 'multitrack')}`, options.taken);
  const frontmatter: { [key: string]: YamlValue } = {
    kind: 'bundle',
    title: title.trim(),
    layout: MULTITRACK_LAYOUT,
    tags: [...(options.tags ?? [])],
    ...(options.added ? { added: options.added } : {}),
    slots: { tracks: tracks.map(linkTo), ...(master ? { master: [linkTo(master)] } : {}) },
    mix: mixValue({ tracks: tracks.map(() => ({})) }),
  };
  const from = options.source ? ` from ${options.source}` : '';
  return { path: `${name}.md`, data: writePage({ frontmatter, body: `A multitrack recording${from}: its tracks, and a mix of them bounced as one.\n` }) };
}

/** A mix as a page writes it: each track's gain, pan, mute and solo where they are not their defaults. */
export function mixValue(mix: Mix): { [key: string]: YamlValue } {
  const track = (t: MixTrack): { [key: string]: YamlValue } => ({
    ...(t.gain ? { gain: Math.round(t.gain * 10) / 10 } : {}),
    ...(t.pan ? { pan: Math.round(t.pan * 100) / 100 } : {}),
    ...(t.mute ? { mute: true } : {}),
    ...(t.solo ? { solo: true } : {}),
  });
  return { ...(mix.gain ? { gain: Math.round(mix.gain * 10) / 10 } : {}), tracks: mix.tracks.map(track) };
}

/** Whether a bundle is a multitrack. */
export const isMultitrack = (b: BundlePage): boolean => b.layout === MULTITRACK_LAYOUT;

/** A multitrack's mix, its tracks as many as its `tracks` slots, each its defaults where the page has none. */
export function mixOf(b: BundlePage): Mix {
  const n = b.slots.tracks?.length ?? 0;
  return { ...(b.mix?.gain ? { gain: b.mix.gain } : {}), tracks: Array.from({ length: n }, (_, i) => b.mix?.tracks[i] ?? {}) };
}
