<script lang="ts">
  // The proposed control page of a device: its extended face where it has one (decision 047's face, as the Do side's
  // remote control draws it today), and its tools, a tab each (each its own address, `~control/<tool>`), named with the
  // roles each serves. The Circuit Tracks' Patches tab lists every patch page for it, each loaded into a synth in a tap,
  // the synths' lanes beside saying what each plays and how to go back.
  import { PanelRuntime } from '@yggi/webmidi/panels';
  import { Keys } from '@yggi/webmidi/ui/panels';
  import { channelsOf, driverOf, initialPatch, L6MAX_CONTROLS, ROLE_WORDS, type DevicePage } from '../../src/core';
  import DeviceFace from '../../src/app/drivers/DeviceFace.svelte';
  import Strips from '../../src/app/drivers/livetrak/Strips.svelte';
  import PatchEditor from '../../src/app/drivers/circuit-tracks/PatchEditor.svelte';
  import DeviceIcon from '../../src/app/item/DeviceIcon.svelte';
  import Icon from '../../src/app/Icon.svelte';
  import Chip from '../../src/ui/Chip.svelte';
  import Dot from '../../src/ui/Dot.svelte';
  import TabList from '../../src/ui/TabList.svelte';
  import Table from '../../src/ui/Table.svelte';
  import Head from './Head.svelte';
  import { rolesFor, type Mock } from './data';

  let { mock, tool: first }: { mock: Mock; tool?: string } = $props();
  const driver = $derived(driverOf(mock.driver));
  const roles = $derived(rolesFor(mock));
  let tool = $state('');
  $effect.pre(() => {
    tool = first ?? mock.tools[0]!.id;
  });
  const page = $derived({ name: `mock/${mock.id}` } as DevicePage);

  // the face as the remote control lays it, each part a runtime of its own
  const control = $derived(driver?.remoteControl);
  const channels = $derived(control ? channelsOf(control) : {});
  const laid = $derived(control?.face?.(channels));
  const runtimes = $derived(Object.fromEntries(Object.entries(laid?.parts ?? {}).map(([k, p]) => [k, new PanelRuntime(p)])));

  // illustrative patch pages for a Circuit Tracks, as a library might hold them
  const PATCHES = [
    { name: 'wobble', title: 'Wobble Bass', category: 'Bass', tags: ['read'], in: 1 },
    { name: 'glass', title: 'Glass Pad', category: 'Pad', tags: ['read'], in: 2 },
    { name: 'initial', title: 'Initial', category: 'None', tags: [], in: 0 },
    { name: 'acid', title: 'Acid line', category: 'Bass', tags: ['made here'], in: 0 },
    { name: 'bell', title: 'FM bell', category: 'Bell', tags: ['made here'], in: 0 },
    { name: 'sweep', title: 'Saw sweep', category: 'Lead', tags: ['edited'], in: 0 },
  ];
  type Patch = (typeof PATCHES)[number];
  const COLUMNS = [
    { id: 'title', label: 'Patch' },
    { id: 'category', label: 'Category', width: '7rem' },
    { id: 'tags', label: 'Tags', width: '8rem' },
    { id: 'load', label: 'Load into', align: 'end' as const, width: '12rem' },
  ];
  const body = initialPatch('Initial');
  // a mix as the L6max might have sent it, each control somewhere along its range
  const MIXED = Object.fromEntries(L6MAX_CONTROLS.map((c, i) => [c.id, (i * 37) % 128]));
</script>

