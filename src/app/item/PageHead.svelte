<script lang="ts">
  // An open page's head: the largest face of a page, after the pill and the card. Its title and the actions for it (the
  // view's one head), its kind and facts in a line (`facts.ts`, so the page says of itself what its pill and its card
  // say), heard from its button, and its tags, each its tag's view: on a phone the context pane is a drawer away.
  import { isSnapshot, type LibraryPage } from '../../core';
  import KindTag from '../KindTag.svelte';
  import { hrefOf } from '../route.svelte';
  import ViewHead from '../ViewHead.svelte';
  import { factsOf } from './facts';
  import PlayButton from './PlayButton.svelte';

  let { page }: { page: LibraryPage } = $props();
  const facts = $derived([...(isSnapshot(page) ? ['snapshot'] : []), ...factsOf(page, 6)]);
</script>

<ViewHead title={page.title} below>
  <span class="line">
    <PlayButton {page} />
    <KindTag {page} />{#each facts as f, i (i)}<span class="sep">·</span><span class="num">{f}</span>{/each}
    {#each page.tags as t, i (i)}<a class="tag" href={hrefOf('tags', t)}>{t}</a>{/each}
  </span>
</ViewHead>

<style>
  .line {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem;
  }
  .sep {
    margin: 0 0.2rem;
    color: var(--line-strong);
  }
  .tag {
    margin-left: 0.3rem;
    font: 0.72rem var(--sans);
    letter-spacing: 0;
    text-transform: none;
    color: var(--soft);
    border: 1px solid var(--line);
    border-radius: 2px;
    padding: 0 0.35rem;
    text-decoration: none;
  }
  .tag:hover {
    color: var(--text);
    border-color: var(--line-strong);
  }
</style>
