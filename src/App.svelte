<script lang="ts">
  import { packPages, readPack, readWavInfo, slug, writePack, type Library, type Pack, type SetPage } from './core';
  import { deflate, inflate, sha256 } from './web/codec';
  import { specOf } from './web/packs';
  import { browserStore, canPickFolder, folderStore, load, writeFiles, type Store } from './web/store';

  let store = $state<Store | null>(null);
  let library = $state<Library | null>(null);
  let pack = $state<Pack | null>(null);
  let packFile = $state('');
  let status = $state('');
  let problems = $state<readonly string[]>([]);
  let busy = $state(false);

  const packs = $derived(library ? ([...library.pages.values()].filter((p) => p.kind === 'set' && Object.keys(p.slots).length > 0) as SetPage[]) : []);
  const count = (l: readonly unknown[] | undefined) => (l ?? []).filter(Boolean).length;
  const seconds = (wav: Uint8Array) => {
    const i = readWavInfo(wav);
    return 'problem' in i ? '' : `${(i.frames / i.rate).toFixed(2)} s`;
  };

  async function task(what: string, run: () => Promise<void>) {
    busy = true;
    problems = [];
    status = what;
    try {
      await run();
    } catch (e) {
      problems = [e instanceof Error ? e.message : String(e)];
      status = '';
    } finally {
      busy = false;
    }
  }

  const useStore = (open: () => Promise<Store>) =>
    task('Opening the library…', async () => {
      store = await open();
      library = await load(store);
      status = `Library in ${store.label}: ${library.pages.size} pages.`;
      problems = library.problems.map((p) => `${p.page}:${p.line} ${p.message}`);
    });

  const openPack = (e: Event) =>
    task('Reading the pack…', async () => {
      const file = (e.currentTarget as HTMLInputElement).files?.[0];
      if (!file) return;
      const read = await readPack(new Uint8Array(await file.arrayBuffer()), inflate);
      if ('problems' in read) {
        pack = null;
        problems = read.problems;
        status = '';
        return;
      }
      pack = read;
      packFile = file.name;
      status = `${file.name}: ${count(read.samples)} samples, ${count(read.patches)} patches, ${count(read.projects)} projects.`;
      problems = read.warnings;
    });

  const addPack = () =>
    task('Adding the pack to the library…', async () => {
      if (!store || !pack) return;
      const files = await packPages(pack, { slug: slug(pack.name, 'pack'), sha256, created: new Date().toISOString().replace(/\.\d+Z$/, 'Z'), source: packFile });
      await writeFiles(store, files, (done, of) => (status = `Writing ${done} of ${of} files…`));
      library = await load(store);
      status = `Added ${pack.name}: ${files.length} files. The library has ${library.pages.size} pages.`;
      problems = library.problems.map((p) => `${p.page}:${p.line} ${p.message}`);
    });

  const buildPack = (set: SetPage) =>
    task(`Building ${set.title}…`, async () => {
      if (!store || !library) return;
      const spec = await specOf(store, library, set);
      if ('problems' in spec) {
        problems = spec.problems;
        status = '';
        return;
      }
      const built = await writePack(spec, deflate);
      if ('problems' in built) {
        problems = built.problems;
        status = '';
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([built.bytes as BlobPart], { type: 'application/zip' }));
      a.download = `${slug(set.title, 'pack')}.circuittrackspack`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      status = `Built ${a.download}: load it into Novation Components to send it to the Circuit Tracks.`;
      problems = built.warnings;
    });

  let audio: AudioContext | null = null;
  async function play(wav: Uint8Array) {
    audio ??= new AudioContext();
    const buffer = await audio.decodeAudioData(wav.slice().buffer as ArrayBuffer);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    source.start();
  }
</script>

