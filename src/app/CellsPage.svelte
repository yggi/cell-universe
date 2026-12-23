<script lang="ts">
  // A cells page's panel (decisions 039, 041 and 042): its text, folded under its signature (decision 122), edited here
  // where the page is the person's, cells' own diagnostics on each change, heard as edited, saved with an Undo; a remote
  // repository's page shown as it is. Hearing it as kept, rendering it, its neighbours and making a remote page the
  // person's are its actions, in the head.
  import { cellsBlockOf, withCellsBlock } from '../core/cells/block';
  import { drafts } from './drafts.svelte';
  import { ChangesBar } from '../ui/changes';
  import type { ItemPage } from '../core';
  import { cellsFile, checkOf, type CellsDiagnostic } from '../web/cells/client';
  import { cells } from './cells.svelte';
  import { remotes } from './remotes.svelte';
  import Icon from './Icon.svelte';
  import { Spinner } from '@yggi/cell-ui/ui';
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
  /** What its fold shows closed: its signature, the line naming what it takes `from`, else its first line. */
  const signature = $derived.by(() => {
    const lines = draft.split('\n').map((l) => l.trim());
    return (lines.find((l) => /\sfrom\b/.test(l)) ?? lines.find(Boolean) ?? '').replace(/\s+style=.*$/, '');
  });
  let unfolded = $state(false);
  const folded = $derived(!unfolded && !dirty && !errors);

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
        // (a draft held in this browser over the same text is taken up again, decision 201)
        draft = drafts.held<string>(`${page.name}#its text`, cellsBlockOf(t)?.text ?? '') ?? cellsBlockOf(t)?.text ?? '';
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
    const after = text;
    if (await cells.save(page, after)) saved = after;
  }
  const revert = () => block && (draft = block.text);
  // its text's draft (decision 201): one change, kept or reverted whole
  $effect(() => {
    const at = `${page.name}#its text`;
    if (!block) return;
    drafts.hold(at, block.text, dirty ? draft : undefined);
    if (!dirty) return void drafts.say(at, undefined);
    const was = block.text.split('\n').length;
    const n = draft.split('\n').length;
    drafts.say(at, {
      page: page.name,
      title: page.title,
      kind: 'its text',
      saved: { text: 'as saved' },
      now: { text: 'edited' },
      label: () => 'Its text',
      detail: () => (n === was ? `${n} lines, edited` : `${was} → ${n} lines`),
      set: () => revert(),
      write: () => save(),
    });
  });
  // (closed with its draft open: listed as it was till it opens again)
  $effect(() => {
    const at = `${page.name}#its text`;
    return () => drafts.close(at);
  });
  function keys(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void save();
    }
  }

  const busy = $derived(!!cells.busy && cells.busy !== `${page.name}#draft`);
</script>

{#if problem}
  <p class="warn">cells can't read this page: {problem}</p>
{:else}
  {#if dirty}
    <ChangesBar
      label="Its text changed"
      changes={drafts.changesOf(`${page.name}#its text`)}
      summary="Its text changed, not saved yet (Ctrl S saves it)."
      changed
      keep={{ kind: 'here', label: 'Save', onkeep: save, disabled: session.busy }}
      onrevert={revert}
    >
      {#snippet actions()}
        <button class="small" disabled={!text || busy} onclick={() => cells.hear(`${page.name}#draft`, role, text)}>
          {#if cells.busy === `${page.name}#draft`}<Spinner label="Starting" />Starting{:else if cells.heard === `${page.name}#draft`}<Icon name="stop" />Stop{:else}<Icon
              name="play"
            />Hear as edited{/if}
        </button>
      {/snippet}
    </ChangesBar>
  {/if}
  {#if cells.error}<p class="warn">{cells.error}</p>{/if}

  {#if block}
    <details class="text" open={!folded} ontoggle={(e) => (unfolded = e.currentTarget.open)}>
      <summary aria-label="Its cells text, folded">
        <code class="sig">{signature}</code>
        <span class="soft">
          {role}{#if id}&nbsp;<code>{id}</code>{/if}{#if remote}, read-only: make it yours to change it{/if}
        </span>
      </summary>
      {#if remote}
        <pre class="code" aria-label="Its cells text">{draft}</pre>
      {:else}
        <textarea class="code" aria-label="Its cells text" spellcheck="false" rows={Math.min(30, Math.max(6, draft.split('\n').length + 1))} bind:value={draft} onkeydown={keys}
        ></textarea>
        <div class="said" aria-live="polite" aria-label="What cells says">
          {#if checking}<span class="soft"><Spinner label="Reading" /> cells is reading…</span>{:else if !diagnostics.length}<span class="ok">
              cells finds nothing wrong.
            </span>{:else}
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
    </details>
  {/if}
{/if}

<style>
  .text summary {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.75rem;
    align-items: baseline;
    cursor: pointer;
    margin-bottom: 0.5rem;
  }
  .text summary::before {
    content: '▸';
    color: var(--faint);
  }
  .text[open] > summary::before {
    content: '▾';
  }
  .sig {
    font: 0.8rem/1.45 var(--mono);
  }
  .soft {
    color: var(--soft);
    font-size: 0.8rem;
  }
  .warn,
  .error {
    color: var(--warn);
  }
  .ok {
    color: var(--soft);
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
