<script lang="ts">
  // A Circuit Tracks patch kept as a page (decision 045): what it is (its name and category as edited, its genre and size
  // beside them, CIRCUIT-HACKS-RC, read; the head says the rest), which synth of a Circuit Tracks plugged in plays it (loaded by the page's actions), and edited. Its edits are a draft of this
  // visit until saved as a page of its own beside it (decision 019); while a synth plays it, they are sent there live too.
  import {
    CATEGORIES,
    changedFields,
    sketchOf,
    fieldValue,
    readPatchSysex,
    renamedPatch,
    withCategory,
    withField,
    patchPageFiles,
    type ItemPage,
    type PatchField,
  } from '../../../core';
  import { sha256 } from '../../../web/codec';
  import { PatchIcon } from '@yggi/cell-ui/ui';
  import Icon from '../../Icon.svelte';
  import { dialogs } from '../../dialogs.svelte';
  import { opened } from '../../opened.svelte';
  import { route } from '../../route.svelte';
  import { now, session } from '../../session.svelte';
  import { keep } from '../../changes.svelte';
  import { hands } from '../../hands.svelte';
  import PatchEditor from './PatchEditor.svelte';
  import Rendition from './Rendition.svelte';
  import { drafts, memory, onlineCircuits } from './memory.svelte';
  import { categoryHue, sketchWords } from './sketches.svelte';

  let { page }: { page: ItemPage } = $props();

  const file = $derived(opened.page === page && opened.file ? readPatchSysex(opened.file) : null);
  const original = $derived(file && !('problem' in file) ? file.body : null);
  const body = $derived(drafts.of(page.name) ?? original);
  const edited = $derived(!!drafts.of(page.name));
  const name = $derived(body ? String.fromCharCode(...body.subarray(0, 16)).replace(/[\0\s]+$/, '') : '');
  const sketch = $derived(body ? sketchOf(body) : null);
  const circuits = $derived(onlineCircuits());
  /** The synths playing this page now: loaded from it, and not changed since but by this page. */
  const playing = $derived(circuits.flatMap((d) => ([0, 1] as const).filter((n) => memory.of(d).synths[n].item === page.name).map((synth) => ({ device: d, synth }))));

  const same = (a: Uint8Array, b: Uint8Array | null) => !!b && a.length === b.length && a.every((x, i) => x === b[i]);
  function draft(next: Uint8Array): void {
    drafts.set(page.name, same(next, original) ? undefined : next);
    // (played here, its next key plays it as edited, decision 226)
    hands.close(page.name);
  }
  function onset(f: PatchField, v: number): void {
    if (!body) return;
    draft(withField(body, f, v));
    for (const p of playing) memory.set(p.device, p.synth, f, v);
  }

  /** The draft dropped, and what a playing synth was sent of it sent back as the page has it, so the sound follows the sliders. */
  function reset(): void {
    const was = body;
    drafts.set(page.name, undefined);
    hands.close(page.name);
    if (!was || !original) return;
    for (const f of changedFields(was, original)) for (const p of playing) memory.set(p.device, p.synth, f, fieldValue(original, f));
  }

  async function save(): Promise<void> {
    if (!body) return;
    const title = await dialogs.text({
      title: 'Save the edited patch',
      body: 'As a new page beside this one; this one stays as it is.',
      label: 'Title',
      value: name || page.title,
      confirm: 'Save',
    });
    if (title === null) return;
    await session.task(`Saving ${title}…`, async () => {
      const made = await patchPageFiles(renamedPatch(body, title), { title, source: page.name, taken: now(), sha256, tags: page.tags, says: `Edited from [[${page.name}]].` });
      await keep({ say: `Saved ${made.name}.`, write: made.files });
      drafts.set(page.name, undefined);
      route.go('instruments', made.name);
    });
  }
</script>

{#if file && 'problem' in file}
  <p class="warn">{file.problem}</p>
{:else if body}
  <div class="patch-page">
    <!-- (whether it is loaded, and the load, are the play panel's above it: decision 123) -->
    {#if playing.length}
      <p class="load soft small">Synth {playing.map((p) => p.synth + 1).join(' and ')} of {playing[0]!.device.title} plays it: edits here are sent there too.</p>
    {:else if circuits.length}
      <p class="load soft small">Loading it keeps what the synth plays first; edits here are then sent there too.</p>
    {/if}

    <div class="meta">
      {#if sketch}<PatchIcon {sketch} hue={categoryHue(sketch.category)} width={60} height={36} title={sketchWords(sketch)} />{/if}
      <label>
        <span class="label">Name</span>
        <input type="text" maxlength="16" value={name} onchange={(e) => draft(renamedPatch(body, e.currentTarget.value))} />
      </label>
      <label>
        <span class="label">Category</span>
        <select value={String(body[16])} onchange={(e) => draft(withCategory(body, Number(e.currentTarget.value)))}>
          {#each CATEGORIES as c, i (i)}<option value={String(i)}>{c}</option>{/each}
        </select>
      </label>
      <span class="soft small num">genre {body[17]} · {body.length} B</span>
      {#if edited}
        <span class="edits">
          <button type="button" class="primary" onclick={save} disabled={session.busy}><Icon name="copy" size="0.9em" /> Save as a new page</button>
          <button type="button" onclick={reset}><Icon name="undo" size="0.9em" /> Reset</button>
        </span>
      {/if}
    </div>

    <Rendition {body} />

    <PatchEditor {body} from={original} live={playing.length > 0} {onset} />
  </div>
{/if}

<style>
  p {
    margin: 0;
  }
  .warn {
    color: var(--warn);
  }
  .patch-page {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
  }
  .meta,
  .edits {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 0.8rem;
    align-items: center;
  }
  .edits button {
    display: inline-flex;
    gap: 0.3rem;
    align-items: center;
  }
  .meta label {
    display: flex;
    gap: 0.45rem;
    align-items: center;
  }
  .meta input {
    width: 12rem;
    font-family: var(--mono);
  }
  .soft {
    color: var(--soft);
  }
  .small {
    font-size: 0.85rem;
  }
</style>
