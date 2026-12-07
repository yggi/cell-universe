<script lang="ts">
  // The sample recorder (decision 089, cell-universe#115): one sheet that never scrolls, as the sample editor's
  // (decision 082) and in the same Expand (decision 079), small on the Record view and large on a tap. One picture: the
  // rolling buffer's newest seconds, the slices the trigger and the release find drawn over it (held, soon let go in its
  // oldest quarter, gone, kept) and the take under way; a slice chosen is heard and kept by hand while it is held. Its
  // foot the keeping: Arm (each slice kept with its margin), Record (one take, nothing let go, the slices its cuts),
  // Keep (the slice chosen), the monitor. Its tabs: the input, the trigger, and what this session kept.
  import type { Geometry } from '@yggi/cell-ui/web';
  import { inputDevices, type InputDevice } from '@yggi/cell-ui/web';
  import { pixelOf } from '@yggi/cell-ui/dsp';
  import { LevelMeter, Scope, Spectrum, Tuner, Waterfall, Waveform } from '@yggi/cell-ui/widgets';
  import { PEAK_BLOCK, peaksTake, ROLLING_BOUNDS, TAKE_BOUNDS, type SliceSeen } from '../core';
  import Expand from '../ui/Expand.svelte';
  import Slider from '../ui/Slider.svelte';
  import Icon from './Icon.svelte';
  import MicHelp from './MicHelp.svelte';
  import { pictures } from './pictures.svelte';
  import { recorder as r, type SliceStanding } from './record.svelte';
  import TakeRow from './TakeRow.svelte';

  let devices = $state.raw<InputDevice[]>([]);
  const host = typeof location === 'undefined' ? 'this site' : location.host;
  type Tab = 'input' | 'trigger' | 'kept';
  let tab = $state<Tab>('trigger');

  $effect(() => {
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
  /** The ring made again at its new length, while nothing is recorded. */
  const resize = () => r.capture && r.mode === 'preview' && void r.open();

  // the slices held, newest last; the chosen one, or the newest held
  const rate = $derived(r.capture?.rate ?? 48000);
  const blocks = $derived(Math.ceil(r.ring.capacity / PEAK_BLOCK));
  /** The picture's first frame: its time 0. */
  const base = $derived((Math.floor(r.ring.end / PEAK_BLOCK) - blocks) * PEAK_BLOCK);
  const duration = $derived((blocks * PEAK_BLOCK) / rate);
  const ringTake = $derived(r.ringPeaks.length ? peaksTake({ block: PEAK_BLOCK, rate, frames: blocks * PEAK_BLOCK, minmax: r.ringPeaks }) : null);
  const shown = $derived(r.slices.filter((s) => (s.to ?? r.ring.end) > base));
  const chosen = $derived(r.slices.find((s) => s.id === r.chosen));
  const number = (s: SliceSeen) => r.slices.indexOf(s) + 1;
  const len = (s: SliceSeen) => ((s.to ?? r.ring.end) - s.from) / rate;
  const fmt = (sec: number) => (sec >= 1 ? `${sec.toFixed(2)} s` : `${Math.round(sec * 1000)} ms`);
  const WORD: Record<SliceStanding, string> = { held: 'held', soon: 'soon let go', gone: 'let go', kept: 'kept' };

  // A, R, K, H and M from anywhere but a field, on the Record view or in the sheet
  function keys(e: KeyboardEvent) {
    const el = e.target as HTMLElement | null;
    if (e.ctrlKey || e.metaKey || e.altKey || el?.closest('input, select, textarea, [contenteditable]')) return;
    const k = e.key.toLowerCase();
    const act = { a: arm, r: record, m: monitor, k: () => r.keepSlice(), h: () => r.hearSlice() }[k];
    if (act) return (e.preventDefault(), void act());
    // the arrows choose the slice before or after
    if (k === 'arrowleft' || k === 'arrowright') {
      const list = shown.filter((s) => r.standing(s) !== 'gone');
      if (!list.length) return;
      const at = list.findIndex((s) => s.id === r.chosen);
      const next = at < 0 ? list.length - 1 : Math.min(list.length - 1, Math.max(0, at + (k === 'arrowleft' ? -1 : 1)));
      r.chosen = list[next]!.id;
      e.preventDefault();
    }
  }

  $effect(() => {
    void [r.gain, r.trigger, r.triggerOn, r.release, r.releaseOn, r.length, r.preRoll, r.margin];
    r.apply();
  });
  $effect(() => {
    void [r.monitoring, r.volume];
    r.monitor();
  });

  const db = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} dB`;
  const STATE = { waiting: 'waiting', triggered: 'triggered', releasing: 'releasing', recording: 'recording' } as const;
  const status = $derived(
    !r.capture
      ? 'Closed'
      : r.mode === 'direct'
        ? 'Recording directly'
        : r.mode === 'armed'
          ? r.state === 'waiting'
            ? 'Armed: waiting for the trigger'
            : `Armed: ${STATE[r.state]}`
          : `Preview: ${STATE[r.state]}`,
  );
  const under = $derived(r.current ? (r.ring.end - r.current.from) / rate : 0);
</script>

<svelte:window onkeydown={keys} />

{#snippet layer(g: Geometry)}
  {@const x = (f: number) => g.box.x + pixelOf(g.x, (f - base) / rate, g.box.w)}
  {@const left = g.box.x}
  <div class="layer" aria-hidden="false">
    <!-- the ring's oldest quarter: what is there is soon let go -->
    <span class="old" style:left="{left}px" style:width="{x(base + r.ring.capacity * 0.25) - left}px"></span>
    {#if r.current}
      <span class="writing" class:direct={r.current.direct} style:left="{Math.max(left, x(r.current.from))}px" style:width="{x(r.ring.end) - Math.max(left, x(r.current.from))}px"
      ></span>
    {/if}
    {#each shown as s (s.id)}
      {@const a = Math.max(left, x(s.from))}
      {@const b = x(s.to ?? r.ring.end)}
      {@const m = (r.margin / 1000) * rate}
      {#if r.chosen === s.id}<span class="margin" style:left="{Math.max(left, x(s.from - m))}px" style:width="{x((s.to ?? r.ring.end) + m) - Math.max(left, x(s.from - m))}px"
        ></span>{/if}
      <button
        class="slice {r.standing(s)}"
        class:chosen={r.chosen === s.id}
        class:open={s.to === undefined}
        style:left="{a}px"
        style:width="{Math.max(3, b - a)}px"
        aria-label="Slice {number(s)}, {fmt(len(s))}, {WORD[r.standing(s)]}"
        title="Slice {number(s)} · {fmt(len(s))} · {WORD[r.standing(s)]}"
        onclick={() => (r.chosen = s.id)}
      >
        <b>{number(s)}</b>
      </button>
    {/each}
  </div>
{/snippet}

<Expand bind:open={r.sheet} label="Sample recorder" fill expand={() => 'Open the sample recorder'}>
  {#snippet peek()}
    <div class="peek">
      {#if ringTake}
        <Waveform take={ringTake} view={[0, duration]} look={pictures.look} label="The rolling buffer" overlay={layer} />
      {:else}
        <p class="soft">Open the sample recorder: the input's last {r.seconds} s always in view, each sound found marked, kept by hand or armed.</p>
      {/if}
    </div>
  {/snippet}
  {#snippet head()}
    <span class="pill" data-mode={r.mode} data-state={r.state}>{status}</span>
    {#if r.capture}<span class="soft small device" title={r.capture.label}>{r.capture.label} · {rate / 1000} kHz · {r.capture.channels === 1 ? 'mono' : 'stereo'}</span>{/if}
  {/snippet}
  {#snippet large()}
    <div class="recorder" data-mode={r.mode}>
      <div class="stage">
        {#if r.capture}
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
        {/if}
        <div class="wave">
          {#if ringTake}
            <Waveform take={ringTake} view={[0, duration]} look={pictures.look} label="The rolling buffer: the input's last {Math.round(duration)} s" overlay={layer} />
            <span class="ago left">−{Math.round(duration)} s</span><span class="ago right">now</span>
            {#if r.current}<span class="badge">{r.current.direct ? '● direct' : '● take'} · {under.toFixed(1)} s</span>{/if}
          {:else}
            <div class="blank">
              <p class="soft">The input's last {r.seconds} s will roll by here, each sound the trigger finds marked over it.</p>
              <button class="primary" onclick={open}>Open the input</button>
            </div>
          {/if}
        </div>
      </div>

      <div class="strip" role="group" aria-label="Slices in the rolling buffer">
        {#each shown as s (s.id)}
          {@const st = r.standing(s)}
          <button class="chip {st}" class:sel={r.chosen === s.id} onclick={() => (r.chosen = s.id)} aria-label="Choose slice {number(s)}">
            <b>{number(s)}</b>
            {fmt(len(s))}
            <span class="soft">{st === 'soon' ? `${Math.ceil(r.leftOf(s))} s left` : WORD[st]}</span>
          </button>
        {:else}
          <p class="soft small">
            {r.capture
              ? r.triggerOn
                ? `Each sound over ${r.trigger} dBFS is marked here as it comes.`
                : 'With the trigger off, nothing is marked: Arm or Record takes one take.'
              : 'Nothing yet.'}
          </p>
        {/each}
      </div>

      <div class="panel">
        <div class="tabs" role="tablist" aria-label="The recorder's panels">
          {#each [['input', 'Input'], ['trigger', 'Trigger'], ['kept', 'Kept']] as [id, name] (id)}
            <button role="tab" class="tab" aria-selected={tab === id} onclick={() => (tab = id as Tab)}>
              {name}{#if id === 'kept' && r.takes.length}<span class="count">{r.takes.length}</span>{/if}
            </button>
          {/each}
        </div>
        <div class="pane" role="tabpanel">
          {#if tab === 'input'}
            <div class="row">
              {#if r.capture}
                <span class="device-name" title={r.capture.label}>{r.capture.label}</span>
                <span class="soft">{rate / 1000} kHz · {r.capture.channels === 1 ? 'mono' : 'stereo'} · the last {Math.round(r.ring.capacity / rate)} s held</span>
                <button class="ghost" onclick={() => r.close()} disabled={r.armed}>Close</button>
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
                <button class="primary" onclick={open}>Open the input</button>
              {/if}
              <select bind:value={r.format} disabled={r.armed} aria-label="File">
                <option value="float32">32-bit float</option>
                <option value="pcm24">24-bit</option>
              </select>
            </div>
            {#if r.capture}
              <div class="pictures">
                {#if pictures.runs('scope')}<div><Scope tap={r.capture.tap} look={pictures.tube} ms={20} label="The input, as a scope" /></div>{/if}
                {#if pictures.runs('spectrum')}<div><Spectrum tap={r.capture.tap} look={pictures.tube} pitch={pictures.byPitch} label="The input's spectrum" /></div>{/if}
                {#if pictures.runs('waterfall')}<div>
                    <Waterfall
                      tap={r.capture.tap}
                      look={pictures.look}
                      colour={pictures.byPitch ? 'pitch' : 'ramp'}
                      seconds={6}
                      label="The input's last 6 seconds, as a waterfall"
                    />
                  </div>{/if}
                {#if pictures.runs('tuner')}<div><Tuner tap={r.capture.tap} look={pictures.look} a4={pictures.a4} band={pictures.inTune} label="The input's tuning" /></div>{/if}
              </div>
              <a class="soft small" href="#/settings/record" title="Which pictures run here, and how they look"><Icon name="settings" /> Pictures</a>
            {/if}
          {:else if tab === 'trigger'}
            <div class="params">
              <label>
                <span class="name">Gain <output>{db(r.gain)}</output></span>
                <Slider min={TAKE_BOUNDS.gain[0]} max={TAKE_BOUNDS.gain[1]} step="0.5" bind:value={r.gain} aria-label="Gain" />
              </label>
              <label>
                <span class="name">
                  <input type="checkbox" bind:checked={r.triggerOn} aria-label="Trigger on" /> Trigger <output>{r.triggerOn ? `${r.trigger} dBFS` : 'off'}</output>
                </span>
                <Slider min={TAKE_BOUNDS.trigger[0]} max={TAKE_BOUNDS.trigger[1]} step="1" bind:value={r.trigger} disabled={!r.triggerOn} aria-label="Trigger" />
              </label>
              <label>
                <span class="name">
                  <input type="checkbox" bind:checked={r.releaseOn} disabled={!r.triggerOn} aria-label="Release on" /> Release
                  <output>{r.releaseOn && r.triggerOn ? `${r.release} ms` : 'off'}</output>
                </span>
                <Slider min={TAKE_BOUNDS.release[0]} max={TAKE_BOUNDS.release[1]} step="50" bind:value={r.release} disabled={!r.releaseOn || !r.triggerOn} aria-label="Release" />
              </label>
              <label>
                <span class="name">Margin <output>{r.margin} ms</output></span>
                <Slider min={ROLLING_BOUNDS.margin[0]} max={ROLLING_BOUNDS.margin[1]} step="10" bind:value={r.margin} aria-label="Margin" />
              </label>
              <label>
                <span class="name">Pre-roll <output>{r.preRoll} ms</output></span>
                <Slider min={TAKE_BOUNDS.preRoll[0]} max={TAKE_BOUNDS.preRoll[1]} step="10" bind:value={r.preRoll} aria-label="Pre-roll" />
              </label>
              <label>
                <span class="name">Length at most <output>{r.length} s</output></span>
                <Slider min={TAKE_BOUNDS.length[0]} max={TAKE_BOUNDS.length[1]} step="1" bind:value={r.length} aria-label="Length at most" />
              </label>
              <label>
                <span class="name">Rolling buffer <output>{r.seconds} s</output></span>
                <Slider
                  min={ROLLING_BOUNDS.seconds[0]}
                  max={ROLLING_BOUNDS.seconds[1]}
                  step="5"
                  bind:value={r.seconds}
                  onchange={resize}
                  disabled={r.armed}
                  aria-label="Rolling buffer seconds"
                />
              </label>
            </div>
            <p class="soft small hint">
              {r.triggerOn
                ? `A slice starts at the first sample over the trigger (${r.preRoll} ms before it with it) and ${r.releaseOn ? `ends ${r.release} ms below it` : 'runs to its length'}. Armed, each is kept with ${r.margin} ms either side, slices whose margins meet one take. Record keeps everything from now, the slices its cuts.`
                : 'With no trigger, Arm and Record both take one take at once, to its length or until stopped.'}
            </p>
          {:else}
            <div class="kept-head">
              <span class="soft small">{r.takes.length ? `${r.takes.length} this session, in recordings/takes` : 'Every take is a recording the moment it ends.'}</span>
              {#if r.takes.length}<button class="ghost" onclick={() => r.clearList()} title="The pages stay in the library">Clear the list</button>{/if}
            </div>
            {#each r.takes as t, i (t.page + t.at)}<TakeRow take={t} fresh={i === 0 && !r.current} />{/each}
          {/if}
        </div>
      </div>

      {#if r.error}<p class="warn small" role="alert">{r.error}</p>{/if}
      {#if r.refusal}<MicHelp refusal={r.refusal} {host} />{/if}

      <div class="foot">
        <button class="arm" aria-pressed={r.mode === 'armed'} onclick={arm} title="Arm (A): each slice kept with its margin">
          <span class="lamp"></span>{r.mode === 'armed' ? 'Armed' : 'Arm'}
        </button>
        <button class="rec" aria-pressed={r.mode === 'direct'} onclick={record} title="Record (R): everything from now, the slices only cutting it">
          {#if r.mode === 'direct'}<Icon name="stop" />Stop{:else}<Icon name="record" />Record{/if}
        </button>
        <button
          class="keep"
          disabled={!chosen || r.standing(chosen) === 'gone' || r.standing(chosen) === 'kept'}
          onclick={() => r.keepSlice()}
          title="Keep (K): the slice chosen, with its margin, while the buffer holds it"
        >
          <Icon name="down" />Keep{chosen ? ` ${number(chosen)}` : ''}
        </button>
        <button class="ghost" disabled={!chosen || r.standing(chosen) === 'gone'} onclick={() => r.hearSlice()} title="Hear (H) the slice chosen">
          <Icon name="play" />Hear
        </button>
        <div class="monitor">
          <button class="ghost" aria-pressed={r.monitoring} onclick={monitor} title="Monitor (M): the input to the speakers; use headphones">Monitor</button>
          <Slider min="0" max="1" step="0.01" bind:value={r.volume} disabled={!r.monitoring} aria-label="Monitor volume" />
        </div>
        <span class="spacer"></span>
        <p class="status" aria-live="polite">
          {#if chosen}<span class={r.standing(chosen)}>
              Slice {number(chosen)}: {r.standing(chosen) === 'held' || r.standing(chosen) === 'soon' ? `let go in ${Math.ceil(r.leftOf(chosen))} s` : WORD[r.standing(chosen)]}
            </span>{/if}
          {#if r.saving}<span class="soft">saving {r.saving}…</span>{/if}
          {#if r.clip}<span class="clip">clipped {r.clip === 'gain' ? 'by the gain' : 'at the input'}</span>{/if}
        </p>
      </div>
    </div>
  {/snippet}
</Expand>

<style>
  .peek {
    height: 6rem;
    position: relative;
  }
  .peek p {
    margin: 0;
    padding: 2rem 1rem 0;
    text-align: center;
  }
  .pill {
    font-size: 0.8rem;
    padding: 0.1rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: 999px;
  }
  .pill[data-mode='armed'] {
    border-color: var(--accent);
    color: var(--accent);
  }
  .pill[data-mode='direct'],
  .pill[data-mode='armed'][data-state='recording'],
  .pill[data-mode='armed'][data-state='releasing'] {
    border-color: var(--warn);
    color: var(--warn);
  }
  .device {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }
  /* the sheet: the picture takes what the strip, the panel and the foot leave; nothing scrolls but a pane */
  .recorder {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }
  .stage {
    flex: 1 1 auto;
    min-height: 9rem;
    display: flex;
    gap: 0.5rem;
    padding: 0.6rem 0.75rem 0.3rem;
  }
  .meter {
    width: 5.5rem;
    flex: none;
    padding-bottom: 1.2rem;
  }
  .wave {
    position: relative;
    flex: 1;
    min-width: 0;
    border: 1px solid var(--line);
  }
  .recorder[data-mode='armed'] .wave {
    border-color: var(--accent);
  }
  .recorder[data-mode='direct'] .wave {
    border-color: var(--warn);
  }
  .blank {
    height: 100%;
    display: grid;
    place-content: center;
    gap: 0.6rem;
    text-align: center;
    padding: 1rem;
  }
  .ago {
    position: absolute;
    bottom: 0.15rem;
    font-size: 0.75rem;
    color: var(--soft);
    pointer-events: none;
  }
  .ago.left {
    left: 0.3rem;
  }
  .ago.right {
    right: 0.3rem;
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
  .layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .layer > * {
    position: absolute;
    top: 0;
    bottom: 0;
  }
  .old {
    background: linear-gradient(to right, color-mix(in srgb, var(--accent) 16%, transparent), transparent);
  }
  .writing {
    background: color-mix(in srgb, var(--warn) 14%, transparent);
    border-left: 2px solid var(--warn);
  }
  .margin {
    background: color-mix(in srgb, var(--text) 8%, transparent);
  }
  .slice {
    pointer-events: auto;
    padding: 0;
    min-height: 0;
    min-width: 0;
    border: 1px solid var(--soft);
    border-radius: 0;
    background: color-mix(in srgb, var(--text) 9%, transparent);
    color: var(--text);
    font-size: 0.7rem;
    display: flex;
    align-items: flex-start;
    justify-content: flex-start;
    overflow: hidden;
  }
  .slice b {
    padding: 0.05rem 0.2rem;
  }
  .slice.open {
    border-right-style: dashed;
  }
  .slice.soon {
    border-color: var(--accent);
    color: var(--accent);
    background: color-mix(in srgb, var(--accent) 16%, transparent);
  }
  .slice.gone {
    border-color: var(--line);
    color: var(--soft);
    background: transparent;
  }
  .slice.kept {
    border-color: var(--ok);
    color: var(--ok);
    background: color-mix(in srgb, var(--ok) 14%, transparent);
  }
  .slice.chosen {
    border-width: 2px;
    box-shadow: 0 0 0 1px var(--bg);
  }
  .strip {
    flex: none;
    display: flex;
    gap: 0.35rem;
    overflow-x: auto;
    padding: 0.3rem 0.75rem;
    min-height: 2.4rem;
    align-items: center;
  }
  .strip p {
    margin: 0;
  }
  .chip {
    flex: none;
    display: inline-flex;
    gap: 0.35rem;
    align-items: baseline;
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
    padding: 0.2rem 0.5rem;
  }
  .chip.sel {
    border-color: var(--text);
    box-shadow: inset 0 0 0 1px var(--text);
  }
  .chip.soon {
    border-color: var(--accent);
    color: var(--accent);
  }
  .chip.gone {
    opacity: 0.55;
  }
  .chip.kept {
    border-color: var(--ok);
  }
  .panel {
    flex: none;
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--line);
    height: 13.5rem;
    min-height: 0;
  }
  .tabs {
    display: flex;
    gap: 0.25rem;
    padding: 0.3rem 0.75rem 0;
    border-bottom: 1px solid var(--line);
    flex: none;
  }
  .tab {
    border: 0;
    border-bottom: 2px solid transparent;
    border-radius: 0;
    background: transparent;
    padding: 0.3rem 0.6rem;
  }
  .tab[aria-selected='true'] {
    border-bottom-color: var(--accent);
    color: var(--accent);
  }
  .count {
    margin-left: 0.35rem;
    font-size: 0.75em;
    color: var(--soft);
  }
  .pane {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 0.5rem 0.75rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
  }
  .device-name {
    font-weight: 600;
    max-width: 16rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .pictures {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
    gap: 0.5rem;
    margin: 0.5rem 0 0.3rem;
  }
  .pictures > div {
    height: 6.5rem;
  }
  .params {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
    gap: 0.5rem 1rem;
  }
  .params label {
    display: grid;
    gap: 0.15rem;
  }
  .name {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    font-size: 0.9em;
  }
  output {
    margin-left: auto;
    color: var(--soft);
    font-variant-numeric: tabular-nums;
  }
  .hint {
    margin: 0.5rem 0 0;
  }
  .kept-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .foot {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
    padding: 0.5rem 0.75rem;
    border-top: 1px solid var(--line);
  }
  .foot button {
    min-height: 2.4rem;
  }
  .arm,
  .rec {
    font-weight: 600;
    min-width: 6.5rem;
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
  .keep:not(:disabled) {
    border-color: var(--ok);
    color: var(--ok);
  }
  .monitor {
    display: flex;
    gap: 0.3rem;
    align-items: center;
  }
  .monitor :global(input) {
    width: 5rem;
  }
  .monitor button[aria-pressed='true'] {
    border-color: var(--ok);
    color: var(--ok);
  }
  .spacer {
    flex: 1;
  }
  .status {
    margin: 0;
    display: flex;
    gap: 0.6rem;
    font-size: 0.85rem;
    font-variant-numeric: tabular-nums;
  }
  .status .soon {
    color: var(--accent);
  }
  .status .gone {
    color: var(--soft);
  }
  .status .kept {
    color: var(--ok);
  }
  .clip,
  .warn {
    color: var(--warn);
  }
  .warn {
    margin: 0 0.75rem;
  }
  .soft {
    color: var(--soft);
  }
  .small {
    font-size: 0.85em;
  }
  @media (max-width: 640px) {
    .meter {
      width: 3.5rem;
    }
    .panel {
      height: 11rem;
    }
    .monitor :global(input) {
      display: none;
    }
  }
</style>
