<script lang="ts">
  // The mockups, one at a time by the address's hash (`#ct-main`), each beside the notes it raises: what is built, what is
  // elsewhere, what is missing. An index of them all without a hash.
  import DeviceControl from './DeviceControl.svelte';
  import DeviceMain from './DeviceMain.svelte';
  import Instrument from './Instrument.svelte';
  import Pins from './Pins.svelte';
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
      id: 'pc-pins',
      title: 'protocell · use · pins',
      notes: [
        'A row a pin, as it stands now: how far it is pressed, how it was found to be read, what it plays, on which channel. A tap chooses it, its settings beside.',
        'The note, channel and way are controls the firmware has (its remote control lists them); this puts them where the pin is. Where a touch starts and its range are found by the pin itself, so nothing here sets them.',
        'New: pressing harder moves a knob of the instrument on its channel, a route (SysEx 30, as SoundPal’s pads). protocell declares no inputs or routes yet.',
        'New: the four channels, each its instrument (yggi/microcell#161). Universe’s driver still says every channel plays the same one.',
        'Gap: no message tells a host how a pin stands. The firmware needs one, asked for only while this page is open.',
      ],
    },
    {
      id: 'pc-pins-learn',
      title: 'protocell · use · a pin learned',
      notes: [
        'Pins find themselves; Learn is for one that got it wrong. It is the serial console’s “learn 9”, with the same steps.',
        'It starts from here today (the control “learn a pin”). Gap: what it asks for and what it found are said on the serial console alone; they need a message too.',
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
      {:else if view.id === 'pc-pins'}<Pins />
      {:else if view.id === 'pc-pins-learn'}<Pins learning />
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
