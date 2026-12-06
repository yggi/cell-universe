<script lang="ts">
  // A page's tags edited where they show (decision 023): the ui layer's editor with the library's tags offered, each
  // chip opening the tag's view, a change written with an Undo (`retag`).
  import TagEditor from '../ui/TagEditor.svelte';
  import { normalTag, tagCounts, type LibraryPage } from '../core';
  import { retag } from './pages.svelte';
  import { hrefOf } from './route.svelte';
  import { session } from './session.svelte';

  let { page }: { page: LibraryPage } = $props();
  const known = $derived(tagCounts(session.library?.pages.values() ?? []));
</script>

<TagEditor
  tags={page.tags}
  {known}
  onchange={(tags) => void retag(page, tags)}
  href={(t) => hrefOf('tags', t)}
  normalize={normalTag}
  disabled={session.busy}
  every={(t) => `Every page tagged ${t}`}
/>
