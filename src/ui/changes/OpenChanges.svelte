<script lang="ts">
  // Every page's open changes in one list (decision 201): grouped by page, each ticked or not, the picked kept on their
  // pages or reverted, the rest left open; a page closed listed as it was, to be gone to. Ticks are this list's, not
  // the pages'. Knows no app: groups in, picks out.
  import type { Snippet } from 'svelte';
  import type { ChangesGroup } from './types';

  let {
    groups,
    picked = $bindable(new Set<string>()),
    onkeep,
    onrevert,
    onrestart,
    ongo,
    ways,
    label = 'Open changes',
  }: {
    groups: readonly ChangesGroup[];
    /** The changes ticked, by id. */
    picked?: Set<string>;
    /** Keeps the picked on their pages; absent where `ways` does. */
    onkeep?: ((ids: ReadonlySet<string>) => void) | undefined;
    onrevert: (ids: ReadonlySet<string>) => void;
    /** Plays again what waits for its transport, where something does. */
    onrestart?: (() => void) | undefined;
    /** Goes to a group's page. */
    ongo?: ((key: string) => void) | undefined;
    /** The ways to keep the picked, under the list: all of them, and those their pages can keep. */
    ways?: Snippet<[ReadonlySet<string>, ReadonlySet<string>]> | undefined;
    label?: string;
  } = $props();

  /** A group whose changes can be ticked here: its page open or its changes held, and not one listed alone. */
  const here = (g: ChangesGroup) => (g.open || !!g.held) && !g.listed;
  const all = $derived(groups.filter(here).flatMap((g) => g.changes.map((c) => c.id)));
  const count = $derived(groups.reduce((n, g) => n + g.changes.length, 0));
  const mine = $derived(new Set([...picked].filter((id) => all.includes(id))));
  const keepable = $derived(
    new Set(
      groups
        .filter((g) => here(g) && g.keeps)
        .flatMap((g) => g.changes.map((c) => c.id))
        .filter((id) => mine.has(id)),
    ),
  );
  const waits = $derived(groups.some((g) => here(g) && g.changes.some((c) => c.waits)));
  const tick = (ids: readonly string[], on: boolean) => {
    const next = new Set(picked);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    picked = next;
  };
</script>

<section class="open-changes" aria-label={label}>
  <header>
    <h2>{label}</h2>
    <span class="soft small">{count ? `${count} not kept yet, from ${groups.length} page${groups.length === 1 ? '' : 's'}` : 'Nothing is open: every page is as saved.'}</span>
  </header>
  {#each groups as g (g.key)}
    {@const ids = g.changes.map((c) => c.id)}
    {@const on = ids.filter((id) => mine.has(id)).length}
    <section class="group" aria-label="{g.title}, {g.kind}" data-group={g.key}>
      <h3>
        <input
          type="checkbox"
          aria-label="Every change of {g.title}, {g.kind}"
          disabled={!here(g)}
          checked={here(g) && on === ids.length}
          indeterminate={on > 0 && on < ids.length}
          onchange={(e) => tick(ids, e.currentTarget.checked)}
        />
        <span class="title">{g.title}</span><span class="soft small">{g.kind}</span>
        {#if ongo}<button type="button" class="ghost small go" onclick={() => ongo(g.key)}>{g.open ? 'Go to it' : 'Open it'}</button>{/if}
      </h3>
      {#if g.listed}<p class="soft small note" data-listed>What it holds, edited live: kept or reverted on its page.</p>
      {:else if !g.open && !g.held}<p class="soft small note">Closed: open it to keep or revert these.</p>
      {:else if !g.keeps}<p class="soft small note">Kept only as a page of its own, on its page; reverted here.</p>{/if}
      <ul>
        {#each g.changes as c (c.id)}
          <li class:off={!mine.has(c.id)} data-change={c.id}>
            <input type="checkbox" aria-label={c.label} disabled={!here(g)} checked={mine.has(c.id)} onchange={(e) => tick([c.id], e.currentTarget.checked)} />
            <span class="what">{c.label}</span>
            {#if c.detail}<span class="detail soft">{c.detail}</span>{/if}
            {#if c.waits}<span class="waits">waits for Restart</span>{/if}
          </li>
        {/each}
      </ul>
    </section>
  {/each}
  {#if count}
    <footer>
      <span class="soft small">{mine.size} of {all.length} picked</span>
      <div class="row">
        <button type="button" class="ghost small" onclick={() => tick(all, mine.size < all.length)}>{mine.size < all.length ? 'Pick all' : 'Pick none'}</button>
        <span class="grow"></span>
        {#if waits && onrestart}<button type="button" class="restart" onclick={onrestart}>↻ Restart</button>{/if}
        {#if onkeep}<button type="button" disabled={!keepable.size} onclick={() => onkeep(keepable)}>
            Keep {keepable.size || ''} on {keepable.size === 1 ? 'its page' : 'their pages'}
          </button>{/if}
        <button type="button" class="ghost" disabled={!mine.size} onclick={() => onrevert(mine)}>Revert {mine.size || ''}</button>
      </div>
      {@render ways?.(mine, keepable)}
    </footer>
  {/if}
</section>

<style>
  .open-changes {
    display: grid;
    gap: 0.6rem;
    align-content: start;
  }
  header {
    display: flex;
    gap: 0.6rem;
    align-items: baseline;
    flex-wrap: wrap;
  }
  h2 {
    margin: 0;
    font-size: 1.1em;
  }
  h3 {
    margin: 0;
    font-size: 0.95em;
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  .go {
    margin-left: auto;
  }
  .note {
    margin: 0.1rem 0 0 1.6rem;
  }
  ul {
    list-style: none;
    margin: 0.2rem 0 0;
    padding: 0 0 0 1.6rem;
    display: grid;
    gap: 0.2rem;
  }
  li {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    flex-wrap: wrap;
  }
  li.off {
    opacity: 0.65;
  }
  .what {
    min-width: 10rem;
  }
  .waits,
  .restart {
    color: var(--cell-ui-danger);
  }
  .restart {
    border-color: var(--cell-ui-danger);
  }
  .waits {
    font-size: 0.8em;
  }
  footer {
    display: grid;
    gap: 0.5rem;
    border-top: 1px solid var(--cell-ui-line);
    padding-top: 0.6rem;
  }
  .row {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .grow {
    flex: 1;
  }
  .soft {
    color: var(--cell-ui-soft);
  }
  .small {
    font-size: 0.85em;
  }
</style>
