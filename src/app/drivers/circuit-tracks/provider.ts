// What the Circuit Tracks' driver brings to the app (decisions 037 and 045), each its own block: on a device's page, its
// synths' working memory in place of the generic slots, its face as the device stands in place of the generic remote
// control, and the patch editor over the synth chosen; on a patch's page, the patch loaded into a synth and edited; what a
// project is; a recording heard as the device plays it; a new patch from the guide's defaults; the synths auditioned over
// the library's auditions (decision 049).
import { CIRCUIT_TRACKS_CONTROL, initialPatch, isItem, patchPageFiles, readPatchSysex, type DevicePage, type ItemPage, CIRCUIT_TRACKS_DRIVER } from '../../../core';
import { sha256 } from '../../../web/codec';
import { action, block, type Provider } from '../../contrib/types';
import { devices } from '../../devices.svelte';
import { opened } from '../../opened.svelte';
import { route } from '../../route.svelte';
import { now, session } from '../../session.svelte';
import Audition from '../../Audition.svelte';
import type { AuditionTarget } from '../../auditions.svelte';
import { auditionTargets } from '../../contrib/index';
import RemoteControl from '../RemoteControl.svelte';
import Screen from './Screen.svelte';
import { channelsFor, drafts, memory, onlineCircuits, type Synth } from './memory.svelte';
import PatchPage from './PatchPage.svelte';
import SynthEditor from './SynthEditor.svelte';
import WorkingMemory from './WorkingMemory.svelte';

const isCircuit = (p: { kind: string; driver?: string }): p is DevicePage => p.kind === 'device' && p.driver === CIRCUIT_TRACKS_DRIVER.id;
const isPatch = (p: { kind: string }): p is ItemPage => isItem(p as ItemPage) && (p as ItemPage).engine === 'circuit' && (p as ItemPage).format === 'syx';

/** The open patch page's patch as its editor stands: its draft, else its file. */
function patchOfOpen(page: ItemPage): Uint8Array | null {
  const draft = drafts.of(page.name);
  if (draft) return draft;
  const read = opened.page === page && opened.file ? readPatchSysex(opened.file) : null;
  return read && !('problem' in read) ? read.body : null;
}

const loadInto = (synth: Synth) =>
  action({
    id: `ct-load-${synth + 1}`,
    on: 'page',
    label: `Load into Synth ${synth + 1}`,
    icon: 'import',
    hint: 'the Circuit Tracks’ working memory; what it plays is kept first',
    rank: synth ? 'shown' : 'primary',
    remote: true,
    when: (s) => isPatch(s.page) && onlineCircuits().length > 0 && !!patchOfOpen(s.page),
    run: (s) => {
      const body = isPatch(s.page) ? patchOfOpen(s.page) : null;
      const device = onlineCircuits()[0];
      return body && device && isPatch(s.page) && memory.load(device, synth, body, s.page);
    },
  });

/** A Circuit Tracks' synths as where an audition plays: its output, each synth's channel; offered only while it is online. */
function synthTargets(page: DevicePage): AuditionTarget[] {
  const output = () => {
    const id = devices.foundFor(page)?.output?.id;
    return id ? devices.midi?.output(id) : undefined;
  };
  const ch = channelsFor(page);
  const one = onlineCircuits().length === 1;
  const name = (n: number) => (one ? `Synth ${n}` : `${page.title} Synth ${n}`);
  return [
    { id: `${page.name}#synth1`, label: name(1), output, channel: ch.synth1 },
    { id: `${page.name}#synth2`, label: name(2), output, channel: ch.synth2 },
  ];
}

/** Every target declared now (decision 052), the synth chosen on this Circuit Tracks first. */
const auditionOn = (page: DevicePage) => ({ targets: auditionTargets(), chosen: `${page.name}#${memory.track(page) === 'synth2' ? 'synth2' : 'synth1'}` });

export const circuitTracks: Provider = {
  id: 'circuit-tracks',
  auditionTargets: () => onlineCircuits().flatMap(synthTargets),
  blocks: [
    block({
      id: 'ct-synths',
      on: 'page',
      when: (s) => isCircuit(s.page),
      replaces: 'slots',
      order: 20,
      compact: true,
      component: WorkingMemory,
      props: (s, compact) => ({ page: s.page, compact }),
    }),
    block({
      id: 'ct-face',
      on: 'page',
      when: (s) => isCircuit(s.page) && !!devices.foundFor(s.page),
      replaces: 'remote',
      order: 30,
      component: RemoteControl,
      props: (s) => ({ page: s.page, control: CIRCUIT_TRACKS_CONTROL, Screen }),
    }),
    block({
      id: 'ct-editor',
      on: 'page',
      // with the device, or what it was last heard playing this visit
      when: (s) => isCircuit(s.page) && (!!devices.foundFor(s.page) || memory.of(s.page).synths.some((x) => !!x.body)),
      order: 40,
      component: SynthEditor,
      props: (s) => ({ page: s.page }),
    }),
    block({
      id: 'ct-audition',
      on: 'page',
      // the synths' patches heard over the pages tagged `audition` (decision 049), on the synth chosen
      when: (s) => isCircuit(s.page) && !!devices.foundFor(s.page),
      order: 45,
      component: Audition,
      props: (s) => auditionOn(s.page as DevicePage),
    }),
    block({
      id: 'ct-patch-audition',
      on: 'page',
      // a patch page's: heard on the synth it is loaded into
      when: (s) => isPatch(s.page) && onlineCircuits().length > 0,
      order: 20,
      component: Audition,
      props: () => auditionOn(onlineCircuits()[0]!),
    }),
    block({ id: 'ct-patch', on: 'page', when: (s) => isPatch(s.page), order: 10, component: PatchPage, props: (s) => ({ page: s.page }) }),
    block({
      id: 'ct-project',
      on: 'page',
      when: (s) => s.page.kind === 'bundle' && s.page.format === 'circuit-tracks-ncs',
      replaces: 'bundle',
      order: 10,
      text: 'A Circuit Tracks project: it plays on the device with its pack’s samples and patches, by slot.',
    }),
  ],
  actions: [
    loadInto(0),
    loadInto(1),
    action({
      id: 'ct-read-synths',
      on: 'page',
      label: 'Read the synths',
      icon: 'sync',
      hint: 'what each plays now, no snapshot',
      rank: 'more',
      idle: true,
      when: (s) => isCircuit(s.page) && !!devices.foundFor(s.page),
      run: (s) => isCircuit(s.page) && memory.read(s.page),
    }),
    action({
      id: 'ct-new-patch',
      on: 'library',
      label: 'New Circuit Tracks patch',
      icon: 'plus',
      hint: 'every parameter at the guide’s default',
      views: ['instruments', 'devices'],
      run: () =>
        session.task('Making a patch…', async () => {
          const made = await patchPageFiles(initialPatch('Initial'), { title: 'Initial', taken: now(), sha256, says: 'A patch from the guide’s defaults, to start from.' });
          await session.write(made.files);
          session.status = `Made ${made.name}.`;
          route.go('instruments', made.name);
        }),
    }),
  ],
};
