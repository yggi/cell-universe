<script lang="ts">
  // Every driver, each capability with its write tier (decision 004) and where it stands: a driver a `Fold` (decision
  // 158), its maker beside its name and how many of its capabilities are built on its line, opened onto its capabilities.
  import { DRIVERS, hostFacts, unmet, type Driver } from '../core';
  import { readHost } from '../web/local/host';
  import { Fold } from '@yggi/cell-ui/ui';

  const TIER = { read: 'read only', spec: "vendor's spec", replay: 'replays vendor traces' } as const;
  const about = (d: Driver) =>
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
  const built = (d: Driver) => `${d.capabilities.filter((c) => c.standing === 'done').length}/${d.capabilities.length}`;
</script>

<div class="drivers">
  {#each DRIVERS as d (d.id)}
    <Fold title={d.name} sub={d.maker}>
      {#snippet status()}<span class="soft small built">{built(d)}</span>{/snippet}
      <p class="soft small">{about(d)}</p>
      {#if d.host}<p class="soft small">{host.map((f) => `${f.label}: ${f.value}`).join(' · ')}</p>{/if}
      {#if d.ports.length}<p class="soft small">Found by its MIDI port: {d.ports.map((p) => p.seen).join('; ')}</p>{/if}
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
    </Fold>
  {/each}
</div>

<style>
  .drivers {
    display: grid;
    gap: var(--cell-ui-space-2);
  }
  .small {
    font-size: 0.78rem;
    margin: 0 0 0.4rem;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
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
  .built {
    margin: 0;
    font-family: var(--mono);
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
