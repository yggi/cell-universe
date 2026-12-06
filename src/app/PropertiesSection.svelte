<script lang="ts">
  // A page's frontmatter in the context (decision 033).
  import type { SubjectOf } from './contrib/types';
  import Properties from './Properties.svelte';

  let { subject }: { subject: SubjectOf<'page'> } = $props();
</script>

<Properties page={subject.page} />
