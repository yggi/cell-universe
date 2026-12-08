<script lang="ts">
  // What a check says, a line to each finding coloured by its verdict (decisions 097, 098 and 101): the setup's checks,
  // a device probed, a soundcheck.
  let { lines }: { lines: readonly { readonly verdict?: string; readonly says: string }[] } = $props();
</script>

<ul class="says">
  {#each lines as l, i (i)}<li class={l.verdict}>{l.says}</li>{/each}
</ul>

<style>
  .says {
    margin: var(--cell-ui-space-2) 0;
    padding-left: 1.2rem;
  }
  .warn,
  .blocked {
    color: var(--warn);
  }
  .look {
    color: var(--look);
  }
  .clear {
    color: var(--ok);
  }
</style>
