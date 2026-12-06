<script lang="ts">
  // The open dialog (decision 026): modal, its first field or its safe button focused, Escape to cancel, Enter to answer.
  // A pick lists the library's pages that fit, searched and filtered by kind, ticked one by one or a range with Shift.
  import { tick } from 'svelte';
  import type { LibraryPage } from '../core';
  import { dialogs } from './dialogs.svelte';
  import { KIND_ORDER, KIND_PLURAL, lengthOf, seconds } from './kinds';
  import KindTag from './KindTag.svelte';
  import { session } from './session.svelte';
  import Waveicon from './Waveicon.svelte';

  let el = $state<HTMLDialogElement>();
  let text = $state('');
  let choice = $state('');
  let picked = $state<string[]>([]);
  let query = $state('');
  let kinds = $state<string[]>([]);
  let last = -1;

  const d = $derived(dialogs.open);
  const problem = $derived(d?.kind === 'text' ? (d.o.check?.(text) ?? null) : null);

  // opened: its state set from the options, shown modal, the right thing focused
  $effect(() => {
    const now = d;
    if (!el) return;
    if (!now) {
      if (el.open) el.close();
      return;
    }
    text = now.kind === 'text' ? (now.o.value ?? '') : '';
    choice = now.kind === 'choice' ? (now.o.value ?? now.o.choices[0]?.id ?? '') : '';
    picked = [];
    query = '';
    kinds = [];
    last = -1;
    if (!el.open) el.showModal();
    void tick().then(() => {
      const field = el?.querySelector<HTMLElement>('[data-first]');
      field?.focus();
      if (field instanceof HTMLInputElement && now.kind === 'text') field.select();
    });
  });

  const pages = $derived(d?.kind === 'pick' ? [...(session.library?.pages.values() ?? [])].filter((p) => (d.o.fits ? d.o.fits(p) : true)) : []);
  const present = $derived(KIND_ORDER.filter((k) => pages.some((p) => p.kind === k)));
  const shown = $derived.by(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return pages
      .filter((p) => (!kinds.length || kinds.includes(p.kind)) && words.every((w) => `${p.title} ${p.name} ${p.tags.join(' ')}`.toLowerCase().includes(w)))
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }))
      .slice(0, 300);
  });
  const already = $derived(new Set(d?.kind === 'pick' ? (d.o.already ?? []) : []));

  function tickRow(p: LibraryPage, i: number, e: MouseEvent | KeyboardEvent): void {
    if (d?.kind !== 'pick' || already.has(p.name)) return;
    if (!d.o.multiple) {
      picked = [p.name];
      return;
    }
    const on = !picked.includes(p.name);
    const range = e.shiftKey && last >= 0 ? shown.slice(Math.min(last, i), Math.max(last, i) + 1).map((x) => x.name) : [p.name];
    const names = range.filter((n) => !already.has(n));
    picked = on ? [...new Set([...picked, ...names])] : picked.filter((n) => !names.includes(n));
    last = i;
  }

  function answer(yes: boolean): void {
    const now = d;
    if (!now) return;
    if (yes && now.kind === 'text' && (problem || (!text.trim() && !now.o.empty))) return;
    if (yes && now.kind === 'pick' && !picked.length) return;
    dialogs.close();
    if (now.kind === 'ask') now.done(yes);
    else if (now.kind === 'text') now.done(yes ? text.trim() : null);
    else if (now.kind === 'choice') now.done(yes ? choice : null);
    else now.done(yes ? picked : null);
  }
</script>

<dialog
  bind:this={el}
  class="dialog"
  class:wide={d?.kind === 'pick'}
  aria-labelledby="dialog-title"
  oncancel={(e) => {
    e.preventDefault();
    answer(false);
  }}
