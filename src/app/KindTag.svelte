<script lang="ts">
  // A kind's code, coloured by its group: REC, SCO, INS…
  import type { LibraryPage } from '../core';
  import { codeOf, KIND_CODE, KIND_GROUP, type PageKind } from './kinds';

  let { page, kind, big = false }: { page?: LibraryPage; kind?: PageKind; big?: boolean } = $props();
  const k = $derived(page?.kind ?? kind ?? 'prose');
</script>

<span class="tag {KIND_GROUP[k]}" class:big title={k}>{page ? codeOf(page) : KIND_CODE[k]}</span>

<style>
  .tag {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 2.6em;
    height: 1.55em;
    font: 700 0.68rem/1 var(--mono);
    letter-spacing: 0.06em;
    border-radius: 2px;
    border: 1px solid currentColor;
  }
  .big {
    font-size: 0.8rem;
    width: 3em;
    height: 1.8em;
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
