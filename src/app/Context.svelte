<script lang="ts">
  // The right pane (decisions 017 and 034): what the providers show for where the person is, a section each, in order.
  // What can be done is in the view's head; how a page belongs with others is at its foot. Each section folds to its
  // head and a line of what it holds (decision 174), folded or open as the person left it, kept in this browser.
  import { Section } from '@yggi/cell-ui/ui';
  import { sectionsHere } from './contrib';
  import { here } from './here.svelte';
  import { keepJson, keptJson } from './kept';

  const KEY = 'context-folds';
  const list = $derived(sectionsHere(here.subject));
  const title = (t: string | ((s: never) => string)) => (typeof t === 'string' ? t : t(here.subject as never));
  /** A line of text with `code` in backticks. */
  const parts = (line: string) => line.split('`').map((t, i) => ({ t, code: i % 2 === 1 }));
  const kept = keptJson(KEY);
  let folds = $state<Record<string, boolean>>(kept && typeof kept === 'object' ? (kept as Record<string, boolean>) : {});
  const isOpen = (id: string, folded = false) => folds[id] ?? !folded;
  const setOpen = (id: string, open: boolean) => {
    folds = { ...folds, [id]: open };
    keepJson(KEY, folds);
  };
</script>

<aside class="context" aria-label="Context">
  {#each list as s (s.id)}
    <div class="part">
      <Section title={title(s.title)} folds bind:open={() => isOpen(s.id, s.folded), (v) => setOpen(s.id, v)} summary={s.summary?.(here.subject as never)}>
        {#if s.component}
          {#key here.subject}<s.component subject={here.subject as never} />{/key}
        {/if}
        {#each (typeof s.text === 'function' ? s.text(here.subject as never) : s.text) ?? [] as line, i (i)}
          <p class="soft small">
            {#each parts(line) as p, j (j)}{#if p.code}<code>{p.t}</code>{:else}{p.t}{/if}{/each}
          </p>
        {/each}
      </Section>
    </div>
  {:else}
    <p class="soft small empty">Nothing more to say here.</p>
  {/each}
</aside>

<style>
  .context {
    display: flex;
    flex-direction: column;
    min-height: 100%;
  }
  .part {
    padding: 0.6rem 1rem 0.8rem;
    border-bottom: 1px solid var(--line);
  }
  .part :global(.cell-ui-section > .head) {
    margin-bottom: 0.5rem;
  }
  .part :global(.cell-ui-section.shut > .head) {
    margin-bottom: 0;
  }
  p {
    margin: 0 0 0.5rem;
  }
  .small {
    font-size: 0.8rem;
  }
  .empty {
    padding: 1rem;
  }
</style>
