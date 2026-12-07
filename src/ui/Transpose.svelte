<script lang="ts">
  // A transposition in semitones (cell-universe decision 069): the steps a musician reaches for first (octaves, a fifth,
  // a fourth, either way) as buttons, a − and a + for a semitone, and the interval named in words beside it. Compact, one
  // list: the steps first, then every semitone two octaves either way, each named. Told of a change when one is made.
  import Glyph from './Glyph.svelte';

  let {
    value,
    onchange,
    steps,
    name,
    label,
    min = -48,
    max = 48,
    compact = false,
    down = 'A semitone down',
    up = 'A semitone up',
    stepsLabel = 'Steps',
    semitonesLabel = 'Semitones',
  }: {
    value: number;
    onchange: (v: number) => void;
    steps: readonly { readonly by: number; readonly label: string }[];
    name: (semitones: number) => string;
    label: string;
    min?: number;
    max?: number;
    compact?: boolean;
    down?: string;
    up?: string;
    stepsLabel?: string;
    semitonesLabel?: string;
  } = $props();

  const set = (v: number) => onchange(Math.max(min, Math.min(max, Math.round(v))));
  const figure = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');
  // compact, every semitone within two octaves either way (and the value, where it lies further)
  const fine = $derived([...new Set([...Array.from({ length: 49 }, (_, i) => i - 24), value])].filter((v) => v >= min && v <= max).sort((a, b) => a - b));
</script>

<span class="transpose" class:compact role={compact ? undefined : 'group'} aria-label={compact ? undefined : label} title={name(value)}>
  {#if compact}
    <select aria-label={label} value={String(value)} onchange={(e) => set(Number(e.currentTarget.value))}>
      <optgroup label={stepsLabel}>
        {#each steps as s (s.by)}<option value={String(s.by)}>{s.label}</option>{/each}
      </optgroup>
      <optgroup label={semitonesLabel}>
        {#each fine as v (v)}{#if !steps.some((s) => s.by === v)}<option value={String(v)}>{figure(v)} · {name(v)}</option>{/if}{/each}
      </optgroup>
    </select>
  {:else}
    {#each steps as s (s.by)}
      <button type="button" class="step" aria-pressed={value === s.by} title={name(s.by)} onclick={() => set(s.by)}>{s.label}</button>
    {/each}
    <span class="fine">
      <button type="button" class="ghost" aria-label={down} disabled={value <= min} onclick={() => set(value - 1)}><Glyph shape="minus" size="0.8em" /></button>
      <output class="num" aria-label="{label}, in semitones">{figure(value)}</output>
      <button type="button" class="ghost" aria-label={up} disabled={value >= max} onclick={() => set(value + 1)}><Glyph shape="plus" size="0.8em" /></button>
    </span>
  {/if}
  {#if !compact}<span class="said">{name(value)}</span>{/if}
</span>

<style>
  .transpose {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem;
  }
  .step {
    min-height: var(--cell-ui-ctl-s);
    padding: 0 0.45rem;
    font-family: var(--cell-ui-mono);
    font-size: 0.8em;
  }
  .step[aria-pressed='true'] {
    border-color: var(--cell-ui-accent);
    color: var(--cell-ui-accent);
  }
  .fine {
    display: inline-flex;
    align-items: stretch;
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-field);
  }
  .fine button {
    min-height: calc(var(--cell-ui-ctl-s) - 2px);
    padding: 0 0.35rem;
    color: var(--cell-ui-faint);
    border-radius: 0;
  }
  .num {
    min-width: 2.2rem;
    align-self: center;
    text-align: center;
    font-family: var(--cell-ui-mono);
    font-variant-numeric: tabular-nums;
  }
  .said {
    color: var(--cell-ui-soft);
    font-size: 0.85em;
    min-width: 9rem;
  }
  select {
    /* (as wide as a step's label, not its longest option) */
    width: 6.5rem;
    min-height: var(--cell-ui-ctl-s);
  }
</style>
