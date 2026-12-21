<script lang="ts">
  // One window for every add and every choice from a list that changes (cell-universe decision 191): a scope chip
  // first (where what is picked goes; its ✕ widens it a step), then the facets ticked as chips and the field, words and
  // a query in one; the facets counted beside what is found; groups, suggested first; each row saying where it would
  // go; a preview of the row chosen, its places to choose from. The arrows and Page Up and Down move, Tab chooses its
  // place, Enter picks, Space (after moving) hears it where the app can, Escape leaves everything as it was. What is
  // found is the app's: `search` answers for the text, the facets ticked and the scope shown.
  import type { Snippet } from 'svelte';
  import { Chip } from '@yggi/cell-ui/ui';
  import type { PickFacets, PickFound, PickPlace, PickRow, PickScope } from './types';

  let {
    open = $bindable(false),
    scope,
    search,
    onpick,
    onhear,
    hearing = false,
    preview,
    label = 'Pick',
    placeholder = 'Type to find, or a query: where tags has "bass"',
    facetNames = { kind: 'Adds', fits: 'Goes to', source: 'From', tag: 'Tags' },
    none = 'Nothing found here.',
    more = (n: number) => `${n} more: type to narrow`,
  }: {
    open?: boolean | undefined;
    /** The scope it opens on. */
    scope: PickScope;
    search: (text: string, facets: PickFacets, scope: PickScope) => PickFound;
    onpick: (row: PickRow, place: PickPlace) => void;
    /** Hears a row in a place, or stops hearing (`undefined`) as the window closes. */
    onhear?: ((row: PickRow | undefined, place?: PickPlace) => void) | undefined;
    /** Whether a row is being heard: its button pressed. */
    hearing?: boolean | undefined;
    /** More of the row chosen, under its words: a face, a picture. */
    preview?: Snippet<[PickRow, PickPlace]> | undefined;
    label?: string | undefined;
    placeholder?: string | undefined;
    facetNames?: Readonly<Record<string, string>> | undefined;
    none?: string | undefined;
    more?: ((n: number) => string) | undefined;
  } = $props();

  const uid = $props.id();
  let dialog = $state<HTMLDialogElement>();
  let list = $state<HTMLElement>();
  let text = $state('');
  let ticked = $state<PickFacets>({});
  // svelte-ignore state_referenced_locally: the scope it opens on, set again at each opening
  let shown = $state<PickScope>(scope);
  let at = $state(0);
  let placeAt = $state(0);
  /** Whether the last key moved the choice: Space then hears rather than types. */
  let moved = $state(false);

  $effect(() => {
    if (open && dialog && !dialog.open) {
      text = '';
      ticked = {};
      shown = scope;
      at = 0;
      placeAt = 0;
      dialog.showModal();
    } else if (!open && dialog?.open) dialog.close();
  });

  const found = $derived(open ? search(text, ticked, shown) : undefined);
  /** Every row shown, in the groups' order, each once. */
  const rows = $derived(found?.groups.flatMap((g) => g.rows) ?? []);
  const row = $derived(rows[Math.min(at, rows.length - 1)]);
  const place = $derived(row?.places[Math.min(placeAt, row.places.length - 1)]);
  $effect(() => {
    void text;
    void ticked;
    void shown;
    at = 0;
  });
  $effect(() => {
    void row?.key;
    placeAt = 0;
  });
  $effect(() => {
    list?.querySelector(`[data-at="${at}"]`)?.scrollIntoView({ block: 'nearest' });
  });

  const toggle = (facet: string, value: string) => {
    const was = ticked[facet] ?? [];
    ticked = { ...ticked, [facet]: was.includes(value) ? was.filter((v) => v !== value) : [...was, value] };
  };
  function pick(r: PickRow | undefined, p: PickPlace | undefined): void {
    if (!r || !p) return;
    open = false;
    onpick(r, p);
  }
  function onkey(e: KeyboardEvent): void {
    const n = rows.length;
    if (e.key === 'ArrowDown') at = Math.min(n - 1, at + 1);
    else if (e.key === 'ArrowUp') at = Math.max(0, at - 1);
    else if (e.key === 'PageDown') at = Math.min(n - 1, at + 8);
    else if (e.key === 'PageUp') at = Math.max(0, at - 8);
    else if (e.key === 'Enter') return (e.preventDefault(), pick(row, place));
    else if (e.key === 'Tab' && row && row.places.length > 1) {
      placeAt = (placeAt + (e.shiftKey ? row.places.length - 1 : 1)) % row.places.length;
      onhear && hearing && onhear(row, row.places[placeAt]);
    } else if (e.key === ' ' && moved && onhear && row) onhear(hearing ? undefined : row, place);
    else if (e.key === 'Backspace' && text === '') {
      const last = [...(found?.chips ?? [])].reverse().find((c) => c.facet !== undefined && c.value !== undefined);
      if (!last) return;
      toggle(last.facet!, last.value!);
    } else {
      moved = false;
      return;
    }
    moved = e.key !== 'Backspace';
    e.preventDefault();
    if (hearing && onhear && row && e.key.startsWith('Arrow')) onhear(rows[at], rows[at]?.places[0]);
  }
  const closed = () => {
    open = false;
    if (hearing) onhear?.(undefined);
  };
