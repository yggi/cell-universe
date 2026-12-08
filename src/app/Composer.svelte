<script lang="ts">
  import Icon from './Icon.svelte';
  // A pack composed from anything in the library: pick a slot, then a page (or drag one onto it); saved as a bundle (layout circuit-tracks/pack),
  // then built into a .circuittrackspack with every sample made 48 kHz mono 16-bit (cell-universe#4).
  import ViewHead from './ViewHead.svelte';
  import {
    checkComposition,
    compositionOf,
    compositionPage,
    firstEmpty,
    newComposition,
    place,
    slug,
    swap,
    writePack,
    CIRCUIT_TRACKS,
    fitsSlot,
    isItem,
    PACK_LAYOUT,
    SLOT_HOLDS,
    SAMPLE_SECONDS,
    SLOT_KINDS,
    type BundlePage,
    type LibraryFile,
    type SlotKind,
  } from '../core';
  import { deflate } from '../web/codec';
  import { specOf } from '../web/packs';
  import { renditionOf } from '../web/renditions';
  import { play } from './audio';
  import { download } from './files';
  import { composer } from './composer.svelte';
  import PageList from './PageList.svelte';
  import Waveicon from './Waveicon.svelte';
  import { carry, taken, takenPages } from './dnd';
  import { now, session } from './session.svelte';
  import { change } from './changes.svelte';

  let what = $state<SlotKind>('samples');
  let selected = $state<number | null>(0);
  let moving = $state<number | null>(null);

  const c = $derived(composer.current);
  const library = $derived(session.library);
  const sets = $derived(
    [...(library?.pages.values() ?? [])].filter(
      (p): p is BundlePage => p.kind === 'bundle' && (p.layout === PACK_LAYOUT || (p.layout === undefined && p.device === undefined && Object.keys(p.slots).length > 0)),
    ),
  );
  const check = $derived(library ? checkComposition(library, c) : { problems: [], warnings: [], seconds: 0 });
  const candidates = $derived([...(library?.pages.values() ?? [])].filter((p) => fitsSlot(p, what)));
  const titleOf = (name: string) => library?.pages.get(name)?.title ?? name;
  const used = (k: SlotKind) => c.slots[k].filter(Boolean).length;

  function tapSlot(i: number) {
    if (moving !== null) {
      composer.set(swap(c, what, moving, i));
      moving = null;
      selected = i;
    } else selected = i;
  }

  function put(name: string, at: number | null = selected) {
    const slot = at ?? firstEmpty(c, what);
    if (slot < 0) {
      session.problems = [`Every ${what} slot is full.`];
      return;
    }
    composer.set(place(c, what, slot, name));
    const next = c.slots[what].findIndex((p, i) => i > slot && p === null);
    selected = next >= 0 ? next : null;
  }

  function drop(e: DragEvent, i: number) {
    e.preventDefault();
    const page = takenPages(e)[0];
    const from = taken(e, 'slot');
    if (from) {
      const [list, at] = JSON.parse(from) as [string, number];
      if (list === what) composer.set(swap(c, what, at, i));
    } else if (page && fitsSlot(library?.pages.get(page), what)) put(page, i);
  }

  async function hear(name: string) {
    const page = library?.pages.get(name);
    if (!fitsSlot(page, 'samples') || !isItem(page) || !session.store) return;
    const r = await renditionOf(session.store, page, CIRCUIT_TRACKS);
    if ('problem' in r) session.problems = [r.problem];
    else await play(r.wav);
  }

  const openSet = (e: Event) => {
    const name = (e.currentTarget as HTMLSelectElement).value;
    const set = sets.find((s) => s.name === name);
    if (set) composer.set(compositionOf(set), false);
    else if (name === '') composer.set(newComposition('New pack'), false);
  };

  let file: LibraryFile | undefined;
  const save = () =>
    change(
      'Saving the pack…',
      () => {
        const previous = c.bundle ? library?.pages.get(c.bundle) : undefined;
        file = compositionPage(c, { added: now(), ...(previous?.kind === 'bundle' ? { previous } : {}) });
        return { say: `Saved ${file.path}.`, write: [file] };
      },
      { made: () => file && composer.set({ ...c, bundle: file.path.slice(0, -3) }, false) },
    );
  const build = () =>
    session.task('Building the pack…', async () => {
      if (!session.store || !library) return;
      if (check.problems.length) {
        session.problems = check.problems;
        return;
      }
      if (composer.dirty || !c.bundle) await save();
      const spec = await specOf(session.store, session.library!, composer.current, (s) => (session.progress = `Making renditions… ${s}`));
      if ('problems' in spec) {
        session.problems = spec.problems;
        session.said = '';
        return;
      }
      const built = await writePack(spec, deflate);
      if ('problems' in built) {
        session.problems = built.problems;
        session.said = '';
        return;
      }
      const name = `${slug(c.title, 'pack')}.circuittrackspack`;
      download(built.bytes, name, 'application/zip');
      session.said = `Built ${name}: load it into Novation Components to send it to the Circuit Tracks.`;
      session.problems = [...check.warnings, ...built.warnings];
    });
