<script lang="ts">
  // Something under way (cell-universe decision 042): a ring turning, and what it is in words for a screen reader.
  let { label = 'Working' }: { label?: string } = $props();
</script>

<span class="spinner" role="status" aria-label={label}></span>
