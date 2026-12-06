<script lang="ts">
  // Recording from an audio input in the EP-133's way of working (issue #14, decision 024): gain, trigger and release
  // set on the meter, the take's state previewed on the live input until the record toggle is armed, and then
  // recorded; a take kept raw, its gain in the page's recipe. The views are cell-ui's (decision 025).
  import { inputDevices, type InputDevice } from '@yggi/cell-ui/web';
  import { LevelMeter, Scope, Spectrograph, Spectrum, Waterfall, Waveform } from '@yggi/cell-ui/widgets';
  import { onMount } from 'svelte';
  import { TAKE_BOUNDS } from '../core';
  import { recorder as r, type Pending } from './record.svelte';
  import { theme } from './theme.svelte';

  let devices = $state.raw<InputDevice[]>([]);
  const titles = $state<Record<string, string>>({});
  /** Each take's view, seconds, shared by its waveform and its spectrogram. */
  const views = $state<Record<string, [number, number]>>({});
  // The title a take is saved under when none is typed: its time, as a name.
  const titleOf = (p: Pending) =>
    `Take ${p.at
      .replace('T', ' ')
      .replace(/:\d\dZ$/, '')
      .replace(':', '.')}`;
  const seconds = (frames: number, rate: number) => `${(frames / rate).toFixed(2)} s`;
  const since = (frame: number | undefined) => (frame === undefined || !r.capture ? '' : seconds(frame, r.capture.rate));

  onMount(() => {
    void r.recover();
    void inputDevices().then((d) => (devices = d));
  });

  async function open() {
    await r.open();
    devices = await inputDevices(); // named once a device is allowed
  }

  // Each change goes to the worker; the meter's handles change gain and trigger by bind:.
  $effect(() => {
    void [r.gain, r.trigger, r.triggerOn, r.release, r.releaseOn, r.length];
    r.apply();
  });
</script>

<header class="viewhead">
  <p class="label">From an audio input · gain, trigger, release; previewed until armed</p>
  <h1>Record</h1>
</header>

