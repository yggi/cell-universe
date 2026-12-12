<script lang="ts">
  // The mockups, one at a time by the address's hash (`#ct-main`), each beside the notes it raises: what is built, what is
  // elsewhere, what is missing. An index of them all without a hash.
  import Computer from './Computer.svelte';
  import DeviceControl from './DeviceControl.svelte';
  import DeviceMain from './DeviceMain.svelte';
  import Instrument from './Instrument.svelte';
  import Setup from './Setup.svelte';
  import { MOCKS, type Mock } from './data';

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
    {
      id: 'pc-overview',
      title: 'This computer · overview',
      notes: [
        'This computer gets the page every device has (decision 147), at its own address (`#/devices/~computer`), since it is no library page: its look, the browser and platform, its roles, its role cards and how it stands.',
        'Its roles come from its driver: its clock layer makes it a sequencer; recorder, synthesizer and interface wait on facts its layers do not give yet (dashed).',
        'Solid: built here; dotted: built elsewhere (the MIDI and audio tabs, Record, Settings); dashed: new.',
        'Gap: no page means nowhere to keep its notes or the person’s word on its roles: kept in this browser first, a computer’s own page (per machine) is a format question.',
      ],
    },
    {
      id: 'pc-keys',
      title: 'This computer · Use › Keys',
      notes: [
        'Its keys, today in the MIDI tab and the patch’s Keys row (decision 106), as a Use sub-page with the voice they play chosen beside them.',
        'Its own voices first: the instruments of cells and the browser’s synth, grouped under This computer, the voices of its engines (decision 149 step 3); the devices’ voices after, dotted, as today’s targets.',
        '“Pass on as the patch says” keeps decision 106’s behaviour: the keys a row of the patch.',
        'Gap: a keys layer giving a `DeviceTool` (`keys`, Use, synthesizer) needs the engines first, so its voices are the host’s, not the app’s targets list.',
      ],
    },
    {
      id: 'pc-run',
      title: 'This computer · Use › Run',
      notes: [
        '147’s Run sub-page (a sequencer whose driver has a clock) appears for the computer by its clock layer alone: no new rule.',
        'Its body is today’s clock deck (the MIDI tab), moved, with who follows it and whether each was heard back (decision 106).',
        'Gap: 147’s Run starts and stops a device that follows this computer; for the computer itself it is the leader’s deck, a second shape of the same sub-page.',
      ],
    },
    {
      id: 'pc-record',
      title: 'This computer · Use › Record',
      notes: [
        'Recording is what the computer does: the sample recorder (today’s Record view) and the background recorder (the audio tab) on one sub-page, its inputs and their levels under them.',
        'Its takes listed (dashed): the recordings made here this visit and before, newest first.',
        'Gap: `Driver.recorder` is a recorder onto a jack’s medium (decision 142); the computer records into the library, so its recorder layer needs `onto: library` or a recorder of its own kind.',
        'Gap: a recording names no device it came from (147 gap 4): its takes are found by the folder they are kept in until a `from:` exists (a format question).',
      ],
    },
    {
      id: 'pc-audio',
      title: 'This computer · Edit › Audio',
      notes: [
        'Its output, who chooses it (`outputRouting`) and its own interfaces as its ports (decision 078), today split over the audio tab and Settings › This browser.',
        'Its inputs with what the browser allowed, Allow… in place where it has not (today’s mic help).',
        '147’s Edit › Audio reads the setup the app runs on: the routes that end at its ports are listed as for any device.',
      ],
    },
    {
      id: 'pc-device',
      title: 'This computer · Manage › Device',
      notes: [
        'What the Drivers view shows under This computer today (`hostFacts`), each API with what it is for here, and its layers (decision 149) each with whether this browser can do it.',
        'The library’s home here and the build, today’s Settings › Storage and the system tab, linked (dotted).',
        'Manage › MIDI log is today’s MIDI log view, as for any device.',
      ],
    },
    {
      id: 'st-overview',
      title: 'Setup · overview',
      notes: [
        'A setup’s page takes the tiers every device page has (decision 147): Overview, Use, Edit and Manage, a sub-page each, each its own address (`~edit/routes`).',
        'Decision 139 gives each table its tier: its devices are what it is (Manage, the Device check), its routes how it is configured (Edit, the Wire check), its loads and controls the state it is put in (Use, the Interplay check).',
        'The Overview keeps the graph as it is today (decisions 048, 051, 053), the clock’s run over its foot, and adds a card a table: its overlap and its gaps in a line each, its tier’s check last.',
        'Today’s one long page (graph, USB, routes, loads, modes, clock, patch, add form) is split into sub-pages; nothing is lost and nothing new is written: no format change.',
      ],
    },
    {
      id: 'st-devices',
      title: 'Setup · Manage › Devices',
      notes: [
        'One row a device: each of the setup’s, then each online it leaves out, then each other device page (`deviceRows`).',
        'Its columns: in it (a toggle, with an Undo, taking its routes with it as the patch’s matrix does), how it stands, online, whether it has a page, its roles, its jacks a route takes.',
        'The overlap and gaps: in it and away (warn), here and left out (look), a name with no page (warn).',
        'Add device… as the Devices view’s (decision 126, #212).',
        'The Device check (139) heads the table; Run starts the Checks view’s Device tier on this setup.',
      ],
    },
    {
      id: 'st-routes',
      title: 'Setup · Edit › Routes, by kind',
      notes: [
        'One row a route: its state (heard, declared, failed, missing, or found by a check and not on the page), its kind, from and to with their jacks in their own words, its channels (decision 127).',
        'Grouped by kind (audio, MIDI, sync, USB) or by pair, either way round (`groupRoutes`); USB rows are derived, never removed.',
        'Add offers only the jacks no cable takes (`freeEnds`): a jack split by channels stays free (127).',
        'A found route is added in a tap (today’s FoundRoutes); Check and Remove are today’s row actions.',
        'Edit’s other sub-pages are today’s sections moved, unchanged: Patch (the matrix, 106), Clock (080), Modes (055, where a jack has modes).',
        'Gap: “heard” is this visit’s alone; a check’s outcome is kept for the session by the wire’s key, not on any page.',
      ],
    },
    {
      id: 'st-pairs',
      title: 'Setup · Edit › Routes, by pair',
      notes: ['The same rows by the pair of devices they join: a send and its return together (the L6max and the MS-70CDR).'],
    },
    {
      id: 'st-settings',
      title: 'Setup · Use › Settings',
      notes: [
        'One list in apply order: each load as the page lists it, planned against what the device’s state knows (`planLoads`, `loadWords`), then the captures a check kept to verify against (`settingRows`).',
        'Loads are reordered here (↑↓): their order is the page’s `loads`, sent in that order (decision 074); Load sends them all, asked once, with one Undo.',
        'Use’s other sub-pages: Controls, the setup’s `controls` (129) as a table of their own; Soundcheck, today’s view (097), reached from here.',
        'The Interplay check (139) heads the list.',
        'Gap: a setting global to the setup (its tempo, its scene) is not a load: the clock’s tempo stays Edit › Clock’s.',
        'Gap: a capture names its page, not a time it was kept; the date shown is the page’s.',
      ],
    },
  ];
  let hash = $state(location.hash.slice(1));
  $effect(() => {
    const on = () => (hash = location.hash.slice(1));
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  });
  const view = $derived(VIEWS.find((v) => v.id === hash));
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
      {:else if view.id.startsWith('st-')}<Setup view={view.id.slice(3) as 'overview' | 'devices' | 'routes' | 'pairs' | 'settings'} />
      {:else if view.id.startsWith('pc-')}<Computer view={view.id === 'pc-overview' ? 'overview' : (view.id.slice(3) as 'keys' | 'run' | 'record' | 'audio' | 'device')} />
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
