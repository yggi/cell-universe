<script lang="ts">
  // A device's page's text changed (decision 221): its blocks as they are written, its layout, and any block one of its
  // pages has put at the cursor. Kept as a note below the device's page, never for a text as it was first; a draft of it
  // is held by this browser and listed among the open changes (decision 201), and what was first is one press back.
  import { blocksText, tierPageFile, tierPageName, type DevicePage, type TierBlock, type TierText } from '../../core';
  import { ChangesBar } from '../../ui/changes';
  import { change } from '../changes.svelte';
  import { FLOWS, type Activity } from '../contrib';
  import { closesDraft, drafts } from '../drafts.svelte';
  import { session } from '../session.svelte';
  import { blocksOf } from './device-blocks';
  import { tierEdit } from './tier-edit.svelte';

  let {
    page,
    at,
    section,
    first,
    saved,
    own,
    typed = $bindable(),
  }: {
    page: DevicePage;
    at: string;
    section: Activity;
    /** As the app makes it. */
    first: TierText;
    /** As it is kept, or as the app makes it. */
    saved: TierText;
    /** Whether the person keeps one. */
    own: boolean;
    /** As it stands in the editor, where it differs. */
    typed?: TierText | undefined;
  } = $props();

  const same = (a: TierText, b: TierText) => a.body.trim() === b.body.trim() && (a.layout ?? '') === (b.layout ?? '');
  const now = $derived(typed ?? saved);
  const dirty = $derived(!!typed && !same(typed, saved));
  const name = $derived(tierPageName(page.name, at));
  const key = $derived(`${name}#its text`);
  const label = $derived(section.label);
  const put = (t: TierText) => (typed = same(t, saved) ? undefined : t);
  const layoutTo = (layout: string) => put({ body: now.body, ...(layout ? { layout } : {}) });

  // svelte-ignore state_referenced_locally
  typed = drafts.held<TierText>(key, JSON.stringify(saved));

  async function save(t: TierText = now): Promise<void> {
    if (session.busy) return;
    const path = `${name}.md`;
    const done = await change(`Saving ${label}…`, async () => {
      if (same(t, first)) return own ? { say: `${label} of ${page.title} is drawn as it was first.`, remove: [path] } : null;
      const file = tierPageFile(page, at, label, t, own ? await session.textOf(name) : undefined);
      return { say: `${label} of ${page.title} is as you wrote it.`, write: [file], ...(own ? {} : { creates: [path] }) };
    });
    if (done) typed = undefined;
  }
  const revert = () => (typed = undefined);
  $effect(() => {
    drafts.hold(key, JSON.stringify(saved), dirty ? typed : undefined);
    if (!dirty) return void drafts.say(key, undefined);
    drafts.say(key, {
      page: page.name,
      title: `${label} of ${page.title}`,
      kind: 'its text',
      saved: { text: 'as saved' },
      now: { text: 'edited' },
      label: () => 'Its text',
      detail: () => 'its blocks, edited',
      set: revert,
      write: () => save(),
    });
  });
  closesDraft(() => key);

  let area = $state<HTMLTextAreaElement>();
  const offered = $derived(blocksOf(page));
  function add(b: TierBlock) {
    const cut = area?.selectionStart ?? now.body.length;
    // (never inside a block: after the one the cursor is in)
    const before = now.body.slice(0, cut);
    const open = (before.match(/^```/gm)?.length ?? 0) % 2 === 1;
    const end = open ? now.body.indexOf('```', cut) : -1;
    const to = end < 0 ? cut : end + 3;
    const [head, tail] = [now.body.slice(0, to).trimEnd(), now.body.slice(to).trimStart()];
    put({ ...now, body: `${head}${head ? '\n\n' : ''}${blocksText([b])}${tail ? `\n${tail}` : ''}` });
  }
</script>

<section class="editor" aria-label="This page’s text">
  {#if dirty}
    <ChangesBar
      label="Its text changed"
      changes={drafts.changesOf(key)}
      summary="Its text changed, not saved yet (Ctrl S saves it)."
      changed
      keep={{ kind: 'here', label: 'Save', onkeep: () => save(), disabled: session.busy }}
      onrevert={revert}
    />
  {/if}
  <textarea
    bind:this={area}
    aria-label="Its blocks"
    spellcheck="false"
    rows={Math.min(12, Math.max(6, now.body.split('\n').length + 1))}
    value={now.body}
    oninput={(e) => put({ ...now, body: e.currentTarget.value })}
    onkeydown={(e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (dirty) void save();
      }
    }}></textarea>
  <div class="row">
    <select
      aria-label="Add a block"
      value=""
      onchange={(e) => {
        const b = offered[Number(e.currentTarget.value)];
        e.currentTarget.value = '';
        if (b) add(b.block);
      }}
    >
      <option value="">+ block</option>
      {#each offered as b, i (b.label)}<option value={i}>{b.label}</option>{/each}
    </select>
    <label>
      Laid out
      <select aria-label="How its blocks are laid out" value={now.layout ?? ''} onchange={(e) => layoutTo(e.currentTarget.value)}>
        <option value="">One under another</option>
        {#each FLOWS as f (f.name)}<option value={f.name}>{f.label}</option>{/each}
      </select>
    </label>
    <span class="soft">{own ? 'Yours, a note below the device’s page.' : 'Made from what the device is; kept once you change it.'}</span>
    <span class="grow"></span>
    {#if own}<button type="button" class="ghost" disabled={session.busy} onclick={() => save(first)}>As it was first</button>{/if}
    <button type="button" onclick={() => (tierEdit.at = null)}>Done</button>
  </div>
</section>

<style>
  .editor {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    flex: none;
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 0.7rem 0.9rem;
    background: var(--panel);
  }
  textarea {
    width: 100%;
    box-sizing: border-box;
    font-family: var(--mono);
    font-size: 0.82rem;
    line-height: 1.45;
    resize: vertical;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.9rem;
    font-size: 0.85rem;
  }
  .grow {
    flex: 1;
  }
</style>
