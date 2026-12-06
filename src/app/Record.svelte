<script lang="ts">
  import Slider from './widgets/Slider.svelte';
  // Recording from an audio input (decisions 024 and 031, #31): the transport at the top (the input, Arm, a direct
  // Record, the monitor), the deck below it (the meter with gain, trigger and release on it and as the three main
  // sliders, the rest folded, the input's live pictures and its tuning), then the take under way drawn as it comes, then the session's
  // takes, newest first, each already a page in the library. The views are cell-ui's (decision 025).
  import Icon from './Icon.svelte';
  import ViewHead from './ViewHead.svelte';
  import { inputDevices, type InputDevice } from '@yggi/cell-ui/web';
  import { LevelMeter, Scope, Spectrum, Tuner, Waterfall, Waveform } from '@yggi/cell-ui/widgets';
  import { onMount } from 'svelte';
  import { PEAK_BLOCK, peaksTake, TAKE_BOUNDS } from '../core';
  import MicHelp from './MicHelp.svelte';
  import { recorder as r } from './record.svelte';
  import TakeRow from './TakeRow.svelte';
  import { pictures } from './pictures.svelte';
  import { theme } from './theme.svelte';

  let devices = $state.raw<InputDevice[]>([]);
  const host = typeof location === 'undefined' ? 'this site' : location.host;

  onMount(() => {
    void r.recover();
    void inputDevices().then((d) => (devices = d));
  });

  async function open() {
    await r.open();
    devices = await inputDevices(); // named once a device is allowed
  }
  /** Arm and Record open the input first when it is closed. */
  async function ready() {
    if (!r.capture) await open();
    return !!r.capture;
  }
  const arm = async () => (r.mode === 'armed' ? r.arm(false) : (await ready()) && r.arm(true));
  const record = async () => (r.mode === 'direct' ? r.record(false) : (await ready()) && r.record(true));
  const monitor = () => (r.monitoring = !r.monitoring);

  // A, R and M from anywhere but a field
  function keys(e: KeyboardEvent) {
    const el = e.target as HTMLElement | null;
    if (e.ctrlKey || e.metaKey || e.altKey || el?.closest('input, select, textarea, [contenteditable]')) return;
    const act = { a: arm, r: record, m: monitor }[e.key.toLowerCase()];
    if (act) (e.preventDefault(), void act());
  }

  // each change goes to the worker and the monitor; the meter's handles change gain and trigger by bind:
  $effect(() => {
    void [r.gain, r.trigger, r.triggerOn, r.release, r.releaseOn, r.length, r.preRoll];
    r.apply();
  });
  $effect(() => {
    void [r.monitoring, r.volume];
    r.monitor();
  });

  // the take under way, as a waveform over a window that grows in steps of 10 s, so it fills from the left
  const live = $derived(r.live ? { block: PEAK_BLOCK, rate: r.live.rate, frames: (r.live.minmax.length / 2) * PEAK_BLOCK, minmax: r.live.minmax } : null);
  const liveSeconds = $derived(live ? live.frames / live.rate : 0);
  const shown = $derived<[number, number]>([0, Math.max(10, Math.ceil(liveSeconds / 10) * 10)]);

  const db = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} dB`;
  const STATE = { waiting: 'Waiting', triggered: 'Triggered', releasing: 'Releasing', recording: 'Recording' } as const;
  const status = $derived(
    !r.capture
      ? 'Closed'
      : r.mode === 'direct'
        ? 'Recording directly'
        : r.mode === 'armed'
          ? r.state === 'waiting'
            ? r.triggerOn
              ? 'Armed: waiting for the trigger'
              : 'Armed'
            : STATE[r.state]
          : `Preview: ${STATE[r.state].toLowerCase()}`,
  );
</script>

<svelte:window onkeydown={keys} />

<ViewHead title="Record">From an audio input · a take each time the trigger fires, each saved as it ends</ViewHead>

<section class="transport" aria-label="Transport" data-mode={r.mode} data-state={r.state}>
  <div class="input">
    {#if r.capture}
      <span class="device" title={r.capture.label}>{r.capture.label}</span>
      <span class="soft">{r.capture.rate / 1000} kHz · {r.capture.channels === 1 ? 'mono' : 'stereo'}</span>
      <select bind:value={r.format} disabled={r.armed} aria-label="File">
        <option value="float32">32-bit float</option>
        <option value="pcm24">24-bit</option>
      </select>
      <button class="ghost" onclick={() => r.close()}>Close</button>
    {:else}
      <select bind:value={r.deviceId} aria-label="Device">
        <option value="">The default input</option>
        {#each devices as d (d.id)}<option value={d.id}>{d.label}</option>{/each}
      </select>
      <select bind:value={r.rate} aria-label="Rate">
        <option value={44100}>44.1 kHz</option>
        <option value={48000}>48 kHz</option>
        <option value={96000}>96 kHz</option>
      </select>
      <select bind:value={r.channels} aria-label="Channels">
        <option value={1}>mono</option>
        <option value={2}>stereo</option>
      </select>
      <select bind:value={r.format} aria-label="File">
        <option value="float32">32-bit float</option>
        <option value="pcm24">24-bit</option>
      </select>
      <button class="primary" onclick={open}>Open the input</button>
    {/if}
  </div>

  <div class="keys">
    <button class="arm" aria-pressed={r.mode === 'armed'} onclick={arm} title="Arm (A): a take each time the trigger fires">
      <span class="lamp"></span>{r.mode === 'armed' ? 'Armed' : 'Arm'}
    </button>
    <button class="rec" aria-pressed={r.mode === 'direct'} onclick={record} title="Record (R): now, whatever the trigger and the release">
      {#if r.mode === 'direct'}<Icon name="stop" />Stop{:else}<Icon name="record" />Record{/if}
    </button>
    <div class="monitor">
      <button class="ghost" aria-pressed={r.monitoring} onclick={monitor} title="Monitor (M): the input to the speakers; use headphones">Monitor</button>
      <Slider min="0" max="1" step="0.01" bind:value={r.volume} disabled={!r.monitoring} aria-label="Monitor volume" />
    </div>
  </div>

  <p class="status" aria-live="polite">
    <strong>{status}</strong>
    {#if live}<span class="clock">{liveSeconds.toFixed(1)} s</span>{/if}
    {#if r.saving}<span class="soft">saving {r.saving}…</span>{/if}
    {#if r.clip}<span class="clip">clipped {r.clip === 'gain' ? 'by the gain' : 'at the input'}</span>{/if}
  </p>
</section>

{#if r.error}<p class="warn" role="alert">{r.error}</p>{/if}
{#if r.refusal}<MicHelp refusal={r.refusal} {host} />{/if}

{#if r.capture}
  <section class="deck" aria-label="The input">
    <div class="meter" style:--cell-ui-beam="var(--ok)" style:--cell-ui-warn="var(--accent)">
      <LevelMeter
        tap={r.capture.tap}
        bind:gain={r.gain}
        bind:trigger={r.trigger}
        bind:clip={r.clip}
        release={r.releaseOn && r.triggerOn ? r.release : 0}
        state={r.state}
        armed={r.armed}
        label="Input level after the gain"
      />
    </div>

    <div class="controls">
      <label class="main">
        <span class="name">Gain</span>
        <output>{db(r.gain)}</output>
        <Slider min={TAKE_BOUNDS.gain[0]} max={TAKE_BOUNDS.gain[1]} step="0.5" bind:value={r.gain} />
      </label>
      <label class="main">
        <span class="name"><input type="checkbox" bind:checked={r.triggerOn} aria-label="Trigger on" /> Trigger</span>
        <output>{r.triggerOn ? `${r.trigger} dBFS` : 'off: a take on arming'}</output>
        <Slider min={TAKE_BOUNDS.trigger[0]} max={TAKE_BOUNDS.trigger[1]} step="1" bind:value={r.trigger} disabled={!r.triggerOn} />
      </label>
      <label class="main">
        <span class="name"><input type="checkbox" bind:checked={r.releaseOn} disabled={!r.triggerOn} aria-label="Release on" /> Release</span>
        <output>{r.releaseOn && r.triggerOn ? `${r.release} ms` : 'off: a take ends at its length'}</output>
        <Slider min={TAKE_BOUNDS.release[0]} max={TAKE_BOUNDS.release[1]} step="50" bind:value={r.release} disabled={!r.releaseOn || !r.triggerOn} />
      </label>
      <details class="more">
        <summary>Length {r.length} s · pre-roll {r.preRoll} ms</summary>
        <label class="sub">
          <span class="name">Length at most</span>
          <output>{r.length} s</output>
          <Slider min={TAKE_BOUNDS.length[0]} max={TAKE_BOUNDS.length[1]} step="1" bind:value={r.length} />
        </label>
        <label class="sub">
          <span class="name">Pre-roll</span>
          <output>{r.preRoll} ms</output>
          <Slider min={TAKE_BOUNDS.preRoll[0]} max={TAKE_BOUNDS.preRoll[1]} step="10" bind:value={r.preRoll} />
        </label>
      </details>
      <p class="soft hint">
        {r.triggerOn
          ? `Armed, a take starts at the first sample over the trigger, ${r.preRoll} ms before it kept, and ${r.releaseOn ? `ends ${r.release} ms below it` : 'runs to its length'}; then the next waits. Record takes one now, ignoring both.`
          : 'With no trigger, Arm takes one take at once, to its length or until disarmed.'}
      </p>
    </div>

    <div class="pictures">
      {#if pictures.runs('scope')}<div class="scope"><Scope tap={r.capture.tap} look={pictures.tube} ms={20} label="The input, as a scope" /></div>{/if}
      {#if pictures.runs('spectrum')}<div class="spectrum"><Spectrum tap={r.capture.tap} look={pictures.tube} pitch={pictures.byPitch} label="The input's spectrum" /></div>{/if}
      {#if pictures.runs('waterfall')}<div class="waterfall">
          <Waterfall tap={r.capture.tap} look={pictures.look} colour={pictures.byPitch ? 'pitch' : 'ramp'} seconds={6} label="The input's last 6 seconds, as a waterfall" />
        </div>{/if}
      {#if pictures.runs('tuner')}<div class="tuner">
          <Tuner tap={r.capture.tap} look={pictures.look} a4={pictures.a4} band={pictures.inTune} label="The input's tuning" />
        </div>{/if}
      <a class="tune small" href="#/settings/record" title="Which pictures run here, and how they look"><Icon name="settings" />Pictures</a>
    </div>
  </section>
{/if}

<section class="takes" aria-label="This session's takes">
  <div class="takeshead">
    <h2>Takes <span class="soft">{r.takes.length ? `· ${r.takes.length} this session, in recordings/takes` : ''}</span></h2>
    {#if r.takes.length}<button class="ghost" onclick={() => r.clearList()} title="The pages stay in the library">Clear the list</button>{/if}
  </div>

  <div class="now" class:on={!!live} data-mode={r.mode} aria-label="The take under way">
    {#if live}
      <Waveform take={peaksTake(live, 4096)} view={shown} look={pictures.look} label="The take under way" />
      <span class="badge">{r.live?.direct ? '● direct' : '● take'} · {liveSeconds.toFixed(1)} s</span>
    {:else}
      <p class="soft">
        {!r.capture
          ? 'Open the input, then Arm to take each phrase, or Record to take now.'
          : r.mode === 'armed'
            ? r.triggerOn
              ? `Waiting for the input to reach ${r.trigger} dBFS.`
              : 'Recording.'
            : 'Previewing: the meter shows what a take would do. Arm or Record to keep one.'}
      </p>
    {/if}
  </div>

  {#each r.takes as t, i (t.page + t.at)}
    <TakeRow take={t} fresh={i === 0 && !live} />
  {:else}
    <p class="soft empty">Every take is saved as a recording the moment it ends, named by its time; rename, chop or drop it here.</p>
  {/each}
</section>

<style>
  h2 {
    font-size: 1.05rem;
    margin: 0;
  }
  section {
    border: 1px solid var(--line);
    background: var(--panel);
    padding: var(--gap);
    min-width: 0;
  }
  section + section,
  .warn + section {
    margin-top: var(--gap);
  }

  /* the transport: the input, the keys, the status, sticky so it stays in reach above the takes */
  .transport {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem var(--gap);
    align-items: center;
    border-left: 4px solid var(--line);
  }
  .transport[data-mode='armed'] {
    border-left-color: var(--accent);
  }
  .transport[data-mode='direct'],
  .transport[data-mode='armed'][data-state='recording'],
  .transport[data-mode='armed'][data-state='releasing'] {
    border-left-color: var(--warn);
  }
  .input,
  .keys,
  .monitor {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
  }
  .device {
    max-width: 14rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }
  .keys button {
    min-height: 2.5rem;
    font-weight: 600;
  }
  .arm,
  .rec {
    min-width: 7rem;
  }
  .lamp {
    display: inline-block;
    width: 0.6rem;
    height: 0.6rem;
    margin-right: 0.45rem;
    border-radius: 50%;
    background: var(--line);
  }
  .arm[aria-pressed='true'] {
    border-color: var(--accent);
    color: var(--accent);
  }
  .arm[aria-pressed='true'] .lamp {
    background: var(--accent);
    box-shadow: 0 0 6px var(--accent);
  }
  .rec {
    color: var(--warn);
  }
  .rec[aria-pressed='true'] {
    background: var(--warn);
    border-color: var(--warn);
    color: var(--accent-ink);
  }
  .monitor button[aria-pressed='true'] {
    border-color: var(--ok);
    color: var(--ok);
  }
  .monitor :global(input) {
    width: 6rem;
  }
  .status {
    margin: 0 0 0 auto;
    display: flex;
    gap: 0.6rem;
    align-items: baseline;
    font-variant-numeric: tabular-nums;
  }
  .clock {
    color: var(--warn);
  }
  .clip {
    color: var(--warn);
    font-weight: 600;
  }

  /* the deck: the meter, the sliders, the pictures */
  .deck {
    display: grid;
    grid-template-columns: minmax(7rem, 9rem) minmax(14rem, 1fr) minmax(16rem, 1.4fr);
    gap: var(--gap);
    align-items: start;
  }
  .meter {
    height: 19rem;
    padding-bottom: 1.5rem;
  }
  .controls {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .controls label {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.2rem 0.5rem;
    align-items: center;
  }
  .controls label :global(input[type='range']) {
    grid-column: 1 / -1;
    width: 100%;
  }
  .name {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  .main .name {
    font-weight: 600;
  }
  output {
    font-variant-numeric: tabular-nums;
    color: var(--soft);
    font-size: 0.9em;
  }
  .main :global(input[type='range']) {
    height: 1.6rem;
  }
  .more {
    border-top: 1px solid var(--line);
    padding-top: 0.4rem;
  }
  .more summary {
    cursor: pointer;
    color: var(--soft);
    font-size: 0.9em;
  }
  .sub {
    margin-top: 0.5rem;
    font-size: 0.9em;
  }
  .hint {
    margin: 0;
  }
  .pictures {
    display: grid;
    gap: 0.5rem;
    min-width: 0;
  }
  .scope,
  .spectrum {
    height: 7rem;
  }
  .waterfall {
    height: 7.5rem;
  }
  .tuner {
    height: 6.5rem;
  }
  .tune {
    justify-self: end;
    display: inline-flex;
    gap: 0.3rem;
    align-items: center;
    color: var(--soft);
    font-size: 0.85em;
  }

  /* the takes: the one under way, then the saved, newest first */
  .takeshead {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--gap);
    margin-bottom: 0.5rem;
  }
  .now {
    position: relative;
    height: 5.5rem;
    border: 1px dashed var(--line);
    margin-bottom: 0.25rem;
  }
  .now[data-mode='armed'] {
    border-color: var(--accent);
  }
  .now.on {
    border-style: solid;
    border-color: var(--warn);
  }
  .now p {
    margin: 0;
    padding: 2rem 0.75rem 0;
    text-align: center;
  }
  .badge {
    position: absolute;
    top: 0.25rem;
    right: 0.4rem;
    color: var(--warn);
    font-size: 0.85em;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
  }
  .empty {
    margin: 0.75rem 0 0;
  }
  .soft {
    color: var(--soft);
    font-size: 0.9em;
  }
  .warn {
    color: var(--warn);
    margin: 0.5rem 0 0;
  }

  @media (max-width: 960px) {
    .deck {
      grid-template-columns: minmax(6rem, 8rem) 1fr;
    }
    .pictures {
      grid-column: 1 / -1;
      grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    }
  }
  @media (max-width: 640px) {
    .transport {
      position: static;
    }
    .keys {
      flex: 1 1 100%;
    }
    .arm,
    .rec {
      flex: 1;
      min-width: 0;
    }
    .status {
      margin-left: 0;
    }
    .deck {
      grid-template-columns: 5.5rem 1fr;
    }
  }
</style>