</script>

{#if !library}
  <p>Open a library first.</p>
{:else}
  <ViewHead title={c.title || 'Compose a pack'}>
    Circuit Tracks pack · {used('samples')} samples · {used('patches')} patches · {used('projects')} projects
  </ViewHead>
  <div class="bar">
    <label>
      From <select onchange={openSet} value={c.bundle ?? ''}>
        <option value="">A new pack</option>
        {#each sets as s (s.name)}<option value={s.name}>{s.title}</option>{/each}
      </select>
    </label>
    <label>Name <input value={c.title} oninput={(e) => composer.set({ ...c, title: e.currentTarget.value })} /></label>
    <label>Colour <input class="short" value={c.color} oninput={(e) => composer.set({ ...c, color: e.currentTarget.value })} /></label>
    <button disabled={session.busy} onclick={save}>{c.bundle ? 'Save' : 'Save as a bundle'}</button>
    <button class="primary" disabled={session.busy || check.problems.length > 0} onclick={build}>Build pack</button>
    {#if composer.dirty}<span class="soft">unsaved</span>{/if}
  </div>

  <div class="meter" title="Sample time against the {SAMPLE_SECONDS} s a pack is said to hold">
    <div class="fill" class:over={check.seconds > SAMPLE_SECONDS} style="width: {Math.min(100, (check.seconds / SAMPLE_SECONDS) * 100)}%"></div>
    <span class="num">{check.seconds.toFixed(1)} s of {SAMPLE_SECONDS} s sample time</span>
  </div>
  {#if check.problems.length || check.warnings.length}
    <ul class="checks">
      {#each check.problems as p, i (i)}<li class="problem">{p}</li>{/each}
      {#each check.warnings as w, i (i)}<li class="warning">{w}</li>{/each}
    </ul>
  {/if}

  <div class="tabs" role="tablist">
    {#each SLOT_KINDS as k (k)}
      <button
        role="tab"
        aria-selected={what === k}
        onclick={() => {
          what = k;
          selected = firstEmpty(c, k) >= 0 ? firstEmpty(c, k) : 0;
          moving = null;
        }}
      >
        {k} <span class="soft">{used(k)}/{c.slots[k].length}</span>
      </button>
    {/each}
  </div>

  <div class="work">
    <div class="slots">
      {#if moving !== null}<p class="hint">Tap the slot to move {what} slot {moving} to. <button onclick={() => (moving = null)}>Cancel</button></p>{/if}
      <ol>
        {#each c.slots[what] as name, i (i)}
          <li>
            <button
              class="slot"
              class:filled={name}
              aria-current={selected === i}
              draggable={name !== null}
              ondragstart={(e) => carry(e, { slot: JSON.stringify([what, i]), ...(name ? { page: name } : {}) })}
              ondragover={(e) => e.preventDefault()}
              ondrop={(e) => drop(e, i)}
              onclick={() => tapSlot(i)}
            >
              <span class="n">{i}</span>
              {#if what === 'samples' && name && library?.pages.get(name)}<Waveicon page={library.pages.get(name)!} />{/if}
              <span class="name">{name ? titleOf(name) : ''}</span>
            </button>
            {#if name && selected === i}
              <span class="actions">
                {#if what === 'samples'}<button aria-label="Play" onclick={() => hear(name)}><Icon name="play" /></button>{/if}
                <button onclick={() => (moving = i)}>Move</button>
                <button onclick={() => composer.set(place(c, what, i, null))}>Clear</button>
              </span>
            {/if}
          </li>
        {/each}
      </ol>
    </div>
    <div class="picker">
      <p class="soft">{selected !== null ? `Into ${what} slot ${selected}:` : 'Into the first empty slot:'} pick one, or drag it onto a slot.</p>
      {#key what}
        <PageList pages={candidates} draggable onpick={(p) => put(p.name)} empty="Nothing in the library is {SLOT_HOLDS[what]} yet: import some." />
      {/key}
    </div>
  </div>
{/if}

<style>
  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
  }
  label {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    min-width: 0;
  }
  label input,
  label select {
    min-width: 0;
    flex: 1;
  }
  .short {
    width: 7rem;
  }
  .soft {
    color: var(--soft);
    font-size: 0.9em;
  }
  .meter {
    position: relative;
    height: 1.7rem;
    border: 1px solid var(--line);
    background: var(--panel);
    margin: 1rem 0 0.75rem;
    overflow: hidden;
  }
  .fill {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--accent-soft);
    box-shadow: inset -2px 0 0 var(--accent);
  }
  .fill.over {
    background: var(--warn-soft);
    box-shadow: inset -2px 0 0 var(--warn);
  }
  .meter span {
    position: relative;
    padding: 0 0.6rem;
    line-height: 1.7rem;
    font-size: 0.78rem;
  }
  .checks {
    margin: 0 0 0.75rem;
    padding-left: 1.2rem;
  }
  .problem {
    color: var(--warn);
  }
  .warning {
    color: var(--soft);
  }
  .tabs {
    display: flex;
    border-bottom: 1px solid var(--line-strong);
    margin-bottom: 0.9rem;
  }
  .tabs button {
    border: 0;
    border-radius: 0;
    background: transparent;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    font-size: 0.72rem;
    color: var(--soft);
    box-shadow: inset 0 -2px 0 transparent;
  }
  .tabs [aria-selected='true'] {
    color: var(--text);
    box-shadow: inset 0 -2px 0 var(--accent);
  }
  .tabs .soft {
    font-family: var(--mono);
    letter-spacing: 0;
  }
  .work {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    gap: var(--gap);
    align-items: start;
  }
  .picker {
    position: sticky;
    top: 0;
    max-height: calc(100vh - 4rem);
    overflow: auto;
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr));
    gap: 3px;
  }
  li {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .slot {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    text-align: left;
    width: 100%;
    background: var(--bg);
    border-color: var(--line);
    border-style: dashed;
    font-weight: 500;
  }
  .slot.filled {
    border-style: solid;
    border-color: var(--line-strong);
    background: var(--panel);
  }
  .slot[aria-current='true'] {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  .n {
    width: 1.8rem;
    color: var(--faint);
    font: 0.75rem var(--mono);
  }
  .name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .actions {
    display: flex;
    gap: 0.25rem;
  }
  .hint {
    margin: 0 0 0.5rem;
  }
  @media (max-width: 720px) {
    .work {
      grid-template-columns: minmax(0, 1fr);
    }
    .bar label {
      flex: 1 1 100%;
    }
    .picker {
      position: static;
      max-height: none;
    }
  }
</style>
