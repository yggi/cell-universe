<script lang="ts">
  // Home (decision 017): the library at a glance. What it holds by kind, its devices and how they stand, what came in
  // last, what needs a look (an old format, pages that do not read, files kept twice).
  import { migrateLibrary, FORMAT, type DevicePage } from '../core';
  import { readBytes } from '../web/store';
  import { devices } from './devices.svelte';
  import { KIND_ORDER, KIND_PLURAL, lengthOf, seconds } from './kinds';
  import KindTag from './KindTag.svelte';
  import { route, viewOf } from './route.svelte';
  import { session } from './session.svelte';

  const library = $derived(session.library);
  const pages = $derived([...(library?.pages.values() ?? [])]);
  const counts = $derived(KIND_ORDER.filter((k) => k !== 'device').map((k) => [k, pages.filter((p) => p.kind === k).length] as const));
  const hours = $derived(pages.filter((p) => p.kind === 'recording').reduce((s, p) => s + (lengthOf(p) ?? 0), 0));
  const mine = $derived(pages.filter((p): p is DevicePage => p.kind === 'device'));
  const recent = $derived(
    pages
      .filter((p) => p.added && p.kind !== 'device')
      .sort((a, b) => b.added!.localeCompare(a.added!))
      .slice(0, 8),
  );
  const old = $derived(library?.format && library.format !== FORMAT);

  const upgrade = () =>
    session.task('Upgrading the library…', async () => {
      if (!session.store || !library) return;
      const texts: Record<string, string> = { 'universe.md': new TextDecoder().decode(await readBytes(session.store, 'universe.md')) };
      for (const name of library.pages.keys()) texts[`${name}.md`] = new TextDecoder().decode(await readBytes(session.store, `${name}.md`));
      const files = migrateLibrary(texts);
      await session.write(files);
      session.status = `The library is in ${FORMAT} now: ${files.length} page${files.length === 1 ? '' : 's'} rewritten, a line or two each.`;
    });
</script>

