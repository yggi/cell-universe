<script lang="ts">
  // A bundle's slots by its layout (decision 024): a list of slots at a time, as tiles or as rows; an empty slot filled
  // from a picker of what it takes, or by a page dropped from the tree; a slot dragged onto another to move or swap; a
  // plain bundle's lists named, added, emptied of gaps and taken away. A pack opens in the composer to be built.
  import { compositionOf, layoutOf, PACK_LAYOUT, putIn, slotsOf, swapSlots, type BundlePage, type LibraryPage, type SlotMap } from '../core';
  import { composer } from './composer.svelte';
  import { dialogs } from './dialogs.svelte';
  import KindTag from './KindTag.svelte';
  import { lengthOf, seconds } from './kinds';
  import { notify } from './notify.svelte';
  import { askCrate, setSlots } from './organize.svelte';
  import { route, viewOf } from './route.svelte';
  import { session } from './session.svelte';
  import Waveicon from './Waveicon.svelte';
  import { carries, carry, taken } from './dnd';

  let { page }: { page: BundlePage } = $props();

  const get = (name: string) => session.library?.pages.get(name);

  const layout = $derived(layoutOf(page));
  const slots = $derived(slotsOf(page));
  const plain = $derived(layout.lists.every((l) => l.count === undefined));
  let tab = $state<string | null>(null);
  const list = $derived(layout.lists.find((l) => l.key === tab) ?? layout.lists[0]!);
  const shown = $derived(slots[list.key] ?? []);
  let mode = $state<'tiles' | 'rows'>('tiles');
  let filledOnly = $state(false);
  let over = $state<number | null>(null);

  const save = (next: SlotMap, say?: string) => setSlots(page, next, say);

  async function fill(at: number): Promise<void> {
    const names = await dialogs.pick({
      title: `${list.key} slot ${at + 1}`,
      body: `It takes ${list.holds}.`,
      fits: (p) => list.fits(p) && p.name !== page.name,
      confirm: 'Put in',
    });
    if (names?.[0]) await save(putIn(slots, list.key, at, names[0]), `${get(names[0])?.title} is in ${list.key} slot ${at + 1}.`);
  }
  async function fillMany(): Promise<void> {
    const names = await dialogs.pick({
      title: `Add to ${page.title}`,
      body: `Ticked pages fill ${list.key}' empty slots in order${list.count === undefined ? ', at its end' : ''}. It takes ${list.holds}.`,
      fits: (p) => list.fits(p) && p.name !== page.name,
      multiple: true,
      already: shown.filter((n): n is string => !!n),
      confirm: 'Add',
    });
    if (!names?.length) return;
    let next = slots;
    let left = 0;
    for (const n of names) {
      const at = list.count === undefined ? next[list.key]!.length : next[list.key]!.indexOf(null);
      if (at < 0) {
        left++;
        continue;
      }
      next = putIn(next, list.key, at, n);
    }
    await save(next, `${names.length - left} put in ${list.key}${left ? `; ${left} found no empty slot` : ''}.`);
  }

  function drop(e: DragEvent, at: number): void {
    e.preventDefault();
    over = null;
    const from = taken(e, 'slot');
    const name = taken(e, 'page');
    if (from) {
      const [key, i] = JSON.parse(from) as [string, number];
      if (key === list.key && i === at) return;
      const moving = slots[key]?.[i];
      const there = shown[at];
      const target = layout.lists.find((l) => l.key === key)!;
      if ((moving && !list.fits(get(moving))) || (there && !target.fits(get(there)))) {
        notify(`That slot doesn't take ${get(moving ?? there ?? '')?.title ?? 'it'}.`, 'warn');
        return;
      }
      void save(swapSlots(slots, { key, at: i }, { key: list.key, at }), `${key} ${i + 1} and ${list.key} ${at + 1} swapped.`);
    } else if (name) {
      const p = get(name);
      if (!p || !list.fits(p) || p.name === page.name) {
        notify(`${p?.title ?? name} doesn't go in ${list.key}: it takes ${list.holds}.`, 'warn');
        return;
      }
      void save(putIn(slots, list.key, at, name), `${p.title} is in ${list.key} slot ${at + 1}.`);
    }
  }
  const allow = (e: DragEvent, at: number) => {
    if (!carries(e, 'slot', 'page')) return;
    e.preventDefault();
    over = at;
  };

  const clear = (at: number) => save(putIn(slots, list.key, at, null), `${list.key} slot ${at + 1} emptied.`);
  const compact = () => save({ ...slots, [list.key]: shown.filter(Boolean) }, `${list.key} has no gaps.`);

  async function addList(): Promise<void> {
    const key = await dialogs.text({
      title: 'A new list of slots',
      body: 'A plain bundle’s lists are yours to name: parts, songs, scenes.',
      label: 'Name',
      check: (t) => (!/^[a-z][a-z0-9-]*$/.test(t.trim()) ? 'Lower case letters, digits and -, a letter first.' : slots[t.trim()] ? `${t.trim()} is there already.` : null),
      confirm: 'Add',
    });
    if (!key) return;
    await save({ ...slots, [key]: [] }, `${page.title} has a list ${key}.`);
    tab = key;
  }
  async function renameList(): Promise<void> {
    const from = list.key;
    const key = await dialogs.text({
      title: `Rename ${from}`,
      label: 'Name',
      value: from,
      check: (t) =>
        !/^[a-z][a-z0-9-]*$/.test(t.trim()) ? 'Lower case letters, digits and -, a letter first.' : t.trim() !== from && slots[t.trim()] ? `${t.trim()} is there already.` : null,
      confirm: 'Rename',
    });
    if (!key || key === from) return;
    await save(Object.fromEntries(Object.entries(slots).map(([k, v]) => [k === from ? key : k, v])), `${from} is now ${key}.`);
    tab = key;
  }
  async function dropList(): Promise<void> {
    const n = shown.filter(Boolean).length;
    if (
      n &&
      !(await dialogs.ask({
        title: `Take away ${list.key}?`,
        body: `It holds ${n} page${n === 1 ? '' : 's'}; they stay in the library, out of this bundle.`,
        confirm: 'Take away',
        danger: true,
      }))
    )
      return;
    const rest = Object.fromEntries(Object.entries(slots).filter(([k]) => k !== list.key));
    await save(Object.keys(rest).length ? rest : { items: [] }, `${list.key} taken away.`);
    tab = null;
  }
  const label = (p: LibraryPage | undefined) => (p && lengthOf(p) !== undefined ? seconds(lengthOf(p)) : '');
