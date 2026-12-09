<script lang="ts">
  // A drum score as a step sequencer (decision 118): the kit's drums its rows, its sixteenths its steps, a tap a hit or a
  // rest; heard as it is changed while it plays, kept as the score's own MIDI file, a seed's as a pattern of the person's.
  import { drumMidi, drumSteps, isSeed, madeScorePages, rewrittenScore, SEED_KIT_MEMBERS, toggled, withBars, type DrumSteps, type ItemPage, type MidiFile } from '../core';
  import { untrack } from 'svelte';
  import { sha256 } from '../web/codec';
  import { change } from './changes.svelte';
  import { stepEdits } from './step-edits.svelte';
  import { route } from './route.svelte';
  import { now, session } from './session.svelte';

  // `file`: as it is heard, changed or not; `saved`: as its page keeps it; `at`: the step heard now, while it plays;
  // `edit`: who plays it, its changes kept by; `of`: the saved file's content they were made of
  let { file, saved, page, at, edit, of }: { file: MidiFile; saved: MidiFile; page?: ItemPage; at?: number; edit: string; of: number } = $props();

  const KIT = SEED_KIT_MEMBERS.map((m) => m.note);
  // (read once: a saved file remounts it)
  let grid = $state<DrumSteps>(untrack(() => drumSteps(file, KIT)));
  let changed = $state(untrack(() => file !== saved));
  const bars = $derived(grid.steps / grid.perBar);

  function set(next: DrumSteps) {
    grid = next;
    changed = true;
    stepEdits.set(edit, { of, bytes: drumMidi(next, page?.title) });
  }
  function revert() {
    grid = drumSteps(saved, KIT);
    changed = false;
    stepEdits.delete(edit);
  }

  const mine = $derived(!!page && !isSeed(page) && !!page.attachment);
  function save() {
    const p = page;
    const by = edit;
    if (!p) return;
    const bytes = drumMidi(grid, p.title);
    let made = '';
    void change(
      mine ? `Saving ${p.title}’s steps…` : 'Saving a pattern of your own…',
      async () => {
        if (mine) {
          const write = await rewrittenScore({ name: p.name, attachment: p.attachment! }, await session.textOf(p.name), bytes, sha256);
          if ('problem' in write) throw new Error(write.problem);
          return { say: `${p.title}: its steps saved.`, write };
        }
        const pages = await madeScorePages({
          dir: 'scores/patterns',
          title: `${p.title}, my steps`,
          bytes,
          sha256,
          source: `[[${p.name}]]`,
          about: `A drum pattern from [[${p.name}]]’s steps.`,
          taken: session.taken,
          added: now(),
          tags: ['drums', 'pattern'],
        });
        if ('problem' in pages) throw new Error(pages.problem);
        made = pages.name;
        return { say: `Saved ${pages.name}.`, write: pages.files };
      },
      {
        made: () => {
          changed = false;
          stepEdits.delete(by);
          if (made) setTimeout(() => route.go('scores', made));
        },
      },
    );
  }
</script>

<section class="steps" aria-label="Steps">
  <div class="head">
    <strong>Steps</strong>
    <span class="soft">{grid.steps} sixteenths, {bars} bar{bars === 1 ? '' : 's'}</span>
    <label class="soft">
      Bars <select aria-label="Bars" value={String(bars)} onchange={(e) => set(withBars(grid, Number(e.currentTarget.value)))}>
        {#each [1, 2, 4, 8] as b (b)}<option value={String(b)}>{b}</option>{/each}
      </select>
    </label>
    {#if changed}
      <button type="button" onclick={save}>{mine ? 'Save steps' : 'Save as a pattern of my own'}</button>
      <button type="button" class="ghost" onclick={revert}>Revert</button>
    {/if}
  </div>
  {#if grid.moved}<p class="soft">{grid.moved} note{grid.moved === 1 ? '' : 's'} between two steps, read on the nearer: saved there.</p>{/if}
  <div class="rows" style:--steps={grid.steps}>
    {#each grid.rows as r (r.key)}
      <span class="label soft">{r.label}</span>
      <span class="row" role="group" aria-label={r.label}>
        {#each r.hits as v, i (i)}
          <button
            type="button"
            class="step"
            class:hit={v > 0}
            class:beat={i % 4 === 0}
            class:bar={i % grid.perBar === 0}
            class:now={at !== undefined && at % grid.steps === i}
            style:--v={v / 127}
            aria-label="{r.label}, step {i + 1}"
            aria-pressed={v > 0}
            onclick={() => set(toggled(grid, r.key, i))}
          ></button>
        {/each}
      </span>
    {/each}
  </div>
</section>

<style>
  .steps {
    display: grid;
    gap: 0.5rem;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
  }
  .soft {
    color: var(--soft);
    font-size: 0.9em;
    margin: 0;
  }
  .rows {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 2px 0.5rem;
    overflow-x: auto;
  }
  .label {
    white-space: nowrap;
    align-self: center;
  }
  .row {
    display: grid;
    grid-template-columns: repeat(var(--steps), minmax(1.1rem, 1fr));
    gap: 2px;
  }
  .step {
    height: 1.4rem;
    min-width: 0;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 3px;
    background: var(--panel);
  }
  .step.beat {
    background: var(--raise);
  }
  .step.bar {
    border-left-color: var(--line-strong);
  }
  .step.hit {
    background: color-mix(in srgb, var(--accent) calc(35% + 65% * var(--v)), transparent);
  }
  .step.now {
    outline: 2px solid var(--look);
    outline-offset: -2px;
  }
</style>
