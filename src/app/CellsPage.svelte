<script lang="ts">
  // A cells page's panel (decisions 039 and 041): its text, edited here where the page is the person's, cells' own
  // diagnostics on each change, heard as it stands, saved with an Undo; a remote repository's page shown as it is, made
  // the person's to change it. Heard and rendered by cells itself, in its worker; the language is only cells'.
  import { cellsBlockOf, withCellsBlock } from '../core/cells/block';
  import type { ItemPage } from '../core';
  import { cellsFile, checkOf, type CellsDiagnostic } from '../web/cells/client';
  import { cells } from './cells.svelte';
  import { remotes } from './remotes.svelte';
  import { route } from './route.svelte';
  import { session } from './session.svelte';

  /** How long after a keystroke cells is asked again, in ms. */
  const CHECK_AFTER = 250;

  let { page }: { page: ItemPage } = $props();
  const role = $derived(page.cells!.role);
  const remote = $derived(remotes.has(page.name));
  /** The page as kept, and its block as edited. */
  let saved = $state('');
  let draft = $state('');
  let problem = $state('');
  let id = $state<string | null>(null);
  let diagnostics = $state<readonly CellsDiagnostic[]>([]);
  let checking = $state(false);
  const block = $derived(cellsBlockOf(saved));
  const text = $derived(block ? withCellsBlock(saved, draft) : saved);
  const dirty = $derived(!!block && draft !== block.text);
  const errors = $derived(diagnostics.filter((d) => d.severity === 'error').length);

  $effect(() => {
    const p = page;
    saved = '';
    draft = '';
    problem = '';
    id = null;
    diagnostics = [];
    void cells.refresh();
    void cells
      .textOf(p)
      .then(async (t) => {
        await cellsFile(`${p.name}.md`, t);
        saved = t;
        draft = cellsBlockOf(t)?.text ?? '';
        id = /^id:\s*(\S+)/m.exec(t)?.[1] ?? null;
      })
      .catch((e) => (problem = e instanceof Error ? e.message : String(e)));
  });

  // cells asked again a moment after each change, the last answer kept
  let asked = 0;
  $effect(() => {
    const t = text;
    if (!t || remote) return;
    const n = ++asked;
    checking = true;
    const timer = setTimeout(() => {
      void checkOf(t)
        .then((d) => n === asked && (diagnostics = d))
        .catch((e) => n === asked && (diagnostics = [{ severity: 'error', message: e instanceof Error ? e.message : String(e) }]))
        .finally(() => n === asked && (checking = false));
    }, CHECK_AFTER);
    return () => clearTimeout(timer);
  });

  /** A diagnostic's line in the block, from 1, where cells placed it in the block. */
  const lineIn = (d: CellsDiagnostic) => (block && d.line !== undefined && d.line > block.open + 1 && d.line <= block.close ? d.line - block.open - 1 : undefined);

  async function save(): Promise<void> {
    if (!dirty || session.busy) return;
    const before = saved;
    const after = text;
    if (await cells.save(page, before, after)) saved = after;
  }
  const revert = () => block && (draft = block.text);
  function keys(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void save();
    }
  }

  const busy = $derived(!!cells.busy && cells.busy !== page.name);
  function open(): void {
    cells.focus = id;
    route.go('cells');
  }
</script>

{#if problem}
  <p class="warn">cells can't read this page: {problem}</p>
{:else}
  <p class="soft">
    A cells {role}{#if id}&nbsp;<code>{id}</code>{/if}, read by cells{#if remote}; read-only where it is: make it yours to change it{:else}; its text edited here, cells saying what
      it finds as you write (decision 041){/if}.
  </p>
  <div class="row">
    <button class="primary" disabled={!text || busy} onclick={() => cells.hear(page.name, role, text)}>
      {cells.heard === page.name ? 'Stop' : cells.busy === page.name ? 'Rendering…' : dirty ? 'Hear as edited' : 'Hear'}
    </button>
    {#if remote}
      <button disabled={session.busy} onclick={() => remotes.makeMine(page.name)}>Make it mine</button>
    {:else}
      <button disabled={!dirty || session.busy} onclick={save} title="Ctrl S">Save</button>
      <button class="ghost" disabled={!dirty} onclick={revert}>Revert</button>
    {/if}
    <button disabled={!text || busy || dirty} onclick={() => cells.render(page.name, role, text, page.title, `[[${page.name}]]`)}>Render to a recording</button>
    {#if role === 'fragment'}<button disabled={!id} onclick={open}>Its neighbours in Cells</button>{:else}<button onclick={() => route.go('cells')}>Cells</button>{/if}
  </div>
  {#if cells.error}<p class="warn">{cells.error}</p>{/if}

  {#if block}
    {#if remote}
      <pre class="code" aria-label="Its cells text">{draft}</pre>
    {:else}
      <textarea class="code" aria-label="Its cells text" spellcheck="false" rows={Math.min(30, Math.max(6, draft.split('\n').length + 1))} bind:value={draft} onkeydown={keys}
      ></textarea>
      <div class="said" aria-live="polite" aria-label="What cells says">
        {#if checking}<span class="soft">cells is reading…</span>{:else if !diagnostics.length}<span class="ok">cells finds nothing wrong.</span>{:else}
          <span class={errors ? 'warn' : 'soft'}>
            {errors ? `${errors} error${errors === 1 ? '' : 's'}` : 'No errors'}{diagnostics.length > errors
              ? `, ${diagnostics.length - errors} note${diagnostics.length - errors === 1 ? '' : 's'}`
              : ''}
          </span>
        {/if}
        {#if diagnostics.length}
          <ul>
            {#each diagnostics as d, i (i)}
              <li class={d.severity}>
                {#if lineIn(d) !== undefined}<span class="num line">line {lineIn(d)}</span>{/if}{d.message}
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    {/if}
  {/if}
{/if}

<style>
  .row {
    display: flex;
    gap: var(--gap);
    flex-wrap: wrap;
  }
  .warn,
  .error {
    color: var(--warn);
  }
  .ok {
    color: var(--ok);
  }
  .code {
    font: 0.8rem/1.45 var(--mono);
    width: 100%;
    box-sizing: border-box;
    padding: 0.6rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius, 6px);
    background: var(--bg);
    color: var(--text);
    tab-size: 2;
    white-space: pre;
    overflow: auto;
    margin: 0;
  }
  textarea.code {
    resize: vertical;
  }
  .said {
    font-size: 0.8rem;
  }
  .said ul {
    margin: 0.3rem 0 0;
    padding-left: 1.1rem;
  }
  .said li.info,
  .said li.warning {
    color: var(--soft);
  }
  .line {
    margin-right: 0.5rem;
    color: var(--faint);
  }
</style>
