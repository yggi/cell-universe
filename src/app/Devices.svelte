<script lang="ts">
  import { driverWords } from '../core';
  // The person's devices (decision 013): found on the MIDI ports or their audio ports (decision 046) and not yet added, then those in the library, each as a
  // card of the blocks its providers show compact, its driver's among them (decisions 017 and 037). The MIDI connection and the drivers are in the context pane.
  import ViewHead from './ViewHead.svelte';
  import type { DevicePage } from '../core';
  import Blocks from './Blocks.svelte';
  import { devices } from './devices.svelte';
  import { session } from './session.svelte';

  const mine = $derived(session.pages.filter((p): p is DevicePage => p.kind === 'device'));
  // each found on MIDI with the audio ports it has too, then the audio interfaces found alone
  const fresh = $derived.by(() => {
    const midi = devices.found.filter((f) => !devices.pageFor(f)).map((f) => ({ midi: f, audio: devices.companion(f) }));
    const paired = new Set(midi.map((m) => m.audio));
    const audio = devices.audio.filter((a) => !paired.has(a) && !devices.pageForAudio(a)).map((a) => ({ midi: undefined, audio: a }));
    return [...midi, ...audio];
  });
  const online = $derived(mine.filter((p) => devices.online(p)).length + fresh.length);
  const ports = (f: (typeof fresh)[number]) =>
    [
      f.midi && `MIDI${f.midi.input && f.midi.output ? '' : ` ${f.midi.input ? 'input' : 'output'} only`}`,
      f.audio && `audio${f.audio.input && f.audio.output ? ' in and out' : f.audio.input ? ' in' : ' out'}`,
    ]
      .filter(Boolean)
      .join(' · ');
  const otherPorts = $derived.by(() => {
    if (!devices.midi) return [];
    const known = new Set(devices.found.flatMap((f) => [f.input?.id, f.output?.id, ...(f.others ?? []).flatMap((o) => [o.input?.id, o.output?.id])]));
    const { inputs, outputs } = devices.midi.ports();
    // a name once, with how many inputs and outputs go by it where a system names a device's ports alike (Android)
    const count = new Map<string, { in: number; out: number }>();
    const tally = (p: { id: string; name: string }, way: 'in' | 'out') => {
      if (known.has(p.id)) return;
      const c = count.get(p.name) ?? { in: 0, out: 0 };
      c[way]++;
      count.set(p.name, c);
    };
    for (const p of inputs) tally(p, 'in');
    for (const p of outputs) tally(p, 'out');
    return [...count].map(([name, c]) => (c.in > 1 || c.out > 1 ? `${name} (${c.in} in, ${c.out} out)` : name));
  });
</script>

<ViewHead title="Devices" about="Found on their MIDI ports and their audio ports. Reading one sends only what its maker documents; nothing is written to a device.">
  <span class="num">{mine.length}</span> in the library · <span class="num">{online}</span> online
</ViewHead>

{#if devices.error}<p class="warn">{devices.error}</p>{/if}

{#if fresh.length}
  <h2 class="label">Found, not in the library</h2>
  <ul class="found">
    {#each fresh as f (f.midi ? `midi:${(f.midi.output ?? f.midi.input)!.id}` : `audio:${(f.audio!.input ?? f.audio!.output)!.id}`)}
      {@const first = (f.midi ?? f.audio)!}
      <li>
        <span class="led"></span>
        <span class="what">
          <strong>{first.name}</strong>
          <span class="soft">{first.driver.fallback ? 'An audio interface' : driverWords(first.driver)} · {ports(f)}</span>
        </span>
        <button class="primary" disabled={session.busy || !session.library} onclick={() => devices.add(f)}>Add to the library</button>
      </li>
    {/each}
  </ul>
{/if}

<h2 class="label">In the library</h2>
{#if mine.length}
  <div class="panels">
    {#each mine as page (page.name)}<section class="card"><Blocks subject={{ type: 'page', page }} compact /></section>{/each}
  </div>
{:else}
  <p class="soft">None yet: plug one in, connect MIDI, and add it when it is found.</p>
{/if}
{#if otherPorts.length}<p class="soft small">Other MIDI ports: {otherPorts.join(', ')}.</p>{/if}
<p class="soft small">Audio interfaces are named once an input has been allowed: open one in Record, and they are found here.</p>

<style>
  h2 {
    margin: 1.75rem 0 0.75rem;
  }
  .found {
    list-style: none;
    margin: 0;
    padding: 0;
    border: 1px solid var(--line);
  }
  .found li {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    padding: 0.6rem 0.9rem;
    flex-wrap: wrap;
  }
  .found li + li {
    border-top: 1px solid var(--line);
  }
  .what {
    flex: 1;
  }
  .led {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ok);
    box-shadow: 0 0 6px var(--ok);
  }
  .panels {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 26rem), 1fr));
    gap: var(--gap);
    align-items: start;
  }
  .warn {
    color: var(--warn);
  }
  .small {
    font-size: 0.85rem;
  }
  .card {
    border: 1px solid var(--line);
    background: var(--panel);
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    min-width: 0;
  }
</style>
