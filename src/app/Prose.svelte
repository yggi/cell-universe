<script lang="ts">
  // A page's prose, drawn (decision 041): its markdown read into blocks (markdown.ts) and drawn as the app's own type; a
  // wiki link opens its page when the library has it and says so when it doesn't; nothing is drawn as raw HTML.
  import { blocksOf, type Run } from './markdown';
  import { viewOf } from './route.svelte';
  import { session } from './session.svelte';

  let { text }: { text: string } = $props();
  const blocks = $derived(blocksOf(text));
  const target = (name: string) => session.library?.pages.get(name);
</script>

{#snippet runs(list: readonly Run[])}
  {#each list as r, i (i)}
    {#if r.t === 'text'}{r.v}{:else if r.t === 'code'}<code>{r.v}</code>{:else if r.t === 'strong'}<strong>{@render runs(r.runs)}</strong>{:else if r.t === 'em'}<em>
        {@render runs(r.runs)}
      </em>{:else if r.t === 'wiki'}{@const p = target(r.page)}{#if p}<a class="wiki" href="#/{viewOf(p.kind)}/{p.name}">{r.label}</a>{:else}<span
          class="wiki missing"
          title="No page {r.page} in the library"
        >
          {r.label}
        </span>{/if}{:else if r.t === 'link'}<a href={r.href} target={r.href.startsWith('#') ? undefined : '_blank'} rel="noreferrer">{@render runs(r.runs)}</a>{/if}
  {/each}
{/snippet}

<div class="prose">
  {#each blocks as b, i (i)}
    {#if b.t === 'h'}
      <svelte:element this={`h${Math.min(6, b.level + 2)}`}>{@render runs(b.runs)}</svelte:element>
    {:else if b.t === 'p'}
      <p>{@render runs(b.runs)}</p>
    {:else if b.t === 'list'}
      <svelte:element this={b.ordered ? 'ol' : 'ul'}>
        {#each b.items as item, j (j)}<li>{@render runs(item)}</li>{/each}
      </svelte:element>
    {:else if b.t === 'quote'}
      <blockquote>{@render runs(b.runs)}</blockquote>
    {:else if b.t === 'fence'}
      <figure class="fence">
        {#if b.lang}<figcaption class="label">{b.lang}</figcaption>{/if}
        <pre><code>{b.text}</code></pre>
      </figure>
    {:else}
      <hr />
    {/if}
  {/each}
</div>

<style>
  .prose {
    max-width: 44rem;
    color: var(--soft);
    font-size: var(--fs-m);
    line-height: 1.65;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .prose > :global(*) {
    margin: 0;
  }
  .prose :global(h3),
  .prose :global(h4),
  .prose :global(h5),
  .prose :global(h6) {
    color: var(--text);
    font-size: var(--fs-l);
    font-weight: 650;
    margin-top: 0.5rem;
  }
  .prose :global(h4),
  .prose :global(h5),
  .prose :global(h6) {
    font-size: var(--fs-m);
  }
  strong {
    color: var(--text);
    font-weight: 650;
  }
  code {
    padding: 0.05em 0.35em;
    border-radius: 3px;
    background: var(--raise);
    color: var(--text);
    font-size: 0.86em;
  }
  .wiki {
    color: var(--accent);
    text-decoration: none;
    border-bottom: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
  }
  .wiki:hover {
    border-bottom-color: var(--accent);
  }
  .wiki.missing {
    color: var(--faint);
    border-bottom-style: dashed;
    border-bottom-color: var(--line-strong);
    cursor: help;
  }
  .prose :global(ul),
  .prose :global(ol) {
    padding-left: 1.3rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .prose :global(li::marker) {
    color: var(--faint);
  }
  blockquote {
    border-left: 2px solid var(--accent);
    padding-left: 0.9rem;
    color: var(--soft);
    font-style: italic;
  }
  .fence {
    margin: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    overflow: hidden;
  }
  .fence figcaption {
    padding: 0.45rem 0.75rem 0;
  }
  pre {
    margin: 0;
    padding: 0.6rem 0.75rem 0.7rem;
    overflow-x: auto;
    font-size: var(--fs-s);
    line-height: 1.55;
    color: var(--text);
  }
  pre code {
    padding: 0;
    background: none;
    font-size: inherit;
  }
  hr {
    border: 0;
    border-top: 1px solid var(--line);
    width: 100%;
  }
</style>
