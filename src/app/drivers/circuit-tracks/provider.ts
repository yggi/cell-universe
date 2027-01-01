// What the Circuit Tracks' driver brings to the app (decisions 037 and 045), each its own block: on a device's page, its
// synths' working memory in place of the generic slots, its face as the device stands in place of the generic remote
// control, and the patch editor over the synth chosen; on a patch's page, the patch loaded into a synth and edited; what a
// project is; a recording heard as the device plays it; a new patch from the guide's defaults; the synths auditioned over
// the library's auditions (decision 049), each a voice its remote control declares (decision 068).
import {
  CIRCUIT_TRACKS_CONTROL,
  initialPatch,
  patchPageFiles,
  patchSysex,
  readPatchSysex,
  type DevicePage,
  type ItemPage,
  CIRCUIT_TRACKS_DRIVER,
  PROJECT_FORMAT,
  isCircuitPatch,
  patchOf,
} from '../../../core';
import { sha256 } from '../../../web/codec';
import { action, block, glance, type Provider } from '../../contrib/types';
import { devices } from '../../devices.svelte';
import { opened } from '../../opened.svelte';
import { route } from '../../route.svelte';
import { now, session } from '../../session.svelte';
import { keep } from '../../changes.svelte';
import RemoteControl from '../RemoteControl.svelte';
import Screen from './Screen.svelte';
import { channelsFor, drafts, memory, onlineCircuits, type Synth } from './memory.svelte';
import PatchPage from './PatchPage.svelte';
import Packs from './Packs.svelte';
import Patches from './Patches.svelte';
import SynthEditor from './SynthEditor.svelte';
import WorkingMemory from './WorkingMemory.svelte';
import ProjectPatterns from './ProjectPatterns.svelte';
import { registerWhole } from '../wholes';
import { registerProgramKeeper } from '../../programs.svelte';
import { fileOf } from '../../page-file';
import { patchPlayable } from './play.svelte';
import { renditions } from '../../renditions';
import { dialogs } from '../../dialogs.svelte';
import { setups } from '../../setups.svelte';
import type { SetupPage } from '../../../core';

const isCircuit = (p: { kind: string; driver?: string }): p is DevicePage => p.kind === 'device' && p.driver === CIRCUIT_TRACKS_DRIVER.id;
const isPatch = isCircuitPatch;

/** The open patch page's patch as its editor stands: its draft, else its file. */
function patchOfOpen(page: ItemPage): Uint8Array | null {
  const draft = drafts.of(page.name);
  if (draft) return draft;
  const read = opened.page === page && opened.file ? readPatchSysex(opened.file) : null;
  return read && !('problem' in read) ? read.body : null;
}

// played here, a patch page sounds as its editor stands (decision 226)
renditions.draftsFrom((page) => {
  const draft = isPatch(page) ? drafts.of(page.name) : undefined;
  return draft && patchSysex(draft);
});

// a setup's load of a patch page into a synth (cell-universe#93): the working memory's own Load and Revert, asked once by the setup
registerWhole(CIRCUIT_TRACKS_DRIVER.id, {
  async load(device, part, preset) {
    const synth: Synth = part === 'synth2' ? 1 : 0;
    const patch = readPatchSysex(await fileOf(preset));
    if ('problem' in patch) throw new Error(`${preset.title} isn’t a patch: ${patch.problem}`);
    return memory.load(device, synth, patch.body, preset, false, true);
  },
  back: (device, part) => memory.revert(device, part === 'synth2' ? 1 : 0, true),
});

// before a synth's patch is loaded by program change (decision 153): what it plays, read where not known, kept as an instrument page
registerProgramKeeper(CIRCUIT_TRACKS_DRIVER.id, {
  offers: (device, select) =>
    (select.part === 'synth1' || select.part === 'synth2') && devices.foundFor(device)
      ? `${select.part === 'synth2' ? 'Synth 2' : 'Synth 1'}’s patch, as an instrument page`
      : undefined,
  async keep(device, select) {
    const synth: Synth = select.part === 'synth2' ? 1 : 0;
    if (!memory.of(device).synths[synth].body) await memory.read(device, synth);
    if (!memory.of(device).synths[synth].body) return false;
    await memory.keep(device, synth);
    const s = memory.of(device).synths[synth];
    return !!s.item && !s.edited;
  },
});

