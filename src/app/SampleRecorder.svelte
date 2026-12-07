<script lang="ts" module>
  type Under = 'none' | 'spectrum' | 'scope' | 'waterfall' | 'tuner';
  /** The picture under the buffer as last chosen, kept for the next time this session. */
  const last: { under?: Under; tab: string } = { tab: 'trigger' };
</script>

<script lang="ts">
  // The sample recorder (decisions 090 and 091, cell-universe#115): the sample editor's sheet (decision 082), its parts
  // the same components (`Workbench`, `Tabs`, `SliceCards`, the commands of `commands.ts`), small on the Record view and
  // large on a tap (decision 079). One picture: the rolling buffer's newest seconds, the slices the trigger and the
  // release find drawn over it, the take under way, and a live picture of the input under it as the editor has its
  // spectrogram. The slices as cards, each heard and kept by hand while the buffer holds it (held grey, soon let go
  // amber, gone faint, kept solid: decision 089's verdicts). Its foot: what is heard and the monitor on the left, Arm,
  // Record and Keep on the right. Its tabs: the input, the trigger, and what this session kept.
  import type { Geometry } from '@yggi/cell-ui/web';
  import { inputDevices, type InputDevice } from '@yggi/cell-ui/web';
  import { pixelOf } from '@yggi/cell-ui/dsp';
  import { LevelMeter, Scope, Spectrum, Tuner, Waterfall, Waveform } from '@yggi/cell-ui/widgets';
  import { PEAK_BLOCK, peaksTake, ROLLING_BOUNDS, TAKE_BOUNDS, type SliceSeen } from '../core';
  import Expand from '../ui/Expand.svelte';
  import Field from '../ui/Field.svelte';
  import KeepButton from '../ui/KeepButton.svelte';
  import KeyList from '../ui/KeyList.svelte';
  import Pill from '../ui/Pill.svelte';
  import Popover from '../ui/Popover.svelte';
  import Slider from '../ui/Slider.svelte';
  import Tabs from '../ui/Tabs.svelte';
  import Workbench from '../ui/Workbench.svelte';
  import { playhead, stop } from './audio';
  import { RECORDER_COMMANDS, keysOf, listen, type RecorderCommandId } from './commands';
  import Icon from './Icon.svelte';
  import MicHelp from './MicHelp.svelte';
  import { pictures } from './pictures.svelte';
  import { recorder as r } from './record.svelte';
  import { route, viewOf } from './route.svelte';
  import SliceCards, { type SliceCard } from './SliceCards.svelte';
  import TakeRow from './TakeRow.svelte';

  let devices = $state.raw<InputDevice[]>([]);
  const host = typeof location === 'undefined' ? 'this site' : location.host;
  let tab = $state(last.tab);
  const UNDERS: readonly [Under, string][] = [
    ['spectrum', 'Spectrum'],
    ['scope', 'Scope'],
    ['waterfall', 'Waterfall'],
    ['tuner', 'Tuner'],
  ];
  const runs = $derived(UNDERS.filter(([u]) => pictures.runs(u as 'scope')));
  let under = $state<Under>(last.under ?? (pictures.runs('spectrum') ? 'spectrum' : 'none'));
  $effect(() => {
    last.under = under;
    last.tab = tab;
  });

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

  const rate = $derived(r.capture?.rate ?? 48000);
  const blocks = $derived(Math.ceil(r.ring.capacity / PEAK_BLOCK));
  /** The picture's first frame: its time 0. */
  const base = $derived((Math.floor(r.ring.end / PEAK_BLOCK) - blocks) * PEAK_BLOCK);
  const duration = $derived((blocks * PEAK_BLOCK) / rate);
  const ringTake = $derived(r.ringPeaks.length ? peaksTake({ block: PEAK_BLOCK, rate, frames: blocks * PEAK_BLOCK, minmax: r.ringPeaks }) : null);
  /** The slices the picture holds, oldest first, numbered by their place in it: the picture's, the cards' and the keys'. */
  const shown = $derived(r.slices.filter((s) => (s.to ?? r.ring.end) > base));
  const chosenAt = $derived(shown.findIndex((s) => s.id === r.chosen));
  const chosen = $derived(chosenAt >= 0 ? shown[chosenAt] : undefined);
  const len = (s: SliceSeen) => ((s.to ?? r.ring.end) - s.from) / rate;
  const ago = (s: SliceSeen) => (r.ring.end - s.from) / rate;
  const cards = $derived<SliceCard[]>(
    shown.map((s) => {
      const st = r.standing(s);
      return {
        key: s.id,
        seconds: len(s),
        name: `${ago(s).toFixed(1)} s ago`,
        standing: st,
        says: st === 'soon' ? `${Math.ceil(r.leftOf(s))} s left` : undefined,
        open: s.to === undefined,
      };
    }),
  );
  const canKeep = $derived(!!chosen && chosen.to !== undefined && r.standing(chosen) !== 'gone' && r.standing(chosen) !== 'kept');
  const choose = (i: number) => shown[i] && (r.chosen = shown[i]!.id);
  const hear = (i: number) => shown[i] && r.standing(shown[i]!) !== 'gone' && ((r.chosen = shown[i]!.id), void r.hearSlice(shown[i]!.id));
  const keepAt = (i: number) => shown[i] && ((r.chosen = shown[i]!.id), r.keepSlice(shown[i]!.id));

  /** A command by name, from a key now and a MIDI binding later (decision 091). */
  function run(id: RecorderCommandId, value?: number) {
    const live = shown.filter((s) => r.standing(s) !== 'gone');
    switch (id) {
      case 'hear':
        return playhead() !== undefined ? stop() : chosen ? hear(chosenAt) : live.length && hear(shown.indexOf(live.at(-1)!));
      case 'stop':
        return stop();
      case 'slice':
        return hear(value ?? 0);
      case 'slice-prev':
      case 'slice-next': {
        if (!live.length) return;
        const at = live.findIndex((s) => s.id === r.chosen);
        const next = at < 0 ? live.length - 1 : Math.min(live.length - 1, Math.max(0, at + (id === 'slice-prev' ? -1 : 1)));
        return void (r.chosen = live[next]!.id);
      }
      case 'arm':
        return void arm();
      case 'record':
        return void record();
      case 'keep':
        return r.keepSlice();
      case 'monitor':
        return monitor();
      case 'edit': {
        const page = r.takes[0] && r.pageOf(r.takes[0]);
        if (page) ((r.sheet = false), route.go(viewOf(page.kind), page.name));
      }
    }
  }
  // on the Record view and in its sheet; a MIDI binding reaches it while it is here
  $effect(() => listen('recorder', RECORDER_COMMANDS, run));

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
  const recording = $derived(r.mode === 'direct' || (r.mode === 'armed' && (r.state === 'recording' || r.state === 'releasing')));
  const tone = $derived(!r.capture ? 'quiet' : recording ? 'warn' : r.mode === 'armed' ? 'live' : 'normal');
  const under_ = $derived(r.current ? (r.ring.end - r.current.from) / rate : 0);
