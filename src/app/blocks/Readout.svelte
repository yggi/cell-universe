<script lang="ts">
  // Facts in cells, label above value: a recording's rate and depth, a patch's category, what a device said of itself.
  let { facts, small = false }: { facts: readonly (readonly [string, string])[]; small?: boolean } = $props();
</script>

{#if facts.length}
  <dl class="readout ruled" class:small>
    {#each facts as [k, v] (k)}<div>
        <dt class="label">{k}</dt>
        <dd class="num">{v}</dd>
      </div>{/each}
  </dl>
{/if}

<style>
  .readout div {
    padding: 0.6rem 0.8rem;
  }
  dd {
    margin: 0.35rem 0 0;
    font-size: 1.1rem;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .small div {
    padding: 0.5rem 0.7rem;
  }
  .small dd {
    margin-top: 0.3rem;
    font-size: 0.95rem;
    font-weight: 400;
  }
</style>
