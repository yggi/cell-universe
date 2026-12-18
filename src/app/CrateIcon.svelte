<script lang="ts">
  // A crate's smart icon (decision 103): its recordings in miniature on the atlas, so where they stand says what it
  // holds before it is opened; a crate of no measured recording draws nothing.
  import type { CratePage, LibraryPage } from '../core';
  import { AtlasMini } from '@yggi/cell-ui/widgets';
  import { pointsOf } from './atlas.svelte';
  import { session } from './session.svelte';

  let { page, size = 18 }: { page: CratePage; size?: number } = $props();
  const points = $derived(pointsOf(page.members.map((m) => session.library?.pages.get(m)).filter((p): p is LibraryPage => p?.kind === 'recording')).points);
</script>

{#if points.length}<AtlasMini {points} {size} />{/if}
