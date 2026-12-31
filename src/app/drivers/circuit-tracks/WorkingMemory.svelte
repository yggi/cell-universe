<script lang="ts">
  import { hrefOf, tierHref } from '../../route.svelte';
  // The Circuit Tracks' two synths as they play (decision 045): each one's patch in its working memory, where it came
  // from, whether it was edited since, and what can be done with it: edited below, a patch from the library loaded in
  // (asked first, what it played kept before), the one before brought back, kept as a page, read again. Without the
  // device, what it was last read holding (its latest snapshot).
  import { categoryName, isItem, patchOf, type DevicePage, type ItemPage, isCircuitPatch } from '../../../core';
  import Icon from '../../Icon.svelte';
  import { devices } from '../../devices.svelte';
  import { dialogs } from '../../dialogs.svelte';
  import { opened } from '../../opened.svelte';
  import { session } from '../../session.svelte';
  import { fileOf } from '../../page-file';
  import { readPatchSysex } from '../../../core';
  import { channelsFor, memory, type Synth } from './memory.svelte';
  import { PATCH_EDITOR, fieldValue } from '../../../core';
  import { closesDraft, drafts } from '../../drafts.svelte';

  let { page, away = false }: { page: DevicePage; /** Stood beside the library's patches: editing one opens the patch editor. */ away?: boolean } = $props();

  const online = $derived(!!devices.foundFor(page));
  const mem = $derived(memory.of(page));
  const holding = $derived(devices.holdingOf(page));
  const items = $derived(session.pages.filter(isItem));
  const channels = $derived(channelsFor(page));
  const live = $derived(devices.live[page.name]);

  // each synth's edits since it was read, loaded or kept, listed with every page's open changes (decision 201): kept or
  // reverted here alone, since the list sends nothing to a device (the owner's choice, #466)
  const FIELDS = PATCH_EDITOR.flatMap((p) => p.groups.flatMap((g) => g.fields));
  const valuesOf = (body: Uint8Array) => Object.fromEntries(FIELDS.map((f) => [f.id, fieldValue(body, f)]));
  const labelOf = (id: string) => FIELDS.find((f) => f.id === id)?.label ?? id;
  $effect(() => {
    const p = page;
    for (const n of [0, 1] as const) {
      const s = mem.synths[n];
      const at = `${p.name}#synth ${n + 1}`;
      if (!s.edited || !s.body || !s.base) {
        drafts.say(at, undefined);
        continue;
      }
      drafts.say(at, {
        page: p.name,
        title: p.title,
        kind: `Synth ${n + 1}, in its working memory`,
        saved: valuesOf(s.base),
        now: valuesOf(s.body),
        label: (c) => `Synth ${n + 1}: ${labelOf(String(c.path[0]))}`,
      });
    }
  });
  closesDraft(() => `${page.name}#synth 1`);
  closesDraft(() => `${page.name}#synth 2`);
  // what this session's Read found is what the synths play
  $effect(() => {
    if (live) memory.take(page, live.state.held, live.at);
  });
  // read when the device is first seen here, so the face, the cards and the editor start from what it plays
  let asked = false;
  $effect(() => {
    if (online && !asked && !mem.synths[0].body && !mem.synths[1].body) {
      asked = true;
      void memory.read(page);
    }
  });

  const synths = $derived(
    ([0, 1] as const).map((n) => {
      const s = mem.synths[n];
      const patch = s.body ? patchOf(s.body) : null;
      const read = patch && !('problem' in patch) ? patch : null;
      const placed = holding?.placements.find((x) => x.slot === `synth-${n + 1}`);
      const placedItem = placed?.item ? items.find((i) => i.hash === placed.item) : undefined;
      const item = s.item ? items.find((i) => i.name === s.item) : placedItem;
      const name = read?.name ?? placed?.name;
      const category = read ? categoryName(read.category) : typeof placedItem?.meta.category === 'number' ? categoryName(placedItem.meta.category) : undefined;
      return { n, s, name, category, item, chosen: memory.track(page) === `synth${n + 1}` };
    }),
  );

  async function loadFromLibrary(synth: Synth): Promise<void> {
    const picked = await dialogs.pick({
      title: `Load a patch into Synth ${synth + 1}`,
      body: 'A Circuit Tracks patch from the library, into the synth’s working memory.',
      fits: isCircuitPatch,
    });
    const chosen = picked?.[0] && session.library?.pages.get(picked[0]);
    if (!chosen || !isItem(chosen) || !chosen.attachment || !session.store) return;
    const bytes = opened.page === chosen && opened.file ? opened.file : await fileOf(chosen);
    const patch = readPatchSysex(bytes);
    if ('problem' in patch) return void dialogs.ask({ title: 'Not a patch', body: patch.problem, confirm: 'OK' });
    await memory.load(page, synth, patch.body, chosen as ItemPage);
  }
