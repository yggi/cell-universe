<script lang="ts">
  // The drivers this knows, each capability with its write tier (decision 004) and where it stands, and the person's own
  // devices as pages of the library.
  import { writePage, DRIVERS, type Driver } from '../core';
  import { route } from './route.svelte';
  import { now, session } from './session.svelte';

  const TIER = { read: 'read only', spec: "vendor's spec", replay: 'replays vendor traces' } as const;
  const facts = (d: Driver) =>
    [d.engines.length ? `Engines: ${d.engines.join(', ')}` : '', d.sampleRate ? `Samples: mono 16-bit, ${d.sampleRate.toLocaleString('en')} Hz` : '', `Way back: ${d.recovery}`]
      .filter(Boolean)
      .join(' · ');
  const mine = $derived([...(session.library?.pages.values() ?? [])].filter((p) => p.kind === 'device'));
  const issue = (ref: string) => {
    const [repo, n] = ref.includes('#') && !ref.startsWith('#') ? ref.split('#') : ['yggi/cell-universe', ref.slice(1)];
    return `https://github.com/${repo}/issues/${n}`;
  };

  const add = (d: Driver) =>
    session.task(`Adding your ${d.name}…`, async () => {
      const name = `devices/${d.id}`;
      await session.write([
        {
          path: `${name}.md`,
          data: writePage({ frontmatter: { kind: 'device', title: `My ${d.name}`, tags: [d.id], created: now(), driver: d.id }, body: `My ${d.maker} ${d.name}.\n` }),
        },
      ]);
      session.status = `Added ${name}.`;
      route.go('devices', name);
    });
</script>

<p class="soft">
  No device is spoken to over MIDI yet. A device is written only by what its maker documents or what its maker's own tool was recorded doing, only with a way back, and only after a
  snapshot of what it overwrites (decision 004).
</p>
<div class="cards">
  {#each DRIVERS as d (d.id)}
    {@const own = mine.filter((p) => p.kind === 'device' && p.driver === d.id)}
    <section class="card">
      <header>
        <h3>{d.name}</h3>
        <span class="soft">{d.maker}</span>
      </header>
      <p class="soft">{facts(d)}</p>
      <ul>
        {#each d.capabilities as c (c.what)}
          <li>
            <span class="standing {c.standing}">{c.standing}</span>
            <span class="what">{c.what}<br /><span class="soft">{TIER[c.tier]} · {c.via}</span></span>
            {#if c.issue}<a href={issue(c.issue)} target="_blank" rel="noreferrer">{c.issue}</a>{/if}
          </li>
        {/each}
      </ul>
      {#if own.length}
        {#each own as p (p.name)}<a href="#/devices/{p.name}">{p.title}</a>{/each}
      {:else if session.library}
        <button disabled={session.busy} onclick={() => add(d)}>I have one</button>
      {/if}
    </section>
  {/each}
</div>

<style>
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
    gap: var(--gap);
  }
  .card {
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 0.75rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    align-items: flex-start;
  }
  header {
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
    flex-wrap: wrap;
  }
  h3 {
    margin: 0;
  }
  .soft {
    color: var(--soft);
    font-size: 0.9em;
    margin: 0;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    width: 100%;
  }
  li {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
    padding: 0.35rem 0;
    border-bottom: 1px solid var(--line);
  }
  .what {
    flex: 1;
  }
  .standing {
    font-size: 0.75em;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    border-radius: 4px;
    padding: 0.1rem 0.4rem;
    min-width: 4.5rem;
    text-align: center;
    border: 1px solid var(--line);
  }
  .done {
    background: var(--ok-soft);
  }
  .next {
    background: var(--accent-soft);
  }
  .blocked {
    background: var(--warn-soft);
  }
</style>
