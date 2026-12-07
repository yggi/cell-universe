<script lang="ts" module>
  /** What a custom dialog's snippet gives back as it changes: its answer so far, whether it may be given, a note beside the buttons. */
  export type Take = (value: unknown, ready: boolean, note?: string) => void;
</script>

<script lang="ts">
  // The open dialog (cell-universe decision 026): modal, its first field (`data-first`) or its safe button focused,
  // Escape to cancel, Enter to answer. An app's own kind is drawn by `custom`, which tells it what the answer is so far.
  import { tick, type Snippet } from 'svelte';
  import type { CustomOptions, Dialogs } from './dialogs.svelte';

  let {
    dialogs,
    custom,
    cancel = 'Cancel',
    confirm = 'OK',
    more = (n: number) => `and ${n} more`,
  }: {
    dialogs: Dialogs;
    /** Draws a dialog of the app's own kind (`dialogs.custom`), and calls `take` as its answer changes. */
    custom?: Snippet<[CustomOptions, Take]>;
    cancel?: string;
    confirm?: string;
    more?: (n: number) => string;
  } = $props();

  let el = $state<HTMLDialogElement>();
  let text = $state('');
  let choice = $state('');
  let value = $state<unknown>(null);
  let ready = $state(false);
  let note = $state('');
  let optedOut = $state(false);

  const d = $derived(dialogs.open);
  const problem = $derived(d?.kind === 'text' ? (d.o.check?.(text) ?? null) : null);
  const take: Take = (v, r, n = '') => {
    value = v;
    ready = r;
    note = n;
  };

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
    value = null;
    ready = false;
    note = '';
    optedOut = false;
    if (!el.open) el.showModal();
    void tick().then(() => {
      const field = el?.querySelector<HTMLElement>('[data-first]');
      field?.focus();
      if (field instanceof HTMLInputElement && now.kind === 'text') field.select();
    });
  });

  const blocked = $derived((d?.kind === 'text' && (!!problem || (!text.trim() && !d.o.empty))) || (d?.kind === 'custom' && !ready));

  function answer(yes: boolean): void {
    const now = d;
    if (!now || (yes && blocked)) return;
    dialogs.close();
    if (now.kind === 'ask') now.done(yes, optedOut);
    else if (now.kind === 'text') now.done(yes ? text.trim() : null);
    else if (now.kind === 'choice') now.done(yes ? choice : null);
    else now.done(yes ? value : null);
  }
</script>

<dialog
  bind:this={el}
  class="dialog"
  class:wide={d?.o.wide}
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
          {#if d.o.list.length > 12}<li class="more">{more(d.o.list.length - 12)}</li>{/if}
        </ul>
      {/if}

      {#if d.kind === 'text'}
        <label class="field">
          <span class="label">{d.o.label}</span>
          <input data-first bind:value={text} placeholder={d.o.placeholder} aria-invalid={!!problem} list={d.o.suggestions?.length ? 'dialog-suggestions' : undefined} />
        </label>
        {#if d.o.suggestions?.length}<datalist id="dialog-suggestions">
            {#each d.o.suggestions as s, i (i)}<option value={s}></option>{/each}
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
      {:else if d.kind === 'custom'}
        {#key d}{@render custom?.(d.o, take)}{/key}
      {/if}

      {#if d.o.optOut}<label class="opt-out"><input type="checkbox" bind:checked={optedOut} />{d.o.optOut}</label>{/if}
      <div class="buttons">
        {#if note}<span class="count">{note}</span>{/if}
        <button type="button" onclick={() => answer(false)} data-first={d.kind === 'ask' && d.o.danger ? '' : undefined}>{d.o.cancel ?? cancel}</button>
        <button class={d.o.danger ? 'danger' : 'primary'} disabled={blocked} data-first={d.kind === 'ask' && !d.o.danger ? '' : undefined}>
          {d.o.confirm ?? confirm}
        </button>
      </div>
    </form>
  {/if}
</dialog>

<style>
  .opt-out {
    display: flex;
    gap: 0.45rem;
    align-items: center;
    margin: 0.4rem 0 0;
    font-size: 0.9em;
    color: var(--cell-ui-soft);
  }
  .dialog {
    width: min(30rem, calc(100vw - 32px));
    padding: 0;
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-panel);
    color: var(--cell-ui-text);
    box-shadow: var(--cell-ui-shadow);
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
    color: var(--cell-ui-soft);
    font-size: 0.9rem;
  }
  .list {
    margin: 0;
    padding: 0.5rem 0.75rem 0.5rem 1.6rem;
    background: var(--cell-ui-field);
    border: 1px solid var(--cell-ui-line);
    font: 0.78rem var(--cell-ui-mono);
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
    border-color: var(--cell-ui-danger);
  }
  .problem {
    margin: -0.35rem 0 0;
    color: var(--cell-ui-danger);
    font-size: 0.8rem;
  }
  .shows {
    margin: -0.35rem 0 0;
    color: var(--cell-ui-faint);
    font: 0.75rem var(--cell-ui-mono);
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
    border: 1px solid var(--cell-ui-line);
    cursor: pointer;
  }
  .choice.on {
    border-color: var(--cell-ui-accent);
    background: var(--cell-ui-accent-soft);
  }
  .choice span {
    display: flex;
    flex-direction: column;
  }
  .hint {
    color: var(--cell-ui-soft);
    font-size: 0.8rem;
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
    color: var(--cell-ui-soft);
  }
  .danger {
    background: var(--cell-ui-danger);
    border-color: var(--cell-ui-danger);
    color: var(--cell-ui-field);
    font-weight: 700;
  }
  .label {
    font: 650 0.7rem/1 var(--cell-ui-sans);
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: var(--cell-ui-faint);
  }
  .more {
    color: var(--cell-ui-soft);
  }
</style>