</script>

<dialog bind:this={dialog} class="pick" aria-label={label} onclose={closed} onclick={(e) => e.target === dialog && (open = false)}>
  <div class="field">
    <span class="scope" data-scope={shown.id}>
      {shown.label}{#if shown.wider}<button type="button" class="ghost x" aria-label="Widen to {shown.wider.label}" onclick={() => (shown = shown.wider!)}>✕</button>{/if}
    </span>
    {#each found?.chips ?? [] as c (c.text + (c.facet ?? ''))}
      <span class="chip" class:query={!c.facet}>
        {c.text}{#if c.facet && c.value !== undefined}<button type="button" class="ghost x" aria-label="Take {c.text} off" onclick={() => toggle(c.facet!, c.value!)}>
            ✕
          </button>{/if}
      </span>
    {/each}
    <!-- svelte-ignore a11y_autofocus -->
    <input
      type="search"
      {placeholder}
      bind:value={text}
      onkeydown={onkey}
      autofocus
      role="combobox"
      aria-expanded="true"
      aria-controls="{uid}-list"
      aria-activedescendant={row ? `${uid}-${at}` : undefined}
      aria-label="{label}: find"
    />
  </div>
  {#if found?.problem}<p class="problem" role="status">{found.problem}</p>{/if}
  <div class="body">
    <div class="facets" role="group" aria-label="Facets">
      {#each Object.entries(found?.facets ?? {}) as [name, counts] (name)}
        {#if counts.length > 1 || (ticked[name]?.length ?? 0) > 0}
          <div class="facet" role="group" aria-label={facetNames[name] ?? name}>
            <span class="facet-name">{facetNames[name] ?? name}</span>
            <span class="facet-chips">
              {#each counts as v (v.value)}
                <span class="fchip" class:zero={v.count === 0 && !(ticked[name] ?? []).includes(v.value)}>
                  <Chip pressed={(ticked[name] ?? []).includes(v.value)} count={v.count} onclick={() => toggle(name, v.value)}>{v.label}</Chip>
                </span>
              {/each}
            </span>
          </div>
        {/if}
      {/each}
    </div>
    <ul id="{uid}-list" role="listbox" aria-label="Found" bind:this={list}>
      {#each found?.groups ?? [] as g, gi (g.id)}
        {@const base = (found?.groups ?? []).slice(0, gi).reduce((n, x) => n + x.rows.length, 0)}
        <li class="group" role="presentation">{g.label}</li>
        {#each g.rows as r, k (r.key)}
          {@const i = base + k}
          <!-- svelte-ignore a11y_click_events_have_key_events: the field holds the focus and its keys choose -->
          <li id="{uid}-{i}" data-at={i} data-key={r.key} role="option" aria-selected={i === at} onpointermove={() => (at = i)} onclick={() => pick(r, r.places[0])}>
            <span class="l">{r.c.title}</span>{#if r.c.group}<span class="g">{r.c.group}</span>{/if}
            {#if r.places[0]?.label}<span class="to">→ {r.places[0].label}{r.places.length > 1 ? ` +${r.places.length - 1}` : ''}</span>{/if}
          </li>
        {/each}
        {#if g.more}<li class="none" role="presentation">{more(g.more)}</li>{/if}
      {:else}
        <li class="none" role="presentation">{none}</li>
      {/each}
    </ul>
    <aside class="preview" aria-label="Chosen">
      {#if row && place}
        <h3>{row.c.title}</h3>
        {#if row.c.about}<p class="about">{row.c.about}</p>{/if}
        {#if row.c.tags.length}<p class="tags">
            {#each row.c.tags as t (t)}<span class="tag">{t}</span>{/each}
          </p>{/if}
        {#if row.places.length > 1}
          <div class="places" role="radiogroup" aria-label="Where it goes">
            {#each row.places as p, k (p.id)}
              <label><input type="radio" name="{uid}-place" checked={k === placeAt} onchange={() => (placeAt = k)} />{p.label}</label>
            {/each}
          </div>
        {:else if place.label}<p class="to">→ {place.label}</p>{/if}
        {#if preview}{@render preview(row, place)}{/if}
        <p class="acts">
          {#if onhear}<button type="button" class="small" aria-pressed={hearing} onclick={() => onhear(hearing ? undefined : row, place)}>
              {hearing ? 'Stop' : 'Hear it'}
            </button>{/if}
          <button type="button" class="small primary" onclick={() => pick(row, place)}>{place.label ? 'Put it in' : 'Choose it'}</button>
        </p>
      {/if}
    </aside>
  </div>
  <p class="foot">
    <kbd>↑</kbd><kbd>↓</kbd> move <kbd>tab</kbd> where <kbd>↵</kbd> put in {#if onhear}<kbd>space</kbd> hear{/if}
    <kbd>esc</kbd> close
  </p>
</dialog>

<style>
  .pick {
    margin: 8dvh auto auto;
    width: min(64rem, calc(100vw - 32px));
    padding: 0;
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-panel);
    color: var(--cell-ui-text);
    box-shadow: var(--cell-ui-shadow);
    overflow: hidden;
  }
  .pick[open] {
    display: flex;
    flex-direction: column;
    height: min(80dvh, 44rem);
  }
  .pick::backdrop {
    background: rgb(0 0 0 / 45%);
  }
  .field {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--cell-ui-space-1);
    padding: var(--cell-ui-space-2) var(--cell-ui-space-3);
    border-bottom: 1px solid var(--cell-ui-line-strong);
    flex: none;
  }
  .scope,
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 2px 4px 2px 8px;
    border-radius: var(--cell-ui-radius);
    font-size: 0.82rem;
    white-space: nowrap;
  }
  .scope {
    background: var(--cell-ui-accent-soft);
    color: var(--cell-ui-text);
    font-weight: 600;
  }
  .chip {
    border: 1px solid var(--cell-ui-line-strong);
  }
  .chip.query {
    font-family: var(--cell-ui-mono);
    padding-right: 8px;
  }
  .x {
    min-height: 0;
    min-width: 0;
    padding: 0 4px;
    font-size: 0.75rem;
  }
  .field input {
    flex: 1 1 12rem;
    border: 0;
    min-height: 40px;
    padding: 0 var(--cell-ui-space-2);
    font-size: 1rem;
    background: transparent;
  }
  .field input:focus {
    outline: none;
  }
  .problem {
    margin: 0;
    padding: var(--cell-ui-space-1) var(--cell-ui-space-3);
    color: var(--cell-ui-look);
    font-size: 0.8rem;
  }
  .body {
    display: grid;
    grid-template-columns: 12rem minmax(0, 1fr) 17rem;
    min-height: 0;
    flex: 1;
  }
  .facets,
  ul,
  .preview {
    overflow-y: auto;
    min-height: 0;
  }
  .facets {
    border-right: 1px solid var(--cell-ui-line);
    padding: var(--cell-ui-space-2);
    display: flex;
    flex-direction: column;
    gap: var(--cell-ui-space-3);
  }
  .facet-name {
    display: block;
    font: 700 0.65rem var(--cell-ui-sans);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--cell-ui-faint);
    margin-bottom: 4px;
  }
  .facet-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .fchip.zero {
    opacity: 0.45;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0.3rem 0;
  }
  li[role='option'] {
    display: flex;
    gap: 0.6rem;
    align-items: baseline;
    padding: 0.4rem 1rem;
    cursor: pointer;
    min-width: 0;
  }
  li[aria-selected='true'] {
    background: var(--cell-ui-accent-soft);
    box-shadow: inset 2px 0 0 var(--cell-ui-accent);
  }
  .l {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .g {
    font-size: 0.75rem;
    color: var(--cell-ui-soft);
    white-space: nowrap;
  }
  .to {
    margin-left: auto;
    font: 0.72rem var(--cell-ui-mono);
    color: var(--cell-ui-faint);
    white-space: nowrap;
  }
  .preview .to {
    margin: 0;
  }
  .group {
    font: 700 0.65rem var(--cell-ui-sans);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--cell-ui-faint);
    padding: 0.6rem 1rem 0.2rem;
  }
  .none {
    padding: 0.6rem 1rem;
    color: var(--cell-ui-soft);
  }
  .preview {
    border-left: 1px solid var(--cell-ui-line);
    padding: var(--cell-ui-space-3);
    display: flex;
    flex-direction: column;
    gap: var(--cell-ui-space-2);
  }
  .preview h3 {
    margin: 0;
    font-size: 1rem;
  }
  .about {
    margin: 0;
    color: var(--cell-ui-soft);
    font-size: 0.85rem;
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 0;
  }
  .tag {
    font-size: 0.72rem;
    border: 1px solid var(--cell-ui-line);
    border-radius: var(--cell-ui-radius);
    padding: 0 6px;
    color: var(--cell-ui-soft);
  }
  .places {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 0.85rem;
  }
  .places label {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .acts {
    display: flex;
    gap: var(--cell-ui-space-2);
    margin: auto 0 0;
  }
  .foot {
    margin: 0;
    padding: 0.4rem 1rem;
    border-top: 1px solid var(--cell-ui-line);
    font-size: 0.72rem;
    color: var(--cell-ui-faint);
    display: flex;
    gap: 0.3rem;
    align-items: center;
    flex: none;
  }
  kbd {
    font: 0.68rem var(--cell-ui-mono);
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: 2px;
    padding: 0 0.3rem;
  }
  /* a phone: the window the whole screen, the facets a row of chips, the preview under the list */
  @media (max-width: 640px) {
    .pick {
      margin: 0;
      width: 100vw;
      max-width: 100vw;
      max-height: 100dvh;
      border-radius: 0;
    }
    .pick[open] {
      height: 100dvh;
    }
    .body {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto minmax(0, 1fr) auto;
    }
    .facets {
      flex-direction: row;
      overflow-x: auto;
      border-right: 0;
      border-bottom: 1px solid var(--cell-ui-line);
    }
    .facet {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .facet-name {
      margin: 0;
    }
    .facet-chips {
      flex-wrap: nowrap;
    }
    .preview {
      border-left: 0;
      border-top: 1px solid var(--cell-ui-line);
      max-height: 40dvh;
    }
    .foot {
      display: none;
    }
  }
</style>
