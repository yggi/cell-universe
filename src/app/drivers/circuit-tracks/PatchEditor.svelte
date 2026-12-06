<script lang="ts">
  // A Circuit Tracks patch edited (decision 043): core's `PATCH_EDITOR`, a tab a page as NC Editor orders them (what the
  // sound is, what moves it, the mod matrix, the macros, the effects, the voice), each field a slider or a choice with its
  // value as the device would say it. It edits whatever it is given, a page's patch or a synth's working memory: each
  // change goes to `onset`, which keeps it and, for a synth, sends it. `from` marks the fields changed since a patch.
  import { LIVE_ONLY, PATCH_EDITOR, fieldValue, shownValue, type Parameter, type PatchField, type PatchFieldGroup } from '../../../core';
  import Slider from '../../widgets/Slider.svelte';

  let {
    body,
    from,
    tint = 'var(--accent)',
    live = false,
    onset,
    onlive,
  }: {
    body: Uint8Array;
    from?: Uint8Array | null;
    tint?: string;
    live?: boolean;
    onset: (field: PatchField, value: number) => void;
    /** Given, what has no byte in the patch (the LFOs' flags and fade) is offered too, sent live as it is set. */
    onlive?: (parameter: Parameter, value: number) => void;
  } = $props();
  /** What was last sent of the live-only parameters, this visit: the device doesn't say. */
  let sent = $state<Record<string, number>>({});
  const liveSet = (id: string, p: Parameter, v: number) => {
    sent = { ...sent, [`${id}.${p.name}`]: v };
    onlive?.(p, v);
  };

  const KEY = 'cell-universe.circuit-tracks.editor-page';
  const stored = () => {
    try {
      return globalThis.localStorage?.getItem(KEY) ?? 'basic';
    } catch {
      return 'basic';
    }
  };
  let tab = $state(stored());
  const page = $derived(PATCH_EDITOR.find((p) => p.id === tab) ?? PATCH_EDITOR[0]!);
  function show(id: string): void {
    tab = id;
    try {
      globalThis.localStorage?.setItem(KEY, id);
    } catch {
      // kept for this visit
    }
  }
  const differs = (f: PatchField) => !!from && from[f.at] !== body[f.at];
  const changedOn = (p: (typeof PATCH_EDITOR)[number]) => (from ? p.groups.reduce((n, g) => n + g.fields.filter(differs).length, 0) : 0);
  const slot = (g: PatchFieldGroup, id: string) => g.fields.find((f) => f.id.endsWith(`.${id}`))!;
  const isNeutral = (g: PatchFieldGroup) => fieldValue(body, slot(g, 'depth')) === 64;
</script>

