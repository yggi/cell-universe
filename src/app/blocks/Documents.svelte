<script lang="ts">
  // A device's documents as its driver declares them (cell-universe#81, decision 087): each with its version and where the
  // maker serves it; Keep fetches it into the library where the maker's site lets this page, else opens it to be
  // downloaded and takes the downloaded file in. Nothing is fetched but on the person's click.
  import { documentFiles, documentPage, driverOf, type DeviceDocument, type DevicePage } from '../../core';
  import { sha256 } from '../../web/codec';
  import { change } from '../changes.svelte';
  import { pageHref } from '../route.svelte';
  import { now, session } from '../session.svelte';

  let { page }: { page: DevicePage } = $props();
  const docs = $derived(driverOf(page.driver)?.documents ?? []);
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
      // the maker's site refuses a page at another address: the person downloads it, then gives it here
      window.open(d.url, '_blank', 'noopener');
      waiting = { ...waiting, [d.id]: true };
      session.said = `${new URL(d.url).host} lets only a browser's own download fetch ${d.title}: download it in the tab just opened, then choose the file here.`;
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
          {:else}
            <button onclick={() => fetchIt(d)} title={d.fetchable ? 'Fetch it into the library' : 'Open it to download, then choose the file'}>Keep</button>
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
