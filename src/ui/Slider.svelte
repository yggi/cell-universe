<script lang="ts">
  // A slider (cell-universe decision 042): the platform's range, its track filled to its value in the accent, so where it stands reads
  // at a glance. Bound, or told of each change.
  import type { HTMLInputAttributes } from 'svelte/elements';

  let {
    value = $bindable(0),
    min = 0,
    max = 1,
    oninput,
    ...rest
  }: { value?: number; min?: number | string; max?: number | string; oninput?: (v: number) => void } & Omit<
    HTMLInputAttributes,
    'value' | 'min' | 'max' | 'oninput' | 'type'
  > = $props();
  const lo = $derived(Number(min));
  const hi = $derived(Number(max));
  const fill = $derived(`${hi > lo ? Math.max(0, Math.min(100, ((Number(value) - lo) / (hi - lo)) * 100)) : 0}%`);
</script>

<input type="range" {min} {max} bind:value style:--fill={fill} oninput={(e) => oninput?.(Number(e.currentTarget.value))} {...rest} />
