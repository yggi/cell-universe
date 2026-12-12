<script lang="ts">
  // A synth's patch edited as it plays (decision 045): the patch editor over the working memory of the synth chosen
  // (on the face, on the cards, or on the device), each change sent live by its CC or NRPN, the mod matrix's last slots by
  // the whole patch; a knob turned on the device moves its field here. Changes are marked against the patch as it was
  // read or loaded; the device keeps them only when saved there, or here with Keep. Its two synths' cards above it, what
  // each holds and what can be done with it (Load, Revert, Keep), moved here from Edit › General.
  import type { DevicePage } from '../../../core';
  import { devices } from '../../devices.svelte';
  import PatchEditor from './PatchEditor.svelte';
  import WorkingMemory from './WorkingMemory.svelte';
  import { memory, type Synth } from './memory.svelte';

  let { page }: { page: DevicePage } = $props();

  const mem = $derived(memory.of(page));
  /** The synth edited: the track chosen when it is a synth, else the last synth chosen. */
  let last = $state<Synth>(0);
  $effect(() => {
    if (memory.track(page) === 'synth1') last = 0;
    else if (memory.track(page) === 'synth2') last = 1;
  });
  const synth = $derived(last);
  const s = $derived(mem.synths[synth]);
  const tint = $derived(synth ? '#94e49f' : '#8a63ff');
  const online = $derived(!!devices.foundFor(page));
  $effect(() => (online ? memory.watch(page) : undefined));
</script>

<WorkingMemory {page} />
<section class="synth-editor" aria-label="Patch editor">
  <header>
    <h4 class="label">Patch editor</h4>
    <div class="which" role="radiogroup" aria-label="Synth">
      {#each [0, 1] as const as n (n)}
        <button type="button" role="radio" aria-checked={synth === n} style:--own={n ? '#94e49f' : '#8a63ff'} onclick={() => memory.choose(page, n ? 'synth2' : 'synth1')}>
          Synth {n + 1}
        </button>
      {/each}
    </div>
    {#if s.edited}<span class="soft small">edited since it was {s.from.startsWith('read') ? 'read' : 'loaded'}</span>{/if}
  </header>
  {#if s.body}
    <PatchEditor body={s.body} from={s.base} {tint} live onset={(f, v) => memory.set(page, synth, f, v)} onlive={(p, v) => memory.sendLive(page, synth, p, v)} />
  {:else if online}
    <p class="soft">Synth {synth + 1}’s patch isn’t read yet. <button type="button" onclick={() => memory.read(page, synth)} disabled={!!mem.busy}>Read it</button></p>
  {:else}
    <p class="soft">Plug the Circuit Tracks in to edit what its synths play; a patch kept in the library is edited on its page.</p>
  {/if}
</section>

<style>
  .synth-editor {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    padding-top: 0.8rem;
    border-top: 1px solid var(--line);
  }
  header {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    align-items: center;
  }
  h4 {
    margin: 0;
  }
  .which {
    display: inline-flex;
    gap: 0.25rem;
  }
  .which button[aria-checked='true'] {
    border-color: var(--own);
    background: color-mix(in oklab, var(--own) 22%, var(--bg));
    color: var(--text);
  }
  .soft {
    color: var(--soft);
    margin: 0;
  }
  .small {
    font-size: 0.82rem;
  }
</style>
