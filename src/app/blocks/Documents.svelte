<script lang="ts">
  // A device's documents as its driver declares them (cell-universe#81, decisions 087 and 090): each with its version and
  // where the maker serves it. Keep tries, in order: the file fetched straight into the library (whatever was seen of the
  // maker's server, since only this browser's own network says); the document opened, to be downloaded and taken in; and
  // where it won't open, the maker's page for the device, where its documents are listed. Nothing is fetched but on a click.
  import { documentFiles, documentPage, driverOf, type DeviceDocument, type DevicePage } from '../../core';
  import { sha256 } from '../../web/codec';
  import { change } from '../changes.svelte';
  import { pageHref } from '../route.svelte';
  import { now, session } from '../session.svelte';

  let { page }: { page: DevicePage } = $props();
  const driver = $derived(driverOf(page.driver));
  const docs = $derived(driver?.documents ?? []);
  /** Where a document is looked for when its own address fails: the page listing it, else the maker's page for the device. */
  const lookup = (d: DeviceDocument) => d.listed ?? driver?.support;
  const keptAs = (d: DeviceDocument) => session.library?.pages.get(documentPage(page.driver, d));
  /** The documents opened to be downloaded by hand, waiting for their file. */
  let waiting = $state<Record<string, boolean>>({});

  const keep = (d: DeviceDocument, bytes: Uint8Array, from?: string) =>
    change(`Keeping ${d.title}…`, async () => {
      const kept = await documentFiles(page.driver, d, bytes, { sha256, added: now(), ...(from ? { from } : {}) });
      return { say: `Kept ${d.title} in ${kept.name}.`, write: kept.files };
    });

  async function fetchIt(d: DeviceDocument) {
    try {
      const res = await fetch(d.url, { mode: 'cors' });
      if (!res.ok) throw new Error(`${res.status}`);
      await keep(d, new Uint8Array(await res.arrayBuffer()));
    } catch {
      // refused (the maker's server, a proxy, the network): the document opened to be downloaded, else the maker's page
      // without `noopener`, whose window.open answers null either way: whether it opened is the question
      const tab = window.open(d.url, '_blank');
      if (tab) tab.opener = null;
      const there = tab ? undefined : lookup(d);
      if (there) window.open(there, '_blank');
      waiting = { ...waiting, [d.id]: true };
      session.said = tab
        ? `${d.title} could not be fetched here: download it in the tab just opened, then choose the file.`
        : there
          ? `${d.title} would not open: look for it on its maker's page, then choose the downloaded file.`
          : `${d.title} could not be fetched or opened: ${d.url}`;
    }
  }

  async function takeIn(d: DeviceDocument, input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (await keep(d, new Uint8Array(await file.arrayBuffer()), `downloaded by hand from ${d.url} as ${file.name}`)) waiting = { ...waiting, [d.id]: false };
  }
</script>

{#if docs.length}
  <section>
    <h2 class="label">Documents <span class="num">{docs.length}</span></h2>
    <ul>
      {#each docs as d (d.id)}
        {@const kept = keptAs(d)}
        <li>
          <div class="what">
            {#if kept}<a href={pageHref(kept)}>{d.title}</a>{:else}<a href={d.url} target="_blank" rel="noopener">{d.title}</a>{/if}
            <span class="soft">{[d.kind === 'midi' ? 'MIDI' : d.kind, d.version, d.format.toUpperCase()].filter(Boolean).join(' · ')}</span>
          </div>
          {#if kept}
            <span class="soft">kept</span>
          {:else if waiting[d.id]}
            {@const id = `doc-${d.id}`}
            <input
              {id}
              type="file"
              accept={d.format === 'pdf' ? 'application/pdf,.pdf' : d.format === 'txt' ? 'text/plain,.txt' : '.html,.htm,.pdf'}
              onchange={(e) => takeIn(d, e.currentTarget)}
              hidden
            />
            <button onclick={() => document.getElementById(id)?.click()}>Choose the file</button>
            {#if lookup(d)}<a class="soft" href={lookup(d)} target="_blank" rel="noopener" title="Where its maker lists its documents">Maker’s page</a>{/if}
          {:else}
            <button onclick={() => fetchIt(d)} title="Fetch it into the library; else open it to download">Keep</button>
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  h2 {
    margin: 0 0 0.4rem;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--line);
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 44px;
    border-bottom: 1px solid var(--line);
    padding: 0.25rem;
  }
  .what {
    flex: 1;
    display: grid;
    min-width: 0;
  }
  .what .soft {
    font-size: 0.78rem;
  }
</style>
