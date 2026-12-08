<script lang="ts">
  // A ```query block (decision 035), drawn as a fence like any other (decision 089): its pages as a table, its query
  // changed in the app on a page of the person's; `view=atlas` draws its recordings on an atlas (decision 101).
  import type { FenceProps } from '../contrib/types';
  import { changeQuery } from '../pages.svelte';
  import QueryBlock from '../QueryBlock.svelte';

  let { text, args, k, page, mine = false }: FenceProps = $props();
</script>

<QueryBlock {text} lens={args.view === 'atlas' ? 'atlas' : 'table'} onchange={mine && page ? () => changeQuery(page, k, text) : undefined} />
