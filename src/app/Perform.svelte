<script lang="ts">
  // A score performed (decision 069): its parts listed, each given a target (a device's voice, an instrument of cells',
  // this browser) or none, kept in this browser by the page; played together on one clock as the app's one playback, with
  // its loop and readhead. Shown where a score has more than one part.
  import { scorePartsOf, type ItemPage, type MidiFile } from '../core';
  import { midiOf } from './auditions.svelte';
  import { assignmentOf, keepAssignment, OFF, perform } from './perform.svelte';
  import { playback } from './playback.svelte';
  import Readhead from './Readhead.svelte';
  import OutputPicker from './OutputPicker.svelte';
  import TargetPicker from './TargetPicker.svelte';
  import { targets as declared, type AuditionTarget } from './targets.svelte';
  import Icon from './Icon.svelte';

  let { page }: { page: ItemPage } = $props();

  let file = $state.raw<MidiFile | null>(null);
  let problem = $state('');
  $effect(() => {
    let gone = false;
    void midiOf(page)
      .then((f) => !gone && (file = f))
      .catch((e: unknown) => !gone && (problem = e instanceof Error ? e.message : String(e)));
    return () => (gone = true);
  });
  const parts = $derived(file ? scorePartsOf(file) : []);
  const targets = $derived(declared());
  let assignment = $state<Record<string, string>>({});
  $effect(() => {
    assignment = assignmentOf(page.name, parts, targets);
  });
  const key = $derived(`perform:${page.name}`);
  const busy = $derived(playback.preparing === key);
  const playing = $derived(playback.playing(key));

  function assign(part: string, to: string) {
    assignment = { ...assignment, [part]: to };
    keepAssignment(page.name, assignment);
  }
  async function start() {
    if (!file) return;
    problem = '';
    try {
      await perform(file, assignment, { key, title: page.title, page: page.name });
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    }
  }
  const hint = (r: readonly [number, number]) => `${r[0] === r[1] ? r[0] : `${r[0]}–${r[1]}`}`;
  const targetOf = (id: string): AuditionTarget | undefined => targets.find((t) => t.id === id);
</script>

{#if parts.length > 1}
  <section class="perform" aria-label="Perform">
    <header>
      <h4 class="label">Perform</h4>
      <span class="soft">each part where it sounds, together</span>
      {#if parts.some((p) => {
        const t = targetOf(assignment[p.id] ?? OFF);
        return !!t && t.kind !== 'midi';
      })}<OutputPicker />{/if}
      <button
        type="button"
        class="icon"
        aria-label="Loop"
        aria-pressed={playback.loop}
        title="Loop: what plays comes round at its end"
        onclick={() => playback.setLoop(!playback.loop)}
      >
        <Icon name="loop" />
      </button>
      {#if playing || busy}
        <button type="button" class="primary" onclick={() => playback.stop()} aria-busy={busy}><Icon name="stop" />{busy ? 'Rendering…' : 'Stop'}</button>
      {:else}
        <button type="button" class="primary" onclick={start}><Icon name="play" />Perform</button>
      {/if}
    </header>
    <table>
      <tbody>
        {#each parts as p (p.id)}
          {@const on = assignment[p.id] !== OFF}
          <tr class:off={!on}>
            <td>
              <input
                type="checkbox"
                checked={on}
                aria-label="Play {p.label}"
                onchange={(e) => assign(p.id, e.currentTarget.checked ? (targets.find((t) => (t.role === 'drums') === p.drums)?.id ?? targets[0]?.id ?? OFF) : OFF)}
              />
            </td>
            <th scope="row">{p.label}</th>
            <td class="soft num">{p.notes} notes · keys {hint(p.range)}</td>
            <td>
              {#if on}
                <TargetPicker {targets} chosen={targetOf(assignment[p.id]!)} onchoose={(t) => assign(p.id, t.id)} label="on" compact withOutput={false} />
              {:else}<span class="soft">off</span>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#if playing}<Readhead {key} />{/if}
    {#if problem}<p class="warn">{problem}</p>{/if}
  </section>
{/if}

<style>
  .perform {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    padding-top: 0.8rem;
    border-top: 1px solid var(--line);
  }
  header {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 1rem;
    align-items: center;
  }
  h4 {
    margin: 0;
  }
  table {
    border-collapse: collapse;
  }
  th,
  td {
    text-align: left;
    padding: 0.2rem 0.6rem 0.2rem 0;
    font-weight: normal;
    vertical-align: middle;
  }
  tr.off th {
    color: var(--soft);
  }
  button[aria-pressed='true'] {
    border-color: var(--accent);
    color: var(--accent);
  }
  .num {
    font-variant-numeric: tabular-nums;
    font-size: 0.85rem;
  }
  .soft {
    color: var(--soft);
  }
  .warn {
    color: var(--warn);
    margin: 0;
  }
  @media (max-width: 600px) {
    td.num {
      display: none;
    }
  }
</style>
