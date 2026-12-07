<script lang="ts">
  // A soundcheck (decision 097): a device's voice chosen, a range of notes (or its pads), where it is heard as the setup
  // routes it (an interface's input and the track its route enters) or as chosen here; the notes played and measured
  // one by one against the targets in Settings, the run said in words, and the notes kept as recordings and a crate.
  import { keyOf, keysOf, NOTE_DEFAULTS, noteName, planProblem, runMs, type SetupPage } from '../core';
  import { devices } from './devices.svelte';
  import { hrefOf, route } from './route.svelte';
  import { session } from './session.svelte';
  import { setups } from './setups.svelte';
  import { namedTracks, soundcheck, voices } from './soundcheck.svelte';
  import ViewHead from './ViewHead.svelte';

  // the setup it runs in: the page open, if a setup, else what is plugged in now
  const setupPage = $derived.by(() => {
    const p = route.page ? session.library?.pages.get(route.page) : undefined;
    return p?.kind === 'setup' ? (p as SetupPage) : undefined;
  });
  const setup = $derived.by(() => {
    void [devices.found, devices.audio, session.library];
    return setupPage ?? setups.current();
  });
  const list = $derived.by(() => {
    void [devices.found, session.library];
    return voices();
  });
  let voiceId = $state('');
  const voice = $derived(list.find((v) => v.id === voiceId) ?? list[0]);
  const drums = $derived(voice?.role === 'drums');

  let lo = $state(noteName(NOTE_DEFAULTS.lo));
  let hi = $state(noteName(NOTE_DEFAULTS.hi));
  let every = $state<number>(NOTE_DEFAULTS.every);
  let velocity = $state<number>(NOTE_DEFAULTS.velocity);
  let holdMs = $state<number>(NOTE_DEFAULTS.holdMs);
  let tailMs = $state<number>(NOTE_DEFAULTS.tailMs);

  const keys = $derived.by(() => {
    if (drums) return (voice?.voice?.pads ?? []).map((p) => p.key);
    const a = keyOf(lo);
    const b = keyOf(hi);
    return a === undefined || b === undefined ? [] : keysOf(a, b, every);
  });
  const plan = $derived({ keys, velocity, holdMs, tailMs });
  const problem = $derived(planProblem(plan));

  // where it is heard: by the setup, or an interface chosen here
  const hearing = $derived(voice ? soundcheck.hearing(voice, setup) : undefined);
  const inputs = $derived.by(() => {
    void devices.audio;
    return devices.pages().filter((p) => devices.audioFor(p)?.input);
  });
  let inputName = $state('');
  const at = $derived(inputs.find((p) => p.name === inputName) ?? hearing?.device ?? inputs[0]);
  const tracks = $derived(at ? namedTracks(at.driver) : []);
  // '' as the setup routes it (or whole), '*' the whole input, else a track's name
  let track = $state('');

  const seconds = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`);
  const db = (v: number) => (v === -Infinity ? '—' : v.toFixed(1));
  let title = $state('');
  const keepTitle = $derived(title.trim() || (soundcheck.ran ? `${soundcheck.ran.voice.group} ${soundcheck.ran.voice.label}` : 'Sampled'));

  function start() {
    if (!voice || !at) return;
    const routed = at.name === hearing?.device.name && track === '';
    void soundcheck.run({
      voice,
      plan,
      device: at,
      ...(track && track !== '*' ? { track } : {}),
      ...(routed && hearing?.jack ? { jack: hearing.jack } : {}),
      ...(setupPage ? { setup: setupPage } : {}),
    });
  }
</script>

<ViewHead title="Soundcheck" about="A voice played note by note where the setup hears it: each note's level, tuning, silence and hum against the targets in Settings.">
  {#if setupPage}in <a href={hrefOf('setups', setupPage.name)}>{setupPage.title}</a>{:else}<span class="soft">what is plugged in now</span>{/if}
</ViewHead>

{#if !list.length}
  <p class="soft">No device with voices is plugged in on MIDI: plug one in and add it on the Devices view.</p>
{:else}
  <form class="plan" onsubmit={(e) => (e.preventDefault(), start())}>
    <label>
      Voice
      <select bind:value={voiceId} disabled={soundcheck.running}>
        {#each list as v (v.id)}<option value={v.id}>{v.group}: {v.label}</option>{/each}
      </select>
    </label>
    {#if drums}
      <span class="soft">its {keys.length} pads, one by one</span>
    {:else}
      <label>From <input class="note" bind:value={lo} disabled={soundcheck.running} aria-invalid={keyOf(lo) === undefined} /></label>
      <label>to <input class="note" bind:value={hi} disabled={soundcheck.running} aria-invalid={keyOf(hi) === undefined} /></label>
      <label>every <input type="number" min="1" max="12" bind:value={every} disabled={soundcheck.running} /> semitones</label>
    {/if}
    <label>Velocity <input type="number" min="1" max="127" bind:value={velocity} disabled={soundcheck.running} /></label>
    <label>Held <input type="number" min="50" max="10000" step="50" bind:value={holdMs} disabled={soundcheck.running} /> ms</label>
    <label>Ring <input type="number" min="0" max="10000" step="50" bind:value={tailMs} disabled={soundcheck.running} /> ms</label>
  </form>

  <form class="plan" onsubmit={(e) => (e.preventDefault(), start())}>
    <label>
      Heard on
      <select bind:value={inputName} disabled={soundcheck.running}>
        <option value="">{hearing ? `as routed: ${hearing.device.title}` : 'choose an input'}</option>
        {#each inputs as p (p.name)}<option value={p.name}>{p.title}</option>{/each}
      </select>
    </label>
    <label>
      Track
      <select bind:value={track} disabled={soundcheck.running}>
        <option value="">{hearing?.jack && at?.name === hearing.device.name ? `as routed (${hearing.jack})` : 'the whole input'}</option>
        <option value="*">the whole input</option>
        {#each tracks as t (t.name)}<option value={t.name}>{t.name}</option>{/each}
      </select>
    </label>
    {#if soundcheck.running}
      <button type="button" onclick={() => soundcheck.stop()}>Stop</button>
    {:else}
      <button class="primary" disabled={!!problem || !at || !session.library}>Play {keys.length} note{keys.length === 1 ? '' : 's'}</button>
    {/if}
    <span class="soft small">
      {#if problem}{problem}{:else}{seconds(runMs(plan))}{/if}
      {#if hearing}· {hearing.says}{:else if voice}· no route of the setup reaches an input from {voice.group}: choose where it is heard{/if}
    </span>
  </form>
{/if}

{#if soundcheck.at}
  <p class="num">{noteName(soundcheck.at.key)} · {soundcheck.at.n} of {soundcheck.at.of}</p>
{/if}
{#if soundcheck.error}<p class="warn" role="alert">{soundcheck.error}</p>{/if}

{#if soundcheck.summary}
  <h2 class="label">What it found</h2>
  {#if soundcheck.summary.says.length}
    <ul class="says">
      {#each soundcheck.summary.says as s, i (i)}<li class={s.verdict}>{s.says}</li>{/each}
    </ul>
  {:else}
    <p class="clear">Every note heard, in its window, in tune, over a quiet floor.</p>
  {/if}
{/if}

{#if soundcheck.results.length}
  <h2 class="label">{soundcheck.ran?.voice.label} on {soundcheck.ran?.heard}</h2>
  <table>
    <thead><tr><th>Note</th><th>Peak</th><th>Loudness</th><th>Cents</th><th>Silence</th><th>Hum</th><th>Found</th></tr></thead>
    <tbody>
      {#each soundcheck.results as r (r.key)}
        <tr>
          <td>{noteName(r.key)}</td>
          <td class="num">{db(r.measure.peakDb)}</td>
          <td class="num">{db(r.measure.loudnessDb)}</td>
          <td class="num">{r.measure.cents === undefined ? '—' : `${r.measure.cents > 0 ? '+' : ''}${r.measure.cents.toFixed(0)}`}</td>
          <td class="num">{db(r.measure.floorDb)}</td>
          <td class="num">{r.measure.hum ? `${r.measure.hum.hz} Hz +${r.measure.hum.db.toFixed(0)}` : '—'}</td>
          <td>
            {#each r.findings as f, i (i)}<span class="finding {f.verdict}">{f.says}</span>{/each}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
  {#if !soundcheck.running}
    <form class="plan" onsubmit={(e) => (e.preventDefault(), void soundcheck.keep(keepTitle))}>
      <input bind:value={title} placeholder={keepTitle} aria-label="The crate's title" />
      <button disabled={session.busy || !session.library || !soundcheck.results.some((r) => r.measure.heard)}>Keep the notes heard</button>
      <span class="soft small">each a recording, and a crate of them</span>
    </form>
  {/if}
{/if}

<style>
  .plan {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    flex-wrap: wrap;
    margin: 0.75rem 0;
  }
  .plan label {
    display: flex;
    gap: 0.35rem;
    align-items: center;
  }
  input[type='number'] {
    width: 5.5rem;
  }
  .note {
    width: 4rem;
  }
  h2 {
    margin: 1.5rem 0 0.5rem;
  }
  .says {
    margin: 0;
    padding-left: 1.2rem;
  }
  .finding {
    display: block;
  }
  .warn {
    color: var(--warn);
  }
  .look {
    color: var(--look);
  }
  .clear {
    color: var(--ok);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.85rem;
  }
  th,
  td {
    text-align: left;
    padding: 0.3rem 0.5rem;
    border-bottom: 1px solid var(--line);
    vertical-align: top;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
