<script lang="ts">
  // The right pane (decision 017): what the open page is and what it touches. Its kind, path and tags; its file to
  // download; the crates and packs it is in, to put it in or take it out; its links both ways; its frontmatter. With no
  // page open, the open view's own context: what the kind is, the MIDI connection and the drivers, where the library lives.
  import { compositionOf, isItem, isSnapshot, linksOf, PACK_LAYOUT, rewrite, usages, ITEM_KINDS, STREAMS, type BundlePage, type CratePage, type LibraryPage } from '../core';
  import { readBytes } from '../web/store';
  import { downloadFile, downloadPage, inCrate, inPack, makeCrate, packSlotsFor } from './edits.svelte';
  import Drivers from './Drivers.svelte';
  import { devices } from './devices.svelte';
  import { KIND_PLURAL } from './kinds';
  import KindTag from './KindTag.svelte';
  import { ABOUT, route, VIEWS, viewOf } from './route.svelte';
  import { notify } from './notify.svelte';
  import { session } from './session.svelte';
  import Storage from './Storage.svelte';
  import TagEditor from './TagEditor.svelte';
  import TagSuggest from './TagSuggest.svelte';
  import { measurable, suggester } from './suggest.svelte';
  import { askDelete, duplicate, retitle } from './pages.svelte';
  import { askBundle, askMove, askNewBundle } from './organize.svelte';
  import { composer } from './composer.svelte';
  import { dialogs } from './dialogs.svelte';
  import { askNote } from './pages.svelte';
  import { heldBy, ownerOf } from './places';
  import Properties from './Properties.svelte';

  const library = $derived(session.library);
  const page = $derived(route.page ? library?.pages.get(route.page) : undefined);
  const all = $derived([...(library?.pages.values() ?? [])]);
  const crates = $derived(all.filter((p): p is CratePage => p.kind === 'crate').sort((a, b) => a.title.localeCompare(b.title)));
  const packs = $derived(all.filter((p): p is BundlePage => p.kind === 'bundle' && p.layout === PACK_LAYOUT));
  const fits = $derived(page ? packSlotsFor(page) : []);
  const used = $derived(library && page ? (usages(library).get(page.name) ?? []) : []);
  const outgoing = $derived(page ? linksOf(page) : []);
  const incoming = $derived(
    page
      ? all.flatMap((p) =>
          linksOf(p)
            .filter((l) => l.page === page.name && !(p.kind === 'crate' && l.key === 'members') && !(p.kind === 'bundle' && l.key === 'slots'))
            .map((l) => ({ key: l.key, from: p })),
        )
      : [],
  );
  const href = (name: string) => `#/${viewOf(library?.pages.get(name)?.kind ?? '')}/${name}`;
  const titleOf = (name: string) => library?.pages.get(name)?.title ?? name;
  const hasFile = $derived(!!page && 'attachment' in page && !!page.attachment);
  const view = $derived(VIEWS.find((v) => v.id === route.view));

  let crateName = $state('');
  let renaming = $state<string | null>(null);
  const rename = async (p: LibraryPage) => {
    const t = renaming?.trim();
    renaming = null;
    if (t && t !== p.title) await retitle(p, t);
  };
  const del = (p: LibraryPage) => void askDelete(p);

  const CHOICES = ITEM_KINDS.flatMap((k) => (k === 'processor' ? STREAMS.map((s) => `${k} ${s}`) : [k]));
  const choice = $derived(page && isItem(page) ? (page.kind === 'processor' ? `processor ${page.stream}` : page.kind) : '');
  const reclassify = (p: LibraryPage, e: Event) =>
    session.task('Changing its kind…', async () => {
      const [kind, stream] = (e.currentTarget as HTMLSelectElement).value.split(' ') as [string, string | undefined];
      if (!session.store) return;
      const text = new TextDecoder().decode(await readBytes(session.store, `${p.name}.md`));
      let next = rewrite(text, 'kind', () => kind, 'kind', kind);
      if (next !== undefined && stream) next = rewrite(next, 'stream', () => stream, 'stream', stream) ?? next;
      if (next === undefined) throw new Error(`${p.name}.md could not be rewritten`);
      await session.write([{ path: `${p.name}.md`, data: next }]);
      session.status = `${p.title} is now a ${kind}.`;
      route.go(viewOf(kind), p.name);
    });
  /** What can be done from the open view: making and bringing in, where it belongs (decision 032). */
  const doing = $derived.by(() => {
    const out: { label: string; run: () => unknown; primary?: boolean }[] = [];
    const v = route.view;
    const importing = { label: '⇣ Import files', run: () => route.go('import') };
    const recording = { label: '● Record', run: () => route.go('record') };
    const composing = { label: '▦ Compose a pack', run: () => route.go('compose') };
    if (v === 'overview') out.push({ ...importing, primary: true }, recording, composing);
    if (v === 'recordings') out.push({ ...importing, primary: true }, recording, { label: '✦ Suggest tags', run: () => (route.go('recordings'), (suggester.open = true)) });
    if (v === 'scores') out.push({ ...importing, primary: true });
    if (v === 'bundles') out.push({ ...composing, primary: true }, { label: '+ Bundle', run: () => askNewBundle() });
    if (v === 'crates' || v === 'overview') out.push({ label: '+ Crate', run: newCrate });
    if (v === 'data' || v === 'overview') out.push({ label: '+ Note', run: () => askNote() });
    if (v === 'devices') out.push({ label: '⇄ MIDI log', run: () => route.go('midi') });
    if (v === 'midi') out.push({ label: '⏚ Devices', run: () => route.go('devices') });
    return out;
  });
  async function newCrate(): Promise<void> {
    const t = await dialogs.text({ title: 'A new crate', label: 'Title', placeholder: 'Favourites', confirm: 'Make' });
    if (t) await makeCrate(t, []);
  }
  const composable = $derived(
    page?.kind === 'bundle' && (page.layout === PACK_LAYOUT || (page.layout === undefined && page.device === undefined && Object.keys(page.slots).length > 0)),
  );
  async function compose(p: BundlePage): Promise<void> {
    if (composer.dirty && composer.current.bundle !== p.name) {
      const yes = await dialogs.ask({
        title: 'Leave the pack being composed?',
        body: `${composer.current.title} has changes not saved; opening ${p.title} sets them aside.`,
        confirm: 'Open',
        danger: true,
      });
      if (!yes) return;
    }
    if (composer.current.bundle !== p.name || !composer.dirty) composer.set(compositionOf(p), false);
    route.go('compose');
  }
  const owner = $derived(page && library ? ownerOf(page, library.pages) : undefined);
  const held = $derived(page?.kind === 'device' ? heldBy(page, all) : undefined);
  const copy = (t: string) => navigator.clipboard?.writeText(t).then(() => notify(`Copied ${t}`, 'info'));
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'F2' && page && !session.busy && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
      e.preventDefault();
      renaming = page.title;
    }
  }}
