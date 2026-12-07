<script lang="ts">
  // A ```journal block (decision 087): what happened last, newest first: each change to the library (decision 062)
  // with its Undo, each page added with its play, in one list by time. `limit 6` in its text, or `limit=6`, keeps
  // so many; all is the system tab's list of changes.
  import { changes, undoChange } from '../changes.svelte';
  import type { FenceProps } from '../contrib/types';
  import PlayButton from '../item/PlayButton.svelte';
  import Icon from '../Icon.svelte';
  import KindTag from '../KindTag.svelte';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { sidebar } from '../sidebar.svelte';
  import type { LibraryPage } from '../../core';

  let { text, args, fill = false }: FenceProps = $props();
  const limit = $derived(Math.max(1, Number(args.limit ?? /limit\s+(\d+)/.exec(text)?.[1]) || 8));
  type Row = { at: number; key: string } & ({ change: (typeof changes.list)[number] } | { page: LibraryPage });
  const rows = $derived.by((): Row[] => {
    const made: Row[] = changes.list.map((c) => ({ at: c.at.getTime(), key: `c${c.id}`, change: c }));
    const added: Row[] = session.pages.flatMap((p) => (p.added && p.kind !== 'device' ? [{ at: Date.parse(p.added), key: `p${p.name}`, page: p }] : []));
    return [...made, ...added].sort((a, b) => b.at - a.at).slice(0, limit);
  });
  const when = (t: number) => {
    const d = new Date(t);
    return Date.now() - t < 86_400_000 ? d.toTimeString().slice(0, 5) : d.toISOString().slice(5, 10);
  };
</script>

<section class="journal" class:fill aria-label="Journal">
  <div class="head">
    <h2 class="label">Journal</h2>
    <button class="ghost all" onclick={() => sidebar.toggle('system')}>All changes</button>
  </div>
  {#if rows.length}
    <ol>
      {#each rows as r (r.key)}
        <li>
          <time class="num">{when(r.at)}</time>
          {#if 'change' in r}
            <span class="mark" class:undone={r.change.undone}><Icon name={r.change.by === 'agent' ? 'sparkle' : 'edit'} size="0.9em" /></span>
            <span class="what" class:undone={r.change.undone}>{r.change.what}</span>
            {#if !r.change.undone}<button class="ghost act" onclick={() => undoChange(r.change.id)}>Undo</button>{/if}
          {:else}
            <KindTag page={r.page} />
            <a class="what" href={pageHref(r.page)}>{r.page.title}</a>
            <PlayButton page={r.page} />
          {/if}
        </li>
      {/each}
    </ol>
  {:else}
    <p class="soft">Nothing yet: what is added and changed is listed here.</p>
  {/if}
</section>

<style>
  .journal {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 0.6rem 0.75rem;
    border: 1px solid var(--line);
    background: var(--panel);
  }
  .fill {
    height: 100%;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 24px;
    margin-bottom: 0.2rem;
  }
  h2 {
    margin: 0;
  }
  .all {
    min-height: 24px;
    padding: 0 0.4rem;
    font-size: 0.72rem;
    color: var(--soft);
  }
  ol {
    flex: 1;
    min-height: 0;
    margin: 0;
    padding: 0;
    overflow: auto;
    list-style: none;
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
  .act {
    min-height: 24px;
    padding: 0 0.45rem;
    font-size: 0.72rem;
  }
  p {
    margin: 0;
    font-size: 0.8rem;
  }
</style>
