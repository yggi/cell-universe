<script lang="ts">
  // A setup's checks (decisions 098 and 099): connection, routing and sound, each evaluated, captured and verified. The
  // connection from the setup's graph and its wires' checks; the routing by the probe, which plays every device and
  // listens on every input, setting a mixer whose driver declares one; the sound by the soundcheck.
  import { connectionCheck, TIERS, type CheckResult, type SetupPage } from '../core';
  import { devices } from './devices.svelte';
  import { probe } from './probe.svelte';
  import { hrefOf, route } from './route.svelte';
  import { session } from './session.svelte';
  import { setups } from './setups.svelte';
  import ViewHead from './ViewHead.svelte';

  // the setup it checks: the page open, if a setup, else what is plugged in now
  const setupPage = $derived.by(() => {
    const p = route.page ? session.library?.pages.get(route.page) : undefined;
    return p?.kind === 'setup' ? (p as SetupPage) : undefined;
  });
  const setup = $derived.by(() => {
    void [devices.found, devices.audio, session.library];
    return setupPage ?? setups.current();
  });
  const graph = $derived(setups.graph(setup));
  const tier = (id: string) => TIERS.find((t) => t.id === id)!;

  // connection
  const connection = $derived.by((): CheckResult => {
    void setups.checks;
    return connectionCheck(setupPage ? 'verify' : 'evaluate', {
      devices: setup.devices,
      wires: graph.wires,
      plugged: setups.plugged(),
      checks: setups.checks,
      title: (n) => setups.title(n),
    });
  });
  const checkable = $derived(graph.wires.filter((w) => setups.checkable(w, graph) && !setups.checks[w.key]));
  async function checkAll() {
    for (const w of checkable) await setups.check(w, graph);
  }
  let saveTitle = $state('');

  // routing
  const mixer = $derived.by(() => {
    void [devices.found, session.library];
    return probe.mixer();
  });
  const sources = $derived.by(() => {
    void [devices.found, session.library];
    return probe.sources();
  });
  const inputs = $derived.by(() => {
    void [devices.audio, session.library];
    return probe.inputs();
  });
  let useMixer = $state(true);
  // '' every level and send off after, else a scene's index
  let scene = $state('');
  const kept = $derived.by(() => {
    void probe.result;
    return probe.kept(setupPage);
  });
  const seconds = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`);
  const run = (mode: 'evaluate' | 'verify') =>
    void probe.run({ mode, useMixer: useMixer && !!mixer, ...(setupPage ? { setup: setupPage } : {}), ...(scene !== '' ? { scene: Number(scene) } : {}) });
  async function capture() {
    const name = await probe.capture(setupPage, saveTitle.trim() || undefined);
    if (name && !setupPage) route.go('checks', name);
  }
</script>

{#snippet lines(r: CheckResult)}
  <ul class="says">
    {#each r.lines as l, i (i)}<li class={l.verdict}>{l.says}</li>{/each}
  </ul>
{/snippet}

<ViewHead
  title="Checks"
  about="A setup checked in three tiers: its connections, its audio's routing, its sound. Each evaluated, captured as what should be, and verified against it."
>
  {#if setupPage}in <a href={hrefOf('setups', setupPage.name)}>{setupPage.title}</a>{:else}<span class="soft">what is plugged in now</span>{/if}
</ViewHead>

<section aria-label="Connection">
  <h2 class="label">1 · {tier('connection').label} <span class="verdict {connection.verdict}">{connection.verdict}</span></h2>
  <p class="soft small">{setupPage ? tier('connection').modes.verify : tier('connection').modes.evaluate}</p>
  {@render lines(connection)}
  <div class="row">
    <button disabled={!!setups.checking || !checkable.length} onclick={checkAll}>
      {setups.checking ? 'Checking…' : `Check ${checkable.length} wire${checkable.length === 1 ? '' : 's'}`}
    </button>
    {#if !setupPage}
      <input bind:value={saveTitle} placeholder="Probed" aria-label="The setup's title" />
      <button
        disabled={session.busy || !session.library || !setup.devices.length}
        onclick={async () => {
          const name = await setups.save(saveTitle.trim() || 'Probed', setup);
          if (name) route.go('checks', name);
        }}
      >
        Capture as a setup
      </button>
    {/if}
  </div>
  <div class="hearing" role="group" aria-label="What this computer hears">
    <h3 class="label">
      What this computer hears
      {#if probe.hearing}<span class="verdict {probe.hearing.verdict}">{probe.hearing.verdict}</span>{/if}
    </h3>
    <p class="soft small">
      Whether each input is the interface it is taken for, and not a microphone or the system's default: by its channels, its silence, and a device heard on one channel alone.
    </p>
    {#if probe.hearing}{@render lines(probe.hearing)}{/if}
    <div class="row">
      <button disabled={probe.running || probe.listening || !inputs.length} onclick={() => void probe.listen()}>
        {probe.listening ? 'Listening…' : `Listen to ${inputs.length} input${inputs.length === 1 ? '' : 's'}`}
      </button>
      <span class="soft small">nothing is played; the probe below tells a line from a microphone for sure</span>
    </div>
  </div>
</section>

<section aria-label="Routing">
  <h2 class="label">
    2 · {tier('routing').label}
    {#if probe.result}<span class="verdict {probe.result.verdict}">{probe.result.verdict}</span>{/if}
  </h2>
  <p class="soft small">{tier('routing').modes.evaluate}</p>
  <p class="small">
    Plays {sources.length ? sources.map((s) => s.label).join(', ') : 'nothing: no device with voices is plugged in on MIDI'}; listens on {inputs.length
      ? inputs.map((p) => p.title).join(', ')
      : 'nothing: no input is plugged in or allowed (allow one in Record)'}.
  </p>
  <div class="row">
    {#if mixer}
      <label><input type="checkbox" bind:checked={useMixer} disabled={probe.running} /> Set {mixer.page.title}'s levels and sends</label>
      {#if useMixer && mixer.spec.scenes?.length}
        <label>
          After
          <select bind:value={scene} disabled={probe.running}>
            <option value="">every level and send off</option>
            {#each mixer.spec.scenes as s, i (s)}<option value={String(i)}>scene {s} recalled</option>{/each}
          </select>
        </label>
      {/if}
    {:else}
      <span class="soft small">No mixer whose controls a driver declares is plugged in: the probe plays and listens only.</span>
    {/if}
  </div>
  <div class="row">
    {#if probe.running}
      <button onclick={() => probe.stop()}>Stop</button>
    {:else}
      <button class="primary" disabled={!sources.length || !inputs.length} onclick={() => run('evaluate')}>Probe</button>
      <button disabled={!probe.map || session.busy || !session.library} onclick={capture}>
        Capture{probe.proposals.length ? ` with ${probe.proposals.length} route${probe.proposals.length === 1 ? '' : 's'}` : ''}
      </button>
      <button disabled={!kept || !sources.length || !inputs.length} onclick={() => run('verify')}>Verify</button>
    {/if}
    <span class="soft small">
      about {seconds(probe.estimateMs(useMixer && !!mixer))}{#if kept}· captured {new Date(kept.at).toLocaleString()}{/if}
    </span>
  </div>
  {#if probe.at}<p class="num">{probe.at.says} · {probe.at.n} of {probe.at.of}</p>{/if}
  {#if probe.error}<p class="warn" role="alert">{probe.error}</p>{/if}
  {#if probe.result}
    {@render lines(probe.result)}
    {#if probe.proposals.length}
      <h3 class="label">Routes it found that {setupPage ? setupPage.title : 'the setup'} lacks</h3>
      <ul class="says">
        {#each probe.proposals as r, i (i)}
          <li>{setups.title(r.from)}{r.out ? ` (${r.out})` : ''} → {setups.title(r.to)}{r.in ? ` (${r.in})` : ''}</li>
        {/each}
      </ul>
    {/if}
  {/if}
</section>

<section aria-label="Sound">
  <h2 class="label">3 · {tier('sound').label}</h2>
  <p class="soft small">{tier('sound').modes.evaluate}</p>
  <div class="row">
    <button onclick={() => route.go('soundcheck', setupPage?.name ?? null)}>Soundcheck…</button>
    <span class="soft small">its capture and verify, a voice's fingerprint, come with decision 098's sound tier.</span>
  </div>
</section>

<style>
  section {
    margin: 1rem 0 1.5rem;
  }
  h2 {
    margin: 0 0 0.35rem;
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
  }
  h3 {
    margin: 0.75rem 0 0.25rem;
  }
  .row {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    flex-wrap: wrap;
    margin: 0.5rem 0;
  }
  .row label {
    display: flex;
    gap: 0.35rem;
    align-items: center;
  }
  .says {
    margin: 0.25rem 0;
    padding-left: 1.2rem;
  }
  .verdict {
    font-size: 0.75rem;
    text-transform: uppercase;
  }
  .warn,
  .blocked {
    color: var(--warn);
  }
  .look {
    color: var(--look);
  }
  .clear {
    color: var(--ok);
  }
  .small {
    font-size: 0.8rem;
  }
</style>
