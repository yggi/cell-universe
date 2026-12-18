<script lang="ts">
  // The context's History (decision 174): the journal scoped to where the person is, the library's on the home, a
  // page's and its subtree's on a page, a folder's on a folder.
  import type { Subject } from '../contrib/types';
  import JournalList from './JournalList.svelte';

  let { subject }: { subject: Subject } = $props();
  const under = $derived(subject.type === 'page' ? subject.page.name : subject.type === 'folder' && subject.folder.path ? subject.folder.path : undefined);
</script>

<JournalList {under} limit={under ? 6 : 10} />
