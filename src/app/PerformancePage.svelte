<script lang="ts">
  // A kept performance's page (decision 069): the score it performs, drawn and performed as kept; changed here, kept
  // back into the page with an Undo. Its score's own page performs it too, recalled from its list.
  import { untrack } from 'svelte';
  import { isItem, type ItemPage } from '../core';
  import { scoreBytes } from './auditions.svelte';
  import { isPiece } from './pieces.svelte';
  import { pageNamed } from './remotes.svelte';
  import { pageHref } from './route.svelte';
  import ScoreView from './ScoreView.svelte';

  let { page }: { page: ItemPage } = $props();

  const scoreName = $derived(page.source && 'page' in page.source ? page.source.page : undefined);
  const score = $derived(scoreName ? pageNamed(scoreName) : undefined);
  // read again only when the score itself changes, not as the library around it does: a page written while it plays
  // (a control bound onto a setup) leaves it playing
  const scoreFile = $derived(score && isItem(score) && score.kind === 'score' ? `${score.name} ${score.hash ?? ''}` : '');
  // (a piece of cells' notes are its text's: read again with its page, the same bytes where its text is as it was)
  const piece = $derived(score && isPiece(score) ? score : undefined);
  let of = '';
  let bytes = $state.raw<Uint8Array | null>(null);
  let problem = $state('');
  $effect(() => {
    void scoreFile;
    void piece;
    const s = untrack(() => score);
    if (!piece || of !== s?.name) bytes = null;
    of = s?.name ?? '';
    problem = '';
    if (!s || !isItem(s) || s.kind !== 'score') return;
    let gone = false;
    void scoreBytes(s)
      .then((b) => !gone && (bytes = b))
      .catch((e: unknown) => !gone && (problem = e instanceof Error ? e.message : String(e)));
    return () => (gone = true);
  });
</script>

<section class="performance">
  {#if !scoreName}
    <p class="warn">This performance names no score: its <code>source</code> is the score's page.</p>
  {:else if !score}
    <p class="warn">Its score, {scoreName}, is not in the library.</p>
  {:else}
    <p class="soft">Performs <a href={pageHref(score)}>{score.title}</a>.</p>
    {#if bytes}{#key page.name}<ScoreView {bytes} title={page.title} preset={page} key={`performance:${page.name}`} />{/key}{/if}
  {/if}
  {#if problem}<p class="warn">{problem}</p>{/if}
</section>

<style>
  .performance {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .soft {
    color: var(--soft);
    margin: 0;
  }
  .warn {
    color: var(--warn);
    margin: 0;
  }
</style>
