<script lang="ts">
  // A number to type or step (decision 041): figures right-aligned, a − and a + beside them that step it by its step
  // (ten steps with Shift), kept within its bounds; told of a change when one is made, never on each keystroke.
  import Icon from '../Icon.svelte';

  let {
    value,
    min = -Infinity,
    max = Infinity,
    step = 1,
    label,
    disabled = false,
    onchange,
  }: { value: number; min?: number; max?: number; step?: number; label: string; disabled?: boolean; onchange: (v: number) => void } = $props();

  const decimals = $derived((String(step).split('.')[1] ?? '').length);
  const clamp = (v: number) => Math.min(max, Math.max(min, Number(v.toFixed(decimals))));
  const by = (n: number, e: MouseEvent) => onchange(clamp(value + n * step * (e.shiftKey ? 10 : 1)));
</script>

<span class="field" class:disabled>
  <button type="button" class="ghost" tabindex="-1" aria-label="Step {label} down" {disabled} onclick={(e) => by(-1, e)}><Icon name="minus" size="0.8em" /></button>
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
  <button type="button" class="ghost" tabindex="-1" aria-label="Step {label} up" {disabled} onclick={(e) => by(1, e)}><Icon name="plus" size="0.8em" /></button>
</span>

<style>
  .field {
    display: inline-flex;
    align-items: stretch;
    min-width: 0;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--bg);
    transition: border-color 120ms var(--ease);
  }
  .field:hover:not(.disabled) {
    border-color: var(--soft);
  }
  .field:focus-within {
    border-color: var(--accent);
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
    min-height: calc(var(--ctl) - 2px);
    padding: 0 0.4rem;
    color: var(--faint);
    border-radius: 0;
  }
  button:hover:not(:disabled) {
    color: var(--accent);
  }
  .disabled {
    opacity: 0.5;
  }
</style>