const loadInto = (synth: Synth) =>
  action({
    id: `ct-load-${synth + 1}`,
    on: 'page',
    label: `Load into Synth ${synth + 1}`,
    icon: 'import',
    hint: 'the Circuit Tracks’ working memory; what it plays is kept first',
    rank: synth ? 'shown' : 'primary',
    remote: true,
    // (until a synth holds it, the page's play panel offers the load, decision 123; then this loads it again, as edited)
    when: (s) => isPatch(s.page) && onlineCircuits().length > 0 && !!patchOfOpen(s.page) && memory.of(onlineCircuits()[0]!).synths.some((x) => x.item === s.page.name),
    run: (s) => {
      const body = isPatch(s.page) ? patchOfOpen(s.page) : null;
      const device = onlineCircuits()[0];
      return body && device && isPatch(s.page) && memory.load(device, synth, body, s.page);
    },
  });

/** A patch page's patch to load: its editor's draft, else its file read. */
async function bodyOf(page: ItemPage): Promise<Uint8Array | null> {
  const open = patchOfOpen(page);
  if (open) return open;
  const read = readPatchSysex(await fileOf(page));
  return 'problem' in read ? null : read.body;
}

/** The Circuit Tracks a setup names, by page; none where it names none. */
const circuitIn = (setup: SetupPage): DevicePage | undefined => setup.devices.map((d) => session.library?.pages.get(d)).find((p): p is DevicePage => !!p && isCircuit(p));

/**
 * A patch page used in a setup (decision 125): a setup naming a Circuit Tracks picked, a synth chosen, and the setup's
 * load of that synth set to the patch (decision 074, cell-universe#93), with an Undo; the setup opened.
 */
async function useInSetup(page: ItemPage): Promise<void> {
  const names = await dialogs.pick({
    title: `Use ${page.title} in a setup`,
    body: 'A setup that names a Circuit Tracks: the synth chosen next loads this patch whenever the setup is applied.',
    fits: (p) => p.kind === 'setup' && !!circuitIn(p as SetupPage),
    confirm: 'Next',
  });
  const setup = names?.[0] ? (session.library?.pages.get(names[0]) as SetupPage | undefined) : undefined;
  const device = setup && circuitIn(setup);
  if (!setup || !device) return;
  const part = await dialogs.choose({
    title: `Which synth of ${device.title} loads ${page.title}?`,
    body: `When ${setup.title} is applied, the synth chosen takes this patch whole into its working memory, what it played kept first.`,
    choices: [
      { id: 'synth1', label: 'Synth 1' },
      { id: 'synth2', label: 'Synth 2' },
    ],
    confirm: 'Use it',
  });
  if (!part) return;
  if (await setups.setLoad(setup, device.name, part, { preset: page.name })) route.go('setups', setup.name);
}

/** What a synth plays, by its patch's name: its working memory, else what it was last read holding. */
function playedBy(page: DevicePage, n: Synth): string | undefined {
  const { body } = memory.of(page).synths[n];
  const read = body ? patchOf(body) : null;
  return (read && !('problem' in read) ? read.name : undefined) ?? devices.holdingOf(page)?.placements.find((x) => x.slot === `synth-${n + 1}`)?.name;
}

