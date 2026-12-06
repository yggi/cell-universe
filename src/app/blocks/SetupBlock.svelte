<script lang="ts">
  // A setup (decision 048): its devices, each plugged in or not, then its wires, the USB ones each device has to the
  // computer and the routes the person declared, each absent, unverified, verified or failed, checked here where it can
  // be (a MIDI round trip, a sound played and listened for) or by the person's word; what a failed check found, in a
  // sentence. On a setup's page, routes are added and removed.
  import { COMPUTER, listenPath, stateOf, type Route, type SetupPage, type Signal, type Wire, type WireState } from '../../core';
  import { devices } from '../devices.svelte';
  import { setups, type SetupShape } from '../setups.svelte';

  let { setup, page }: { setup: SetupShape; page?: SetupPage } = $props();

  const graph = $derived(setups.graph(setup));
  const plugged = $derived.by(() => {
    void [devices.found, devices.audio];
    return setups.plugged();
  });
  const stateOfWire = (w: Wire): WireState => stateOf(w, plugged, setups.checks[w.key]);
  const online = (n: string) => n === COMPUTER || plugged.midi(n) || plugged.audioIn(n) || plugged.audioOut(n);
  const counts = $derived.by(() => {
    const c: Record<WireState, number> = { verified: 0, failed: 0, unverified: 0, absent: 0 };
    for (const w of graph.wires) c[stateOfWire(w)]++;
    return c;
  });
  const usb = $derived(graph.wires.filter((w) => w.via === 'usb'));
  const cables = $derived(graph.wires.filter((w) => w.via === 'cable'));
  const SAY: Record<WireState, string> = { verified: 'checked', failed: 'failed', unverified: 'unverified', absent: 'absent' };

  async function checkAll() {
    for (const w of graph.wires) if (stateOfWire(w) !== 'absent' && setups.checkable(w, graph.wires) && !setups.checks[w.key]) await setups.check(w, graph.wires);
  }

  // a route being added: from, to, what it carries, its jacks
  let from = $state(COMPUTER);
  let to = $state('');
  let signal = $state<Signal>('audio');
  let out = $state('');
  let into = $state('');
  const ends = $derived([COMPUTER, ...devices.pages().map((p) => p.name)]);
  function add() {
    if (!page || !to || from === to) return;
    const route: Route = { from, to, signal, ...(out.trim() ? { out: out.trim() } : {}), ...(into.trim() ? { in: into.trim() } : {}) };
    void setups.addRoute(page, route);
    out = into = '';
  }
</script>

