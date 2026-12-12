<script lang="ts">
  // The mockups, one at a time by the address's hash (`#ct-main`), each beside the notes it raises: what is built, what is
  // elsewhere, what is missing. An index of them all without a hash.
  import DeviceControl from './DeviceControl.svelte';
  import DeviceMain from './DeviceMain.svelte';
  import Instrument from './Instrument.svelte';
  import TierPage from './TierPage.svelte';
  import { MOCKS, type Mock } from './data';
  import { tierMock, type Tier } from './tiers';

  interface View {
    readonly id: string;
    readonly title: string;
    readonly notes: readonly string[];
  }
  const mock = (id: string): Mock => MOCKS.find((m) => m.id === id)!;
  const MAIN = [
    'The page is built around the simple face (its look) and its roles; the On it / For it / Do tiles become a line under “Last changed”.',
    'Roles: driver-held solid, the owner’s word dashed (decision 102 §2); roles are not on device pages yet (102, “not built yet”).',
    'Quick actions: two a role, each marked by when it is safe (Control, Edit, Manage). Solid: built here; dotted: built elsewhere; dashed: new.',
    'Gap: an action or block names its Do group, not its role; a `role` beside `do` lets a role card find its actions.',
  ];
  const VIEWS: readonly View[] = [
    {
      id: 'ct-main',
      title: 'Circuit Tracks · main',
      notes: [
        ...MAIN,
        'Gap: a device’s voice is no playable (decision 123 is per page); keys under the face need a device playable, the voice chosen, its channel.',
        'Gap: its mixer role is the owner’s word: no driver fact for its eight tracks’ mix (102 §4).',
      ],
    },
    {
      id: 'ct-patches',
      title: 'Circuit Tracks · control · patches',
      notes: [
        'Every patch page for it, a row each, loaded into Synth 1 or 2 in a tap (memory.load, kept first as today).',
        'The lanes say what each synth plays, Revert and Keep (WorkingMemory’s buttons), and keys on that synth.',
        'Gap: no query lists “patches for this device”: patch pages are found by engine `circuit`, not linked to the device; a `for` link or a driver’s kind of page would do.',
        'Gap: which patch a synth plays is known for this visit only (memory.item); after a reload a row can’t say “Synth 1 plays it” until Read.',
      ],
    },
    {
      id: 'ct-face',
      title: 'Circuit Tracks · control · face',
      notes: [
        'The extended face is today’s remote control (DeviceFace), moved from Do › Remote control to the Control page’s first tab.',
        'Tabs name the roles each tool serves; each tab is its own address (`~control/<tool>`), so the tree and crumbs keep working (decision 091).',
        'The channel and program selects above today’s face move into the face’s settings (a popover), so the face fits without scrolling.',
      ],
    },
    { id: 'ct-editor', title: 'Circuit Tracks · control · patch editor', notes: ['The patch editor, unchanged, as a tab of Control; the synth chosen on the face.'] },
    {
      id: 'ep-main',
      title: 'EP-133 · main',
      notes: [...MAIN, 'Its effect role is the owner’s word: its input through its FX is not declared (102 §4); interface is more than the owner said.'],
    },
    {
      id: 'ep-control',
      title: 'EP-133 · control · face',
      notes: ['Its face with the group buttons choosing the pads, as today.', 'Pads (where drums land) and Samples move here from For it and On it.'],
    },
    {
      id: 'l6-main',
      title: 'LiveTrak L6max · main',
      notes: [
        ...MAIN,
        'No instrument role: no keys. Effect and recorder are the owner’s word (102 §4).',
        'Gap: arm and record over MIDI is not documented, so it stays new (decision 004).',
      ],
    },
    { id: 'l6-control', title: 'LiveTrak L6max · control · mixer', notes: ['Its strips (Strips.svelte) as the first tool; Effect, Scenes · presets and Recording beside it.'] },
    { id: 'nts-main', title: 'NTS-1 mkII · main', notes: [...MAIN, 'All four of the owner’s roles are its driver’s (102 §4).'] },
    { id: 'nts-control', title: 'NTS-1 mkII · control · face', notes: ['Its face as the unit stands (decision 047), the first tool.'] },
    {
      id: 'ins-ct',
      title: 'Instrument · Circuit Tracks patch, loaded',
      notes: [
        'One head for every page: picture, title and actions on a line; kind, facts, tags and how it stands on the next. The Name · Category · Genre · Size table is gone into the line.',
        'Knobs: the patch’s eight macros (what the device’s knobs turn), as a cells instrument’s optional parameters are its knobs.',
        'Gap: genre is in the patch’s bytes, not its page: a column needs it in the frontmatter (or read from the file).',
        'Gap: a macro’s position is sent live only (CC 80–87); it is not a byte of the patch, so a knob here is heard but not kept.',
      ],
    },
    {
      id: 'ins-ct-unloaded',
      title: 'Instrument · Circuit Tracks patch, not loaded',
      notes: ['What stands in the way, a line each with its fix (decision 123), in the keys’ place.'],
    },
    {
      id: 'ins-cells',
      title: 'Instrument · cells',
      notes: ['The same layout: keys and auto-play, its knobs, its text folded under its signature (decision 122).', 'Its notes and Related stay below, as on every page.'],
    },
  ];
  // cell-universe#232: a device's tiers, `t-<device>-<tier>[-<sub>][-nosetup]`, any sub-page reached by its link
  const TIERS = [
    'A device’s page in four tiers, one row: Overview, Use, Edit, Manage (decisions 134, 139); On it and For it gone into Edit, the open tier’s sub-pages after its name.',
    'Every sub-page two taps from the Overview at most: its tier, then the sub-page; a role card’s quick action opens one in a tap, its tier › sub-page its tag.',
    'Each tier’s sub-pages derived from the driver alone (`tools/mockups/tiers.ts`): a role gives Use’s Audition, Record or Start · stop and Edit’s Samples or Recordings; a MIDI or audio jack gives Edit’s MIDI or Audio; a driver’s tool stands in its tier.',
    'Solid: as today; dotted: built elsewhere, moved here; dashed: new. The address at the row’s end, `~control/…` kept for Use (decision 136).',
  ];
  const TIER_VIEWS: readonly View[] = [
    {
      id: 't-ct-overview',
      title: '#232 · Circuit Tracks · Overview',
      notes: [
        ...TIERS,
        'Its look, port, firmware and the setup it is in; keys on a voice for an instrument (as today).',
        'A card a role, its two actions each a sub-page’s; “How it stands” its checks’ three tiers and its last change, folded from today’s On it / For it line.',
      ],
    },
    {
      id: 't-ct-control-audition',
      title: '#232 · Circuit Tracks · Use › Audition',
      notes: [
        'Use by role: an instrument auditioned on a voice, its tag’s audition or keys; an effect played through, a recording or a cells instrument into its inputs.',
        'Built elsewhere: today’s Audition tool and the Play through it action, one sub-page here.',
        'Remote (its face) stays Use’s first sub-page, unchanged.',
      ],
    },
    {
      id: 't-ct-control-run',
      title: '#232 · Circuit Tracks · Use › Start · stop',
      notes: [
        'A sequencer started, stopped and continued: the clock’s run (decision 080), sent only while this computer leads its clock, by MIDI’s Start, Stop and Continue its driver’s clock follows.',
        'Its sequence edited, kept and loaded is not documented over MIDI: it stays dashed, waiting on a vendor source (decision 004).',
        'Nothing new on the wire.',
      ],
    },
    {
      id: 't-ct-edit-general',
      title: '#232 · Circuit Tracks · Edit › General',
      notes: [
        'Edit’s first sub-page on every device: its checks (Device, Wire, Interplay, decision 139), its history (today’s On it), its presets (decision 145) and the setups it is in (today’s For it, and Checks).',
        'Gap: no query lists the setups a device is in with what each loads of it; setups name devices, so it is a scan of setups’ pages.',
      ],
    },
    {
      id: 't-ct-edit-midi',
      title: '#232 · Circuit Tracks · Edit › MIDI',
      notes: [
        'Its MIDI jacks as its driver declares them, a count of routes on each; the routes of the setup the app runs on to and from them, their channels and whether a check heard them.',
        'Controls (today an Edit tool) fold in: the setup’s controls bound from it to a knob, Learn beside them (decision 129).',
        'The clock: who leads it and where it passes it on (decision 095).',
        'Gap: a route’s MIDI channels are not in format 7 (an audio route’s are, decision 127): drawn from the setup’s `patch` today, a channel per voice.',
      ],
    },
    {
      id: 't-ct-edit-audio',
      title: '#232 · Circuit Tracks · Edit › Audio',
      notes: [
        'Its audio jacks and the setup’s audio routes on them, channel by channel (decision 127); Route… opens the setup’s route menu for this device.',
        'Its effect’s input shown as a route in, so “What goes in” from its Effect card lands here.',
      ],
    },
    {
      id: 't-ct-control-patches',
      title: '#232 · Circuit Tracks · Use › Patches',
      notes: [
        'A synthesizer’s patches, every patch page for it, each loaded into a synth in a tap: the driver’s Patches tool, where it is today.',
        'The owner’s ruling (2026-12-12): patch select under Use, the patch editor under Edit; roughly, program changes are Use (decision 139).',
        'Edit on the row a synth plays opens Edit › Patch editor on that synth.',
        'Gap (from 130): patch pages are found by engine, not by a link to this device.',
      ],
    },
    {
      id: 't-ct-edit-patch-editor',
      title: '#232 · Circuit Tracks · Edit › Patch editor',
      notes: ['The patch editor, unchanged, Edit’s: changing a patch is Edit, choosing one Use (decision 139, the owner 2026-12-12).'],
    },
    {
      id: 't-ct-edit-samples',
      title: '#232 · Circuit Tracks · Edit › Samples',
      notes: ['A sampler’s samples and packs, one list: today’s On it samples and For it packs.', 'Live: what is on it now, by the last Read.'],
    },
    {
      id: 't-ct-manage-device',
      title: '#232 · Circuit Tracks · Manage › Device',
      notes: [
        'Manage, never in front of an audience (decisions 091, 139): its driver and the maker’s documents, its firmware, a Read into a snapshot, and its page deleted, asked first (decision 136).',
        'Probe and MIDI log beside it as sub-pages; a driver’s own manage tools after them.',
      ],
    },
    {
      id: 't-ct-manage-probe',
      title: '#232 · Circuit Tracks · Manage › Probe',
      notes: ['The probe in its parts, a tier each (decision 139, #242), here in place of a dialog from the head.'],
    },
    {
      id: 't-l6-overview',
      title: '#232 · LiveTrak L6max · Overview',
      notes: [...TIERS, 'No instrument role: no keys. Its mixer card opens its Mixer tool, its first Use sub-page (it has no remote control).'],
    },
    {
      id: 't-l6-control-record',
      title: '#232 · LiveTrak L6max · Use › Record',
      notes: [
        'An interface records: its USB audio’s tracks chosen and recorded here (record-from, decision 088), or its card read in by Import’s multitrack (decision 084).',
        'Arming and recording on the unit stays dashed: not documented over MIDI (decision 004).',
      ],
    },
    {
      id: 't-l6-edit-audio',
      title: '#232 · LiveTrak L6max · Edit › Audio',
      notes: [
        'Seventeen jacks, those in the setup’s routes marked with their count; every route of it in the setup, in and out.',
        'Its USB’s 14 tracks one route, its channels said.',
      ],
    },
    {
      id: 't-l6-edit-recordings',
      title: '#232 · LiveTrak L6max · Edit › Recordings',
      notes: [
        'A recorder’s recordings, made from it here or imported from its card.',
        'Gap: a recording names no device it came from; `from:` on a recording’s page would let this list be a query (a format question: stop and ask).',
      ],
    },
    {
      id: 't-gen-overview',
      title: '#232 · generic MIDI device · Overview',
      notes: [
        ...TIERS,
        'The generic driver: one role (synthesizer), a port and no jacks; the same four tiers, fewer sub-pages.',
        'No Patches: its role is a synthesizer’s but its driver keeps no patch, so Use offers none; its knobs are kept as presets on Edit › General (decision 145).',
      ],
    },
    {
      id: 't-gen-edit-midi-nosetup',
      title: '#232 · generic MIDI device · Edit › MIDI, no setup',
      notes: [
        'With no setup loaded the jack pages say so and offer to make one of what is plugged in (decision 129’s making) or to run the app on one.',
        'Gap: the generic driver declares no jacks; “Say its jacks…” would keep the owner’s word on its page (a format question, as decision 102’s roles were).',
      ],
    },
    {
      id: 't-gen-manage-device',
      title: '#232 · generic MIDI device · Manage › Device',
      notes: ['Its driver: none knows it; Choose a driver… hands it over (decision 144’s hand-over), here rather than on Overview.'],
    },
  ];
  const tierOf = (id: string) => {
    const m = /^t-(ct|l6|gen)-(overview|control|edit|manage)(?:-(.+?))?(-nosetup)?$/.exec(id);
    return m ? { mock: tierMock(m[1]!), tier: m[2] as Tier, sub: m[3] ?? '', setup: !m[4] } : undefined;
  };
  let hash = $state(location.hash.slice(1));
  $effect(() => {
    const on = () => (hash = location.hash.slice(1));
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  });
  const tiered = $derived(tierOf(hash));
  const view = $derived([...VIEWS, ...TIER_VIEWS].find((v) => v.id === hash) ?? (tiered ? { id: hash, title: `#232 · ${tiered.mock.title} · ${hash}`, notes: TIERS } : undefined));
