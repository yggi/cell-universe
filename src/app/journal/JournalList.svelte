<script lang="ts">
  // The journal's rows (decisions 089 and 174), newest first: a change with its Undo, a page added with its play. All of
  // them, or a page's and its subtree's (`under`); `limit` of them, the rest a tap away.
  import { undoChange } from '../changes.svelte';
  import PlayButton from '../item/PlayButton.svelte';
  import Icon from '../Icon.svelte';
  import KindTag from '../KindTag.svelte';
  import { pageHref } from '../route.svelte';
  import { journalRows, journalWhen } from './journal.svelte';
  import { session } from '../session.svelte';

  let { under, limit = 8, fill = false }: { under?: string | undefined; limit?: number; fill?: boolean } = $props();
  let all = $state(false);
  const rows = $derived(journalRows(under));
  const shown = $derived(all ? rows : rows.slice(0, limit));
</script>

{#if rows.length}
  <ol class="journal-list" class:fill>
    {#each shown as r (r.key)}
      <li>
        <time class="num">{journalWhen(r.at)}</time>
        {#if 'change' in r}
          <span class="mark" class:undone={r.change.undone}><Icon name={r.change.by === 'agent' ? 'sparkle' : 'edit'} size="0.9em" /></span>
          <span class="what" class:undone={r.change.undone}>{r.change.what}</span>
          {#if !r.change.undone}<button class="ghost act" onclick={() => undoChange(r.change.id)}>Undo</button>{/if}
        {:else if 'kept' in r}
          <span class="mark"><Icon name={r.kept.kind === 'moment' ? 'bell' : r.kept.by === 'agent' ? 'sparkle' : 'edit'} size="0.9em" /></span>
          {#if r.kept.subject && session.library?.pages.has(r.kept.subject)}
            <a class="what" href={pageHref(session.library.pages.get(r.kept.subject)!)}>{r.kept.what}</a>
          {:else}<span class="what">{r.kept.what}</span>{/if}
        {:else if 'moment' in r}
          <span class="mark"><Icon name="bell" size="0.9em" /></span>
          {#if r.moment.subject && session.library?.pages.has(r.moment.subject)}
            <a class="what" href={pageHref(session.library.pages.get(r.moment.subject)!)}>{r.moment.says}</a>
          {:else}<span class="what">{r.moment.says}</span>{/if}
        {:else}
          <KindTag page={r.page} />
          <a class="what" href={pageHref(r.page)}>{r.page.title}</a>
          <PlayButton page={r.page} />
        {/if}
      </li>
    {/each}
  </ol>
  {#if rows.length > limit && !all}<button class="ghost more" onclick={() => (all = true)}>All {rows.length}</button>{/if}
{:else}
  <p class="soft none">Nothing yet: what is added and changed {under ? 'here ' : ''}is listed here.</p>
{/if}

<style>
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .fill {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 32px;
    border-bottom: 1px solid var(--line);
    font-size: 0.8rem;
  }
  li:last-child {
    border-bottom: 0;
  }
  time {
    flex: none;
    width: 2.8rem;
    font-size: 0.7rem;
    color: var(--soft);
  }
  .mark {
    display: inline-flex;
    flex: none;
    width: 2.1rem;
    justify-content: center;
    color: var(--soft);
  }
  .what {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--text);
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  a.what:hover {
    text-decoration: underline;
  }
  .undone {
    color: var(--faint);
    text-decoration: line-through;
  }
  .act,
  .more {
    min-height: 24px;
    padding: 0 0.45rem;
    font-size: 0.72rem;
  }
  .none {
    margin: 0;
    font-size: 0.8rem;
  }
</style>