export const circuitTracks: Provider = {
  id: 'circuit-tracks',
  // its synths' patches by name on its inside, which no program number tells (decision 219)
  stageNodes: {
    when: isCircuit,
    knows: (page) => ({
      voices: Object.fromEntries(
        ([0, 1] as const).flatMap((n) => {
          const name = playedBy(page, n);
          return name ? [[`synth${n + 1}`, name]] : [];
        }),
      ),
    }),
  },
  // a patch page played from it: on this computer as it is (decision 226), or plugged in, loaded into a synth, then keys
  // on that synth (decision 123)
  playables: (page) => (isPatch(page) ? patchPlayable(page, () => bodyOf(page)) : undefined),
  // what each synth plays, at a glance (decision 158): its working memory, else what it was last read holding
  glances: [
    glance({
      id: 'ct-synths',
      on: 'page',
      when: (s) => isCircuit(s.page),
      replaces: 'slots',
      order: 20,
      cells: (s) => {
        if (!isCircuit(s.page)) return [];
        const page = s.page;
        const mem = memory.of(page);
        const channels = channelsFor(page);
        return ([0, 1] as const).map((n) => {
          const m = mem.synths[n];
          const name = playedBy(page, n);
          return {
            label: `Synth ${n + 1} · ch ${channels[n ? 'synth2' : 'synth1']}`,
            value: name ?? '—',
            says: name ? (m.edited ? 'edited since read' : m.body ? m.from : 'as last read') : 'not read yet',
            ...(m.edited ? { tone: 'look' as const } : {}),
            brief: !!name,
          };
        });
      },
    }),
  ],
  blocks: [
    block({
      id: 'ct-synths',
      side: 'on',
      on: 'page',
      when: (s) => isCircuit(s.page),
      replaces: 'slots',
      order: 20,
      component: WorkingMemory,
      props: (s) => ({ page: s.page, away: true }),
    }),
    block({
      id: 'ct-face',
      side: 'do',
      // its face in the generic remote control's place: the driver's remote tool (decision 146)
      tool: 'remote',
      on: 'page',
      when: (s) => isCircuit(s.page),
      replaces: 'remote',
      order: 30,
      component: RemoteControl,
      props: (s) => ({ page: s.page, control: CIRCUIT_TRACKS_CONTROL, Screen }),
    }),
    block({
      id: 'ct-patches',
      side: 'for',
      // every patch page, loaded into a synth in a tap (decision 130), beside what the synths hold (decision 219)
      replaces: 'for-it',
      on: 'page',
      when: (s) => isCircuit(s.page),
      order: 21,
      component: Patches,
      props: (s) => ({ page: s.page }),
    }),
    block({
      id: 'ct-editor',
      side: 'do',
      tool: 'patch-editor',
      on: 'page',
      // its synths' cards and the editor of the one chosen, with the device or without (each says what it lacks)
      when: (s) => isCircuit(s.page),
      order: 40,
      component: SynthEditor,
      props: (s) => ({ page: s.page }),
    }),
    block({
      id: 'ct-packs',
      side: 'do',
      // its packs over USB, each slot taken and put (decision 225)
      tool: 'packs',
      on: 'page',
      when: (s) => isCircuit(s.page),
      order: 45,
      component: Packs,
      props: (s) => ({ page: s.page }),
    }),
    block({ id: 'ct-patch', on: 'page', when: (s) => isPatch(s.page), order: 10, component: PatchPage, props: (s) => ({ page: s.page }) }),
    block({
      id: 'ct-project',
      on: 'page',
      when: (s) => s.page.kind === 'bundle' && s.page.format === PROJECT_FORMAT,
      replaces: 'bundle',
      order: 10,
      // its patterns and scenes saved as scores (Circuit Hacks' reading of the file, `src/core/circuit/project.ts`)
      component: ProjectPatterns,
      props: (s) => ({ page: s.page }),
    }),
  ],
  actions: [
    action({
      id: 'ct-use-in-setup',
      on: 'page',
      label: 'Use in a setup',
      icon: 'plug',
      hint: 'a synth of a setup’s Circuit Tracks loads it whenever the setup is applied',
      rank: 'more',
      when: (s) => isPatch(s.page),
      run: (s) => isPatch(s.page) && useInSetup(s.page),
    }),
    loadInto(0),
    loadInto(1),
    action({
      id: 'ct-read-synths',
      roles: ['synthesizer'],
      do: 'edit',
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
          await keep({ say: `Made ${made.name}.`, write: made.files });
          route.go('instruments', made.name);
        }),
    }),
    // on a Circuit Tracks' Do page (decision 091): a patch made for it, a pack composed for it
    action({
      id: 'ct-new-patch-for',
      roles: ['synthesizer'],
      do: 'edit',
      on: 'page',
      label: 'New patch',
      icon: 'plus',
      hint: 'every parameter at the guide’s default',
      when: (s) => isCircuit(s.page),
      run: () =>
        session.task('Making a patch…', async () => {
          const made = await patchPageFiles(initialPatch('Initial'), { title: 'Initial', taken: now(), sha256, says: 'A patch from the guide’s defaults, to start from.' });
          await keep({ say: `Made ${made.name}.`, write: made.files });
          route.go('instruments', made.name);
        }),
    }),
    action({
      id: 'ct-compose-for',
      roles: ['sampler'],
      do: 'edit',
      on: 'page',
      label: 'Compose a pack',
      icon: 'compose',
      hint: 'samples and patches in its slots',
      idle: true,
      when: (s) => isCircuit(s.page),
      run: () => route.go('compose'),
    }),
  ],
};
