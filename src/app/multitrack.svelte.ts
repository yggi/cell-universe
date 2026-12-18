// A multitrack recording in the app (decision 084): a project's WAVs imported as recordings and a bundle of them, its
// mix set from its page and kept in the one history, heard as it stands and bounced into a stereo recording of its own.
import {
  encodeWavFloat32,
  isItem,
  linkTo,
  mixdown,
  mixOf,
  mixValue,
  multitrackPage,
  peaksOfWav,
  samplePages,
  slug,
  trackFiles,
  withKey,
  type BundlePage,
  type LibraryFile,
  type Mix,
  type MixSource,
} from '../core';
import { sha256 } from '../web/codec';
import { keepPeaks } from '../web/peaks';
import { play } from './audio';
import { change } from './changes.svelte';
import { fileOf } from './page-file';
import { editPage } from './pages.svelte';
import { route } from './route.svelte';
import { now, session } from './session.svelte';
import { dbOf } from '@yggi/cell-ui/dsp';

const taken = (files: readonly LibraryFile[]) => (name: string) => !!session.library?.pages.has(name) || files.some((f) => f.path === `${name}.md`);

/** A project folder's name as a title: a LiveTrak's `yymmdd_hhmmss` as its date and time. */
export function projectTitle(folder: string, by?: string): string {
  const m = /^(\d{2})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})$/.exec(folder);
  if (m) return `${by === 'zoom-livetrak' ? 'LiveTrak ' : ''}20${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`;
  return folder.replace(/[_]+/g, ' ').trim() || 'Multitrack';
}

/** A project's WAVs (a folder picked, or files chosen) imported: each a recording, and the bundle of them with a mix. */
export const importMultitrack = (picked: readonly File[], dir: string) => {
  let after = () => {};
  return change('Importing the multitrack…', async () => {
    const byName = new Map(picked.map((f) => [f.webkitRelativePath || f.name, f]));
    const { files: tracks, by } = trackFiles([...byName.keys()]);
    if (!tracks.length) throw new Error('No WAV files among them.');
    const folder = (picked[0]?.webkitRelativePath || '').split('/').at(-2) ?? '';
    const title = projectTitle(folder, by);
    const home = `${dir}/${slug(title, 'multitrack')}`;
    const known = new Map(session.pages.flatMap((p) => ('hash' in p && p.hash ? [[p.hash, p.name] as const] : [])));
    const write: LibraryFile[] = [];
    const names: string[] = [];
    let master: string | undefined;
    for (const t of tracks) {
      const bytes = new Uint8Array(await byName.get(t.name)!.arrayBuffer());
      const got = await samplePages(
        { name: t.name.split('/').pop()!, bytes },
        {
          dir: home,
          sha256,
          added: now(),
          title: `${title} ${t.title}`,
          tags: ['imported', t.role === 'master' ? 'mix' : 'track'],
          taken: taken(write),
          note: `Imported from ${t.name}.`,
        },
      );
      if ('problem' in got) throw new Error(got.problem);
      let name = known.get(got.hash);
      if (!name) {
        write.push(...got.files);
        name = got.files.find((f) => f.path.endsWith('.md'))!.path.slice(0, -3);
        known.set(got.hash, name);
        const peaks = peaksOfWav(bytes);
        if (!('problem' in peaks)) await keepPeaks(session.store!, got.hash, peaks); // decision 030
      }
      if (t.role === 'master') master = name;
      else names.push(name);
    }
    const bundle = multitrackPage(title, home, names, master, { taken: taken(write), added: now(), tags: ['multitrack'], ...(by ? { source: 'a Zoom LiveTrak' } : {}) });
    write.push(bundle);
    after = () => route.go('bundles', bundle.path.slice(0, -3));
    return { say: `Imported ${title}: ${names.length} track${names.length === 1 ? '' : 's'}${master ? ' and its master' : ''}, and a mix of them.`, write };
  }).then((ok) => (ok && after(), ok));
};

/** A multitrack's mix kept, as one change. */
export const setMix = (bundle: BundlePage, mix: Mix, say = `${bundle.title}'s mix saved.`) => editPage('Saving the mix…', bundle, (t) => withKey(t, 'mix', mixValue(mix)), say);

/** Each track's file and recipe, read; a slot empty or not a recording a silent track. */
async function sources(bundle: BundlePage): Promise<(MixSource | null)[]> {
  const out: (MixSource | null)[] = [];
  for (const n of bundle.slots.tracks ?? []) {
    const p = n ? session.library?.pages.get(n) : undefined;
    out.push(p && isItem(p) && p.kind === 'recording' && p.attachment ? { wav: await fileOf(p), recipe: p.recipe } : null);
  }
  return out;
}

/** The mix rendered: stereo, at the first track's rate. */
export async function renderMix(bundle: BundlePage, mix: Mix = mixOf(bundle)) {
  const s = await sources(bundle);
  const first = s.find((x) => x);
  if (!first) return { problem: 'no track is a recording' } as const;
  const rate = new DataView(first.wav.buffer, first.wav.byteOffset).getUint32(24, true);
  const r = mixdown(s, mix, rate);
  return 'problem' in r ? r : { ...r, rate };
}

/** The mix heard as it stands, unsaved changes and all. */
export const hearMix = (bundle: BundlePage, mix: Mix) =>
  session.task('Mixing…', async () => {
    const r = await renderMix(bundle, mix);
    if ('problem' in r) throw new Error(r.problem);
    session.said = '';
    await play(encodeWavFloat32(r.channels, r.rate), 0, { key: bundle.name, title: `${bundle.title}, mixed`, page: bundle.name });
  });

/** The mix bounced (decision 084): a stereo recording of 32-bit float beside the bundle, its source the bundle. */
export const bounceMix = (bundle: BundlePage, mix: Mix, title: string) => {
  let after = () => {};
  return change('Bouncing the mix…', async () => {
    const r = await renderMix(bundle, mix);
    if ('problem' in r) throw new Error(r.problem);
    const bytes = encodeWavFloat32(r.channels, r.rate);
    const dir = bundle.name.split('/').slice(0, -1).join('/') || 'samples';
    const got = await samplePages(
      { name: `${title}.wav`, bytes },
      {
        dir,
        sha256,
        added: now(),
        title,
        tags: ['mix'],
        source: linkTo(bundle.name),
        note: `Bounced from [[${bundle.name}]]: its tracks through their recipes and its mix.`,
        taken: (n) => !!session.library?.pages.has(n),
      },
    );
    if ('problem' in got) throw new Error(got.problem);
    const page = got.files.find((f) => f.path.endsWith('.md'))!.path.slice(0, -3);
    after = () => {
      const peaks = peaksOfWav(bytes);
      if (!('problem' in peaks)) void keepPeaks(session.store!, got.hash, peaks);
      route.go('recordings', page);
    };
    const peakDb = dbOf(r.peak);
    return {
      say: `Bounced ${title}: the mix in stereo, peaking at ${peakDb.toFixed(1)} dBFS${r.peak > 1 ? ', over full scale: kept as float, lower the master to fit' : ''}.`,
      write: got.files,
    };
  }).then((ok) => (ok && after(), ok));
};