{#if !library}
  <p class="soft">{session.busy ? 'Opening the library…' : 'The library did not open.'}</p>
{:else}
  <header class="viewhead">
    <p class="label">{library.format ?? FORMAT} · {session.store?.label}{session.mirror ? ` · mirrored to ${session.mirror.folder.name}` : ''}</p>
    <h1>{library.name ?? 'Library'}</h1>
  </header>

  {#if old}
    <section class="alert">
      <p>
        <strong>This library is in {library.format}.</strong> It reads as it is. Upgrading writes {FORMAT}: a sample becomes a recording, a patch an instrument, a config data, a
        project, a set with slots or a snapshot a bundle, a set without slots a crate; `created` becomes `added`, and a page named in a link becomes its wiki link, so SilverBullet
        sees it (decision 012). A page changes by a line or two.
      </p>
      <button class="primary" disabled={session.busy} onclick={upgrade}>Upgrade the library</button>
    </section>
  {/if}

  <div class="meters">
    <button class="meter total" onclick={() => route.go('recordings')}>
      <span class="label">Pages</span>
      <span class="big num">{pages.length}</span>
      <span class="soft num">{hours ? `${seconds(hours)} of audio` : ''}</span>
    </button>
    {#each counts as [kind, n] (kind)}
      <button class="meter" class:zero={!n} onclick={() => route.go(viewOf(kind))}>
        <span class="head"><KindTag {kind} /><span class="label">{KIND_PLURAL[kind]}</span></span>
        <span class="big num">{n}</span>
      </button>
    {/each}
  </div>

  <div class="cols">
    <section>
      <h2 class="label">Devices <span class="num">{devices.found.length} online</span></h2>
      {#if mine.length}
        <ul class="list">
          {#each mine as d (d.name)}
            {@const on = devices.foundFor(d)}
            {@const last = devices.lastSnapshot(d)}
            <li>
              <span class="led" class:on></span>
              <a href="#/devices/{d.name}">{d.title}</a>
              <span class="soft num right">{last ? `read ${last.taken.slice(0, 10)}` : 'never read'}</span>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="soft">No device yet.</p>
      {/if}
      <div class="row">
        {#if devices.midi}<button onclick={() => route.go('devices')}>Devices</button>{:else}<button onclick={() => devices.connect()}>Connect MIDI</button>{/if}
      </div>
    </section>

    <section>
      <h2 class="label">Added last</h2>
      {#if recent.length}
        <ul class="list">
          {#each recent as p (p.name)}
            <li>
              <KindTag page={p} />
              <a href="#/{viewOf(p.kind)}/{p.name}">{p.title}</a>
              <span class="soft num right">{p.added!.slice(0, 10)}</span>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="soft">Nothing yet.</p>
      {/if}
      <div class="row">
        <button class="primary" onclick={() => route.go('import')}>⇣ Import</button>
        <button onclick={() => route.go('compose')}>▦ Compose a pack</button>
      </div>
    </section>
  </div>

  {#if library.problems.length || library.duplicates.size}
    <section class="health">
      <h2 class="label">Needs a look</h2>
      {#if library.problems.length}
        <p class="warn"><strong class="num">{library.problems.length}</strong> page{library.problems.length === 1 ? '' : 's'} could not be read:</p>
        <ul class="mono small">
          {#each library.problems.slice(0, 30) as p, i (i)}<li><code>{p.page}:{p.line}</code> {p.message}</li>{/each}
        </ul>
      {/if}
      {#if library.duplicates.size}
        <p><strong class="num">{library.duplicates.size}</strong> file{library.duplicates.size === 1 ? '' : 's'} kept twice: the same bytes on more than one page.</p>
        <ul class="small">
          {#each [...library.duplicates] as [hash, names] (hash)}<li><code>{hash.slice(7, 19)}…</code> {names.join(', ')}</li>{/each}
        </ul>
      {/if}
    </section>
  {/if}
{/if}

<style>
  .alert {
    border: 1px solid var(--accent);
    background: var(--accent-soft);
    padding: 0.9rem 1rem;
    margin-bottom: 1.25rem;
  }
  .alert p {
    margin: 0 0 0.75rem;
  }
  .meters {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    gap: 1px;
    background: var(--line);
    border: 1px solid var(--line);
  }
  .meter {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.55rem;
    min-height: 6rem;
    padding: 0.8rem 0.9rem;
    border: 0;
    border-radius: 0;
    background: var(--panel);
    text-align: left;
    font-weight: 400;
  }
  .meter:hover:not(:disabled) {
    background: var(--hover);
  }
  .meter.zero .big {
    color: var(--faint);
  }
  .total {
    background: var(--raise);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .big {
    font-size: 2rem;
    font-weight: 700;
    line-height: 1;
  }
  .cols {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    gap: var(--gap);
    margin-top: var(--gap);
  }
  section {
    border: 1px solid var(--line);
    background: var(--panel);
    padding: 0.9rem 1rem 1rem;
  }
  h2 {
    margin: 0 0 0.7rem;
    display: flex;
    justify-content: space-between;
  }
  h2 .num {
    color: var(--ok);
    letter-spacing: 0.04em;
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .list li {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    min-height: 34px;
    border-bottom: 1px solid var(--line);
    font-size: 0.9rem;
    min-width: 0;
  }
  .list a {
    color: var(--text);
    text-decoration: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .list a:hover {
    color: var(--accent);
  }
  .right {
    margin-left: auto;
    font-size: 0.78rem;
    flex: none;
  }
  .led {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--line-strong);
    flex: none;
  }
  .led.on {
    background: var(--ok);
    box-shadow: 0 0 6px var(--ok);
  }
  .row {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    margin-top: 0.8rem;
  }
  .health {
    margin-top: var(--gap);
  }
  .warn {
    color: var(--warn);
  }
  .small {
    font-size: 0.8rem;
    color: var(--soft);
  }
</style>
