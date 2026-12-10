<script lang="ts">
  // The right pane (decisions 017 and 034): what the providers show for where the person is, a section each, in order.
  // What can be done is in the view's head; how a page belongs with others is at its foot.
  import { sectionsHere } from './contrib';
  import { here } from './here.svelte';

  const list = $derived(sectionsHere(here.subject));
  const title = (t: string | ((s: never) => string)) => (typeof t === 'string' ? t : t(here.subject as never));
  /** A line of text with `code` in backticks. */
  const parts = (line: string) => line.split('`').map((t, i) => ({ t, code: i % 2 === 1 }));
</script>

<aside class="context" aria-label="Context">
  {#each list as s (s.id)}
    <section>
      <h2 class="label">{title(s.title)}</h2>
      {#if s.component}
        {#key here.subject}<s.component subject={here.subject as never} />{/key}
      {/if}
      {#each (typeof s.text === 'function' ? s.text(here.subject as never) : s.text) ?? [] as line, i (i)}
        <p class="soft small">
          {#each parts(line) as p, j (j)}{#if p.code}<code>{p.t}</code>{:else}{p.t}{/if}{/each}
        </p>
      {/each}
    </section>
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
  section {
    padding: 0.9rem 1rem 1rem;
    border-bottom: 1px solid var(--line);
  }
  h2 {
    margin: 0 0 0.7rem;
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
