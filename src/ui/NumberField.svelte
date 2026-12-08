<script lang="ts">
  // A number to type or step (cell-universe decision 042): figures right-aligned, a − and a + beside them that step it
  // by its step, or by `nudge` where the buttons move it further than typing does (ten times that with Shift), kept
  // within its bounds; told of a change when one is made, never on each keystroke.
  import Glyph from './Glyph.svelte';

  let {
    value,
    min = -Infinity,
    max = Infinity,
    step = 1,
    nudge,
    label,
    disabled = false,
    onchange,
    down = (l: string) => `Step ${l} down`,
    up = (l: string) => `Step ${l} up`,
  }: {
    value: number;
    min?: number;
    max?: number;
    step?: number;
    /** What − and + move it by; its step where not given. */
    nudge?: number | undefined;
    label: string;
    disabled?: boolean;
    onchange: (v: number) => void;
    down?: (label: string) => string;
    up?: (label: string) => string;
  } = $props();

  const decimals = $derived((String(step).split('.')[1] ?? '').length);
  const clamp = (v: number) => Math.min(max, Math.max(min, Number(v.toFixed(decimals))));
  const by = (n: number, e: MouseEvent) => onchange(clamp(value + n * (nudge ?? step) * (e.shiftKey ? 10 : 1)));
</script>

<span class="field" class:disabled>
  <button type="button" class="ghost" tabindex="-1" aria-label={down(label)} {disabled} onclick={(e) => by(-1, e)}><Glyph shape="minus" size="0.8em" /></button>
  <input
    type="number"
    aria-label={label}
    {min}
    {max}
    {step}
    {disabled}
    value={Number(value.toFixed(decimals))}
    onchange={(e) => {
      const v = Number(e.currentTarget.value);
      if (Number.isFinite(v)) onchange(clamp(v));
      else e.currentTarget.value = String(value);
    }}
  />
  <button type="button" class="ghost" tabindex="-1" aria-label={up(label)} {disabled} onclick={(e) => by(1, e)}><Glyph shape="plus" size="0.8em" /></button>
</span>

<style>
  .field {
    display: inline-flex;
    align-items: stretch;
    min-width: 0;
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-field);
    transition: border-color 120ms var(--cell-ui-ease);
  }
  .field:hover:not(.disabled) {
    border-color: var(--cell-ui-soft);
  }
  .field:focus-within {
    border-color: var(--cell-ui-accent);
  }
  input {
    flex: 1;
    min-width: 3.5rem;
    width: 100%;
    border: 0;
    background: transparent;
    padding: 0 0.2rem;
  }
  button {
    min-height: calc(var(--cell-ui-ctl) - 2px);
    padding: 0 0.4rem;
    color: var(--cell-ui-faint);
    border-radius: 0;
  }
  button:hover:not(:disabled) {
    color: var(--cell-ui-accent);
  }
  .disabled {
    opacity: 0.5;
  }
</style>
