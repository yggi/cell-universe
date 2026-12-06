<script lang="ts">
  import Icon from './Icon.svelte';
  // A device's named controls (decision 027): what its driver names from the vendor's document, and what was learned
  // and named in the MIDI log, kept on its page; a learned one renamed or let go here.
  import { addressText, type DevicePage, type NamedControl } from '../core';
  import { dialogs } from './dialogs.svelte';
  import { controlsOf, midiLog } from './midilog.svelte';
  import { route } from './route.svelte';
  import { session } from './session.svelte';

  let { page }: { page: DevicePage } = $props();
  const all = $derived(controlsOf(page).all);
  const learned = $derived(all.filter((c) => c.source === 'learned'));
  const driver = $derived(all.filter((c) => c.source === 'driver'));
  let showDriver = $state(false);

  async function rename(c: NamedControl) {
    const name = await dialogs.text({ title: `Rename ${c.name}`, label: 'Name', value: c.name, confirm: 'Rename' });
    if (name?.trim() && name.trim() !== c.name) await midiLog.keep(page, { ...c, name: name.trim() });
  }
  /** The parts the device already has, a driver's and the learned ones, offered when one is given. */
  const parts = $derived([...new Set(all.map((c) => c.part).filter((p): p is string => !!p))].sort());
  async function setPart(c: NamedControl) {
    const part = await dialogs.text({
      title: `${c.name}’s part`,
      body: `The part of ${page.title} it belongs to. A part given here names its channel, ${c.channel}, in the MIDI log, before the driver's; leave it empty for none.`,
      label: 'Part',
      value: c.part ?? '',
      placeholder: parts[0] ?? 'Synth 1',
      suggestions: parts,
      empty: true,
      confirm: 'Keep',
    });
    if (part === null || part === (c.part ?? '')) return;
    const { part: _was, ...rest } = c;
    await midiLog.keep(page, part ? { ...rest, part } : rest);
  }
  async function drop(c: NamedControl) {
    await midiLog.unname(page, c);
  }
</script>

<section class="controls">
  <div class="head">
    <h2 class="label">Named controls <span class="num">{learned.length}</span> learned · <span class="num">{driver.length}</span> from the driver</h2>
    <button class="ghost" onclick={() => route.go('midi')}>Learn in the MIDI log</button>
  </div>
  {#if learned.length}
    <ul>
      {#each learned as c (`${c.channel}:${c.kind}:${c.number}`)}
        <li>
          <span class="n">{c.name}</span>{#if c.part}<span class="soft small">{c.part}</span>{/if}<span class="mono soft small">{addressText(c)}</span>
          <span class="acts">
            <button class="ghost" onclick={() => rename(c)} disabled={session.busy}>Rename…</button>
            <button class="ghost" onclick={() => setPart(c)} disabled={session.busy}>Part…</button>
            <button class="ghost" onclick={() => drop(c)} disabled={session.busy} aria-label="Let {c.name} go"><Icon name="close" /></button>
          </span>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="soft small">None learned yet: in the MIDI log, Learn controls, then move one on the device and name it.</p>
  {/if}
  {#if driver.length}
    <button class="ghost small" onclick={() => (showDriver = !showDriver)} aria-expanded={showDriver}>{showDriver ? 'Hide' : 'Show'} the driver's {driver.length}</button>
    {#if showDriver}
      <ul class="driver">
        {#each driver as c, i (i)}<li>
            <span class="n">{c.name}</span>{#if c.part}<span class="soft small">{c.part}</span>{/if}<span class="mono soft small">{addressText(c)}</span>
          </li>{/each}
      </ul>
    {/if}
  {/if}
</section>

<style>
  .controls {
    border: 1px solid var(--line);
    padding: 0.5rem 0.75rem;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  ul {
    list-style: none;
    margin: 0.3rem 0;
    padding: 0;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.75rem;
    align-items: center;
    min-height: 34px;
    border-top: 1px solid var(--line);
  }
  .n {
    font-weight: 600;
  }
  .acts {
    margin-left: auto;
    display: flex;
    gap: 0.25rem;
  }
  .driver {
    max-height: 18rem;
    overflow: auto;
  }
  .driver li {
    min-height: 26px;
    font-size: 0.85rem;
  }
</style>
