<script lang="ts">
  // A recording's suggested tags as a section of the context (decisions 033 and 034).
  import type { SubjectOf } from './contrib/types';
  import { measurable } from './suggest.svelte';
  import TagSuggest from './TagSuggest.svelte';

  let { subject }: { subject: SubjectOf<'page'> } = $props();
</script>

{#if measurable(subject.page)}<TagSuggest page={subject.page} />{/if}