<div class="cols">
  <section>
    <h2>Input</h2>
    <label>
      Device
      <select bind:value={r.deviceId} disabled={!!r.capture}>
        <option value="">The default input</option>
        {#each devices as d (d.id)}<option value={d.id}>{d.label}</option>{/each}
      </select>
    </label>
    <div class="row">
      <label>
        Rate
        <select bind:value={r.rate} disabled={!!r.capture}>
          <option value={44100}>44.1 kHz</option>
          <option value={48000}>48 kHz</option>
          <option value={96000}>96 kHz</option>
        </select>
      </label>
      <label>
        Channels
        <select bind:value={r.channels} disabled={!!r.capture}>
          <option value={1}>mono</option>
          <option value={2}>stereo</option>
        </select>
      </label>
      <label>
        File
        <select bind:value={r.format} disabled={r.armed}>
          <option value="float32">32-bit float</option>
          <option value="pcm24">24-bit</option>
        </select>
      </label>
    </div>
    <div class="row">
      {#if r.capture}
        <button onclick={() => r.close()}>Close {r.capture.label}</button>
        <span class="soft">{r.capture.rate / 1000} kHz, {r.capture.channels === 1 ? 'mono' : `${r.capture.channels} channels`}</span>
      {:else}
        <button class="primary" onclick={open}>Open the input</button>
      {/if}
    </div>
    {#if r.error}<p class="warn" role="alert">{r.error}</p>{/if}
    <p class="soft">Another rate is an edit of the take, not a recording setting.</p>
  </section>

  {#if r.capture}
    <section class="take">
      <h2>Take</h2>
      <div class="meter">
        <LevelMeter
          tap={r.capture.tap}
          bind:gain={r.gain}
          bind:trigger={r.trigger}
          release={r.releaseOn ? r.release : 0}
          state={r.state}
          armed={r.armed}
          label="Input level after the gain"
        />
      </div>
      <div class="settings">
        <label><input type="checkbox" bind:checked={r.triggerOn} /> Trigger at {r.trigger} dBFS</label>
        <p class="soft">{r.triggerOn ? 'A take starts on the first sample at or over the trigger, after the gain, with 50 ms before it.' : 'A take starts on arming.'}</p>
        <label><input type="checkbox" bind:checked={r.releaseOn} /> Release</label>
        <label class="range">
          <input type="range" min={TAKE_BOUNDS.release[0]} max={TAKE_BOUNDS.release[1]} step="50" bind:value={r.release} disabled={!r.releaseOn || !r.triggerOn} />
          {r.release} ms below the trigger ends a take
        </label>
        <label class="range"><input type="range" min="1" max={TAKE_BOUNDS.length[1]} step="1" bind:value={r.length} /> {r.length} s at most</label>
        <button class="arm" aria-pressed={r.armed} onclick={() => r.arm(!r.armed)}>{r.armed ? 'Armed: recording the next take' : 'Arm'}</button>
        <p class="soft" aria-live="polite">
          {r.armed ? 'Armed' : 'Preview'}: {r.state}{#if r.last.start}; the last {r.last.start.kind === 'start' && r.last.start.armed ? 'take' : 'preview'} started at {since(
              r.last.start.kind === 'start' ? r.last.start.trigger : undefined,
            )}{#if r.last.end && r.last.end.kind === 'end'}, ended at {since(r.last.end.to)} ({r.last.end.why}){/if}{/if}.
        </p>
      </div>
      <div class="scope"><Scope tap={r.capture.tap} look={theme.tube} ms={20} label="The input, as a scope" /></div>
      <div class="spectrum"><Spectrum tap={r.capture.tap} look={theme.tube} pitch label="The input's spectrum" /></div>
      <div class="waterfall"><Waterfall tap={r.capture.tap} look={theme.look} seconds={6} label="The input's last 6 seconds, as a waterfall" /></div>
    </section>
  {/if}
</div>

{#if r.pending.length}
  <section class="takes">
    <h2>Takes to keep</h2>
    {#each r.pending as p (p.path)}
      <article>
        <div class="wave"><Waveform take={{ channels: p.channels, sampleRate: p.rate }} bind:view={views[p.path]} look={theme.look} label="The take" /></div>
        <div class="graph"><Spectrograph take={{ channels: p.channels, sampleRate: p.rate }} bind:view={views[p.path]} look={theme.look} label="The take's spectrogram" /></div>
        <div class="row">
          <input class="text" bind:value={titles[p.path]} placeholder={titleOf(p)} aria-label="Title" />
          <span class="soft">
            {seconds(p.channels[0]?.length ?? 0, p.rate)} · {p.channels.length === 1 ? 'mono' : `${p.channels.length} ch`} · {p.rate / 1000} kHz{p.gain
              ? ` · gain ${p.gain > 0 ? '+' : ''}${p.gain} dB in the recipe`
              : ''}{p.why ? ` · ended by ${p.why}` : ' · recovered'}
          </span>
          <button class="primary" onclick={() => r.save(p, titles[p.path] || titleOf(p))}>Save</button>
          <button onclick={() => r.discard(p)}>Let go</button>
        </div>
      </article>
    {/each}
    <p class="soft">A saved take opens as its page, where the sample editor trims it on a clone (decision 019).</p>
  </section>
{/if}

<style>
  h2 {
    font-size: 1.05rem;
    margin: 1rem 0 0.5rem;
  }
  .cols {
    display: grid;
    gap: var(--gap);
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
    align-items: start;
  }
  section {
    border: 1px solid var(--line);
    background: var(--panel);
    padding: 0 var(--gap) var(--gap);
    min-width: 0;
  }
  .take {
    display: grid;
    grid-template-columns: minmax(6.5rem, 9rem) 1fr;
    gap: 0 var(--gap);
  }
  .take h2,
  .take .scope,
  .take .spectrum,
  .take .waterfall {
    grid-column: 1 / -1;
  }
  .meter {
    height: 18rem;
    padding-bottom: 1.5rem;
  }
  .scope,
  .spectrum,
  .waterfall {
    height: 10rem;
    margin-top: var(--gap);
  }
  .waterfall {
    height: 12rem;
  }
  .takes {
    margin-top: var(--gap);
  }
  .takes article {
    border-top: 1px solid var(--line);
    padding: var(--gap) 0 0;
  }
  .wave {
    height: 7rem;
  }
  .graph {
    height: 7rem;
    margin: 2px 0 0.5rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
  }
  label {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    margin: 0.5rem 0;
  }
  /* a slider under its words, the full width, so the words never wrap around it */
  .range {
    flex-direction: column-reverse;
    align-items: stretch;
    gap: 0.25rem;
  }
  .range input {
    width: 100%;
  }
  .settings label:not(.range) {
    flex-wrap: nowrap;
  }
  .settings p {
    margin: 0 0 0.5rem 1.5rem;
  }
  .arm[aria-pressed='true'] {
    background: var(--warn);
    color: var(--accent-ink);
    border-color: var(--warn);
  }
  .text {
    flex: 1;
    min-width: 12rem;
  }
  .soft {
    color: var(--soft);
    font-size: 0.9em;
  }
  .warn {
    color: var(--warn);
  }
  @media (max-width: 640px) {
    .take {
      grid-template-columns: 5.5rem 1fr;
    }
    .settings p {
      margin-left: 0;
    }
    /* a take's words on a line of their own, its two buttons together under them */
    .takes .row .soft {
      flex: 1 1 100%;
    }
  }
</style>
