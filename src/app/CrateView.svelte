<script lang="ts">
  // A crate's members (decision 026): in its order, as a list or as tiles, narrowed to one kind; dragged into a new
  // order or moved with Alt and the arrows; put in order once by title, kind, length or when added; pages added from a
  // picker or dropped from the tree; some ticked and taken out, or put in a bundle or another crate.
  import { isItem, KEPT_ORDERS, orderOf, ORDERS, type CratePage, type LibraryPage, type Order } from '../core';
  import { sourceOf } from '../web/renditions';
  import { play } from './audio';
  import { dialogs } from './dialogs.svelte';
  import { KIND_ORDER, KIND_PLURAL, lengthOf, seconds } from './kinds';
  import KindTag from './KindTag.svelte';
  import { addToCrate, askBundle, askCrate, crateable, setMembers, sortCrate } from './organize.svelte';
  import { viewOf } from './route.svelte';
  import { session } from './session.svelte';
  import Waveicon from './Waveicon.svelte';
  import { carries, carry, taken } from './dnd';

  let { page }: { page: CratePage } = $props();

  const VIEW_KEY = 'cell-universe.crate-view';

  const get = (name: string) => session.library?.pages.get(name);
  const members = $derived(page.members);
  const present = $derived(KIND_ORDER.filter((k) => members.some((m) => get(m)?.kind === k)));
  let only = $state<string | null>(null);
  const rows = $derived(members.map((name, i) => ({ name, i, p: get(name) })).filter((r) => !only || r.p?.kind === only));
  const total = $derived(members.reduce((s, m) => s + ((get(m) && lengthOf(get(m)!)) || 0), 0));
  let mode = $state<'list' | 'tiles'>(readMode());
  let ticked = $state<string[]>([]);
  let over = $state<number | null>(null);

  function readMode(): 'list' | 'tiles' {
    try {
      return localStorage.getItem(VIEW_KEY) === 'tiles' ? 'tiles' : 'list';
    } catch {
      return 'list';
    }
  }
  function setMode(m: 'list' | 'tiles'): void {
    mode = m;
    try {
      localStorage.setItem(VIEW_KEY, m);
    } catch {
      // kept for this visit
    }
  }

  const moved = (from: number, to: number) => {
    const out = [...members];
    const [m] = out.splice(from, 1);
    out.splice(to > from ? to - 1 : to, 0, m!);
    return out;
  };
  const moveBy = (i: number, by: number) => {
    const to = Math.max(0, Math.min(members.length - 1, i + by));
    if (to !== i) void setMembers(page, moved(i, by > 0 ? to + 1 : to), `${get(members[i]!)?.title ?? members[i]} moved to ${to + 1}.`);
  };

  function drop(e: DragEvent, at: number): void {
    e.preventDefault();
    over = null;
    const from = taken(e, 'member');
    const name = taken(e, 'page');
    if (from) {
      const i = Number(from);
      if (i !== at && i + 1 !== at) void setMembers(page, moved(i, at), `${get(members[i]!)?.title ?? members[i]} moved.`);
    } else if (name && name !== page.name && get(name) && crateable(get(name)!)) {
      const rest = members.filter((m) => m !== name);
      const before = members.slice(0, at).filter((m) => m !== name).length;
      void setMembers(page, [...rest.slice(0, before), name, ...rest.slice(before)], `${get(name)!.title} put in ${page.title}.`);
    }
  }
  const allow = (e: DragEvent, at: number) => {
    if (!carries(e, 'member', 'page')) return;
    e.preventDefault();
    over = at;
  };

  async function add(): Promise<void> {
    const names = await dialogs.pick({
      title: `Add to ${page.title}`,
      body: 'Ticked pages go at its end, in the order ticked. Shift ticks a range.',
      fits: (p) => crateable(p) && p.name !== page.name,
      multiple: true,
      already: members,
      confirm: 'Add',
    });
    if (names) await addToCrate(page, names);
  }
  const kept = $derived(orderOf(page));
  async function sort(how: string): Promise<void> {
    const [mode, by] = how.split(':') as ['once' | 'keep' | 'hand', Order];
    if (mode === 'hand') await setMembers(page, members, `${page.title} is ordered by hand.`);
    else await sortCrate(page, by, mode === 'keep');
  }
  const takeOut = (names: readonly string[]) =>
    setMembers(
      page,
      members.filter((m) => !names.includes(m)),
      `${names.length === 1 ? (get(names[0]!)?.title ?? names[0]) : `${names.length} pages`} taken out of ${page.title}.`,
    ).then(() => (ticked = ticked.filter((t) => !names.includes(t))));
  const tick = (name: string) => (ticked = ticked.includes(name) ? ticked.filter((t) => t !== name) : [...ticked, name]);
  const audible = (p: LibraryPage | undefined) => !!p && p.kind === 'recording' && 'attachment' in p && !!p.attachment;
  const hear = async (p: LibraryPage) => {
    if (session.store && isItem(p)) play(await sourceOf(session.store, p));
  };
  const LABEL: Record<Order, string> = { title: 'By title', kind: 'By kind', length: 'By length', added: 'Newest first', reverse: 'Turned round' };