</script>

{#snippet layer(g: Geometry)}
  {@const x = (f: number) => g.box.x + pixelOf(g.x, (f - base) / rate, g.box.w)}
  {@const left = g.box.x}
  <div class="layer">
    <!-- the ring's oldest quarter: what is there is soon let go -->
    <span class="old" style:left="{left}px" style:width="{x(base + r.ring.capacity * 0.25) - left}px"></span>
    {#if r.current}
      <span class="writing" class:direct={r.current.direct} style:left="{Math.max(left, x(r.current.from))}px" style:width="{x(r.ring.end) - Math.max(left, x(r.current.from))}px"
      ></span>
    {/if}
    {#each shown as s, i (s.id)}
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
        aria-label="Slice {i + 1} on the picture"
        title="Slice {i + 1} · {cards[i]?.seconds.toFixed(2)} s"
        onclick={() => (r.chosen = s.id)}
      >
        <b>{i + 1}</b>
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
    <Pill {tone}>{status}</Pill>
    {#if r.capture}<span class="soft small device" title={r.capture.label}>{r.capture.label} · {rate / 1000} kHz · {r.capture.channels === 1 ? 'mono' : 'stereo'}</span>{/if}
  {/snippet}
  {#snippet large()}
    <div class="recorder-sheet">
      <Workbench live={recording ? 'recording' : r.mode === 'armed' ? 'live' : 'rest'} label="The sample recorder">
        {#snippet tools()}
          {#if r.capture}
            <button class="ghost" onclick={() => r.close()} disabled={r.armed} title="The input closed, its buffer let go">Close the input</button>
          {:else}
            <button class="primary" onclick={open}>Open the input</button>
          {/if}
          <span class="spacer"></span>
          <label class="under">
            <span class="sr">Under the buffer</span>
            <select bind:value={under} aria-label="Under the buffer">
              {#each runs as [u, name] (u)}<option value={u}>{name}</option>{/each}
              <option value="none">The buffer alone</option>
            </select>
          </label>
          <Popover label="Keys" class="ghost icon" title="Keys">
            {#snippet button()}<Icon name="keyboard" />{/snippet}
            <KeyList keys={keysOf(RECORDER_COMMANDS)}>Tap a slice on the picture or its card to choose it; its card's arrow keeps it.</KeyList>
          </Popover>
          <a class="tune" href="#/settings/record" title="Which pictures run here, and how they look" aria-label="The recorder's settings"><Icon name="settings" /></a>
        {/snippet}

        {#snippet stage()}
          <div class="stage">
            {#if r.capture}
              <div class="meter" style:--cell-ui-warn="var(--look)">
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
            <div class="pics" class:alone={under === 'none' || !r.capture}>
              <div class="wave">
                {#if ringTake}
                  <Waveform take={ringTake} view={[0, duration]} look={pictures.look} label="The rolling buffer: the input's last {Math.round(duration)} s" overlay={layer} />
                  <span class="ago left">−{Math.round(duration)} s</span><span class="ago right">now</span>
                  {#if r.current}<span class="badge">{r.current.direct ? '● direct' : '● take'} · {under_.toFixed(1)} s</span>{/if}
                {:else}
                  <div class="blank">
                    <p class="soft">The input's last {r.seconds} s will roll by here, each sound the trigger finds marked over it.</p>
                    <button class="primary" onclick={open}>Open the input</button>
                  </div>
                {/if}
              </div>
              {#if r.capture && under !== 'none'}
                <div class="graph">
                  {#if under === 'spectrum'}<Spectrum tap={r.capture.tap} look={pictures.tube} pitch={pictures.byPitch} label="The input's spectrum" />
                  {:else if under === 'scope'}<Scope tap={r.capture.tap} look={pictures.tube} ms={20} label="The input, as a scope" />
                  {:else if under === 'waterfall'}<Waterfall
                      tap={r.capture.tap}
                      look={pictures.look}
                      colour={pictures.byPitch ? 'pitch' : 'ramp'}
                      seconds={6}
                      label="The input's last 6 seconds, as a waterfall"
                    />
                  {:else}<Tuner tap={r.capture.tap} look={pictures.look} a4={pictures.a4} band={pictures.inTune} label="The input's tuning" />{/if}
                </div>
              {/if}
            </div>
          </div>
        {/snippet}

        {#snippet strip()}
          <SliceCards
            slices={cards}
            selected={chosenAt >= 0 ? chosenAt : undefined}
            label="Slices in the rolling buffer"
            empty={r.capture
              ? r.triggerOn
                ? `Each sound over ${r.trigger} dBFS is marked here as it comes.`
                : 'With the trigger off, nothing is marked: Arm or Record takes one take.'
              : 'Nothing yet: open the input.'}
            onplay={hear}
            onchoose={choose}
            onkeep={keepAt}
          />
        {/snippet}

        {#snippet panel()}
          <Tabs
            label="The recorder's panels"
            bind:value={tab}
            height="var(--pane)"
            tabs={[
              { id: 'input', label: 'Input' },
              { id: 'trigger', label: 'Trigger' },
              { id: 'kept', label: 'Kept', count: r.takes.length },
            ]}
          >
            {#snippet children(t)}
              {#if t === 'input'}
                <div class="params">
                  {#if r.capture}
                    <Field name="Input" group span={2}>
                      <div class="row">
                        <span class="device-name" title={r.capture.label}>{r.capture.label}</span>
                        <span class="soft small">{rate / 1000} kHz · {r.capture.channels === 1 ? 'mono' : 'stereo'} · the last {Math.round(r.ring.capacity / rate)} s held</span>
                      </div>
                    </Field>
                  {:else}
                    <Field name="Device">
                      <select bind:value={r.deviceId} aria-label="Device">
                        <option value="">The default input</option>
                        {#each devices as d (d.id)}<option value={d.id}>{d.label}</option>{/each}
                      </select>
                    </Field>
                    <Field name="Rate">
                      <select bind:value={r.rate} aria-label="Rate">
                        <option value={44100}>44.1 kHz</option>
                        <option value={48000}>48 kHz</option>
                        <option value={96000}>96 kHz</option>
                      </select>
                    </Field>
                    <Field name="Channels">
                      <select bind:value={r.channels} aria-label="Channels">
                        <option value={1}>mono</option>
                        <option value={2}>stereo</option>
                      </select>
                    </Field>
                  {/if}
                  <Field name="File">
                    <select bind:value={r.format} disabled={r.armed} aria-label="File">
                      <option value="float32">32-bit float</option>
                      <option value="pcm24">24-bit</option>
                    </select>
                  </Field>
                  <Field name="Monitor" value={r.monitoring ? `${Math.round(r.volume * 100)} %` : 'off'} group>
                    {#snippet toggle()}<input type="checkbox" bind:checked={r.monitoring} aria-label="Monitor on" />{/snippet}
                    <Slider min="0" max="1" step="0.01" bind:value={r.volume} disabled={!r.monitoring} aria-label="Monitor volume in the panel" />
                  </Field>
                  <Field name="Rolling buffer" value="{r.seconds} s">
                    <Slider
                      min={ROLLING_BOUNDS.seconds[0]}
                      max={ROLLING_BOUNDS.seconds[1]}
                      step="5"
                      bind:value={r.seconds}
                      onchange={resize}
                      disabled={r.armed}
                      aria-label="Rolling buffer seconds"
                    />
                  </Field>
                </div>
              {:else if t === 'trigger'}
                <div class="params">
                  <Field name="Gain" value={db(r.gain)}>
                    <Slider min={TAKE_BOUNDS.gain[0]} max={TAKE_BOUNDS.gain[1]} step="0.5" bind:value={r.gain} ondblclick={() => (r.gain = 0)} aria-label="Gain" />
                  </Field>
                  <Field name="Trigger" value={r.triggerOn ? `${r.trigger} dBFS` : 'off'} group>
                    {#snippet toggle()}<input type="checkbox" bind:checked={r.triggerOn} aria-label="Trigger on" />{/snippet}
                    <Slider min={TAKE_BOUNDS.trigger[0]} max={TAKE_BOUNDS.trigger[1]} step="1" bind:value={r.trigger} disabled={!r.triggerOn} aria-label="Trigger" />
                  </Field>
                  <Field name="Release" value={r.releaseOn && r.triggerOn ? `${r.release} ms` : 'off'} group>
                    {#snippet toggle()}<input type="checkbox" bind:checked={r.releaseOn} disabled={!r.triggerOn} aria-label="Release on" />{/snippet}
                    <Slider
                      min={TAKE_BOUNDS.release[0]}
                      max={TAKE_BOUNDS.release[1]}
                      step="50"
                      bind:value={r.release}
                      disabled={!r.releaseOn || !r.triggerOn}
                      aria-label="Release"
                    />
                  </Field>
                  <Field name="Margin" value="{r.margin} ms">
                    <Slider min={ROLLING_BOUNDS.margin[0]} max={ROLLING_BOUNDS.margin[1]} step="10" bind:value={r.margin} aria-label="Margin" />
                  </Field>
                  <Field name="Pre-roll" value="{r.preRoll} ms">
                    <Slider min={TAKE_BOUNDS.preRoll[0]} max={TAKE_BOUNDS.preRoll[1]} step="10" bind:value={r.preRoll} aria-label="Pre-roll" />
                  </Field>
                  <Field name="Length at most" value="{r.length} s">
                    <Slider min={TAKE_BOUNDS.length[0]} max={TAKE_BOUNDS.length[1]} step="1" bind:value={r.length} aria-label="Length at most" />
                  </Field>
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
                {#each r.takes as tk, i (tk.page + tk.at)}<TakeRow take={tk} fresh={i === 0 && !r.current} />{/each}
              {/if}
            {/snippet}
          </Tabs>
        {/snippet}

        {#if r.error}<p class="warn small" role="alert">{r.error}</p>{/if}
        {#if r.refusal}<MicHelp refusal={r.refusal} {host} />{/if}

        {#snippet transport()}
          <button class="primary" disabled={!chosen || r.standing(chosen) === 'gone'} onclick={() => run('hear')} title="Hear the slice chosen (Space or H)" aria-label="Hear">
            <Icon name="play" /><span class="wide">Hear</span>
          </button>
          <button onclick={stop} aria-label="Stop"><Icon name="stop" /></button>
          <div class="monitor">
            <button class="ghost" aria-pressed={r.monitoring} onclick={monitor} title="Monitor (M): the input to the speakers; use headphones">Monitor</button>
            <Slider min="0" max="1" step="0.01" bind:value={r.volume} disabled={!r.monitoring} aria-label="Monitor volume" />
          </div>
          <p class="status" aria-live="polite">
            {#if chosen}<span class={r.standing(chosen)}>
                Slice {chosenAt + 1}: {r.standing(chosen) === 'held' || r.standing(chosen) === 'soon'
                  ? `let go in ${Math.ceil(r.leftOf(chosen))} s`
                  : r.standing(chosen) === 'kept'
                    ? 'kept'
                    : 'let go'}
              </span>{/if}
            {#if r.saving}<span class="soft">saving {r.saving}…</span>{/if}
            {#if r.clip}<span class="clip">clipped {r.clip === 'gain' ? 'by the gain' : 'at the input'}</span>{/if}
          </p>
        {/snippet}
        {#snippet actions()}
          <button class="arm" aria-pressed={r.mode === 'armed'} onclick={arm} title="Arm (A): each slice kept with its margin">
            <span class="lamp"></span>{r.mode === 'armed' ? 'Armed' : 'Arm'}
          </button>
          <button class="rec" aria-pressed={r.mode === 'direct'} onclick={record} title="Record (R): everything from now, the slices only cutting it">
            {#if r.mode === 'direct'}<Icon name="stop" />Stop recording{:else}<Icon name="record" />Record{/if}
          </button>
          <KeepButton disabled={!canKeep} onclick={() => r.keepSlice()} title="Keep (K): the slice chosen, with its margins, while the buffer holds it">
            Keep{chosen ? ` ${chosenAt + 1}` : ''}
          </KeepButton>
        {/snippet}
      </Workbench>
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
  .device {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }
  .spacer {
    flex: 1;
  }
  .recorder-sheet {
    --pane: 9.5rem;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .under select {
    width: 9rem;
  }
  .tune {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: var(--ctl);
    min-height: var(--ctl);
    color: var(--soft);
  }
  :global(.trigger.icon) {
    padding: 0;
    min-width: var(--ctl);
  }
  /* the stage: the meter beside the pictures, the buffer over a live picture of the input as the editor's are */
  .stage {
    display: flex;
    gap: 0.5rem;
    min-height: 0;
  }
  .meter {
    width: 5.5rem;
    flex: none;
    padding-bottom: 1.2rem;
  }
  .pics {
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: grid;
    grid-template-rows: minmax(0, 3fr) minmax(0, 2fr);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
  }
  .pics.alone {
    grid-template-rows: minmax(0, 1fr);
  }
  .wave {
    position: relative;
    min-height: 0;
  }
  .graph {
    position: relative;
    min-height: 0;
    border-top: 1px solid var(--line);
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
    background: linear-gradient(to right, var(--look-soft), transparent);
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
    border: 1px solid var(--line-strong);
    border-radius: 0;
    background: color-mix(in srgb, var(--text) 5%, transparent);
    color: var(--soft);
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
    border-color: var(--look);
    color: var(--look);
    background: var(--look-soft);
  }
  .slice.gone {
    border-color: var(--line);
    color: var(--soft);
    background: transparent;
  }
  .slice.kept {
    border-color: var(--text);
    color: var(--text);
    background: var(--accent-soft);
  }
  .slice.chosen {
    border-width: 2px;
    box-shadow: 0 0 0 1px var(--bg);
  }
  .params {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
    gap: 0.5rem 1rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: baseline;
  }
  .device-name {
    font-weight: 600;
    max-width: 16rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .hint {
    margin: 0.5rem 0 0;
  }
  .kept-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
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
    border-color: var(--text);
  }
  .arm[aria-pressed='true'] .lamp {
    background: var(--text);
    box-shadow: 0 0 6px var(--text);
  }
  .rec {
    color: var(--warn);
  }
  .rec[aria-pressed='true'] {
    background: var(--warn);
    border-color: var(--warn);
    color: var(--accent-ink);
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
    border-color: var(--text);
  }
  .status {
    margin: 0 0 0 0.3rem;
    display: flex;
    gap: 0.6rem;
    min-width: 0;
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
  }
  .status .soon {
    color: var(--look);
  }
  .status .gone {
    color: var(--soft);
  }
  .clip,
  .warn {
    color: var(--warn);
  }
  .warn {
    margin: 0;
  }
  .soft {
    color: var(--soft);
  }
  .small {
    font-size: 0.85em;
  }
  @media (max-width: 640px) {
    .recorder-sheet {
      --pane: 7rem;
    }
    .meter {
      width: 3.5rem;
      overflow: hidden;
    }
    /* the foot in one row: hear, stop, arm, record, keep; the monitor is the Input tab's here */
    .monitor,
    .status,
    .under,
    .wide {
      display: none;
    }
    .arm,
    .rec {
      min-width: 0;
      flex: 1;
    }
  }
</style>
