<script lang="ts">
  // A trace read (decision 027): its messages by direction, kind, port and SysEx maker, then each told in words, filtered,
  // a SysEx shown whole on a click: an analyzer for what a vendor's tool was recorded doing.
  import { bytesOf, describe, readTrace, summarize } from '../core';

  let { bytes }: { bytes: Uint8Array } = $props();

  const trace = $derived(readTrace(new TextDecoder().decode(bytes)));
  const summary = $derived('problem' in trace ? null : summarize(trace));
  const rows = $derived('problem' in trace ? [] : trace.messages.map((m, i) => ({ i, m, d: describe(bytesOf(m)) })));
  let dir = $state<'both' | 'tx' | 'rx'>('both');
  let kind = $state('');
  let open = $state<number | null>(null);
  const shown = $derived(rows.filter((r) => (dir === 'both' || r.m.dir === dir) && (!kind || r.d.kind === kind)).slice(0, 2000));
  const sorted = <K,>(m: ReadonlyMap<K, number>) => [...m].sort((a, b) => b[1] - a[1]);
</script>

{#if 'problem' in trace}
  <p class="warn">This trace does not read: {trace.problem}.</p>
{:else if summary}
  <dl class="readout">
    <div>
      <dt class="label">Messages</dt>
      <dd class="num">{summary.count}</dd>
    </div>
    <div>
      <dt class="label">Sent · received</dt>
      <dd class="num">{summary.tx} · {summary.rx}</dd>
    </div>
    <div>
      <dt class="label">Over</dt>
      <dd class="num">{(summary.span / 1000).toFixed(2)} s</dd>
    </div>
    <div>
      <dt class="label">Recorded by</dt>
      <dd>{trace.app}{trace.origin ? ` · ${trace.origin}` : ''}</dd>
    </div>
  </dl>
  <div class="chips">
    {#each sorted(summary.kinds) as [k, n] (k)}<button class="chip" aria-pressed={kind === k} onclick={() => (kind = kind === k ? '' : k)}>
        {k}<span class="num">{n}</span>
      </button>{/each}
    {#each sorted(summary.makers) as [m, n] (m)}<span class="chip">SysEx · {m}<span class="num">{n}</span></span>{/each}
    {#each sorted(summary.ports) as [p, n] (p)}<span class="chip">{p}<span class="num">{n}</span></span>{/each}
  </div>
  <div class="seg" role="group" aria-label="Direction">
    <button aria-pressed={dir === 'both'} onclick={() => (dir = 'both')}>Both</button>
    <button aria-pressed={dir === 'tx'} onclick={() => (dir = 'tx')}>Sent</button>
    <button aria-pressed={dir === 'rx'} onclick={() => (dir = 'rx')}>Received</button>
  </div>
  <ol class="msgs">
    {#each shown as r (r.i)}
      <li class={r.m.dir}>
        <button class="row" onclick={() => (open = open === r.i ? null : r.i)} aria-expanded={open === r.i}>
          <span class="t num">{(r.m.t / 1000).toFixed(3)}</span>
          <span class="dir">{r.m.dir === 'tx' ? '→' : '←'}</span>
          <span class="what">{r.d.text}{r.d.channel ? ` · CH ${r.d.channel}` : ''}</span>
          <span class="hex mono">{r.m.hex}</span>
        </button>
        {#if open === r.i}<pre class="whole">{r.m.hex}</pre>{/if}
      </li>
    {/each}
  </ol>
  {#if rows.length > shown.length && !kind && dir === 'both'}<p class="soft small">The first 2000 of {rows.length} shown.</p>{/if}
{/if}

<style>
  .readout {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
    gap: 1px;
    margin: 0;
    background: var(--line);
    border: 1px solid var(--line);
  }
  .readout div {
    background: var(--panel);
    padding: 0.6rem 0.8rem;
  }
  dd {
    margin: 0.35rem 0 0;
    font-size: 1.1rem;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
  }
  .chip {
    display: inline-flex;
    gap: 0.4rem;
    align-items: center;
    border: 1px solid var(--line-strong);
    border-radius: 2px;
    padding: 0.05rem 0.45rem;
    font-size: 0.75rem;
    color: var(--soft);
    min-height: 0;
  }
  .chip .num {
    color: var(--faint);
  }
  .seg {
    display: flex;
  }
  [aria-pressed='true'] {
    border-color: var(--accent);
    color: var(--accent);
  }
  .msgs {
    list-style: none;
    margin: 0;
    padding: 0;
    border: 1px solid var(--line);
    max-height: 32rem;
    overflow: auto;
    font-size: 0.8rem;
  }
  .row {
    display: flex;
    gap: 0.6rem;
    width: 100%;
    border: 0;
    border-bottom: 1px solid var(--line);
    background: none;
    text-align: left;
    padding: 0.2rem 0.5rem;
    min-height: 0;
    border-radius: 0;
  }
  .t {
    color: var(--faint);
    min-width: 4.5rem;
    text-align: right;
  }
  .tx .dir {
    color: var(--accent);
  }
  .rx .dir {
    color: var(--k-static);
  }
  .what {
    flex: 1;
    white-space: nowrap;
  }
  .hex {
    color: var(--faint);
    max-width: 16rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .whole {
    margin: 0;
    padding: 0.4rem 0.75rem;
    white-space: pre-wrap;
    word-break: break-all;
    background: var(--raise);
    font-size: 0.75rem;
  }
</style>
