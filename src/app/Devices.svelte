<script lang="ts">
  // The person's devices (decisions 013 and 158), by presence: New (found on their MIDI or audio ports, decision 046, and
  // not kept), Known (kept and here) and Offline (kept, not here, folded as the tree folds them, decision 096). Each a line
  // that opens into its card in place (`DeviceFold`); Lines or Cards, every card open, kept in this browser. The MIDI
  // connection and the drivers are in the context pane.
  import { COMPUTER, hostWords, type DevicePage } from '../core';
  import { hrefOf } from './route.svelte';
  import DeviceFold from './item/DeviceFold.svelte';
  import { devices } from './devices.svelte';
  import { session } from './session.svelte';
  import { keepText, keptText } from './kept';
  import ViewHead from './ViewHead.svelte';
  import Segmented from '../ui/Segmented.svelte';

  const mine = $derived(session.pages.filter((p): p is DevicePage => p.kind === 'device'));
  // each found on MIDI with the audio ports it has too, then the audio interfaces found alone; less those said not mine
  const found = $derived.by(() => {
    const midi = devices.found.filter((f) => !devices.pageFor(f)).map((f) => ({ midi: f, audio: devices.companion(f) }));
    const paired = new Set(midi.map((m) => m.audio));
    const audio = devices.audio.filter((a) => !paired.has(a) && !devices.pageForAudio(a)).map((a) => ({ midi: undefined, audio: a }));
    return [...midi, ...audio];
  });
  const fresh = $derived(found.filter((f) => !devices.ignored(f)));
  const known = $derived(mine.filter((p) => devices.online(p)));
  const offline = $derived(mine.filter((p) => !devices.online(p)));
  const otherPorts = $derived.by(() => {
    if (!devices.midi) return [];
    const ids = new Set(devices.found.flatMap((f) => [f.input?.id, f.output?.id, ...(f.others ?? []).flatMap((o) => [o.input?.id, o.output?.id])]));
    const { inputs, outputs } = devices.midi.ports();
    // a name once, with how many inputs and outputs go by it where a system names a device's ports alike (Android)
    const count = new Map<string, { in: number; out: number }>();
    const tally = (p: { id: string; name: string }, way: 'in' | 'out') => {
      if (ids.has(p.id)) return;
      const c = count.get(p.name) ?? { in: 0, out: 0 };
      c[way]++;
      count.set(p.name, c);
    };
    for (const p of inputs) tally(p, 'in');
    for (const p of outputs) tally(p, 'out');
    return [...count].map(([name, c]) => (c.in > 1 || c.out > 1 ? `${name} (${c.in} in, ${c.out} out)` : name));
  });

  type Look = 'lines' | 'cards';
  let look = $state<Look>(keptText('devices-look') === 'cards' ? 'cards' : 'lines');
  let offlineOpen = $state(keptText('devices-offline') !== 'folded');
  // a new device opens, to say what adding it means; in lines, the one device kept and here too, with nothing else to look at
  const openFirst = $derived(look === 'lines' && known.length === 1 && !fresh.length);
  const key = (f: (typeof found)[number]) => (f.midi ? `midi:${(f.midi.output ?? f.midi.input)!.id}` : `audio:${(f.audio!.input ?? f.audio!.output)!.id}`);
</script>

<ViewHead title="Devices" about="Found on their MIDI ports and their audio ports. Reading one sends only what its maker documents; nothing is written to a device.">
  <span class="num">{mine.length}</span> kept · <span class="num">{known.length}</span> here{#if fresh.length}
    · <span class="num">{fresh.length}</span> new{/if} · <a href={hrefOf('devices', COMPUTER)}>{hostWords()}</a>
  {#snippet end()}
    <Segmented
      label="Shown as"
      small
      options={[
        { value: 'lines', label: 'Lines' },
        { value: 'cards', label: 'Cards' },
      ]}
      value={look}
      onchange={(v: Look) => {
        look = v;
        keepText('devices-look', v);
      }}
    />
  {/snippet}
</ViewHead>

{#if devices.error}<p class="warn">{devices.error}</p>{/if}

{#if fresh.length}
  <section class="group" aria-label="New">
    <h2 class="label">New <span class="hint">seen, not kept</span> <span class="num count">{fresh.length}</span></h2>
    <div class="list" class:cards={look === 'cards'}>
      {#each fresh as f (key(f))}<DeviceFold found={f} open />{/each}
    </div>
  </section>
{/if}

<section class="group" aria-label="Known">
  <h2 class="label">Known <span class="hint">kept and here</span> <span class="num count">{known.length}</span></h2>
  {#if known.length}
    <div class="list" class:cards={look === 'cards'}>
      {#each known as page (`${page.name}:${look}`)}<DeviceFold {page} open={look === 'cards' || openFirst} />{/each}
    </div>
  {:else if mine.length}
    <p class="soft">None of yours is plugged in{devices.midi ? '' : ': connect MIDI in the context pane'}.</p>
  {:else}
    <p class="soft">None yet: plug one in, connect MIDI, and add it when it is found.</p>
  {/if}
</section>

{#if offline.length}
  <section class="group" aria-label="Offline">
    <h2 class="label">
      <button
        class="fold-head"
        aria-expanded={offlineOpen}
        onclick={() => {
          offlineOpen = !offlineOpen;
          keepText('devices-offline', offlineOpen ? undefined : 'folded');
        }}
      >
        <span class="chev" class:down={offlineOpen}>›</span> Offline
      </button>
      <span class="hint">kept, not here</span> <span class="num count">{offline.length}</span>
    </h2>
    {#if offlineOpen}
      <div class="list" class:cards={look === 'cards'}>
        {#each offline as page (`${page.name}:${look}`)}<DeviceFold {page} open={look === 'cards'} />{/each}
      </div>
    {/if}
  </section>
{/if}

<p class="soft small">
  {#if otherPorts.length}Other MIDI ports: {otherPorts.join(', ')}.{/if}
  {#if devices.ignoredCount}{devices.ignoredCount} said not to be yours: <button class="link" onclick={() => devices.ignore(undefined)}>offer them again</button>.{/if}
  Audio interfaces are named once an input has been allowed: open one in Record, and they are found here.
</p>

<style>
  .group {
    margin-top: 1.4rem;
  }
  h2 {
    display: flex;
    align-items: baseline;
    gap: 0.6rem;
    margin: 0 0 0.6rem;
  }
  .hint {
    text-transform: none;
    letter-spacing: 0;
    font-family: var(--sans);
    color: var(--faint);
    font-size: 0.8rem;
  }
  .count {
    color: var(--soft);
  }
  .fold-head {
    all: unset;
    cursor: pointer;
  }
  .fold-head:focus-visible {
    outline: 2px solid var(--accent);
  }
  .chev {
    display: inline-block;
    transition: transform 0.15s;
  }
  .chev.down {
    transform: rotate(90deg);
  }
  .list {
    display: grid;
    gap: 0.5rem;
  }
  .list.cards {
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 26rem), 1fr));
    align-items: start;
  }
  .warn {
    color: var(--warn);
  }
  .soft {
    color: var(--soft);
  }
  .small {
    font-size: 0.85rem;
    margin-top: 1.5rem;
  }
  .link {
    all: unset;
    cursor: pointer;
    text-decoration: underline;
  }
</style>