</script>

<div class="head">
  <p class="soft">
    <span class="num">{members.length}</span> page{members.length === 1 ? '' : 's'}{#if total}<span class="sep">·</span><span class="num">{seconds(total)}</span>{/if}
  </p>
  <div class="tools">
    <button class="primary" onclick={add} disabled={session.busy}>+ Add pages…</button>
    <select
      aria-label="Put in order"
      disabled={session.busy}
      onchange={(e) => {
        const v = e.currentTarget.value;
        e.currentTarget.value = '';
        if (v) sort(v);
      }}
    >
      <option value="">{kept ? `Kept: ${LABEL[kept].toLowerCase()}` : 'Order…'}</option>
      <optgroup label="Once">
        {#each ORDERS as o (o)}<option value="once:{o}">{LABEL[o]}</option>{/each}
      </optgroup>
      <optgroup label="Keep, as pages join">
        {#each KEPT_ORDERS as o (o)}<option value="keep:{o}">{LABEL[o]}</option>{/each}
      </optgroup>
      {#if kept}<option value="hand:">By hand</option>{/if}
    </select>
    <div class="seg" role="group" aria-label="Shown as">
      <button aria-pressed={mode === 'list'} onclick={() => setMode('list')}>List</button>
      <button aria-pressed={mode === 'tiles'} onclick={() => setMode('tiles')}>Tiles</button>
    </div>
  </div>
</div>

{#if present.length > 1}
  <div class="tabs" role="tablist" aria-label="Kinds">
    <button role="tab" aria-selected={!only} onclick={() => (only = null)}>All <span class="num">{members.length}</span></button>
    {#each present as k (k)}
      <button role="tab" aria-selected={only === k} onclick={() => (only = k)}>
        <KindTag kind={k} />
        {KIND_PLURAL[k]} <span class="num">{members.filter((m) => get(m)?.kind === k).length}</span>
      </button>
    {/each}
  </div>
{/if}

{#if ticked.length}
  <div class="bulk" role="toolbar" aria-label="Ticked">
    <span><span class="num">{ticked.length}</span> ticked</span>
    <button onclick={() => takeOut(ticked)} disabled={session.busy}>Take out</button>
    <button onclick={() => askBundle(ticked)} disabled={session.busy}>Put in a bundle…</button>
    <button onclick={() => askCrate(ticked)} disabled={session.busy}>Put in another crate…</button>
    <button class="ghost" onclick={() => (ticked = [])}>Clear</button>
  </div>
{/if}

{#if !members.length}
  <div
    class="empty"
    class:over={over === 0}
    role="region"
    aria-label="Drop pages here"
    ondragover={(e) => allow(e, 0)}
    ondragleave={() => (over = null)}
    ondrop={(e) => drop(e, 0)}
  >
    <p>Empty. Drag pages here from the tree, or add them from the library.</p>
    <button onclick={add}>+ Add pages…</button>
  </div>
{:else}
  <ol class={mode} aria-label="Members">
    {#each rows as r (r.name + r.i)}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <li
        class:over={over === r.i}
        class:ticked={ticked.includes(r.name)}
        draggable={!only ? 'true' : undefined}
        tabindex="0"
        ondragstart={(e) => {
          carry(e, { member: String(r.i), page: r.name });
        }}
        ondragover={(e) => allow(e, r.i)}
        ondragleave={() => (over = null)}
        ondrop={(e) => drop(e, r.i)}
        onkeydown={(e) => {
          if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && !only) {
            e.preventDefault();
            moveBy(r.i, e.key === 'ArrowUp' ? -1 : 1);
          } else if (e.key === 'Delete') takeOut([r.name]);
          else if (e.key === ' ') {
            e.preventDefault();
            tick(r.name);
          }
        }}
      >
        <input type="checkbox" checked={ticked.includes(r.name)} onchange={() => tick(r.name)} aria-label="Tick {r.p?.title ?? r.name}" />
        {#if mode === 'list'}<span class="grip" aria-hidden="true">⠿</span><span class="i num">{String(r.i + 1).padStart(2, '0')}</span>{/if}
        {#if r.p}<KindTag page={r.p} />{/if}
        {#if r.p}<Waveicon page={r.p} width={mode === 'tiles' ? 96 : 28} height={mode === 'tiles' ? 28 : 14} />{/if}
        <a class="t" href="#/{viewOf(r.p?.kind ?? '')}/{r.name}" class:gone={!r.p}>{r.p?.title ?? `${r.name} (gone)`}</a>
        {#if r.p && lengthOf(r.p) !== undefined}<span class="num soft len">{seconds(lengthOf(r.p))}</span>{/if}
        <span class="row-tools">
          {#if audible(r.p)}<button class="ghost" aria-label="Play {r.p!.title}" onclick={() => hear(r.p!)}>▶</button>{/if}
          {#if mode === 'list' && !only}
            <button class="ghost" aria-label="Up" disabled={session.busy || r.i === 0} onclick={() => moveBy(r.i, -1)}>↑</button>
            <button class="ghost" aria-label="Down" disabled={session.busy || r.i === members.length - 1} onclick={() => moveBy(r.i, 1)}>↓</button>
          {/if}
          <button class="ghost" aria-label="Take out {r.p?.title ?? r.name}" disabled={session.busy} onclick={() => takeOut([r.name])}>✕</button>
        </span>
      </li>
    {/each}
    {#if !only}
      <li class="end" class:over={over === members.length} ondragover={(e) => allow(e, members.length)} ondragleave={() => (over = null)} ondrop={(e) => drop(e, members.length)}>
        Drop here to put at the end
      </li>
    {/if}
  </ol>
  <p class="hint soft">Drag a row, or Alt ↑ ↓, to move it; Space ticks; Delete takes it out. Pages dragged from the tree go where they are dropped.</p>
{/if}

<style>
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }
  .head p {
    margin: 0;
  }
  .sep {
    margin: 0 0.5rem;
    color: var(--line-strong);
  }
  .tools {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    align-items: center;
  }
  .tools select {
    min-height: 34px;
  }
  .seg {
    display: flex;
  }
  .seg button[aria-pressed='true'],
  .tabs button[aria-selected='true'] {
    border-color: var(--accent);
    color: var(--accent);
  }
  .tabs {
    display: flex;
    gap: 0.3rem;
    flex-wrap: wrap;
  }
  .tabs button {
    min-height: 30px;
    font-size: 0.8rem;
    gap: 0.4rem;
  }
  .tabs .num {
    color: var(--faint);
  }
  .bulk {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    flex-wrap: wrap;
    padding: 0.4rem 0.6rem;
    background: var(--accent-soft);
    border: 1px solid var(--accent);
    font-size: 0.85rem;
  }
  .bulk > span {
    margin-right: 0.5rem;
  }
  .empty {
    border: 1px dashed var(--line-strong);
    padding: 2rem;
    text-align: center;
    color: var(--soft);
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    align-items: center;
  }
  .empty.over,
  li.over {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  ol.list {
    border-top: 1px solid var(--line);
  }
  ol.list li {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    min-height: 40px;
    border-bottom: 1px solid var(--line);
    padding: 0 0.4rem;
  }
  ol.list li.over {
    box-shadow: inset 0 2px 0 var(--accent);
  }
  ol.tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(10.5rem, 1fr));
    gap: 6px;
  }
  ol.tiles li {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.4rem;
    padding: 0.6rem 0.65rem;
    background: var(--panel);
    border: 1px solid var(--line-strong);
    min-width: 0;
  }
  ol.tiles li input {
    position: absolute;
    right: 0.5rem;
    top: 0.5rem;
  }
  ol.tiles .row-tools {
    margin-left: 0;
  }
  ol.tiles li.end {
    justify-content: center;
    align-items: center;
    border-style: dashed;
  }
  li:hover {
    background: var(--hover);
  }
  li:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  li.ticked {
    background: var(--accent-soft);
  }
  li.end {
    color: var(--faint);
    font-size: 0.78rem;
    justify-content: center;
    border-bottom: 0;
  }
  .grip {
    color: var(--faint);
    cursor: grab;
  }
  .i {
    color: var(--faint);
    font-size: 0.8rem;
    min-width: 1.6rem;
  }
  .t {
    flex: 1;
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text);
    text-decoration: none;
    font-weight: 500;
  }
  .t:hover {
    color: var(--accent);
  }
  .t.gone {
    color: var(--warn);
  }
  .len {
    font-size: 0.8rem;
  }
  .row-tools {
    display: flex;
    gap: 2px;
    margin-left: auto;
  }
  .row-tools button {
    min-height: 30px;
    padding: 0 0.55rem;
    color: var(--soft);
  }
  .hint {
    font-size: 0.78rem;
    margin: 0;
  }
  @media (pointer: coarse) {
    .row-tools button {
      min-height: 44px;
      min-width: 44px;
    }
  }
</style>
