<script lang="ts">
  // This computer's Manage › Device (decision 150): its driver, what this browser offers it (decision 078's APIs, each
  // with what it is for here), its layers each with whether this browser can do it (decision 149), and where the library
  // is kept here. It has no page to delete and nothing to read: what the Drivers view showed of it, gathered.
  import { engineOf, HOST_APIS, HOST_WORDS, LOCAL_DRIVER, LOCAL_LAYERS, unmet } from '../../core';
  import Brings from './Brings.svelte';
  import { readHost } from '../../web/local/host';
  import { hrefOf } from '../route.svelte';
  import Dot from '../../ui/Dot.svelte';
  import Section from '../../ui/Section.svelte';

  const host = readHost();
  /** What each of its layers brings to a library (#272): an engine's pages, its audition scores. */
  const brings = LOCAL_LAYERS.flatMap((l) => {
    const pages = l.gives.brings ?? [];
    if (!pages.length) return [];
    const engine = l.id.startsWith('engine:') ? engineOf(l.id.slice('engine:'.length)) : undefined;
    return [{ id: l.id, title: engine?.label ?? l.capability?.what ?? l.id, sub: engine ? 'engine' : 'layer', pages }];
  });
</script>

<div class="host">
  <Section title="Its driver" level={3}>
    <p class="line"><b>{LOCAL_DRIVER.name}</b><code class="soft">{LOCAL_DRIVER.id}</code><span class="soft">{host.browser} · {host.platform}{host.touch ? ', touch' : ''}</span></p>
  </Section>
  <Section title="What this browser offers" count={HOST_APIS.filter((a) => host.apis[a]).length} level={3}>
    {#each HOST_APIS as a (a)}
      <p class="line api">
        <Dot tone={host.apis[a] ? 'on' : 'off'} /><b>{HOST_WORDS[a].label}</b><span class="soft">{HOST_WORDS[a].for}</span><span class="grow"></span><span>
          {host.apis[a] ? 'yes' : 'no'}
        </span>
      </p>
    {/each}
  </Section>
  <Section title="Its layers" count={LOCAL_LAYERS.length} level={3}>
    {#each LOCAL_LAYERS as l (l.id)}
      {@const lacks = unmet(l.capability?.needs, host)}
      <p class="line">
        <Dot tone={lacks.length ? 'look' : 'on'} /><code>{l.id}</code><span>{l.capability?.what ?? ''}</span><span class="grow"></span>
        {#if lacks.length}<span class="soft">needs {lacks.join(', ')}</span>{/if}
      </p>
    {/each}
  </Section>
  {#if brings.length}
    <Section title="What it brings" count={brings.reduce((n, b) => n + b.pages.length, 0)} level={3}>
      <div class="brings">
        {#each brings as b (b.id)}<Brings title={b.title} sub={b.sub} pages={b.pages} />{/each}
      </div>
    </Section>
  {/if}
  <p class="soft small">Where the library is kept here: <a href={hrefOf('settings')}>Settings</a> · what it is doing: the system tab.</p>
</div>

<style>
  .host {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    overflow: auto;
    min-height: 0;
  }
  .line {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    margin: 0.3rem 0;
    flex-wrap: wrap;
  }
  .grow {
    flex: 1;
  }
  .brings {
    display: grid;
    gap: 0.4rem;
  }
  .soft {
    color: var(--soft);
  }
  .small {
    font-size: 0.8rem;
  }
</style>
