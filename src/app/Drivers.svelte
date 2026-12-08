<script lang="ts">
  // Every driver, each capability with its write tier (decision 004) and where it stands.
  import { DRIVERS, LOCAL_DRIVER, hostFacts, unmet, type Driver } from '../core';
  import { readHost } from '../web/local/host';

  const TIER = { read: 'read only', spec: "vendor's spec", replay: 'replays vendor traces' } as const;
  const facts = (d: Driver) =>
    [d.engines.length ? `Engines: ${d.engines.join(', ')}` : '', d.sampleRate ? `Samples: mono 16-bit, ${d.sampleRate.toLocaleString('en')} Hz` : '', `Way back: ${d.recovery}`]
      .filter(Boolean)
      .join(' · ');
  // this computer's browser, read once: what it offers the drivers (decision 078)
  const read = readHost();
  const host = hostFacts(read);
  const issue = (ref: string) => {
    const [repo, n] = ref.includes('#') && !ref.startsWith('#') ? ref.split('#') : ['yggi/cell-universe', ref.slice(1)];
    return `https://github.com/${repo}/issues/${n}`;
  };
  // a section of the context, given its subject (decision 034), which it does not need
  let {}: { subject?: unknown } = $props();
</script>

{#each DRIVERS as d (d.id)}
  <details>
    <summary><strong>{d.name}</strong> <span class="soft">{d.maker}</span></summary>
    <p class="soft small">{facts(d)}</p>
    {#if d.id === LOCAL_DRIVER.id}<p class="soft small">{host.map((f) => `${f.label}: ${f.value}`).join(' · ')}</p>{/if}
    {#if d.ports.length}<p class="soft small">Found by its port: {d.ports.map((p) => p.seen).join('; ')}</p>{/if}
    <ul>
      {#each d.capabilities as c (c.what)}
        <li>
          <span class="standing {c.standing}">{c.standing}</span>
          <span class="what">{c.what}<br /><span class="soft small">{TIER[c.tier]} · {c.via}</span></span>
          {#if unmet(c.needs, read).length}<span class="lacks">not in this browser: needs {unmet(c.needs, read).join(', ')}</span>{/if}
          {#if c.issue}<a href={issue(c.issue)} target="_blank" rel="noreferrer">{c.issue}</a>{/if}
        </li>
      {/each}
    </ul>
  </details>
{/each}

<style>
  details {
    border-bottom: 1px solid var(--line);
  }
  details:last-child {
    border-bottom: 0;
  }
  summary {
    cursor: pointer;
    min-height: 36px;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.9rem;
  }
  .small {
    font-size: 0.78rem;
    margin: 0 0 0.4rem;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0 0 0.6rem;
  }
  li {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
    padding: 0.35rem 0;
    font-size: 0.82rem;
  }
  .what {
    flex: 1;
  }
  .standing {
    font: 700 0.62rem/1.6 var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    padding: 0 0.35rem;
    min-width: 4.6rem;
    text-align: center;
    border: 1px solid currentColor;
    border-radius: 2px;
    color: var(--faint);
  }
  .done {
    color: var(--soft);
  }
  .next {
    color: var(--accent);
  }
  .blocked,
  .lacks {
    color: var(--warn);
  }
  .lacks {
    font-size: 0.72rem;
  }
</style>
