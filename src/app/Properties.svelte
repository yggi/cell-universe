<script lang="ts">
  import Icon from './Icon.svelte';
  // A page's frontmatter (decision 026): the format's own keys shown as they are, each changed by its own control; the
  // rest, a person's own (a colour, a BPM, a key, a note), edited in place, added and taken out. A value keeps its type:
  // a number stays a number, true or false a switch.
  import type { LibraryPage } from '../core';
  import { dialogs } from './dialogs.svelte';
  import { PROTECTED, setProperty } from './pages.svelte';
  import { session } from './session.svelte';

  let { page }: { page: LibraryPage } = $props();

  const entries = $derived(
    Object.entries(page.meta).filter(
      ([k]) => !['title', 'tags', 'kind', 'members', 'slots', 'placements', 'controls', ...(page.kind === 'device' ? ['jacks', 'parts', 'programs'] : [])].includes(k),
    ),
  );
  const show = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));
  const scalar = (v: unknown): v is string | number | boolean => ['string', 'number', 'boolean'].includes(typeof v);
  const KEY = /^[a-z][a-zA-Z0-9_-]*$/;

  function commit(key: string, was: string | number | boolean, raw: string): void {
    if (raw === String(was)) return;
    const value = typeof was === 'number' ? Number(raw) : raw;
    if (typeof was === 'number' && !Number.isFinite(value)) return;
    void setProperty(page, key, value);
  }

  async function add(): Promise<void> {
    const key = await dialogs.text({
      title: 'A property of your own',
      body: 'A key in the page’s frontmatter, which SilverBullet shows too: bpm, key, colour, mood.',
      label: 'Key',
      placeholder: 'bpm',
      check: (t) => {
        const k = t.trim();
        if (!KEY.test(k)) return 'A letter first, then letters, digits, - or _.';
        if (PROTECTED.has(k) || ['title', 'tags', 'kind'].includes(k)) return `${k} is the format's own key.`;
        return k in page.meta ? `${k} is there already: change it in its row.` : null;
      },
      confirm: 'Next',
    });
    if (!key) return;
    const value = await dialogs.text({ title: `${key}`, label: 'Value', placeholder: '120', confirm: 'Add' });
    if (value === null) return;
    const n = Number(value);
    await setProperty(page, key, value !== '' && Number.isFinite(n) ? n : value === 'true' ? true : value === 'false' ? false : value);
  }
  async function drop(key: string): Promise<void> {
    if (await dialogs.ask({ title: `Take ${key} out of ${page.title}?`, body: `Its value: ${show(page.meta[key])}.`, confirm: 'Take out', danger: true }))
      await setProperty(page, key, undefined);
  }
</script>

<dl class="props">
  {#each entries as [k, v] (k)}
    <dt title={PROTECTED.has(k) ? 'The format’s own key: it changes by its own control' : k}>{k}</dt>
    <dd>
      {#if PROTECTED.has(k) || !scalar(v)}
        <span class="fixed">{show(v)}</span>
      {:else if typeof v === 'boolean'}
        <label class="switch">
          <input type="checkbox" checked={v} disabled={session.busy} onchange={(e) => setProperty(page, k, e.currentTarget.checked)} />
          {v ? 'yes' : 'no'}
        </label>
        <button class="ghost x" aria-label="Take out {k}" onclick={() => drop(k)}><Icon name="close" /></button>
      {:else}
        <input
          value={String(v)}
          type={typeof v === 'number' ? 'number' : 'text'}
          step="any"
          aria-label={k}
          disabled={session.busy}
          onkeydown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              e.currentTarget.value = String(v);
              e.currentTarget.blur();
            }
          }}
          onblur={(e) => commit(k, v, e.currentTarget.value)}
        />
        <button class="ghost x" aria-label="Take out {k}" onclick={() => drop(k)}><Icon name="close" /></button>
      {/if}
    </dd>
  {/each}
</dl>
<button class="add" onclick={add} disabled={session.busy}>+ Property</button>

<style>
  .props {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 0.3rem 0.9rem;
    margin: 0 0 0.6rem;
    font: 0.78rem var(--mono);
    align-items: center;
  }
  dt {
    color: var(--faint);
  }
  dd {
    margin: 0;
    display: flex;
    gap: 0.2rem;
    align-items: center;
    min-width: 0;
  }
  .fixed {
    overflow-wrap: anywhere;
    color: var(--soft);
  }
  dd input:not([type='checkbox']) {
    flex: 1;
    min-width: 0;
    min-height: 26px;
    font: inherit;
    padding: 0 0.35rem;
  }
  .switch {
    display: flex;
    gap: 0.35rem;
    align-items: center;
    flex: 1;
  }
  .x {
    min-height: 0;
    min-width: 0;
    padding: 0 0.3rem;
    font-size: 0.65rem;
    color: var(--faint);
  }
  .x:hover:not(:disabled) {
    color: var(--warn);
    background: none;
  }
  .add {
    min-height: 28px;
    font-size: 0.8rem;
  }
</style>