{#snippet field(f: PatchField, bare = false)}
  {@const v = fieldValue(body, f)}
  <label class="field" class:changed={differs(f)} class:bare title={live && !f.live ? 'Reaches a playing synth with the whole patch' : undefined}>
    {#if !bare}<span class="name">{f.label}</span>{/if}
    {#if f.values}
      <select value={String(v)} aria-label={f.label} onchange={(e) => onset(f, Number(e.currentTarget.value))}>
        {#each f.values as name, i (i)}<option value={String(f.lo + i)}>{name}</option>{/each}
      </select>
    {:else}
      <span class="slide">
        <Slider value={v} min={f.lo} max={f.hi} step="1" aria-label={f.label} oninput={(x) => onset(f, x)} ondblclick={() => onset(f, f.default)} />
        <span class="num value">{shownValue(f, v)}</span>
      </span>
    {/if}
  </label>
{/snippet}

<div class="editor" style:--tint={tint}>
  <div class="tabs" role="tablist" aria-label="Patch">
    {#each PATCH_EDITOR as p (p.id)}
      {@const n = changedOn(p)}
      <button type="button" role="tab" aria-selected={p.id === page.id} onclick={() => show(p.id)}>
        {p.label}{#if n}<span class="count num">{n}</span>{/if}
      </button>
    {/each}
  </div>
  <p class="note">{page.note} A double click sets a slider to its default.</p>

  {#if page.id === 'matrix'}
    <table class="matrix">
      <thead><tr><th scope="col">Slot</th><th scope="col">Source 1</th><th scope="col">Source 2</th><th scope="col">Depth</th><th scope="col">Destination</th></tr></thead>
      <tbody>
        {#each page.groups as g (g.id)}
          <tr class:quiet={isNeutral(g)}>
            <th scope="row" class="num">{g.label}</th>
            <td>{@render field(slot(g, 'source1'), true)}</td>
            <td>{@render field(slot(g, 'source2'), true)}</td>
            <td>{@render field(slot(g, 'depth'), true)}</td>
            <td>{@render field(slot(g, 'destination'), true)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else if page.id === 'macros'}
    <div class="macros">
      {#each page.groups as g (g.id)}
        <section class="group">
          <h5>{g.label}</h5>
          {@render field(g.fields[0]!)}
          <table class="assign">
            <thead><tr><th></th><th scope="col">Destination</th><th scope="col">Start</th><th scope="col">End</th><th scope="col">Depth</th></tr></thead>
            <tbody>
              {#each ['a', 'b', 'c', 'd'] as s (s)}
                <tr>
                  <th scope="row">{s.toUpperCase()}</th>
                  <td>{@render field(slot(g, `${s}.destination`), true)}</td>
                  <td>{@render field(slot(g, `${s}.start`), true)}</td>
                  <td>{@render field(slot(g, `${s}.end`), true)}</td>
                  <td>{@render field(slot(g, `${s}.depth`), true)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </section>
      {/each}
    </div>
  {:else}
    <div class="groups">
      {#each page.groups as g (g.id)}
        <section class="group">
          <h5>{g.label}</h5>
          {#each g.fields as f (f.id)}{@render field(f)}{/each}
        </section>
      {/each}
      {#if onlive && page.id === 'motion'}
        {#each LIVE_ONLY as g (g.id)}
          <section class="group">
            <h5>{g.label} · sent live only</h5>
            {#each g.parameters as p (p.name)}
              {@const v = sent[`${g.id}.${p.name}`]}
              <label class="field">
                <span class="name">{p.name}</span>
                {#if p.toggle}
                  <input type="checkbox" checked={v === p.hi} onchange={(e) => liveSet(g.id, p, e.currentTarget.checked ? p.hi : p.lo)} />
                {:else}
                  <select value={v === undefined ? '' : String(v)} aria-label={p.name} onchange={(e) => liveSet(g.id, p, Number(e.currentTarget.value))}>
                    <option value="" disabled>—</option>
                    {#each p.values ?? [] as name, i (i)}<option value={String(p.lo + i)}>{name}</option>{/each}
                  </select>
                {/if}
              </label>
            {/each}
          </section>
        {/each}
      {/if}
    </div>
  {/if}
</div>

<style>
  .editor {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    min-width: 0;
  }
  .tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    border-bottom: 1px solid var(--line);
  }
  .tabs button {
    display: inline-flex;
    gap: 0.35rem;
    align-items: center;
    min-height: 36px;
    padding: 0 0.8rem;
    border: 0;
    border-bottom: 2px solid transparent;
    border-radius: 0;
    background: none;
    color: var(--soft);
    font-weight: 600;
  }
  .tabs button[aria-selected='true'] {
    color: var(--text);
    border-bottom-color: var(--tint);
  }
  .count {
    font-size: 0.7rem;
    padding: 0 0.35rem;
    border-radius: 999px;
    background: color-mix(in oklab, var(--tint) 30%, transparent);
    color: var(--text);
  }
  .note {
    margin: 0;
    color: var(--soft);
    font-size: 0.85rem;
  }
  .groups,
  .macros {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
    gap: 0.6rem;
  }
  .macros {
    grid-template-columns: repeat(auto-fill, minmax(24rem, 1fr));
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.6rem 0.7rem;
    border: 1px solid var(--line);
    border-top: 2px solid color-mix(in oklab, var(--tint) 70%, var(--line));
    border-radius: var(--radius);
    background: var(--raise);
    min-width: 0;
  }
  h5 {
    margin: 0 0 0.15rem;
    font-size: 0.78rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--soft);
  }
  .field {
    display: grid;
    grid-template-columns: 7.5rem minmax(0, 1fr);
    gap: 0.5rem;
    align-items: center;
    font-size: 0.85rem;
  }
  .field.bare {
    grid-template-columns: minmax(0, 1fr);
  }
  .field.changed .name,
  .field.changed .value {
    color: var(--tint);
  }
  .field.changed select {
    border-color: var(--tint);
  }
  .name {
    color: var(--soft);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .slide {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 3rem;
    gap: 0.4rem;
    align-items: center;
  }
  .slide :global(input[type='range']) {
    width: 100%;
    --accent: var(--tint);
  }
  .value {
    text-align: right;
    font-size: 0.8rem;
  }
  select {
    width: 100%;
    min-width: 0;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.85rem;
  }
  th,
  td {
    padding: 0.2rem 0.3rem;
    text-align: left;
    vertical-align: middle;
  }
  thead th {
    color: var(--soft);
    font-weight: 600;
    font-size: 0.75rem;
  }
  .matrix tbody tr {
    border-top: 1px solid var(--line);
  }
  .matrix tr.quiet {
    opacity: 0.6;
  }
  .matrix tr.quiet:hover,
  .matrix tr.quiet:focus-within {
    opacity: 1;
  }
  .matrix td:nth-child(4) {
    min-width: 9rem;
  }
  .assign td:nth-child(2) {
    min-width: 8rem;
  }
</style>
