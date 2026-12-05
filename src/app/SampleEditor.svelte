<script lang="ts">
  import { dialogs } from './dialogs.svelte';
  // A recording edited (decision 019): its recipe drafted on the waveform (trim by its handles, fades, gain, reverse,
  // normalise), heard as it will sound, zoomed to the selection, chopped at cuts; then saved as a new recording beside
  // it, bounced to a file of its own, or chopped into several. Overwriting the original's recipe is a choice, asked.
  import { decodeWav, peaks, render, type ItemPage, type Recipe } from '../core';
  import { play, stop } from './audio';
  import { bounce, chop, overwriteRecipe, saveEdit } from './edits.svelte';
  import { session } from './session.svelte';

  let { page, wav }: { page: ItemPage; wav: Uint8Array } = $props();

  const decoded = $derived.by(() => {
    const d = decodeWav(wav);
    if ('problem' in d || !d.channels.length) return null;
    const n = d.channels[0]!.length;
    const mono = new Float32Array(n);
    for (const c of d.channels) for (let i = 0; i < n; i++) mono[i]! += c[i]! / d.channels.length;
    return { rate: d.rate, frames: n, mono };
  });
  const frames = $derived(decoded?.frames ?? 1);
  const rate = $derived(decoded?.rate ?? 48000);

  // the draft: the page's recipe until it is changed here
  let draft = $state<Recipe>({});
  let cuts = $state<number[]>([]);
  let chopping = $state(false);
  let view = $state<[number, number]>([0, 1]);
  let title = $state('');
  $effect.pre(() => {
    draft = { ...page.recipe };
    cuts = [];
    view = [0, decoded?.frames ?? 1];
    title = `${page.title} edit`;
  });
  const start = $derived(draft.start ?? 0);
  const end = $derived(Math.min(draft.end ?? frames, frames));
  const same = (a: Recipe, b: Recipe) =>
    JSON.stringify(
      Object.entries(a)
        .filter(([, v]) => v !== undefined && v !== 0 && v !== false)
        .sort(),
    ) ===
    JSON.stringify(
      Object.entries(b)
        .filter(([, v]) => v !== undefined && v !== 0 && v !== false)
        .sort(),
    );
  const dirty = $derived(!same(draft, page.recipe));
  const set = (patch: Partial<Recipe>) => (draft = { ...draft, ...patch });

  // drawing
  const W = 1000;
  const H = 200;
  const span = $derived(Math.max(1, view[1] - view[0]));
  const x = (f: number) => ((f - view[0]) / span) * W;
  const outline = $derived.by(() => {
    if (!decoded) return '';
    const p = peaks(decoded.mono.subarray(view[0], view[1]), W);
    let d = '';
    for (let i = 0; i < W; i++) d += `M${i + 0.5} ${(H / 2) * (1 - p.max[i]!)}V${(H / 2) * (1 - p.min[i]!) + 0.5}`;
    return d;
  });

  // pointer: a handle dragged, or a cut placed when chopping
  let svg = $state<SVGSVGElement>();
  let dragging = $state<'start' | 'end' | null>(null);
  const frameAt = (e: PointerEvent) => {
    const r = svg!.getBoundingClientRect();
    return Math.round(view[0] + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * span);
  };
  function down(e: PointerEvent) {
    if (!svg) return;
    const f = frameAt(e);
    const near = (g: number) => Math.abs(x(g) - x(f)) < W * 0.025;
    if (near(start) || near(end)) {
      dragging = Math.abs(f - start) <= Math.abs(f - end) ? 'start' : 'end';
      svg.setPointerCapture(e.pointerId);
    } else if (chopping && f > start && f < end) cuts = [...cuts, f].sort((a, b) => a - b);
    else {
      // a tap elsewhere moves the nearer edge there
      dragging = Math.abs(f - start) <= Math.abs(f - end) ? 'start' : 'end';
      move(e);
      svg.setPointerCapture(e.pointerId);
    }
  }
  function move(e: PointerEvent) {
    if (!dragging) return;
    const f = frameAt(e);
    if (dragging === 'start') set({ start: Math.max(0, Math.min(f, end - 1)) });
    else set({ end: Math.min(frames, Math.max(f, start + 1)) });
  }
  const up = () => (dragging = null);

  // numbers shown in ms, kept in frames
  const ms = (f: number | undefined) => Math.round(((f ?? 0) / rate) * 10000) / 10;
  const toFrames = (v: string) => Math.max(0, Math.round((Number(v) / 1000) * rate));
  const length = $derived(((end - start) / rate).toFixed(3));

  async function hearDraft() {
    const r = render(wav, draft, { rate });
    if ('problem' in r) session.problems = [r.problem];
    else await play(r.wav);
  }
  const zoomToSelection = () => {
    const pad = Math.round((end - start) * 0.05);
    view = [Math.max(0, start - pad), Math.min(frames, end + pad)];
  };
  const fit = () => (view = [0, frames]);
  async function overwrite() {
    const yes = await dialogs.ask({
      title: `Overwrite ${page.title}'s own recipe?`,
      body: 'Its file is not touched, but every bundle and crate that holds it will play the new edit. Saving it as a new page beside it keeps both.',
      confirm: 'Overwrite',
      danger: true,
    });
    if (yes) overwriteRecipe(page, draft);
  }