<header>
  <h1>cell-universe</h1>
  <div class="row">
    <span>Library: <strong>{store ? store.label : 'none open'}</strong></span>
    <button disabled={busy} onclick={() => useStore(browserStore)}>Use this browser's storage</button>
    {#if canPickFolder()}<button disabled={busy} onclick={() => useStore(folderStore)}>Pick a folder…</button>{/if}
  </div>
  {#if status}<p class="status" aria-live="polite">{status}</p>{/if}
  {#if problems.length}
    <ul class="problems">
      {#each problems as p (p)}<li>{p}</li>{/each}
    </ul>
  {/if}
</header>

<main>
  <section>
    <h2>Open a Circuit Tracks pack</h2>
    <label class="file">
      <input type="file" accept=".circuittrackspack,application/zip" disabled={busy} onchange={openPack} />
    </label>
    {#if pack}
      <div class="row">
        <strong>{pack.name}</strong><span class="chip">{pack.color}</span>
        <button disabled={busy || !store} onclick={addPack}>{store ? 'Add to the library' : 'Open a library to add it'}</button>
      </div>
      <h3>Samples</h3>
      <ul class="slots">
        {#each pack.samples as s, i (i)}
          {#if s}<li>
              <span class="slot">{i}</span><span class="name">{s.name}</span><span class="meta">{seconds(s.wav)}</span><button
                class="play"
                aria-label="Play {s.name}"
                onclick={() => play(s.wav)}
              >
                ▶
              </button>
            </li>{/if}
        {/each}
      </ul>
      <h3>Patches</h3>
      <ul class="slots">
        {#each pack.patches as p, i (i)}
          {#if p}<li><span class="slot">{i}</span><span class="name">{p.name}</span><span class="meta">category {p.category} · genre {p.genre}</span></li>{/if}
        {/each}
      </ul>
      <h3>Projects</h3>
      <ul class="slots">
        {#each pack.projects as p, i (i)}
          {#if p}<li><span class="slot">{i}</span><span class="name">{p.name || `Project ${i + 1}`}</span></li>{/if}
        {/each}
      </ul>
    {/if}
  </section>

  <section>
    <h2>Packs in the library</h2>
    {#if !library}
      <p>Open a library first.</p>
    {:else if packs.length === 0}
      <p>No pack yet: open one and add it.</p>
    {:else}
      <ul class="slots">
        {#each packs as set (set.name)}
          <li>
            <span class="name">{set.title}</span>
            <span class="meta">{count(set.slots.samples)} samples · {count(set.slots.patches)} patches · {count(set.slots.projects)} projects</span>
            <button disabled={busy} onclick={() => buildPack(set)}>Build pack</button>
          </li>
        {/each}
      </ul>
      <p class="note">A built pack is a file: load it into Novation Components to send it. Sending from here waits for recorded traces of Components (decision 004).</p>
    {/if}
  </section>
</main>

<style>
  :global(:root) {
    color-scheme: light dark;
    --gap: 1rem;
    --line: color-mix(in srgb, CanvasText 15%, transparent);
    --soft: color-mix(in srgb, CanvasText 60%, transparent);
    --warn: #b45309;
  }
  :global(body) {
    margin: 0;
    font-family: system-ui, sans-serif;
    background: Canvas;
    color: CanvasText;
  }
  header,
  main {
    padding: 0 16px;
    max-width: 90rem;
    margin: 0 auto;
  }
  main {
    display: grid;
    gap: var(--gap);
    grid-template-columns: 1fr;
  }
  @media (min-width: 900px) {
    main {
      grid-template-columns: 3fr 2fr;
    }
  }
  section {
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 0 var(--gap) var(--gap);
    min-width: 0;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
  }
  button {
    min-height: 44px;
    padding: 0 1rem;
    border-radius: 6px;
    border: 1px solid var(--line);
    background: color-mix(in srgb, CanvasText 6%, Canvas);
    color: inherit;
    font: inherit;
  }
  .file input {
    min-height: 44px;
  }
  .status {
    color: var(--soft);
  }
  .problems {
    color: var(--warn);
  }
  .chip {
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 0 0.5rem;
  }
  .slots {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .slots li {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    min-height: 44px;
    border-bottom: 1px solid var(--line);
  }
  .slot {
    width: 2.5rem;
    color: var(--soft);
    font-variant-numeric: tabular-nums;
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta,
  .note {
    color: var(--soft);
    font-size: 0.9em;
  }
  .play {
    width: 44px;
    padding: 0;
  }
</style>
