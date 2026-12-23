<script lang="ts">
  // A sequence at a glance, on its processor's card: its notes by how high they are, as long and as bright as they are
  // struck, hollow where chance may drop one, and the step heard now. Nothing is set on it: its face is where that is.
  import { CEIL, FLOOR, type Step } from '../../core/perform/steps';

  let { steps, at }: { steps: readonly Step[]; at?: number | undefined } = $props();
  const HIGH = 30;
  const y = (n: number) => (1 - (Math.max(FLOOR, Math.min(CEIL, n)) - FLOOR) / (CEIL - FLOOR)) * (HIGH - 4);
</script>

<svg viewBox="0 0 {steps.length * 10} {HIGH}" preserveAspectRatio="none" role="img" aria-label="{steps.length} steps, {steps.filter((s) => s.notes.length).length} played">
  {#if at !== undefined}<rect class="now" x={at * 10} y="0" width="10" height={HIGH} />{/if}
  {#each steps as s, i (i)}
    {#if i % 4 === 0}<rect class="beat" x={i * 10} y="0" width="0.6" height={HIGH} />{/if}
    {#each s.notes as n (n)}<rect
        class="note"
        x={i * 10 + 1}
        y={y(n)}
        width={Math.max(2, Math.min(steps.length - i, s.gate) * 10 - 1)}
        height="4"
        opacity={(0.4 + 0.6 * s.velocity) * (s.chance > 0 ? 0.5 : 1)}
      />{/each}
  {/each}
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: 30px;
  }
  .note {
    fill: var(--c, var(--accent));
  }
  .beat {
    fill: var(--line-strong);
  }
  .now {
    fill: color-mix(in srgb, var(--look) 30%, transparent);
  }
</style>
