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
  import PickList from './PickList.svelte';
  import { pageChoice } from './pick.svelte';
  import Waveicon from './Waveicon.svelte';
  import { TabList, Meter } from '@yggi/cell-ui/ui';
  import { carry, taken, takenPages } from './dnd';
  import { now, session } from './session.svelte';
  import { change } from './changes.svelte';
  import { drafts } from './drafts.svelte';
  import { untrack } from 'svelte';
  import type { Composition } from '../core';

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

  const openSet = (name: string) => {
    const set = sets.find((s) => s.name === name);
    if (set) composer.set(compositionOf(set), false);
    else if (name === '') composer.set(newComposition('New pack'), false);
  };

  let file: LibraryFile | undefined;
  /** A composition saved as its pack's bundle page (a new one where it has none), the composer on it after. */
  const saveAs = (x: Composition) =>
    change(
      'Saving the pack…',
      () => {
        const previous = x.bundle ? library?.pages.get(x.bundle) : undefined;
        file = compositionPage(x, { added: now(), ...(previous?.kind === 'bundle' ? { previous } : {}) });
        return { say: `Saved ${file.path}.`, write: [file] };
      },
      { made: () => file && composer.set({ ...x, bundle: file.path.slice(0, -3) }, !same(x, composer.current)) },
    );
  const save = () => saveAs(c);
  const same = (a: Composition, b: Composition) => JSON.stringify(a) === JSON.stringify(b);
  /** A pack's bundle page, where the composition has one. */
  const bundleOf = (x: Composition): BundlePage | undefined => sets.find((s) => s.name === x.bundle);
  // a pack's unsaved changes an open change of its bundle page (decision 201): listed with every page's, kept or
  // reverted from there, held in this browser till then and taken up again after a reload
  $effect(() => {
    const b = bundleOf(c);
    if (!b) return;
    const at = `${b.name}#its slots`;
    const saved = compositionOf(b);
    const now = $state.snapshot(c) as Composition;
    const open = composer.dirty && !same(saved, now);
    drafts.hold(at, JSON.stringify(saved), open ? now : undefined);
    if (!open) return void drafts.say(at, undefined);
    drafts.say(at, {
      page: b.name,
      title: b.title,
      kind: 'its slots',
      saved,
      now,
      label: (ch) => `Its slots: ${ch.path.join(' ')}`,
      set: (x) => composer.set(x as Composition, !same(x as Composition, saved)),
      write: async (x) => void (await saveAs(x as Composition)),
    });
    return () => drafts.close(at);
  });
  $effect(() => {
    // (after a reload: a pack's changes held, while its bundle is as it was)
    if (!library) return;
    untrack(() => {
      if (composer.dirty || c.bundle) return;
      for (const h of drafts.heldAll<Composition>('#its slots')) {
        const b = sets.find((s) => `${s.name}#its slots` === h.key);
        if (b && JSON.stringify(compositionOf(b)) === h.of) return composer.set(h.value, true);
      }
    });
  });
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
  <div class="bar cell-ui-row">
    <span class="as-label">
      From <PickList
        scope="pack"
        label="The pack composed from"
        value={c.bundle ?? ''}
        choices={[{ value: '', title: 'A new pack' }, ...sets.map((s) => pageChoice(s))]}
        onchoose={openSet}
      />
    </span>
    <label>Name <input value={c.title} oninput={(e) => composer.set({ ...c, title: e.currentTarget.value })} /></label>
    <label>Colour <input class="short" value={c.color} oninput={(e) => composer.set({ ...c, color: e.currentTarget.value })} /></label>
    <button disabled={session.busy} onclick={save}>{c.bundle ? 'Save' : 'Save as a bundle'}</button>
    <button class="primary" disabled={session.busy || check.problems.length > 0} onclick={build}>Build pack</button>
    {#if composer.dirty}<span class="soft">unsaved</span>{/if}
  </div>

  <div class="time" title="Sample time against the {SAMPLE_SECONDS} s a pack is said to hold">
    <Meter value={check.seconds / SAMPLE_SECONDS} label="Sample time" text="{check.seconds.toFixed(1)} s of {SAMPLE_SECONDS} s sample time" />
  </div>
  {#if check.problems.length || check.warnings.length}
    <ul class="checks">
      {#each check.problems as p, i (i)}<li class="problem">{p}</li>{/each}
      {#each check.warnings as w, i (i)}<li class="warning">{w}</li>{/each}
    </ul>
  {/if}

  <div class="kinds">
    <TabList
      tabs={SLOT_KINDS.map((k) => ({ id: k, label: k[0]!.toUpperCase() + k.slice(1), count: `${used(k)}/${c.slots[k].length}` }))}
      value={what}
      label="Slots"
      onchange={(id) => {
        const k = id as SlotKind;
        what = k;
        selected = firstEmpty(c, k) >= 0 ? firstEmpty(c, k) : 0;
        moving = null;
      }}
    />
  </div>

  <div class="cell-ui-split" style:--lay-gap="var(--gap)">
    <div class="slots">
      {#if moving !== null}<p class="hint">Tap the slot to move {what} slot {moving} to. <button onclick={() => (moving = null)}>Cancel</button></p>{/if}
      <ol class="cell-ui-grid" style:--lay-min="13rem" style:--lay-gap="var(--cell-ui-space-1)">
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
  label,
  .as-label {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    min-width: 0;
  }
  label input,
  .as-label :global(.pick-button) {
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
  .time {
    margin: 1rem 0 0.75rem;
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
  .kinds {
    margin-bottom: 0.9rem;
  }
  /* the slots three fifths, the picker two, one under the other once either is under 16rem */
  .slots {
    --lay-share: 3;
  }
  .picker {
    --lay-share: 2;
    position: sticky;
    top: 0;
    max-height: calc(100vh - 4rem);
    overflow: auto;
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
    .bar label,
    .bar .as-label {
      flex: 1 1 100%;
    }
    .picker {
      position: static;
      max-height: none;
    }
  }
</style>
