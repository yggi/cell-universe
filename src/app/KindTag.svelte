<script lang="ts">
  // A kind's icon, coloured by its group (#229, in place of its code: REC, SCO, INS…); the code and the kind its name.
  import type { LibraryPage } from '../core';
  import Icon from './Icon.svelte';
  import { codeOf, iconOf, KIND, type PageKind } from './kinds';

  let { page, kind, big = false }: { page?: LibraryPage; kind?: PageKind; big?: boolean } = $props();
  const k = $derived(page?.kind ?? kind ?? 'prose');
  const code = $derived(page ? codeOf(page) : KIND[k].code);
</script>

<span class="tag {KIND[k].group}" class:big title="{k} ({code})" role="img" aria-label={k}><Icon name={page ? iconOf(page) : KIND[k].icon} size={big ? '1.35em' : '1.2em'} /></span>

<style>
  .tag {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 1.55em;
    height: 1.55em;
    font-size: 0.8rem;
  }
  .big {
    font-size: 1rem;
  }
  .static {
    color: var(--k-static);
  }
  .transform {
    color: var(--k-transform);
  }
  .hold {
    color: var(--k-hold);
  }
  .other {
    color: var(--k-other);
  }
</style>