<section class="setup">
  <p class="sum">
    <span class="ok num">{counts.verified}</span> checked · <span class="bad num">{counts.failed}</span> failed ·
    <span class="num">{counts.unverified}</span> unverified · <span class="soft num">{counts.absent}</span> absent
    <button class="ghost" disabled={!!setups.checking} onclick={checkAll}>{setups.checking ? 'Checking…' : 'Check all'}</button>
  </p>

  <h3 class="label">Devices</h3>
  <ul class="nodes">
    {#each graph.nodes as n (n.id)}
      <li>
        <span class="led" class:on={online(n.id)} title={online(n.id) ? 'plugged in' : 'not plugged in'}></span>
        {#if n.device}<a href="#/devices/{n.id}">{n.title}</a>{:else}<span>{n.title}</span>{/if}
        <span class="soft small">{n.id === COMPUTER ? 'where the app runs' : n.driver ? `${n.driver.maker} ${n.driver.name}` : n.device ? '' : 'no such device page'}</span>
      </li>
    {/each}
  </ul>

  {#snippet row(w: Wire)}
    {@const s = stateOfWire(w)}
    {@const check = setups.checks[w.key]}
    <li data-state={s}>
      <span class="state {s}">{SAY[s]}</span>
      <span class="what">
        <span class="sig">{w.signal === 'midi' ? 'MIDI' : 'Audio'}</span>
        {setups.title(w.from)}{w.route?.out ? ` (${w.route.out})` : ''} → {setups.title(w.to)}{w.route?.in ? ` (${w.route.in})` : ''}
        {#if check && check.detail !== setups.findings[w.key]}<span class="soft small" title={check.at}> · {check.detail}</span>{/if}
        {#if setups.findings[w.key]}<span class="finding">{setups.findings[w.key]}</span>{/if}
      </span>
      <span class="acts">
        {#if s !== 'absent' && setups.checkable(w, graph.wires)}
          <button class="ghost" disabled={!!setups.checking} onclick={() => setups.check(w, graph.wires)}>
            {setups.checking === w.key ? 'Checking…' : w.signal === 'midi' ? 'Ask it' : 'Play and listen'}
          </button>
        {/if}
        {#if s !== 'absent'}
          <button class="ghost" title="It gets through: checked by ear or by eye" onclick={() => setups.mark(w, true)}>Works</button>
          <button class="ghost" title="It doesn't get through" onclick={() => setups.mark(w, false)}>Doesn't</button>
        {/if}
        {#if page && w.route}<button class="ghost" title="Take this route off the setup" onclick={() => setups.removeRoute(page, w.route!)}>Remove</button>{/if}
      </span>
      {#if w.signal === 'audio' && s !== 'absent' && !listenPath(graph.wires, w)}<span class="soft small hint">
          Nothing hears it here: add a route from {setups.title(w.to)} on to an audio interface.
        </span>{/if}
    </li>
  {/snippet}

  <h3 class="label">Over USB</h3>
  {#if usb.length}<ul class="wires">
      {#each usb as w (w.key)}{@render row(w)}{/each}
    </ul>{:else}<p class="soft">No device in it reaches the computer over USB.</p>{/if}

  <h3 class="label">Routes</h3>
  {#if cables.length}<ul class="wires">
      {#each cables as w (w.key)}{@render row(w)}{/each}
    </ul>
  {:else}<p class="soft">{page ? 'None declared yet: add how the devices are cabled below.' : 'Save this setup as a page to declare how the devices are cabled.'}</p>{/if}

  {#if page}
    <form class="add" onsubmit={(e) => (e.preventDefault(), add())}>
      <select bind:value={from} aria-label="Route from">
        {#each ends as n (n)}<option value={n}>{setups.title(n)}</option>{/each}
      </select>
      <input bind:value={out} placeholder="its output (optional)" aria-label="Its output" />
      <span>→</span>
      <select bind:value={to} aria-label="Route to">
        <option value="" disabled>to…</option>{#each ends as n (n)}<option value={n}>{setups.title(n)}</option>{/each}
      </select>
      <input bind:value={into} placeholder="its input (optional)" aria-label="Its input" />
      <select bind:value={signal} aria-label="What the route carries"><option value="audio">Audio</option><option value="midi">MIDI</option></select>
      <button class="primary" disabled={!to || from === to}>Add a route</button>
    </form>
  {/if}
</section>

<style>
  .setup h3 {
    margin: 1.25rem 0 0.5rem;
  }
  .sum {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    flex-wrap: wrap;
    margin: 0;
  }
  .sum button {
    margin-left: auto;
  }
  .ok {
    color: var(--ok);
  }
  .bad {
    color: var(--warn);
  }
  .nodes,
  .wires {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--line);
  }
  .nodes li,
  .wires li {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    flex-wrap: wrap;
    min-height: 40px;
    padding: 0.3rem 0.25rem;
    border-bottom: 1px solid var(--line);
  }
  .nodes a {
    color: var(--text);
  }
  .led {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--faint);
  }
  .led.on {
    background: var(--ok);
    box-shadow: 0 0 6px var(--ok);
  }
  .state {
    font-size: var(--fs-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    min-width: 6.5rem;
    color: var(--soft);
  }
  .state.verified {
    color: var(--ok);
  }
  .state.failed {
    color: var(--warn);
  }
  .state.absent {
    color: var(--faint);
  }
  [data-state='absent'] .what {
    color: var(--soft);
  }
  .what {
    flex: 1;
    min-width: 12rem;
  }
  .sig {
    font-family: var(--mono);
    font-size: var(--fs-xs);
    color: var(--soft);
    margin-right: 0.4rem;
  }
  .finding {
    display: block;
    color: var(--warn);
    font-size: 0.85rem;
    margin-top: 0.2rem;
  }
  [data-state='verified'] .finding {
    color: var(--ok);
  }
  .acts {
    display: flex;
    gap: 0.3rem;
    flex-wrap: wrap;
  }
  .hint {
    flex-basis: 100%;
    padding-left: 7.1rem;
  }
  .small {
    font-size: 0.8rem;
  }
  .add {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    align-items: center;
    margin-top: 0.75rem;
  }
  .add input {
    width: 10rem;
  }
</style>