</script>

{#if decoded}
  <div class="editor">
    <div class="tools">
      <div class="seg" role="group" aria-label="Zoom">
        <button class="ghost" onclick={fit} disabled={view[0] === 0 && view[1] === frames}>Fit</button>
        <button class="ghost" onclick={zoomToSelection}>Zoom to selection</button>
      </div>
      <div class="seg" role="group" aria-label="Mode">
        <button class="ghost" aria-pressed={!chopping} onclick={() => (chopping = false)}>Trim</button>
        <button class="ghost" aria-pressed={chopping} onclick={() => (chopping = true)}>Chop{cuts.length ? ` · ${cuts.length}` : ''}</button>
      </div>
      {#if cuts.length}<button class="ghost" onclick={() => (cuts = [])}>Clear cuts</button>{/if}
      <span class="spacer"></span>
      <span class="num soft">{length} s of {(frames / rate).toFixed(3)} s</span>
    </div>

    <svg
      bind:this={svg}
      viewBox="0 0 {W} {H}"
      preserveAspectRatio="none"
      role="slider"
      tabindex="0"
      aria-label="The selection's start and end"
      aria-valuemin={0}
      aria-valuemax={frames}
      aria-valuenow={start}
      class:chopping
      onpointerdown={down}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={up}
      onkeydown={(e) => {
        const step = Math.round(rate / 100) * (e.shiftKey ? 10 : 1);
        if (e.key === 'ArrowLeft') set({ start: Math.max(0, start - step) });
        else if (e.key === 'ArrowRight') set({ start: Math.min(end - 1, start + step) });
        else return;
        e.preventDefault();
      }}
    >
      <line x1="0" x2={W} y1={H / 2} y2={H / 2} class="axis" />
      <path d={outline} class="wave" />
      <rect x="0" y="0" width={Math.max(0, x(start))} height={H} class="cut" />
      <rect x={x(end)} y="0" width={Math.max(0, W - x(end))} height={H} class="cut" />
      {#if draft.fadeIn}<polygon points="{x(start)},0 {x(start + draft.fadeIn)},0 {x(start)},{H}" class="fade" />{/if}
      {#if draft.fadeOut}<polygon points="{x(end)},0 {x(end - draft.fadeOut)},0 {x(end)},{H}" class="fade" />{/if}
      {#each cuts as c, i (i)}<line x1={x(c)} x2={x(c)} y1="0" y2={H} class="slice" />{/each}
      <rect x={x(start) - 1.5} y="0" width="3" height={H} class="handle" />
      <rect x={x(end) - 1.5} y="0" width="3" height={H} class="handle" />
    </svg>

    <div class="transport">
      <button class="primary" onclick={hearDraft}>▶ {dirty ? 'The edit' : 'Play'}</button>
      {#if dirty}<button onclick={() => play(wav)}>▶ The original</button>{/if}
      <button onclick={stop} aria-label="Stop">■</button>
    </div>

    <div class="params">
      <label>
        <span class="label">Start ms</span><input
          type="number"
          min="0"
          step="0.1"
          value={ms(start)}
          onchange={(e) => set({ start: Math.min(toFrames(e.currentTarget.value), end - 1) })}
        />
      </label>
      <label>
        <span class="label">End ms</span><input
          type="number"
          min="0"
          step="0.1"
          value={ms(end)}
          onchange={(e) => set({ end: Math.min(frames, Math.max(toFrames(e.currentTarget.value), start + 1)) })}
        />
      </label>
      <label>
        <span class="label">Fade in ms</span><input type="number" min="0" step="0.1" value={ms(draft.fadeIn)} onchange={(e) => set({ fadeIn: toFrames(e.currentTarget.value) })} />
      </label>
      <label>
        <span class="label">Fade out ms</span><input
          type="number"
          min="0"
          step="0.1"
          value={ms(draft.fadeOut)}
          onchange={(e) => set({ fadeOut: toFrames(e.currentTarget.value) })}
        />
      </label>
      <label class="gain">
        <span class="label">Gain <span class="num">{(draft.gain ?? 0) > 0 ? '+' : ''}{(draft.gain ?? 0).toFixed(1)} dB</span></span>
        <input type="range" min="-24" max="12" step="0.5" value={draft.gain ?? 0} oninput={(e) => set({ gain: Number(e.currentTarget.value) })} />
      </label>
      <div class="flags">
        <button class="flag" aria-pressed={!!draft.reverse} onclick={() => set({ reverse: !draft.reverse })}>Reverse</button>
        <button class="flag" aria-pressed={!!draft.normalise} onclick={() => set({ normalise: !draft.normalise })}>Normalise</button>
        {#if dirty}<button class="ghost" onclick={() => (draft = { ...page.recipe })}>Reset</button>{/if}
      </div>
    </div>

    {#if dirty || cuts.length}
      <div class="commit">
        <label class="name"><span class="label">New title</span><input bind:value={title} /></label>
        <div class="actions">
          {#if cuts.length}
            <button class="primary" disabled={session.busy || !title.trim()} onclick={() => chop(page, draft, cuts, title.trim())}>Chop into {cuts.length + 1}</button>
          {:else}
            <button class="primary" disabled={session.busy || !title.trim()} onclick={() => saveEdit(page, draft, title.trim())}>Save as a new recording</button>
          {/if}
          <button disabled={session.busy || !title.trim()} onclick={() => bounce(page, draft, title.trim())}>Bounce to a new file</button>
          {#if dirty && !cuts.length}<button class="ghost danger" disabled={session.busy} onclick={overwrite}>Overwrite the original…</button>{/if}
        </div>
        <p class="soft small">
          A new recording keeps this one's file and its own recipe; a bounce writes the edit as a file of its own. {page.title} stays as it is either way.
        </p>
      </div>
    {/if}
  </div>
{/if}

<style>
  .editor {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .tools,
  .transport,
  .actions,
  .flags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
  }
  .seg {
    display: flex;
    border: 1px solid var(--line-strong);
  }
  .seg button {
    border-radius: 0;
    min-height: 30px;
    font-size: 0.8rem;
  }
  .seg button[aria-pressed='true'] {
    background: var(--raise);
    box-shadow: inset 0 -2px 0 var(--accent);
  }
  .spacer {
    flex: 1;
  }
  svg {
    display: block;
    width: 100%;
    height: 200px;
    background: var(--panel);
    border: 1px solid var(--line);
    touch-action: none;
    cursor: ew-resize;
  }
  svg.chopping {
    cursor: crosshair;
  }
  .wave {
    stroke: var(--accent);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }
  .axis {
    stroke: var(--line);
    vector-effect: non-scaling-stroke;
  }
  .cut {
    fill: var(--bg);
    opacity: 0.75;
  }
  .fade {
    fill: var(--bg);
    opacity: 0.55;
  }
  .slice {
    stroke: var(--k-static);
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }
  .handle {
    fill: var(--text);
  }
  .params {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
    gap: 1px;
    background: var(--line);
    border: 1px solid var(--line);
  }
  .params > * {
    background: var(--panel);
    padding: 0.55rem 0.7rem;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    min-width: 0;
  }
  .params input[type='number'] {
    font-family: var(--mono);
    width: 100%;
    min-height: 32px;
  }
  .gain {
    grid-column: span 2;
  }
  .gain input {
    accent-color: var(--accent);
    min-height: 32px;
  }
  .flags {
    flex-direction: row;
    align-items: center;
  }
  .flag {
    min-height: 32px;
  }
  .flag[aria-pressed='true'] {
    background: var(--accent);
    color: var(--accent-ink);
    border-color: var(--accent);
  }
  .commit {
    border: 1px solid var(--accent);
    background: var(--accent-soft);
    padding: 0.8rem 0.9rem;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .name {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    max-width: 24rem;
  }
  .danger {
    color: var(--warn);
  }
  .small {
    font-size: 0.8rem;
    margin: 0;
  }
  @media (pointer: coarse) {
    .seg button,
    .flag,
    .params input {
      min-height: 44px;
    }
  }
</style>
