// What every sampler's driver brings to the app, written once (decision 047) from what it declares (`Driver.samples`,
// `Driver.sampleRate`): on a device's page, its slots as last read with each one's pull and play, and how its samples
// come and go; pulling them all, listing them, stopping a pull, for a driver whose read pulls them; on a recording's page,
// heard as each sampler plays it and saved as each takes it. Nothing here writes a device (decision 004).
import { DRIVERS, driverOf, isItem, isWav, slug, type Driver, type LibraryPage, type SampleStore } from '../../core';
import { renditionOf } from '../../web/renditions';
import { download } from '../files';
import { action, block, glance, type AnyAction, type Provider } from '../contrib/types';
import { devices } from '../devices.svelte';
import { hearAs } from '../hear';
import { notify } from '../notify.svelte';
import { session } from '../session.svelte';
import Samples from './Samples.svelte';

const storeOf = (p: LibraryPage): SampleStore | undefined => (p.kind === 'device' ? driverOf(p.driver)?.samples : undefined);
/** A sampler whose samples come over its link, by its driver's read. */
const pulled = (p: LibraryPage) => storeOf(p)?.pull.via === 'link';
const online = (p: LibraryPage) => p.kind === 'device' && !!devices.foundFor(p);
const isRecording = (p: LibraryPage) => isItem(p) && p.kind === 'recording' && isWav(p);

const ROUTE = { link: 'over its MIDI, here', file: 'in a file', vendor: 'with its maker’s tool' } as const;
const STANDING = { done: '', next: ' (next)', planned: ' (not yet)', blocked: ' (blocked)' } as const;

/** How a sampler's samples come and go, in two lines. */
function routes(p: LibraryPage): string {
  const s = storeOf(p);
  if (!s) return '';
  return `Its samples come into the library ${ROUTE[s.pull.via]}${STANDING[s.pull.standing]}: ${s.pull.how}.\nThey go to it ${ROUTE[s.send.via]}${STANDING[s.send.standing]}: ${s.send.how}.`;
}

/** A recording rendered as a sampler takes it, saved as a file for its maker's tool. */
async function saveFor(page: LibraryPage, driver: Driver): Promise<void> {
  if (!isItem(page) || !session.store || !driver.sampleRate) return;
  const r = await renditionOf(session.store, page, { rate: driver.sampleRate });
  if ('problem' in r) return void notify(r.problem, 'warn');
  download(r.wav, `${slug(page.title, 'sample')}-${driver.sampleRate}.wav`, 'audio/wav');
  notify(`Saved for the ${driver.name} at ${driver.sampleRate} Hz mono 16-bit${r.clipped ? `, ${r.clipped} samples clipped` : ''}.`);
}

const forEachSampler = (make: (d: Driver & { readonly sampleRate: number }) => AnyAction): AnyAction[] =>
  DRIVERS.filter((d): d is Driver & { readonly sampleRate: number } => !!d.samples && !!d.sampleRate).map(make);

export const samplers: Provider = {
  id: 'samplers',
  // how many it holds and how many the library keeps, at a glance (decision 158)
  glances: [
    glance({
      id: 'samples-held',
      on: 'page',
      when: (s) => pulled(s.page),
      replaces: 'slots',
      order: 20,
      cells: (s) => {
        const sounds = s.page.kind === 'device' ? (devices.holdingOf(s.page)?.placements ?? []) : [];
        const hashes = new Set(session.pages.filter(isItem).map((i) => i.hash));
        const kept = sounds.filter((p) => p.item && hashes.has(p.item)).length;
        return [{ label: 'Samples', value: sounds.length ? `${sounds.length} sounds` : '—', says: sounds.length ? `${kept} in the library` : 'never pulled' }];
      },
    }),
  ],
  blocks: [
    block({
      id: 'samples-held',
      side: 'on',
      on: 'page',
      when: (s) => pulled(s.page),
      replaces: 'slots',
      order: 20,
      component: Samples,
      props: (s) => ({ page: s.page }),
    }),
    block({ id: 'sample-routes', side: 'on', on: 'page', order: 25, when: (s) => !!storeOf(s.page), text: (s) => routes(s.page) }),
  ],
  actions: [
    action({
      id: 'pull',
      roles: ['sampler'],
      do: 'manage',
      on: 'page',
      label: 'Pull samples',
      icon: 'import',
      hint: 'what the library lacks, as WAV recordings',
      rank: 'primary',
      when: (s) => s.page.kind === 'device' && pulled(s.page) && online(s.page) && !devices.pull,
      run: (s) => s.page.kind === 'device' && devices.pullSamples(s.page, { download: true }),
    }),
    action({
      id: 'list',
      roles: ['sampler'],
      do: 'edit',
      on: 'page',
      label: 'List samples only',
      hint: 'their names and slots, nothing pulled',
      rank: 'more',
      when: (s) => s.page.kind === 'device' && pulled(s.page) && online(s.page) && !devices.pull,
      run: (s) => s.page.kind === 'device' && devices.pullSamples(s.page, { download: false }),
    }),
    action({
      id: 'stop-pull',
      do: 'manage',
      on: 'page',
      label: 'Stop pulling',
      icon: 'stop',
      rank: 'primary',
      idle: true,
      when: (s) => devices.pull?.device === s.page.name,
      run: () => devices.cancelPull(),
    }),
    action({
      id: 'silence',
      on: 'page',
      label: 'Stop the device',
      icon: 'stop',
      hint: 'what it plays from a slot',
      rank: 'shown',
      idle: true,
      when: (s) => s.page.kind === 'device' && !!devices.sounding[s.page.name],
      run: (s) => s.page.kind === 'device' && devices.silence(s.page),
    }),
    ...forEachSampler((d) =>
      action({
        id: `hear-${d.id}`,
        on: 'page',
        label: `Hear as ${d.name}`,
        icon: 'play',
        hint: `${d.sampleRate / 1000} kHz mono 16-bit`,
        idle: true,
        when: (s) => isRecording(s.page),
        run: (s) => hearAs(s.page, { rate: d.sampleRate }),
      }),
    ),
    ...forEachSampler((d) =>
      action({
        id: `save-for-${d.id}`,
        on: 'page',
        label: `Save for ${d.name}`,
        icon: 'export',
        hint: `a WAV at ${d.sampleRate / 1000} kHz mono 16-bit, for its maker’s tool`,
        rank: 'more',
        when: (s) => isRecording(s.page) && d.samples!.send.via === 'vendor',
        run: (s) => saveFor(s.page, d),
      }),
    ),
  ],
};