</script>

<div class="head">
  <p class="soft">
    {layout.title}{#each layout.lists as l (l.key)}<span class="sep">·</span><span class="num">{(slots[l.key] ?? []).filter(Boolean).length}{l.count ? `/${l.count}` : ''}</span>
      {l.key}{/each}
  </p>
  <div class="tools">
    <button class="primary" onclick={fillMany} disabled={session.busy}>+ Add pages…</button>
    {#if page.layout === PACK_LAYOUT}
      <button
        onclick={() => {
          composer.set(compositionOf(page), false);
          route.go('compose');
        }}
      >
        Open in the composer
      </button>
    {/if}
    <button
      onclick={() =>
        askCrate(
          Object.values(slots)
            .flat()
            .filter((n): n is string => !!n),
        )}
      disabled={session.busy || !Object.values(slots).flat().some(Boolean)}
    >
      Put all in a crate…
    </button>
    <div class="seg" role="group" aria-label="Shown as">
      <button aria-pressed={mode === 'tiles'} onclick={() => (mode = 'tiles')}>Tiles</button>
      <button aria-pressed={mode === 'rows'} onclick={() => (mode = 'rows')}>Rows</button>
    </div>
  </div>
</div>

<div class="tabs" role="tablist" aria-label="Lists">
  {#each layout.lists as l (l.key)}
    <button role="tab" aria-selected={list.key === l.key} onclick={() => (tab = l.key)}>
      {l.key} <span class="num">{(slots[l.key] ?? []).filter(Boolean).length}{l.count ? `/${l.count}` : ''}</span>
    </button>
  {/each}
  {#if plain}<button class="ghost" onclick={addList} disabled={session.busy}>+ List</button>{/if}
  <span class="spacer"></span>
  {#if list.count !== undefined}<label class="only"><input type="checkbox" bind:checked={filledOnly} /> Filled only</label>{/if}
  {#if plain}
    <button class="ghost" onclick={renameList} disabled={session.busy}>Rename list…</button>
    <button class="ghost" onclick={compact} disabled={session.busy || !shown.includes(null)}>Close gaps</button>
    <button class="ghost" onclick={dropList} disabled={session.busy}>Take away list…</button>
  {/if}
</div>
<p class="takes soft">{list.key} takes {list.holds}{list.count ? `, ${list.count} slots, numbered as the device numbers them` : ', and grows as it fills'}.</p>

<ol class={mode} aria-label="{list.key} slots">
  {#each shown as name, i (i)}
    {#if !filledOnly || name}
      {@const p = name ? get(name) : undefined}
      <li
        class:empty={!name}
        class:over={over === i}
        draggable={name ? 'true' : undefined}
        ondragstart={(e) => {
          carry(e, { slot: JSON.stringify([list.key, i]), ...(name ? { page: name } : {}) });
        }}
        ondragover={(e) => allow(e, i)}
        ondragleave={() => (over = null)}
        ondrop={(e) => drop(e, i)}
      >
        <span class="i num">{i + 1}</span>
        {#if name}
          {#if p}<KindTag page={p} /><Waveicon page={p} width={mode === 'tiles' ? 64 : 28} height={mode === 'tiles' ? 18 : 14} />{/if}
          <a class="t" class:gone={!p} href="#/{viewOf(p?.kind ?? '')}/{name}">{p?.title ?? `${name} (gone)`}</a>
          {#if mode === 'rows'}<span class="num soft len">{label(p)}</span>{/if}
          <button class="ghost x" aria-label="Empty slot {i + 1}" disabled={session.busy} onclick={() => clear(i)}>✕</button>
        {:else}
          <button class="ghost fill" onclick={() => fill(i)} disabled={session.busy} aria-label="Fill {list.key} slot {i + 1}">+</button>
        {/if}
      </li>
    {/if}
  {/each}
  {#if list.count === undefined}
    <li class="empty" class:over={over === shown.length} ondragover={(e) => allow(e, shown.length)} ondragleave={() => (over = null)} ondrop={(e) => drop(e, shown.length)}>
      <span class="i num">{shown.length + 1}</span>
      <button class="ghost fill" onclick={() => fill(shown.length)} disabled={session.busy} aria-label="Fill a new slot">+</button>
    </li>
  {/if}
</ol>
<p class="hint soft">Drag a page from the tree onto a slot; drag a slot onto another to move or swap them.</p>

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
  .tools,
  .tabs {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    align-items: center;
  }
  .seg {
    display: flex;
  }
  .seg button[aria-pressed='true'],
  .tabs button[aria-selected='true'] {
    border-color: var(--accent);
    color: var(--accent);
  }
  .tabs button {
    min-height: 30px;
    font-size: 0.8rem;
  }
  .tabs .num {
    color: var(--faint);
  }
  .spacer {
    flex: 1;
  }
  .only {
    display: flex;
    gap: 0.35rem;
    align-items: center;
    font-size: 0.8rem;
    color: var(--soft);
  }
  .takes {
    margin: -0.4rem 0 0;
    font-size: 0.8rem;
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  ol.tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    gap: 4px;
  }
  ol.rows {
    border-top: 1px solid var(--line);
  }
  li {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    min-height: 40px;
    padding: 0 0.3rem 0 0.6rem;
    min-width: 0;
    font-size: 0.875rem;
  }
  ol.tiles li {
    background: var(--panel);
    border: 1px solid var(--line-strong);
    flex-wrap: wrap;
    align-content: center;
    padding: 0.4rem 0.3rem 0.4rem 0.6rem;
    min-height: 64px;
  }
  ol.tiles li:not(.empty) .t {
    order: 9;
    flex: 1 1 100%;
  }
  ol.tiles li:not(.empty) .x {
    margin-left: auto;
  }
  ol.rows li {
    border-bottom: 1px solid var(--line);
  }
  ol.tiles li.empty {
    background: transparent;
    border: 1px dashed var(--line);
  }
  li.over {
    border-color: var(--accent) !important;
    background: var(--accent-soft) !important;
  }
  li[draggable='true'] {
    cursor: grab;
  }
  .i {
    color: var(--faint);
    font-size: 0.75rem;
    min-width: 1.6rem;
  }
  .t {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text);
    text-decoration: none;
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
  .x,
  .fill {
    min-height: 28px;
    padding: 0 0.5rem;
    color: var(--faint);
  }
  .fill {
    flex: 1;
    justify-content: flex-start;
    text-align: left;
  }
  .x:hover:not(:disabled) {
    color: var(--warn);
  }
  .hint {
    font-size: 0.78rem;
    margin: 0;
  }
  @media (pointer: coarse) {
    .x,
    .fill {
      min-height: 44px;
      min-width: 44px;
    }
  }
</style>
