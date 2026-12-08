<script lang="ts">
  // What a device runs (decisions 077 and 091): the release known and how, its chain from MIDI 1.0, what each release in
  // it lets the app do and how far that stands, the way back its maker gives, and the maker's page where its updater is.
  // Its line's releases as its maker announced them, the latest against what it runs, and each release's file kept in the
  // library on a click (cell-universe#81). Nothing here writes firmware: changing it is the maker's tool's (decision 004, #180).
  import { driverOf, firmwareKnown, releaseOf, releasePage, releaseFiles, releasesOf, updateFor, type DevicePage, type Release, type ReleaseFile } from '../../core';
  import { sha256 } from '../../web/codec';
  import { change } from '../changes.svelte';
  import { devices } from '../devices.svelte';
  import { chosen, fetchOrOpen, openedWords } from '../fetch-file';
  import { askFirmware } from '../pages.svelte';
  import { pageHref } from '../route.svelte';
  import { now, session } from '../session.svelte';

  let { page }: { page: DevicePage } = $props();
  const driver = $derived(driverOf(page.driver));
  const runs = $derived(driver ? firmwareKnown(driver, page, devices.live[page.name]?.state.firmware) : null);
  const update = $derived(driver && runs ? updateFor(driver, runs) : null);
  const releases = $derived(driver && runs ? releasesOf(driver, releaseOf(runs.release)?.line ?? '') : []);
  const keptAs = (r: Release) => session.library?.pages.get(releasePage(page.driver, r));
  const titleOf = (r: Release) => `${driver?.name ?? page.title} firmware ${r.version}`;
  const sizeOf = (f: ReleaseFile) => (f.size ? `${(f.size / 1e6).toFixed(1)} MB` : '');
  /** The releases opened to be downloaded by hand, waiting for their file. */
  let waiting = $state<Record<string, boolean>>({});

  const keep = (r: Release & { file: ReleaseFile }, bytes: Uint8Array, from?: string) =>
    change(`Keeping ${titleOf(r)}…`, async () => {
      const kept = await releaseFiles(page.driver, r, bytes, { sha256, added: now(), title: titleOf(r), ...(from ? { from } : {}) });
      return { say: `Kept ${titleOf(r)} in ${kept.name}; its maker's tool installs it.`, write: kept.files };
    });

  async function fetchIt(r: Release & { file: ReleaseFile }) {
    const got = await fetchOrOpen(r.file.url, driver?.support);
    if ('bytes' in got) return void (await keep(r, got.bytes));
    waiting = { ...waiting, [r.version]: true };
    session.said = openedWords(titleOf(r), r.file.url, got.opened);
  }

  async function takeIn(r: Release & { file: ReleaseFile }, input: HTMLInputElement) {
    const file = await chosen(input);
    if (file && (await keep(r, file.bytes, `downloaded by hand from ${r.file.url} as ${file.name}`))) waiting = { ...waiting, [r.version]: false };
  }
  const STANDING: Readonly<Record<string, string>> = { done: 'done', next: 'next', planned: 'planned', blocked: 'blocked' };
</script>

<section class="firmware">
  <dl>
    <dt>Runs</dt>
    <dd>
      {#if runs}<code>{runs.release}</code> <span class="soft">{runs.how}</span>{:else}<span class="soft">its driver names no firmware</span>{/if}
      <button onclick={() => askFirmware(page, driver?.firmware && driver.firmware.version !== 'unread' ? [driver.firmware.id] : [])}>Say which…</button>
    </dd>
    {#if driver?.firmware}
      <dt>Its line</dt>
      <dd><code>{driver.firmware.chain.join(' → ')}</code></dd>
    {/if}
    {#if update}
      <dt>Latest</dt>
      <dd>
        <span class:newer={update.newer}>{update.words}</span>
        {#if update.latest.notes}<a href={update.latest.notes} target="_blank" rel="noopener">its notes</a>{/if}
      </dd>
    {/if}
    <dt>Way back</dt>
    <dd>{driver?.recovery ?? 'not known'}</dd>
    <dt>Updated by</dt>
    <dd>
      {#if driver?.support}<a href={driver.support} target="_blank" rel="noopener">its maker’s page</a>
        <span class="soft">· its maker’s tool, never from here</span>{:else}<span class="soft">its maker’s tool</span>{/if}
    </dd>
  </dl>
  {#if releases.length}
    <h2 class="label">Releases <span class="num">{releases.length}</span></h2>
    <ul class="releases">
      {#each releases as r (r.version)}
        {@const kept = keptAs(r)}
        <li>
          <span class="what">
            <code>{r.version}</code>
            {#if r.changes}<span>
                {r.changes}{#if r.notes}{' '}<a href={r.notes} target="_blank" rel="noopener">its notes</a>{/if}
              </span>{/if}
            <span class="soft">{[r.date, r.file ? `${r.file.format.toUpperCase()} ${sizeOf(r.file)}`.trim() : '', r.seen].filter(Boolean).join(' · ')}</span>
          </span>
          {#if kept}
            <a href={pageHref(kept)}>kept</a>
          {:else if r.file && waiting[r.version]}
            {@const file = r.file}
            {@const id = `release-${r.version}`}
            <input {id} type="file" accept={`.${file.format}`} onchange={(e) => takeIn({ ...r, file }, e.currentTarget)} hidden />
            <button onclick={() => document.getElementById(id)?.click()}>Choose the file</button>
          {:else if r.file}
            {@const file = r.file}
            <button onclick={() => fetchIt({ ...r, file })} title="Fetch its file into the library; else open it to download. Kept, not flashed.">Keep</button>
          {:else}
            <span class="soft">no file served{r.by ? `: ${r.by}` : ''}</span>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  {#if driver?.capabilities.length}
    <h2 class="label">What it lets the app do</h2>
    <ul>
      {#each driver.capabilities as c, i (i)}
        <li class:done={c.standing === 'done'}>
          <span class="mark">{c.standing === 'done' ? '✓' : '·'}</span>
          <span class="what">{c.what}</span>
          <span class="soft">{STANDING[c.standing]} · {c.via}</span>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .firmware {
    display: grid;
    gap: 0.8rem;
  }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 0.4rem 1rem;
    margin: 0;
    align-items: baseline;
  }
  dt {
    font: 0.72rem var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--soft);
  }
  dd {
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: baseline;
  }
  h2 {
    margin: 0;
  }
  .newer {
    color: var(--accent);
  }
  .releases li {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 44px;
  }
  .releases .what {
    flex: 1;
    display: grid;
    min-width: 0;
  }
  .releases .what .soft {
    grid-column: auto;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--line);
  }
  li {
    display: grid;
    grid-template-columns: 1.2rem 1fr;
    padding: 0.35rem 0.25rem;
    border-bottom: 1px solid var(--line);
    font-size: 0.88rem;
  }
  li .soft {
    grid-column: 2;
    font-size: 0.78rem;
  }
  .done .mark {
    color: var(--text);
  }
</style>
