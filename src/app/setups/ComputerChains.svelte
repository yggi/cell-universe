<script lang="ts">
  // The computer's inner graph (decision 184, #350 step 7): what it plays in the setup, a row a chain from its source
  // through its event processors, its instrument or layers, its audio processors and its strip; layers a row each under
  // their part; then the main chain into the outputs. A stage leads to its page and is lit by its readiness: warn where its
  // page is gone or its device away. It opens from the computer's node, as a device's jacks do (decision 177).
  import { isHost, type InnerRow, type SetupPage, type Stage } from '../../core';
  import { devices } from '../devices.svelte';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';

  let { page, heading = true }: { page?: SetupPage | undefined; heading?: boolean } = $props();

  const graph = $derived.by(() => {
    void [session.library, devices.found, devices.audio, setups.loaded];
    return setups.inner(page);
  });
  const KIND: Record<Stage['kind'], string> = {
    source: 'from',
    events: 'events',
    instrument: 'instrument',
    audio: 'audio',
    strip: 'strip',
    main: 'main',
    out: '',
  };
  const hrefOf = (s: Stage) => {
    if (!s.page || isHost(s.page)) return undefined;
    const p = session.library?.pages.get(s.page);
    return p ? pageHref(p) : undefined;
  };
</script>

{#snippet stage(s: Stage)}
  {@const href = hrefOf(s)}
  <svelte:element
    this={href ? 'a' : 'span'}
    {href}
    class="stage {s.kind}"
    class:warn={s.verdict === 'warn'}
    class:look={s.verdict === 'look'}
    data-verdict={s.verdict}
    title={s.says ?? (KIND[s.kind] ? `${KIND[s.kind]}: ${s.words}` : s.words)}
  >
    {#if KIND[s.kind]}<span class="kind">{KIND[s.kind]}</span>{/if}
    <span class="words">{s.words}</span>
  </svelte:element>
{/snippet}

{#snippet row(r: InnerRow, depth: number)}
  <li class="row" style:--depth={depth} aria-label={r.name}>
    <span class="name">{r.name}</span>
    <span class="run">
      {#each r.stages as s, i (i)}{#if i}<span class="arrow" aria-hidden="true">→</span>{/if}{@render stage(s)}{/each}
    </span>
  </li>
  {#each r.layers ?? [] as l (l.name)}{@render row(l, depth + 1)}{/each}
{/snippet}

{#if heading}<h3 class="label">What this computer plays</h3>{/if}
<ul class="inner" aria-label="This computer’s chains">
  {#each graph.rows as r (r.name)}{@render row(r, 0)}{:else}<li class="soft small">No live part goes through this computer in this setup.</li>{/each}
  <li class="row main" aria-label="The main chain">
    <span class="name">mix</span>
    <span class="run">
      {#each graph.main as s, i (i)}{#if i}<span class="arrow" aria-hidden="true">→</span>{/if}{@render stage(s)}{/each}
    </span>
  </li>
</ul>
{#if graph.lines.length}
  <ul class="said" aria-label="What stands in the way">
    {#each graph.lines as l (l.says)}<li class={l.verdict}>{l.says}.</li>{/each}
  </ul>
{/if}

<style>
  .inner,
  .said {
    list-style: none;
    margin: 0 0 0.5rem;
    padding: 0;
  }
  .row {
    display: grid;
    grid-template-columns: 7rem minmax(0, 1fr);
    gap: 0.5rem;
    align-items: center;
    padding: 0.25rem 0 0.25rem calc(var(--depth, 0) * 1.2rem);
    border-bottom: 1px solid var(--line);
  }
  .row.main {
    border-bottom: 0;
  }
  .name {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .run {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.35rem;
    align-items: center;
  }
  .stage {
    display: inline-flex;
    gap: 0.35rem;
    align-items: baseline;
    padding: 0.1rem 0.45rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--raise);
    color: inherit;
    text-decoration: none;
    font-size: 0.85rem;
  }
  a.stage:hover {
    border-color: var(--accent);
  }
  .stage.warn {
    border-color: var(--warn);
    background: var(--warn-soft);
  }
  .stage.look {
    border-color: var(--look);
    background: var(--look-soft);
  }
  .kind {
    color: var(--soft);
    font-size: 0.75rem;
  }
  .stage.out {
    background: none;
    border-style: dashed;
  }
  .arrow {
    color: var(--soft);
  }
  .said li {
    font-size: 0.85rem;
  }
  .said .warn {
    color: var(--warn);
  }
</style>
