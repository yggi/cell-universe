<script lang="ts" module>
  export interface SegmentedOption<V> {
    readonly value: V;
    readonly label: string;
    readonly title?: string;
    readonly disabled?: boolean;
  }
</script>

<script lang="ts" generics="V extends string">
  // A choice of a few, side by side as one control (decision 107): List, Tiles or Atlas; Blocks or Text. Each a button
  // pressed or not, the pressed one in the accent, the arrows moving between them; `options` built by the app, so one
  // appears only where it applies.
  let {
    options,
    value = $bindable(),
    label,
    onchange,
    small = false,
  }: {
    options: readonly SegmentedOption<V>[];
    value: V;
    /** What the choice is, for a reader. */
    label: string;
    onchange?: ((v: V) => void) | undefined;
    small?: boolean;
  } = $props();

  let group = $state<HTMLDivElement>();
  const choose = (v: V) => {
    if (v === value) return;
    value = v;
    onchange?.(v);
  };
  function keys(e: KeyboardEvent) {
    const on = options.filter((o) => !o.disabled);
    const at = on.findIndex((o) => o.value === value);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: on.length - 1 }[e.key];
    if (to === undefined || !on.length) return;
    e.preventDefault();
    const next = on[(to + on.length) % on.length]!;
    choose(next.value);
    group?.querySelectorAll<HTMLButtonElement>('button')[options.indexOf(next)]?.focus();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="seg" class:small role="group" aria-label={label} bind:this={group} onkeydown={keys}>
  {#each options as o (o.value)}
    <button type="button" aria-pressed={o.value === value} title={o.title} disabled={o.disabled} onclick={() => choose(o.value)}>{o.label}</button>
  {/each}
</div>

<style>
  .small button {
    min-height: var(--cell-ui-ctl-s);
    padding: 0 0.6rem;
    font-size: 0.8rem;
  }
</style>
