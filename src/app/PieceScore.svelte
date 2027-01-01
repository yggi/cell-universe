<script lang="ts">
  // A piece of cells' own page performed (#520): its notes as cells writes them from its text, on the stage a score's
  // are on. Read again as its page or a fragment it takes changes; the same bytes, and so the same stage, while its text
  // plays the same.
  import { scorePartsOf, readMidi, type ItemPage } from '../core';
  import { isPiece, pieceOf } from './pieces.svelte';
  import ScoreView from './ScoreView.svelte';
  import { Spinner } from '@yggi/cell-ui/ui';

  let { page }: { page: ItemPage } = $props();

  let made = $state.raw<{ readonly of: string; readonly bytes: Uint8Array } | null>(null);
  let problem = $state('');
  const bytes = $derived(made?.of === page.name ? made.bytes : null);
  const silent = $derived.by(() => {
    const f = bytes && readMidi(bytes);
    return !!f && !('problem' in f) && !scorePartsOf(f).length;
  });
  $effect(() => {
    const p = page;
    // (its page left for one that is none: nothing to read)
    if (!isPiece(p)) return;
    let gone = false;
    void pieceOf(p)
      .then((x) => {
        if (gone) return;
        problem = '';
        if (made?.bytes !== x.bytes || made.of !== p.name) made = { of: p.name, bytes: x.bytes };
      })
      .catch((e: unknown) => {
        if (gone) return;
        made = null;
        problem = e instanceof Error ? e.message : String(e);
      });
    return () => (gone = true);
  });
</script>

{#if problem}
  <p class="warn">It can’t be performed: {problem}</p>
{:else if !bytes}
  <p class="soft"><Spinner label="Reading" /> cells is writing its notes…</p>
{:else if silent}
  <p class="soft">Its text plays no notes a part could perform.</p>
{:else}
  {#key page.name}<ScoreView {bytes} title={page.title} {page} />{/key}
{/if}

<style>
  .soft {
    color: var(--soft);
    margin: 0;
  }
  .warn {
    color: var(--warn);
    margin: 0;
  }
</style>