</script>

{#if view}
  <div class="frame">
    <main class="pane" data-mock={view.id}>
      {#if view.id === 'ct-main'}<DeviceMain mock={mock('ct')} />
      {:else if view.id === 'ct-patches'}<DeviceControl mock={mock('ct')} tool="patches" />
      {:else if view.id === 'ct-face'}<DeviceControl mock={mock('ct')} tool="face" />
      {:else if view.id === 'ct-editor'}<DeviceControl mock={mock('ct')} tool="editor" />
      {:else if view.id === 'ep-main'}<DeviceMain mock={mock('ep')} />
      {:else if view.id === 'ep-control'}<DeviceControl mock={mock('ep')} tool="face" />
      {:else if view.id === 'l6-main'}<DeviceMain mock={mock('l6')} />
      {:else if view.id === 'l6-control'}<DeviceControl mock={mock('l6')} tool="mixer" />
      {:else if view.id === 'nts-main'}<DeviceMain mock={mock('nts')} />
      {:else if view.id === 'nts-control'}<DeviceControl mock={mock('nts')} tool="face" />
      {:else if view.id === 'ins-ct'}<Instrument of="circuit" />
      {:else if view.id === 'ins-ct-unloaded'}<Instrument of="circuit" loaded={false} />
      {:else if view.id === 'ins-cells'}<Instrument of="cells" />
      {:else if tiered}<TierPage mock={tiered.mock} tier={tiered.tier} sub={tiered.sub} setup={tiered.setup} />
      {/if}
    </main>
    <aside class="notes">
      <p class="label">Proposal · {view.title}</p>
      <ol>
        {#each view.notes as n, i (i)}<li>{n}</li>{/each}
      </ol>
    </aside>
  </div>
{:else}
  <main class="index">
    <h1>Device pages: mockups</h1>
    <ul>
      {#each VIEWS as v (v.id)}<li><a href="#{v.id}">{v.title}</a></li>{/each}
    </ul>
    <h2>A device’s tiers (#232)</h2>
    <ul>
      {#each TIER_VIEWS as v (v.id)}<li><a href="#{v.id}">{v.title}</a></li>{/each}
    </ul>
  </main>
{/if}

<style>
  :global(body) {
    margin: 0;
    background: var(--bg);
    color: var(--text);
    font-family: var(--sans);
  }
  .frame {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 20rem;
    min-height: 100vh;
  }
  .pane {
    padding: 1rem 1.6rem;
    min-width: 0;
  }
  .notes {
    border-left: 1px solid var(--line);
    background: var(--panel);
    padding: 1rem 1.1rem;
    font-size: 0.82rem;
    color: var(--soft);
  }
  .notes ol {
    padding-left: 1.1rem;
    display: grid;
    gap: 0.6rem;
  }
  .index {
    padding: 2rem;
  }
  .index a {
    color: var(--text);
  }
</style>
