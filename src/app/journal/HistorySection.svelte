<script lang="ts">
  // The context's History (decisions 174 and 175): on a page, first its story from its own facts (recorded from, chopped
  // with, its recipe's edits, what was made from it), each line its time and its pages linked; then the journal scoped
  // to where the person is: the library's on the home, a page's and its subtree's on a page, a folder's on a folder.
  import { storyOf } from '../../core';
  import type { Subject } from '../contrib/types';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import JournalList from './JournalList.svelte';

  let { subject }: { subject: Subject } = $props();
  const under = $derived(subject.type === 'page' ? subject.page.name : subject.type === 'folder' && subject.folder.path ? subject.folder.path : undefined);
  const story = $derived(subject.type === 'page' ? storyOf(subject.page, session.pages) : []);
  const when = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: 'medium', ...(iso.length > 10 ? { timeStyle: 'short' } : {}) });
  };
</script>

{#snippet line(l: ReturnType<typeof storyOf>[number])}
  <li>
    {#if l.at}<time class="num" datetime={l.at}>{when(l.at)}</time>{/if}
    <span class="says">{l.says}</span>
    {#if l.refs.length}
      <span class="refs">
        {#each l.refs as r (r)}
          {@const p = session.library?.pages.get(r)}
          {#if p}<a href={pageHref(p)}>{p.title}</a>{:else}<span class="soft">{r}</span>{/if}
        {/each}
      </span>
    {/if}
    {#if l.under?.length}<ul>
        {#each l.under as u, i (i)}{@render line(u)}{/each}
      </ul>{/if}
  </li>
{/snippet}

{#if story.length}
  <ol class="story" aria-label="Its story">
    {#each story as l, i (i)}{@render line(l)}{/each}
  </ol>
{/if}
<JournalList {under} limit={under ? 6 : 10} />

<style>
  .story,
  .story ul {
    margin: 0 0 0.6rem;
    padding: 0;
    list-style: none;
    font-size: 0.8rem;
  }
  .story ul {
    flex-basis: 100%;
    margin: 0.15rem 0 0 0.9rem;
  }
  .story li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.1rem 0.5rem;
    padding: 0.15rem 0;
  }
  .story ul li::before {
    content: '·';
    color: var(--soft);
  }
  time {
    flex-basis: 100%;
    font-size: 0.7rem;
    color: var(--soft);
  }
  .refs {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .refs a {
    color: var(--text);
  }
</style>
