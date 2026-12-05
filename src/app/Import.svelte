<script lang="ts">
  // Bringing things into the library: a Circuit Tracks pack split into its parts, WAV files as samples, the EP-133 later.
  import { packPages, readPack, readWavInfo, samplePages, scorePages, slug, type LibraryFile, type Pack } from '../core';
  import { inflate, sha256 } from '../web/codec';
  import { play } from './audio';
  import { route } from './route.svelte';
  import { now, session } from './session.svelte';

  let pack = $state<Pack | null>(null);
  let packFile = $state('');
  let folder = $state('sounds/imported');
  let scoreFolder = $state('scores/imported');
  let scoreKind = $state<'score' | 'snippet'>('score');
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
        session.status = '';
        return;
      }
      pack = read;
      packFile = file.name;
      session.status = `${file.name}: ${count(read.samples)} samples, ${count(read.patches)} patches, ${count(read.projects)} projects.`;
      session.problems = read.warnings;
    });

  const addPack = () =>
    session.task('Adding the pack to the library…', async () => {
      if (!pack) return;
      const s = slug(pack.name, 'pack');
      const files = await packPages(pack, { slug: s, sha256, created: now(), source: packFile });
      await session.write(files);
      session.status = `Added ${pack.name}: ${files.length} files.`;
      pack = null;
      route.go('sets', `sets/${s}`);
    });

  const addWavs = (e: Event) =>
    session.task('Importing samples…', async () => {
      const input = e.currentTarget as HTMLInputElement;
      const known = new Set([...(session.library?.pages.values() ?? [])].flatMap((p) => ('hash' in p && p.hash ? [p.hash] : [])));
      const files: LibraryFile[] = [];
      const skipped: string[] = [];
      const problems: string[] = [];
      const dir = folder
        .split('/')
        .map((p) => slug(p, 'samples'))
        .join('/');
      for (const f of input.files ?? []) {
        const got = await samplePages({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }, { dir, sha256, created: now(), tags: ['imported'] });
        if ('problem' in got) problems.push(got.problem);
        else if (known.has(got.hash)) skipped.push(f.name);
        else {
          known.add(got.hash);
          files.push(...got.files);
        }
      }
      if (files.length) await session.write(files);
      input.value = '';
      session.status = `Imported ${files.length / 2} sound${files.length === 2 ? '' : 's'}${skipped.length ? `; ${skipped.length} already in the library` : ''}.`;
      session.problems = problems;
    });

  const addMidi = (e: Event) =>
    session.task('Importing MIDI files…', async () => {
      const input = e.currentTarget as HTMLInputElement;
      const known = new Set([...(session.library?.pages.values() ?? [])].flatMap((p) => ('hash' in p && p.hash ? [p.hash] : [])));
      const files: LibraryFile[] = [];
      const problems: string[] = [];
      let skipped = 0;
      const dir = scoreFolder
        .split('/')
        .map((p) => slug(p, 'scores'))
        .join('/');
      for (const f of input.files ?? []) {
        const got = await scorePages({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }, { dir, sha256, created: now(), tags: ['imported'], kind: scoreKind });
        if ('problem' in got) problems.push(got.problem);
        else if (known.has(got.hash)) skipped++;
        else {
          known.add(got.hash);
          files.push(...got.files);
        }
      }
      if (files.length) await session.write(files);
      input.value = '';
      session.status = `Imported ${files.length / 2} MIDI file${files.length === 2 ? '' : 's'} as ${scoreKind}s${skipped ? `; ${skipped} already in the library` : ''}.`;
      session.problems = problems;
    });
</script>

<div class="cols">
  <section>
    <h2>A Circuit Tracks pack</h2>
    <p class="soft">A <code>.circuittrackspack</code> from Novation Components: its samples, patches and projects become pages, and a set keeps them in their slots.</p>
    <label class="file"><input type="file" accept=".circuittrackspack,application/zip" disabled={session.busy} onchange={openPack} /></label>
    {#if pack}
      <div class="row">
        <strong>{pack.name}</strong><span class="chip">{pack.color}</span>
        <button disabled={session.busy || !session.library} onclick={addPack}>{session.library ? 'Add to the library' : 'Open a library first'}</button>
      </div>
      <h3>Samples</h3>
      <ul class="slots">
        {#each pack.samples as s, i (i)}
          {#if s}<li>
              <span class="slot">{i}</span><span class="name">{s.name}</span><span class="soft">{seconds(s.wav)}</span>
              <button class="play" aria-label="Play {s.name}" onclick={() => play(s.wav)}>▶</button>
            </li>{/if}
        {/each}
      </ul>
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
    <h2>MIDI files</h2>
    <p class="soft">Standard MIDI files, kept as they are: a score to play through any instrument, or a snippet (a motif, a bassline).</p>
    <label>Into the folder <input class="text" bind:value={scoreFolder} /></label>
    <label>As <select bind:value={scoreKind}><option value="score">scores</option><option value="snippet">snippets</option></select></label>
    <label class="file"><input type="file" accept=".mid,.midi,audio/midi,audio/x-midi" multiple disabled={session.busy || !session.library} onchange={addMidi} /></label>
  </section>

  <section>
    <h2>The EP-133</h2>
    <p class="soft">
      Found and identified on the Devices view. Its samples, read over USB into the library, wait on ep133-sysex at a tag (<a
        href="https://github.com/yggi/cell-universe/issues/3"
        target="_blank"
        rel="noreferrer"
      >
        cell-universe#3
      </a>). Its samples are 46,875 Hz; the composer makes them 48 kHz for a pack.
    </p>
  </section>
</div>

<style>
  .cols {
    display: grid;
    gap: var(--gap);
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
    align-items: start;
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
  label {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    margin: 0.5rem 0;
  }
  .file input {
    min-height: 44px;
  }
  select {
    min-height: 44px;
    font: inherit;
    border-radius: 6px;
    border: 1px solid var(--line);
    background: Canvas;
    color: inherit;
  }
  .text {
    min-height: 44px;
    font: inherit;
    padding: 0 0.5rem;
    border-radius: 6px;
    border: 1px solid var(--line);
    background: Canvas;
    color: inherit;
    flex: 1;
  }
  .soft {
    color: var(--soft);
    font-size: 0.9em;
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
  .play {
    width: 44px;
    padding: 0;
  }
</style>