{#snippet lane(n: 1 | 2, title: string)}
  <article class="lane" style:--own={n === 1 ? '#8a63ff' : '#94e49f'}>
    <header><span class="label own">Synth {n}</span><span class="t">{title}</span><Dot tone="on" /></header>
    <p class="soft">loaded from its page · edited since: no</p>
    <div class="row">
      <button type="button"><Icon name="undo" size="0.9em" /> Revert</button>
      <button type="button"><Icon name="keep" size="0.9em" /> Keep as a page</button>
      <button type="button"><Icon name="edit" size="0.9em" /> Edit</button>
    </div>
    <div class="keys"><Keys low={48} high={72} label="Synth {n}" onstrike={() => undefined} onunstrike={() => undefined} /></div>
  </article>
{/snippet}

<div class="page">
  <Head
    title={mock.title}
    kind="DEV"
    facts={[driver?.maker ?? '', `${roles.length} roles`]}
    status={{ tone: 'on', text: `on ${mock.port}` }}
    actions={[{ label: 'Read', icon: 'sync', primary: true }]}
    parts={[
      { id: 'main', label: 'Overview' },
      { id: 'control', label: 'Control', count: mock.tools.length },
      { id: 'on', label: 'On it' },
      { id: 'for', label: 'For it' },
      { id: 'manage', label: 'Manage' },
    ]}
    part="control"
  >
    {#snippet face()}<DeviceIcon {driver} online height={36} />{/snippet}
  </Head>

  <TabList tabs={mock.tools.map((t) => ({ id: t.id, label: t.label }))} bind:value={tool} label="Its tools">
    {#snippet after()}
      <span class="serves">
        {#each mock.tools.find((t) => t.id === tool)?.roles ?? [] as r (r)}<Chip>{ROLE_WORDS[r].label}</Chip>{/each}
      </span>
    {/snippet}
  </TabList>

  {#if tool === 'face' && laid}
    <DeviceFace {page} face={laid} {channels} {runtimes} onsend={() => undefined} />
  {:else if tool === 'patches'}
    <div class="patches">
      <Table columns={COLUMNS} rows={PATCHES} key={(p: Patch) => p.name} label="Patches for it">
        {#snippet cell(p: Patch, c)}
          {#if c.id === 'title'}
            <span class="pt">
              {#if p.in}<Dot tone="live" title="Synth {p.in} plays it" />{/if}{p.title}
            </span>
          {:else if c.id === 'category'}<span class="soft">{p.category}</span>
          {:else if c.id === 'tags'}{#each p.tags as t (t)}<Chip>{t}</Chip>{/each}
          {:else}
            <span class="load">
              <button type="button" class="small" class:on={p.in === 1}>Synth 1</button>
              <button type="button" class="small" class:on={p.in === 2}>Synth 2</button>
            </span>
          {/if}
        {/snippet}
      </Table>
      <div class="lanes">
        {@render lane(1, 'Wobble Bass')}
        {@render lane(2, 'Glass Pad')}
      </div>
    </div>
  {:else if tool === 'editor'}
    <PatchEditor {body} from={body} live onset={() => undefined} />
  {:else if tool === 'mixer' && mock.id === 'l6'}
    <Strips values={MIXED} />
  {:else}
    {@const t = mock.tools.find((x) => x.id === tool)}
    <p class="todo">
      {t?.label}: {t?.built === 'built' ? 'as the Do side draws it today, moved here.' : t?.built === 'elsewhere' ? 'built elsewhere in the app, to be reached from here.' : 'new.'}
    </p>
  {/if}
</div>

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }
  .serves {
    display: inline-flex;
    gap: 0.25rem;
    margin-left: auto;
  }
  .patches {
    display: grid;
    grid-template-columns: 1fr minmax(18rem, 22rem);
    gap: 1rem;
    align-items: start;
  }
  .pt {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .load {
    display: inline-flex;
    gap: 0.3rem;
  }
  .load .on {
    border-color: var(--accent);
  }
  .soft {
    color: var(--soft);
  }
  .lanes {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }
  .lane {
    border: 1px solid color-mix(in oklab, var(--own) 40%, var(--line));
    border-radius: 6px;
    padding: 0.7rem 0.8rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .lane header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .own {
    color: var(--own);
  }
  .lane .t {
    flex: 1;
    font-weight: 600;
  }
  .lane p {
    margin: 0;
    font-size: 0.78rem;
  }
  .row {
    display: flex;
    gap: 0.35rem;
    flex-wrap: wrap;
  }
  .row button {
    display: inline-flex;
    gap: 0.3rem;
    align-items: center;
    font-size: 0.8rem;
  }
  .keys {
    --wm-keys-height: 3.5rem;
  }
  .todo {
    border: 1px dashed var(--line-strong);
    border-radius: 6px;
    padding: 1.2rem;
    color: var(--soft);
    margin: 0;
  }
</style>
