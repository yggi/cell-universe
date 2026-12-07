<script lang="ts">
  // A ```query block (decision 035), drawn as a fence like any other (decision 087): its pages as a table, its query
  // changed in the app on a page of the person's.
  import type { FenceProps } from '../contrib/types';
  import { changeQuery } from '../pages.svelte';
  import QueryBlock from '../QueryBlock.svelte';

  let { text, k, page, mine = false }: FenceProps = $props();
</script>

<QueryBlock {text} onchange={mine && page ? () => changeQuery(page, k, text) : undefined} />