</script>

<div class="synths">
  {#each synths as x (x.n)}
    <section class="synth" class:chosen={x.chosen && !away} style:--tint={x.n ? '#94e49f' : '#8a63ff'} aria-label="Synth {x.n + 1}">
      <p class="label">
        Synth {x.n + 1} <span class="num soft">CH {channels[x.n ? 'synth2' : 'synth1']}</span>
        {#if x.s.edited}<span class="edited">edited</span>{/if}
      </p>
      {#if x.name}
        <p class="patch">
          {#if x.item}<a href={hrefOf('instruments', x.item.name)}>{x.name}</a>{:else}{x.name}{/if}
        </p>
        <p class="sub">{x.category ?? 'patch'} · {x.s.body ? x.s.from : 'as last read'}</p>
      {:else}
        <p class="patch empty">——</p>
        <p class="sub">{online ? (mem.busy ? mem.busy : 'not read yet') : 'not read'}</p>
      {/if}
      {#if online}
        <div class="actions">
          {#if away}
            <button type="button" onclick={() => (memory.choose(page, x.n ? 'synth2' : 'synth1'), (location.hash = tierHref(page, 'edit/voices/ct-editor')))} disabled={!x.s.body}>
              <Icon name="edit" size="0.9em" /> Edit
            </button>
          {:else}
            <button type="button" class:primary={x.chosen} aria-pressed={x.chosen} onclick={() => memory.choose(page, x.n ? 'synth2' : 'synth1')} disabled={!x.s.body}>
              <Icon name="edit" size="0.9em" />
              {x.chosen ? 'Editing' : 'Edit'}
            </button>
          {/if}
          <button type="button" onclick={() => loadFromLibrary(x.n)} disabled={!!mem.busy || session.busy}><Icon name="import" size="0.9em" /> Load…</button>
          {#if x.s.before}<button type="button" onclick={() => memory.revert(page, x.n)} disabled={!!mem.busy || session.busy}>
              <Icon name="undo" size="0.9em" /> Revert
            </button>{/if}
          {#if x.s.body}<button type="button" onclick={() => memory.keep(page, x.n)} disabled={session.busy}><Icon name="copy" size="0.9em" /> Keep</button>{/if}
          <button
            type="button"
            class="ghost"
            title="Read Synth {x.n + 1} again"
            aria-label="Read Synth {x.n + 1} again"
            onclick={() => memory.read(page, x.n)}
            disabled={!!mem.busy}
          >
            <Icon name="sync" size="0.9em" />
          </button>
        </div>
      {/if}
    </section>
  {/each}
</div>
{#if mem.note}<p class="note">{mem.note}</p>{/if}

<style>
  .synths {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1px;
    background: var(--line);
    border: 1px solid var(--line);
  }
  .synth {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    background: var(--bg);
    padding: 0.8rem 0.9rem;
    min-width: 0;
    border-top: 2px solid transparent;
  }
  .synth.chosen {
    border-top-color: var(--tint);
  }
  p {
    margin: 0;
  }
  .label {
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
  }
  .soft {
    color: var(--soft);
  }
  .edited {
    font-size: 0.7rem;
    padding: 0 0.4rem;
    border-radius: 999px;
    background: color-mix(in oklab, var(--tint) 35%, transparent);
    color: var(--text);
    letter-spacing: 0;
    text-transform: none;
  }
  .patch {
    font: 700 1.35rem/1.2 var(--mono);
    letter-spacing: 0.02em;
    margin-top: 0.25rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .patch a {
    color: var(--text);
    text-decoration: none;
  }
  .patch a:hover {
    color: var(--accent);
  }
  .empty {
    color: var(--faint);
  }
  .sub {
    font-size: 0.78rem;
    color: var(--soft);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    margin-top: 0.5rem;
  }
  .actions button {
    display: inline-flex;
    gap: 0.3rem;
    align-items: center;
  }
  .note {
    margin-top: 0.4rem;
    color: var(--warn);
    font-size: 0.85rem;
  }
  @media (max-width: 40rem) {
    .synths {
      grid-template-columns: 1fr;
    }
  }
</style>
