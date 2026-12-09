<script lang="ts" module>
  export interface Fact {
    readonly text: string;
    /** Where it leads, where it is a count of a place. */
    readonly href?: string | undefined;
    readonly title?: string | undefined;
  }
</script>

<script lang="ts">
  // A line of facts (cell-universe decisions 130 and 135): a page's at a glance (its kind's values, in figures) or a
  // device's stats under its cards (its last change, its parts counted, each a link), apart by a dot (`dots`) or a gap.
  let { facts, dots = false, num = false }: { facts: readonly Fact[]; dots?: boolean; num?: boolean } = $props();
</script>

<span class="cell-ui-facts" class:dots class:num>
  {#each facts as f, i (i)}
    {#if dots && i}<span class="sep" aria-hidden="true">·</span>{/if}
    {#if f.href}<a href={f.href} title={f.title}>{f.text}</a>{:else}<span title={f.title}>{f.text}</span>{/if}
  {/each}
</span>

<style>
  .cell-ui-facts {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem 1rem;
    min-width: 0;
  }
  .dots {
    gap: 0.3rem;
    flex-wrap: nowrap;
  }
  .num {
    font-family: var(--cell-ui-mono);
    font-variant-numeric: tabular-nums;
  }
  .sep {
    margin: 0 0.2rem;
    color: var(--cell-ui-line-strong);
  }
  a {
    color: inherit;
  }
</style>