>
  {#if d}
    <form
      method="dialog"
      onsubmit={(e) => {
        e.preventDefault();
        answer(true);
      }}
    >
      <h2 id="dialog-title">{d.o.title}</h2>
      {#if d.o.body}<p class="body">{d.o.body}</p>{/if}
      {#if d.o.list?.length}
        <ul class="list">
          {#each d.o.list.slice(0, 12) as l, i (i)}<li>{l}</li>{/each}
          {#if d.o.list.length > 12}<li class="soft">and {d.o.list.length - 12} more</li>{/if}
        </ul>
      {/if}

      {#if d.kind === 'text'}
        <label class="field">
          <span class="label">{d.o.label}</span>
          <input data-first bind:value={text} placeholder={d.o.placeholder} aria-invalid={!!problem} list={d.o.suggestions?.length ? 'dialog-suggestions' : undefined} />
        </label>
        {#if d.o.suggestions?.length}<datalist id="dialog-suggestions">
            {#each d.o.suggestions as s (s)}<option value={s}></option>{/each}
          </datalist>{/if}
        {#if problem}<p class="problem" role="alert">{problem}</p>{:else if d.o.shows && text.trim()}<p class="shows">{d.o.shows(text)}</p>{/if}
      {:else if d.kind === 'choice'}
        <div class="choices" role="radiogroup">
          {#each d.o.choices as c, i (c.id)}
            <label class="choice" class:on={choice === c.id}>
              <input type="radio" name="choice" value={c.id} bind:group={choice} data-first={i === 0 ? '' : undefined} />
              <span>
                <strong>{c.label}</strong>{#if c.hint}<span class="hint">{c.hint}</span>{/if}
              </span>
            </label>
          {/each}
        </div>
      {:else if d.kind === 'pick'}
        <div class="find">
          <input data-first type="search" placeholder="Search {pages.length} pages" bind:value={query} aria-label="Search" />
          {#if present.length > 1}
            <div class="kinds" role="group" aria-label="Kinds">
              {#each present as k (k)}
                <button type="button" class="kind" aria-pressed={kinds.includes(k)} onclick={() => (kinds = kinds.includes(k) ? kinds.filter((x) => x !== k) : [...kinds, k])}>
                  <KindTag kind={k} />
                  {KIND_PLURAL[k]}
                </button>
              {/each}
            </div>
          {/if}
        </div>
        <ul class="pick" role="listbox" aria-multiselectable={d.o.multiple ?? false} aria-label="Pages">
          {#each shown as p, i (p.name)}
            {@const on = picked.includes(p.name) || already.has(p.name)}
            <li
              role="option"
              aria-selected={on}
              aria-disabled={already.has(p.name)}
              tabindex="0"
              onclick={(e) => tickRow(p, i, e)}
              onkeydown={(e) => {
                if (e.key === ' ') {
                  e.preventDefault();
                  tickRow(p, i, e);
                }
              }}
            >
              <span class="box">{on ? '■' : ''}</span>
              <KindTag page={p} /><Waveicon page={p} />
              <span class="t">{p.title}</span>
              {#if lengthOf(p) !== undefined}<span class="num soft">{seconds(lengthOf(p))}</span>{/if}
              <span class="path">{p.name}</span>
            </li>
          {:else}
            <li class="none">Nothing{pages.length ? ' matches' : ' fits'}.</li>
          {/each}
        </ul>
      {/if}

      <div class="buttons">
        {#if d.kind === 'pick' && d.o.multiple}<span class="soft count">{picked.length} picked</span>{/if}
        <button type="button" onclick={() => answer(false)} data-first={d.kind === 'ask' && d.o.danger ? '' : undefined}>{d.o.cancel ?? 'Cancel'}</button>
        <button
          class={d.o.danger ? 'danger' : 'primary'}
          disabled={(d.kind === 'text' && (!!problem || (!text.trim() && !d.o.empty))) || (d.kind === 'pick' && !picked.length)}
          data-first={d.kind === 'ask' && !d.o.danger ? '' : undefined}
        >
          {d.o.confirm ?? 'OK'}
        </button>
      </div>
    </form>
  {/if}
</dialog>

<style>
  .dialog {
    width: min(30rem, calc(100vw - 32px));
    padding: 0;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--text);
    box-shadow: var(--shadow);
  }
  .dialog.wide {
    width: min(44rem, calc(100vw - 32px));
  }
  .dialog::backdrop {
    background: rgb(0 0 0 / 55%);
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 1.1rem 1.2rem 1rem;
    max-height: min(80dvh, 46rem);
  }
  h2 {
    margin: 0;
    font-size: 1.05rem;
  }
  .body {
    margin: 0;
    color: var(--soft);
    font-size: 0.9rem;
  }
  .list {
    margin: 0;
    padding: 0.5rem 0.75rem 0.5rem 1.6rem;
    background: var(--bg);
    border: 1px solid var(--line);
    font: 0.78rem var(--mono);
    max-height: 10rem;
    overflow-y: auto;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  .field input {
    min-height: 36px;
  }
  .field input[aria-invalid='true'] {
    border-color: var(--warn);
  }
  .problem {
    margin: -0.35rem 0 0;
    color: var(--warn);
    font-size: 0.8rem;
  }
  .shows {
    margin: -0.35rem 0 0;
    color: var(--faint);
    font: 0.75rem var(--mono);
  }
  .choices {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  .choice {
    display: flex;
    gap: 0.6rem;
    align-items: flex-start;
    padding: 0.55rem 0.7rem;
    border: 1px solid var(--line);
    cursor: pointer;
  }
  .choice.on {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .choice span {
    display: flex;
    flex-direction: column;
  }
  .hint {
    color: var(--soft);
    font-size: 0.8rem;
  }
  .find {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .find input {
    min-height: 36px;
  }
  .kinds {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
  }
  .kind {
    min-height: 28px;
    font-size: 0.78rem;
    padding: 0 0.5rem;
    gap: 0.35rem;
  }
  .kind[aria-pressed='true'] {
    border-color: var(--accent);
    color: var(--accent);
  }
  .pick {
    list-style: none;
    margin: 0;
    padding: 0;
    border: 1px solid var(--line);
    overflow-y: auto;
    min-height: 8rem;
    flex: 1 1 auto;
  }
  .pick li {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    min-height: 34px;
    padding: 0 0.6rem;
    border-bottom: 1px solid var(--line);
    cursor: pointer;
    font-size: 0.875rem;
    user-select: none;
  }
  .pick li:hover {
    background: var(--hover);
  }
  .pick li:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  .pick li[aria-selected='true'] {
    background: var(--accent-soft);
  }
  .pick li[aria-disabled='true'] {
    opacity: 0.55;
    cursor: default;
  }
  .box {
    width: 14px;
    height: 14px;
    border: 1px solid var(--line-strong);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    color: var(--accent);
    flex: none;
  }
  .t {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .path {
    margin-left: auto;
    font: 0.72rem var(--mono);
    color: var(--faint);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
    flex: 0 1 auto;
  }
  .none {
    color: var(--soft);
    cursor: default;
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
    align-items: center;
    padding-top: 0.25rem;
  }
  .count {
    margin-right: auto;
    font-size: 0.8rem;
  }
  .danger {
    background: var(--warn);
    border-color: var(--warn);
    color: var(--bg);
    font-weight: 700;
  }
  @media (pointer: coarse) {
    .pick li {
      min-height: 44px;
    }
  }
</style>
