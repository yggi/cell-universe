<script lang="ts">
  import Icon from './Icon.svelte';
  import { SvelteMap } from 'svelte/reactivity';
  import Drawing from '../ui/Waveicon.svelte';
  import Chip from '../ui/Chip.svelte';
  import { outlineOfWav } from './waveicons.svelte';
  // Bringing things into the library: a Circuit Tracks pack split into its parts, WAV files as samples, the EP-133 later.
  import ViewHead from './ViewHead.svelte';
  import {
    cardPacks,
    freeName,
    packPages,
    readCardPack,
    peaksOfWav,
    readPack,
    readTrace,
    readWavInfo,
    samplePages,
    scorePages,
    slug,
    tracePages,
    type CardPack,
    type LibraryFile,
    type Pack,
  } from '../core';
  import { inflate, sha256 } from '../web/codec';
  import { keepPeaks } from '../web/peaks';
  import { cellsFile } from '../web/cells/client';
  import { play } from './audio';
  import { route } from './route.svelte';
  import { now, session } from './session.svelte';
  import { keep } from './changes.svelte';
  import { exportLibrary, takeLibrary } from './archive';
  import { importMultitrack } from './multitrack.svelte';

  let pack = $state<Pack | null>(null);
  // the pack's samples' outlines, read as each comes into view
  const outlines = new SvelteMap<object, Uint8Array | null>();
  let packFile = $state('');
  let folder = $state('recordings/imported');
  let projects = $state('recordings/multitrack');
  let scoreFolder = $state('scores/imported');
  const count = (l: readonly unknown[]) => l.filter(Boolean).length;
  const seconds = (wav: Uint8Array) => {
    const i = readWavInfo(wav);
    return 'problem' in i ? '' : `${(i.frames / i.rate).toFixed(2)} s`;
  };

  const openPack = (e: Event) =>
    session.task('Reading the pack…', async () => {
      const file = (e.currentTarget as HTMLInputElement).files?.[0];
      if (!file) return;
      const read = await readPack(new Uint8Array(await file.arrayBuffer()), inflate);
      if ('problems' in read) {
        pack = null;
        session.problems = read.problems;
        session.said = '';
        return;
      }
      pack = read;
      packFile = file.name;
      session.said = `${file.name}: ${count(read.samples)} samples, ${count(read.patches)} patches, ${count(read.projects)} projects.`;
      session.problems = read.warnings;
    });

  // a card's packs, found by their paths when a card (or a copy of it) is chosen as a folder, read when one is chosen
  let card = $state<{ packs: CardPack[]; files: Map<string, File> } | null>(null);

  const openCard = (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const files = new Map([...(input.files ?? [])].map((f) => [f.webkitRelativePath || f.name, f]));
    input.value = '';
    const packs = cardPacks([...files.keys()]);
    pack = null;
    card = packs.length ? { packs, files } : null;
    session.problems = packs.length ? [] : ["No packs in that folder: a card's packs are Tracks/NN_Name, each with Sessions, Patches or PCM."];
    session.said = packs.length > 1 ? `${packs.length} packs on the card: choose one.` : '';
    if (packs.length === 1) openCardPack(packs[0]!);
  };

  const openCardPack = (c: CardPack) =>
    session.task(`Reading pack ${c.number}…`, async () => {
      if (!card) return;
      const files = card.files;
      const read = await readCardPack(c, async (path) => new Uint8Array(await files.get(path)!.arrayBuffer()));
      if ('problems' in read) {
        pack = null;
        session.problems = read.problems;
        session.said = '';
        return;
      }
      pack = read;
      packFile = c.folder;
      session.said = `Pack ${c.number}, ${c.name}: ${count(read.samples)} samples, ${count(read.patches)} patches, ${count(read.projects)} projects.`;
      session.problems = read.warnings;
    });

  /** Whether a page name is taken: in the library, or by a page this import is about to write. */
  const takenBy = (files: readonly LibraryFile[]) => (name: string) => !!session.library?.pages.has(name) || files.some((f) => f.path === `${name}.md`);

  const addPack = () =>
    session.task('Adding the pack to the library…', async () => {
      if (!pack) return;
      const s = freeName(`packs/${slug(pack.name, 'pack')}`, takenBy([])).slice('packs/'.length);
      const files = await packPages(pack, { slug: s, sha256, added: now(), source: packFile });
      await keep({ say: `Added ${pack.name}: ${files.length} files.`, write: files });
      pack = null;
      route.go('bundles', `packs/${s}`);
    });

  const addWavs = (e: Event) =>
    session.task('Importing samples…', async () => {
      const input = e.currentTarget as HTMLInputElement;
      const known = new Set(session.pages.flatMap((p) => ('hash' in p && p.hash ? [p.hash] : [])));
      const files: LibraryFile[] = [];
      const skipped: string[] = [];
      const problems: string[] = [];
      const dir = folder
        .split('/')
        .map((p) => slug(p, 'samples'))
        .join('/');
      const peaks: { hash: string; bytes: Uint8Array }[] = [];
      for (const f of input.files ?? []) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const got = await samplePages({ name: f.name, bytes }, { dir, sha256, added: now(), tags: ['imported'], taken: takenBy(files) });
        if ('problem' in got) problems.push(got.problem);
        else if (known.has(got.hash)) skipped.push(f.name);
        else {
          known.add(got.hash);
          files.push(...got.files);
          peaks.push({ hash: got.hash, bytes });
        }
      }
      // each file's peaks kept, so its page draws its waveform before reading it (decision 030)
      for (const p of peaks) {
        const got = peaksOfWav(p.bytes);
        if (!('problem' in got)) await keepPeaks(session.store!, p.hash, got);
      }
      input.value = '';
      await keep({
        say: `Imported ${files.length / 2} recording${files.length === 2 ? '' : 's'}${skipped.length ? `; ${skipped.length} already in the library` : ''}.`,
        write: files,
      });
      session.problems = problems;
    });

  const addMidi = (e: Event) =>
    session.task('Importing MIDI files…', async () => {
      const input = e.currentTarget as HTMLInputElement;
      const known = new Set(session.pages.flatMap((p) => ('hash' in p && p.hash ? [p.hash] : [])));
      const files: LibraryFile[] = [];
      const problems: string[] = [];
      let skipped = 0;
      const dir = scoreFolder
        .split('/')
        .map((p) => slug(p, 'scores'))
        .join('/');
      for (const f of input.files ?? []) {
        const got = await scorePages({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }, { dir, sha256, added: now(), tags: ['imported'], taken: takenBy(files) });
        if ('problem' in got) problems.push(got.problem);
        else if (known.has(got.hash)) skipped++;
        else {
          known.add(got.hash);
          files.push(...got.files);
        }
      }
      input.value = '';
      await keep({ say: `Imported ${files.length / 2} MIDI file${files.length === 2 ? '' : 's'} as scores${skipped ? `; ${skipped} already in the library` : ''}.`, write: files });
      session.problems = problems;
    });

  // cells files kept as cells writes them, under cells/ (decision 039): a Markdown fragment or piece byte for byte, a
  // bare .cells text made a piece; each read by cells in its worker first, so what isn't cells stays out.
  const addCells = (e: Event) =>
    session.task('Importing cells files…', async () => {
      const input = e.currentTarget as HTMLInputElement;
      const files: LibraryFile[] = [];
      const names = new Set<string>();
      const problems: string[] = [];
      const roles = { fragment: 0, piece: 0 };
      for (const f of input.files ?? []) {
        try {
          const got = await cellsFile(f.name, await f.text());
          const name = freeName(`cells/${slug(f.name.replace(/\.(md|cells)$/i, ''), 'cells')}`, (n) => names.has(n) || !!session.library?.pages.has(n));
          names.add(name);
          roles[got.role]++;
          files.push({ path: `${name}.md`, data: got.text });
        } catch (err) {
          problems.push(`${f.name}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      input.value = '';
      await keep({
        say: `Imported ${roles.fragment} fragment${roles.fragment === 1 ? '' : 's'} and ${roles.piece} piece${roles.piece === 1 ? '' : 's'}${problems.length ? `; not cells: ${problems.join(' ')}` : ''}.`,
        write: files,
      });
    });

  const addTraces = (e: Event) =>
    session.task('Importing traces…', async () => {
      const input = e.currentTarget as HTMLInputElement;
      const known = new Set(session.pages.flatMap((p) => ('hash' in p && p.hash ? [p.hash] : [])));
      const files: LibraryFile[] = [];
      const names = new Set<string>();
      const problems: string[] = [];
      let skipped = 0;
      for (const f of input.files ?? []) {
        const text = await f.text();
        const trace = readTrace(text);
        if ('problem' in trace) {
          problems.push(`${f.name}: ${trace.problem}.`);
          continue;
        }
        const title = f.name.replace(/(\.midi-trace)?\.json$/i, '');
        const got = await tracePages(trace, { title, dir: 'traces', sha256, text, added: now(), tags: ['trace'], taken: (n) => names.has(n) || !!session.library?.pages.has(n) });
        if (known.has(got.hash)) skipped++;
        else {
          known.add(got.hash);
          names.add(got.name);
          files.push(...got.files);
        }
      }
      input.value = '';
      await keep({ say: `Imported ${files.length / 2} trace${files.length === 2 ? '' : 's'}${skipped ? `; ${skipped} already in the library` : ''}.`, write: files });
      session.problems = problems;
    });
</script>

<ViewHead title="Import">Into the library · files are kept as they are, a page beside each</ViewHead>

<div class="cols cell-ui-grid" style:--lay-min="24rem" style:--lay-gap="var(--gap)">
  <section>
    <h2>A Circuit Tracks pack</h2>
    <p class="soft">
      A <code>.circuittrackspack</code> from Novation Components, or a pack from the device's microSD card (or a copy of it, its <code>Tracks</code> folder or one pack's folder): its
      samples become recordings, its patches instruments and its projects bundles, and a bundle for the pack keeps them in their slots.
    </p>
    <div class="pick">
      <label class="file"><input type="file" accept=".circuittrackspack,application/zip" disabled={session.busy} onchange={openPack} /></label>
      <label class="file">
        Or the device's card <input type="file" webkitdirectory multiple aria-label="The device's card" disabled={session.busy} onchange={openCard} />
      </label>
    </div>
    {#if card && card.packs.length > 1}
      <div class="cell-ui-row" role="group" aria-label="The card's packs">
        {#each card.packs as c (c.folder)}
          <button disabled={session.busy} onclick={() => openCardPack(c)}>{c.number} · {c.name}</button>
        {/each}
      </div>
    {/if}
    {#if pack}
      <div class="cell-ui-row">
        <strong>{pack.name}</strong>{#if pack.color}<Chip>{pack.color}</Chip>{/if}
        <button disabled={session.busy || !session.library} onclick={addPack}>{session.library ? 'Add to the library' : 'Open a library first'}</button>
      </div>
      <h3>Samples</h3>
      {#key pack}<ul class="slots">
          {#each pack.samples as s, i (i)}
            {#if s}<li>
                <span class="slot">{i}</span><span class="icon">
                  <Drawing outline={outlines.get(s) ?? undefined} onseen={() => outlines.set(s, outlineOfWav(s.wav))} width={56} height={18} />
                </span><span class="name">{s.name}</span><span class="soft">{seconds(s.wav)}</span>
                <button class="play" aria-label="Play {s.name}" onclick={() => play(s.wav)}><Icon name="play" /></button>
              </li>{/if}
          {/each}
        </ul>{/key}
      <h3>Patches</h3>
      <ul class="slots">
        {#each pack.patches as p, i (i)}
          {#if p}<li><span class="slot">{i}</span><span class="name">{p.name}</span><span class="soft">category {p.category} · genre {p.genre}</span></li>{/if}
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
    <h2>Sounds</h2>
    <p class="soft">WAV files, kept as they are; a file already in the library (the same bytes) is skipped.</p>
    <label>Into the folder <input class="text" bind:value={folder} /></label>
    <label class="file"><input type="file" accept=".wav,audio/wav,audio/x-wav" multiple disabled={session.busy || !session.library} onchange={addWavs} /></label>
    {#if !session.library}<p class="soft">Open a library first.</p>{/if}
  </section>

  <section>
    <h2>Multitrack</h2>
    <p class="soft">
      A recorder's project: each WAV a track's recording, and a bundle of them with a mix to bounce into stereo. A Zoom LiveTrak's folder (<code>RECORDER/yymmdd_hhmmss</code>) is
      read by its names: tracks in channel order, stereo ones as such, <code>MASTER</code> its own mix; its project file is not read. Any other WAVs are tracks in the order of their
      names.
    </p>
    <label>Into the folder <input class="text" bind:value={projects} /></label>
    <div class="pick">
      <label class="file">
        A project folder <input
          type="file"
          webkitdirectory
          multiple
          aria-label="A project folder"
          disabled={session.busy || !session.library}
          onchange={(e) => {
            const input = e.currentTarget;
            void importMultitrack([...(input.files ?? [])], projects).finally(() => (input.value = ''));
          }}
        />
      </label>
      <label class="file">
        Or its WAVs <input
          type="file"
          accept="audio/wav,audio/x-wav,.wav"
          multiple
          aria-label="A project's WAV files"
          disabled={session.busy || !session.library}
          onchange={(e) => {
            const input = e.currentTarget;
            void importMultitrack([...(input.files ?? [])], projects).finally(() => (input.value = ''));
          }}
        />
      </label>
    </div>
  </section>

  <section>
    <h2>MIDI files</h2>
    <p class="soft">Standard MIDI files, kept as they are: scores, to play through any instrument.</p>
    <label>Into the folder <input class="text" bind:value={scoreFolder} /></label>
    <label class="file"><input type="file" accept=".mid,.midi,audio/midi,audio/x-midi" multiple disabled={session.busy || !session.library} onchange={addMidi} /></label>
  </section>

  <section>
    <h2>Cells</h2>
    <p class="soft">
      Your cells fragments and pieces, kept as cells writes them under <code>cells/</code>: Markdown files read by cells first, a bare <code>.cells</code> text made a piece. The
      <a href="#/cells">Cells</a> view lists them beside cells' seed.
    </p>
    <label class="file"><input type="file" accept=".md,.cells,text/markdown,text/plain" multiple disabled={session.busy || !session.library} onchange={addCells} /></label>
  </section>

  <section>
    <h2>Traces</h2>
    <p class="soft">
      Recordings of the wire, kept as they are under <code>traces/</code>: from the <a href="#/midi">MIDI log</a>, from the tap in a vendor's tool, or KO-Multitool's
      <code>ko133.trace/1</code> captures.
    </p>
    <label class="file"><input type="file" accept=".json,application/json" multiple disabled={session.busy || !session.library} onchange={addTraces} /></label>
  </section>

  <section>
    <h2>A library's archive</h2>
    <p class="soft">
      A whole library as one zip, from the app at another address (this browser keeps each address's library apart): what this library lacks is added, what it has is left as it is.
      Undo takes it out again.
    </p>
    <label class="file">
      <input
        type="file"
        accept=".zip,application/zip"
        disabled={session.busy || !session.library}
        onchange={(e) => {
          const input = e.currentTarget;
          const f = input.files?.[0];
          if (f) void takeLibrary(f).finally(() => (input.value = ''));
        }}
      />
    </label>
    <div class="cell-ui-row"><button disabled={session.busy || !session.library} onclick={exportLibrary}>Export this library</button></div>
  </section>

  <section>
    <h2>The EP-133</h2>
    <p class="soft">
      Its samples come in over USB from the device's page: connect MIDI, open the EP-133 under Devices, and pull. What the library holds already is not read again. Its samples are
      46,875 Hz; the composer makes them 48 kHz for a pack.
    </p>
    <div class="cell-ui-row"><button onclick={() => route.go('devices')}>Devices</button></div>
  </section>
</div>

<style>
  h2 {
    font-size: 1.05rem;
    margin: 1rem 0 0.5rem;
  }
  .cols {
    align-items: start;
  }
  section {
    border: 1px solid var(--line);
    background: var(--panel);
    padding: 0 var(--gap) var(--gap);
    min-width: 0;
  }
  label {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    margin: 0.5rem 0;
  }
  .text {
    flex: 1;
    min-width: 10rem;
  }
  .soft {
    color: var(--soft);
    font-size: 0.9em;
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
  .icon {
    display: flex;
    color: var(--k-static);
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
  .play {
    width: 44px;
    padding: 0;
  }
</style>