/>

<aside class="context" aria-label="Context">
  {#if page}
    <section>
      <h2 class="label">Item</h2>
      <div class="ident">
        <KindTag {page} big />
        <div>
          {#if renaming !== null}
            <!-- svelte-ignore a11y_autofocus -->
            <input
              class="retitle"
              bind:value={renaming}
              aria-label="Title"
              autofocus
              onkeydown={(e) => {
                if (e.key === 'Enter') rename(page);
                if (e.key === 'Escape') renaming = null;
              }}
              onblur={() => rename(page)}
            />
          {:else}
            <button class="title ghost" title="Rename (F2)" onclick={() => (renaming = page.title)}>{page.title}</button>
          {/if}
          <button class="path ghost" title="Copy the path" onclick={() => copy(`${page.name}.md`)}>{page.name}.md</button>
        </div>
      </div>
      <dl class="facts">
        {#if isItem(page)}
          <dt>Kind</dt>
          <dd>
            <select value={choice} onchange={(e) => reclassify(page, e)} disabled={session.busy} aria-label="Kind">
              {#each CHOICES as k (k)}<option value={k}>{k}</option>{/each}
            </select>
          </dd>
          {#if page.engine}<dt>Engine</dt>
            <dd>{page.engine}</dd>{/if}
          {#if page.format}<dt>Format</dt>
            <dd>{page.format}</dd>{/if}
        {:else}
          <dt>Kind</dt>
          <dd>{isSnapshot(page) ? 'snapshot (bundle)' : page.kind}</dd>
          {#if page.kind === 'bundle' && page.layout}<dt>Layout</dt>
            <dd>{page.layout}</dd>{/if}
          {#if page.kind === 'device'}<dt>Driver</dt>
            <dd>{page.driver}</dd>{/if}
        {/if}
        {#if page.added}<dt>Added</dt>
          <dd>{page.added.slice(0, 10)}</dd>{/if}
        {#if page.source && 'text' in page.source}<dt>Source</dt>
          <dd>{page.source.text}</dd>{/if}
      </dl>
      <TagEditor {page} />
      {#if measurable(page)}<TagSuggest {page} />{/if}
    </section>

    {#if owner || held || composable}
      <section>
        <h2 class="label">{page.kind === 'device' ? 'Holds' : 'Belongs to'}</h2>
        {#if owner}
          <p><span class="key">device</span> <a href="#/devices/{owner.name}">{owner.title}</a></p>
        {/if}
        {#if held}
          <ul class="links">
            <li><span class="key">bundles</span><span class="num">{held.bundles.length}</span></li>
            <li>
              <span class="key">snapshots</span><span class="num">{held.snapshots.length}</span>{#if held.snapshots[0]}<a href={href(held.snapshots[0].name)}>the latest</a>{/if}
            </li>
            <li><span class="key">instruments</span><span class="num">{held.instruments.length}</span></li>
          </ul>
          <p class="soft small">Listed under the device in the tree.</p>
          <div class="actions"><button onclick={() => route.go('midi')}>⇄ MIDI log</button></div>
        {/if}
        {#if composable && page.kind === 'bundle'}
          <div class="actions"><button class="primary" onclick={() => compose(page)} disabled={session.busy}>▦ Open in the composer</button></div>
        {/if}
      </section>
    {/if}

    <section>
      <h2 class="label">Export</h2>
      <div class="actions">
        {#if hasFile}<button onclick={() => downloadFile(page)} disabled={session.busy}>⇣ File</button>{/if}
        <button onclick={() => downloadPage(page)} disabled={session.busy}>⇣ Page</button>
      </div>
    </section>

    <section>
      <h2 class="label">Page</h2>
      <div class="actions">
        <button onclick={() => (renaming = page.title)} disabled={session.busy}>Rename</button>
        <button onclick={() => askMove(page)} disabled={session.busy} title="Its name: the folder and file it is kept in">Move…</button>
        <button
          onclick={() => duplicate(page)}
          disabled={session.busy || hasFile}
          title={hasFile ? 'A page with a file of its own is copied by importing the file again' : 'A copy beside it'}
        >
          Duplicate
        </button>
        <button class="danger" onclick={() => del(page)} disabled={session.busy}>Delete…</button>
      </div>
    </section>

    {#if page.kind !== 'device' && !isSnapshot(page)}
      <section>
        <h2 class="label">Crates</h2>
        {#if crates.filter((c) => c.name !== page.name).length}
          <ul class="toggles">
            {#each crates.filter((c) => c.name !== page.name) as c (c.name)}
              {@const on = c.members.includes(page.name)}
              <li>
                <button class="toggle" aria-pressed={on} disabled={session.busy} onclick={() => inCrate(c.name, page.name, !on)}>
                  <span class="box">{on ? '■' : ''}</span>
                  <span class="t">{c.title}</span>
                  <span class="n num">{c.members.length}</span>
                </button>
              </li>
            {/each}
          </ul>
        {/if}
        <form
          class="make"
          onsubmit={(e) => {
            e.preventDefault();
            if (crateName.trim()) makeCrate(crateName.trim(), [page.name]).then(() => (crateName = ''));
          }}
        >
          <input placeholder="New crate with this" bind:value={crateName} aria-label="A new crate's title" />
          <button disabled={session.busy || !crateName.trim()}>+</button>
        </form>
        <button class="more" onclick={() => askBundle([page.name])} disabled={session.busy}>Put in a bundle…</button>
      </section>

      {#if fits.length && packs.length}
        <section>
          <h2 class="label">Packs</h2>
          <ul class="toggles">
            {#each packs as b (b.name)}
              {@const on = Object.values(b.slots).some((l) => l.includes(page.name))}
              <li>
                <button class="toggle" aria-pressed={on} disabled={session.busy} onclick={() => inPack(b, page, !on)}>
                  <span class="box">{on ? '■' : ''}</span>
                  <span class="t">{b.title}</span>
                  <span class="n">{fits[0]}</span>
                </button>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
    {/if}

    {#if outgoing.length || incoming.length || used.length}
      <section>
        <h2 class="label">Links</h2>
        <ul class="links">
          {#each outgoing.filter((l) => !['members', 'slots'].includes(l.key)) as l, i (i)}
            <li><span class="key">{l.key} →</span><a href={href(l.page)}>{titleOf(l.page)}</a></li>
          {/each}
          {#each used as u (u)}
            <li><span class="key">in ←</span><a href={href(u)}>{titleOf(u)}</a></li>
          {/each}
          {#each incoming as l, i (i)}
            <li><span class="key">{l.key} ←</span><a href={href(l.from.name)}>{l.from.title}</a></li>
          {/each}
        </ul>
        {#if outgoing.some((l) => ['members', 'slots'].includes(l.key))}
          <p class="soft small">Holds {new Set(outgoing.filter((l) => ['members', 'slots'].includes(l.key)).map((l) => l.page)).size} pages: shown in the view.</p>
        {/if}
      </section>
    {/if}

    <section>
      <h2 class="label">Properties</h2>
      <Properties {page} />
    </section>
  {:else}
    {#if doing.length}
      <section>
        <h2 class="label">Do</h2>
        <div class="actions">
          {#each doing as d (d.label)}<button class:primary={d.primary} onclick={d.run} disabled={session.busy && d.label.startsWith('+')}>{d.label}</button>{/each}
        </div>
      </section>
    {/if}
    {#if route.view === 'devices'}
      <section>
        <h2 class="label">MIDI</h2>
        {#if devices.midi}
          <p><span class="led on"></span><strong>Connected</strong></p>
          <p class="soft small">
            Reading a device sends only what its maker documents, or what its maker's own tool was recorded sending; nothing is written to a device (decision 004).
          </p>
          <button onclick={() => devices.scan()}>Look again</button>
        {:else}
          <p><span class="led"></span><strong>Not connected</strong></p>
          <button class="primary" onclick={() => devices.connect()}>Connect MIDI</button>
          {#if devices.error}<p class="warn small">{devices.error}</p>{/if}
        {/if}
      </section>
      <section>
        <h2 class="label">Drivers</h2>
        <Drivers />
      </section>
    {:else if route.view === 'overview'}
      <section>
        <h2 class="label">Where it lives</h2>
        <Storage />
      </section>
    {:else if route.view === 'midi'}
      <section>
        <h2 class="label">Named controls</h2>
        <p class="soft small">
          A message's channel and number, known by a name: a driver names what its vendor documents; the rest you learn, and the name is kept on the device's page (<code>
            controls:
          </code>).
        </p>
        <p class="soft small">A learned name is shown in green and wins over a driver's. A setup will route by these names.</p>
      </section>
      <section>
        <h2 class="label">Traces</h2>
        <p class="soft small">
          A recording of the wire, both ways, kept as a <code>.midi-trace.json</code> under <code>traces/</code>: what a fact about a device can name as its source.
        </p>
      </section>
    {:else if route.view === 'record'}
      <section>
        <h2 class="label">Record</h2>
        <p class="soft small">Open an input, set the gain and the trigger on the meter, and watch a take start and end in preview; arm it, and the next take is kept.</p>
        <p class="soft small">A take is kept raw, as the input gave it; its gain goes in the page's recipe, and the sample editor trims it on a clone.</p>
      </section>
    {:else if route.view === 'tags'}
      <section>
        <h2 class="label">Tags</h2>
        <p class="soft small">A tag is a word in a page's frontmatter (<code>tags: [a, b]</code>), kept lower case, its words joined by <code>-</code>.</p>
        <p class="soft small">Add one in a page's context; rename one or take it off every page from its own view here.</p>
      </section>
    {:else if view && 'kinds' in view}
      <section>
        <h2 class="label">{view.label}</h2>
        {#each view.kinds as k (k)}
          <p class="about"><KindTag kind={k} /> <span>{ABOUT[k] ?? KIND_PLURAL[k]}</span></p>
        {/each}
        <p class="soft small">Pick one in the tree or the table to see it here.</p>
      </section>
    {:else}
      <section>
        <h2 class="label">{view?.label ?? ''}</h2>
        <p class="soft small">
          {route.view === 'compose'
            ? 'Drag pages from the tree or the list into the slots; a pack is saved as a bundle, then built as a file.'
            : 'Files come in as pages beside their attachments; nothing is changed in them.'}
        </p>
      </section>
    {/if}
  {/if}
</aside>

<style>
  .context {
    display: flex;
    flex-direction: column;
    min-height: 100%;
  }
  section {
    padding: 0.9rem 1rem 1rem;
    border-bottom: 1px solid var(--line);
  }
  h2 {
    margin: 0 0 0.7rem;
  }
  p {
    margin: 0 0 0.5rem;
  }
  .ident {
    display: flex;
    gap: 0.7rem;
    align-items: flex-start;
  }
  .ident > div {
    min-width: 0;
  }
  .title {
    font-weight: 700;
    font-size: 1.05rem;
    margin: 0;
    padding: 0;
    min-height: 0;
    text-align: left;
    overflow-wrap: anywhere;
    cursor: text;
  }
  .title:hover:not(:disabled) {
    background: none;
    color: var(--accent);
  }
  .retitle {
    width: 100%;
    font-weight: 700;
    font-size: 1rem;
  }
  .danger:hover:not(:disabled) {
    color: var(--warn);
    border-color: var(--warn);
  }
  .path {
    min-height: 0;
    padding: 0;
    font: 400 0.75rem var(--mono);
    color: var(--soft);
    text-align: left;
    overflow-wrap: anywhere;
  }
  .path:hover:not(:disabled) {
    background: none;
    color: var(--accent);
  }
  .facts {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 0.35rem 0.9rem;
    margin: 0.8rem 0 0;
    font-size: 0.85rem;
    align-items: center;
  }
  dt {
    color: var(--faint);
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  dd select {
    width: 100%;
    min-height: 30px;
  }
  .actions {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .toggle {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    border: 0;
    background: transparent;
    min-height: 32px;
    padding: 0 0.25rem;
    font-weight: 500;
    text-align: left;
  }
  .box {
    width: 14px;
    height: 14px;
    border: 1px solid var(--line-strong);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    line-height: 1;
    color: var(--accent);
    flex: none;
  }
  .toggle[aria-pressed='true'] .box {
    border-color: var(--accent);
  }
  .t {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .n {
    color: var(--faint);
    font-size: 0.75rem;
  }
  .more {
    margin-top: 0.5rem;
    min-height: 30px;
    font-size: 0.82rem;
  }
  .make {
    display: flex;
    gap: 0.35rem;
    margin-top: 0.5rem;
  }
  .make input {
    flex: 1;
    min-width: 0;
    min-height: 32px;
  }
  .make button {
    min-height: 32px;
  }
  .links li {
    display: flex;
    gap: 0.5rem;
    min-height: 28px;
    align-items: center;
    font-size: 0.875rem;
  }
  .key {
    font: 0.72rem var(--mono);
    color: var(--faint);
    min-width: 4.5rem;
  }
  .links a {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .small {
    font-size: 0.8rem;
  }
  .warn {
    color: var(--warn);
  }
  .about {
    display: flex;
    gap: 0.6rem;
    align-items: flex-start;
    font-size: 0.875rem;
    color: var(--soft);
  }
  .led {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--faint);
    margin-right: 0.5rem;
  }
  .led.on {
    background: var(--ok);
    box-shadow: 0 0 6px var(--ok);
  }
  @media (pointer: coarse) {
    .toggle {
      min-height: 44px;
    }
  }
</style>
