<script lang="ts" module>
  export interface Step {
    readonly id: string;
    /** Its name, and its button's. */
    readonly label: string;
    /** What it does, or what it did. */
    readonly says: string;
    /** Done, the one to do next, or not yet possible. */
    readonly state: 'done' | 'next' | 'later';
    /** Why it can't be done yet, as its button's title. */
    readonly why?: string | undefined;
  }
</script>

<script lang="ts">
  // A run's steps in a row (cell-universe decision 158): each its number (a tick once done), its name and a line of what
  // it does or did, the next one's button primary, a done one's a quiet Again, a later one greyed; `busy` while one runs,
  // and `end` for what the row carries beside its steps (Stop). A device's probe (Probe, Capture, Verify) and the checks'
  // Evaluate, Capture and Verify are this.
  import type { Snippet } from 'svelte';

  let {
    steps,
    label,
    busy = false,
    onstep,
    end,
  }: {
    steps: readonly Step[];
    label: string;
    busy?: boolean;
    onstep: (id: string) => unknown;
    end?: Snippet | undefined;
  } = $props();
</script>

<div class="cell-ui-steps" role="group" aria-label={label}>
  {#each steps as s, i (s.id)}
    <div class="step {s.state}">
      <span class="n" aria-hidden="true">{s.state === 'done' ? '✓' : i + 1}</span>
      <span class="what"><b>{s.label}</b><span class="says" title={s.says}>{s.says}</span></span>
      {#if s.state === 'next'}
        <button type="button" class="primary" disabled={busy} title={s.why} onclick={() => onstep(s.id)}>{s.label}</button>
      {:else if s.state === 'done'}
        <button type="button" class="ghost" disabled={busy} aria-label="{s.label} again" onclick={() => onstep(s.id)}>Again</button>
      {:else}
        <button type="button" disabled title={s.why}>{s.label}</button>
      {/if}
    </div>
  {/each}
  {#if end}<div class="end">{@render end()}</div>{/if}
</div>

<style>
  .cell-ui-steps {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
    border: 1px solid var(--cell-ui-line);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-panel);
  }
  .step,
  .end {
    display: flex;
    align-items: center;
    gap: var(--cell-ui-space-3);
    padding: var(--cell-ui-space-3) var(--cell-ui-space-4);
    border-right: 1px solid var(--cell-ui-line);
    min-width: 0;
  }
  .step:last-of-type {
    border-right: 0;
  }
  .end {
    border-right: 0;
    border-top: 1px solid var(--cell-ui-line);
    grid-column: 1 / -1;
  }
  .later .what {
    opacity: 0.55;
  }
  .n {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 50%;
    border: 1px solid var(--cell-ui-line-strong);
    font: 0.75rem var(--cell-ui-mono);
    color: var(--cell-ui-soft);
  }
  .next .n {
    border-color: var(--cell-ui-accent);
    color: var(--cell-ui-text);
  }
  .what {
    display: grid;
    flex: 1;
    min-width: 0;
    font-size: 0.8rem;
  }
  .says {
    color: var(--cell-ui-soft);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  button {
    flex: none;
  }
</style>
