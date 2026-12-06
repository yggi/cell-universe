<script lang="ts">
  // The setups (decision 048): the current one, of what is plugged in now, its USB wires derived and checked here, saved
  // as a page to declare how the devices are cabled; then the saved setups, each with how much of it is plugged in.
  import { stateOf, type SetupPage } from '../core';
  import SetupBlock from './blocks/SetupBlock.svelte';
  import { devices } from './devices.svelte';
  import { route, hrefOf } from './route.svelte';
  import { session } from './session.svelte';
  import { setups } from './setups.svelte';
  import ViewHead from './ViewHead.svelte';

  const current = $derived.by(() => {
    void [devices.found, devices.audio, session.library];
    return setups.current();
  });
  const saved = $derived([...(session.library?.pages.values() ?? [])].filter((p): p is SetupPage => p.kind === 'setup'));
  let title = $state('Studio');

  async function save() {
    const name = await setups.save(title.trim() || 'Setup', current);
    if (name) route.go('setups', name);
  }
  const summary = (s: SetupPage) => {
    void [devices.found, devices.audio, setups.checks];
    const plugged = setups.plugged();
    const wires = setups.graph(s).wires;
    const n = (st: string) => wires.filter((w) => stateOf(w, plugged, setups.checks[w.key]) === st).length;
    return `${s.devices.length} device${s.devices.length === 1 ? '' : 's'} · ${s.routes.length} route${s.routes.length === 1 ? '' : 's'} · ${n('verified')} checked, ${n('failed')} failed, ${n('unverified')} unverified, ${n('absent')} absent`;
  };
</script>

<ViewHead title="Setups" about="What is plugged in and how it is wired: each connection present, checked, absent, or declared and not yet checked.">
  <span class="num">{saved.length}</span> saved
</ViewHead>

<h2 class="label">Plugged in now</h2>
{#if current.devices.length}
  <SetupBlock setup={current} />
  <form class="save" onsubmit={(e) => (e.preventDefault(), void save())}>
    <input bind:value={title} aria-label="The setup's title" />
    <button class="primary" disabled={session.busy || !session.library}>Save as a setup</button>
    <span class="soft small">then declare how the devices are cabled, and check it again whenever it is plugged in</span>
  </form>
{:else}
  <p class="soft">No device of the library is plugged in: plug one in, connect MIDI or allow an audio input, and add it on the Devices view.</p>
{/if}

<h2 class="label">Saved</h2>
{#if saved.length}
  <ul class="saved">
    {#each saved as s (s.name)}<li><a href={hrefOf('setups', s.name)}>{s.title}</a> <span class="soft small">{summary(s)}</span></li>{/each}
  </ul>
{:else}
  <p class="soft">None yet.</p>
{/if}

<style>
  h2 {
    margin: 1.75rem 0 0.75rem;
  }
  .save {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    flex-wrap: wrap;
    margin-top: 1rem;
  }
  .saved {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--line);
  }
  .saved li {
    display: flex;
    gap: 0.75rem;
    align-items: baseline;
    flex-wrap: wrap;
    padding: 0.55rem 0.25rem;
    border-bottom: 1px solid var(--line);
  }
  .saved a {
    color: var(--text);
  }
  .small {
    font-size: 0.8rem;
  }
</style>
