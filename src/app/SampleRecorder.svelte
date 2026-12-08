<script lang="ts" module>
  type Under = 'none' | 'spectrum' | 'waterfall' | 'tuner';
  /** The picture under the buffer as last chosen, kept for the next time this session. */
  const last: { under?: Under; tab: string } = { tab: 'trigger' };
</script>

<script lang="ts">
  // The sample recorder (decisions 090 and 092, cell-universe#115): the sample editor's sheet (decision 082), its parts
  // the same components (`Workbench`, `Tabs`, `SliceCards`, the commands of `commands.ts`), small on the Record view and
  // large on a tap (decision 079). One picture: the rolling buffer's newest seconds, the slices the trigger and the
  // release find drawn over it, the take under way, and a live picture of the input under it as the editor has its
  // spectrogram. The slices as cards, each heard and kept by hand while the buffer holds it (held grey, soon let go
  // amber, gone faint, kept solid: decision 089's verdicts). Its foot: what is heard and the monitor on the left, Arm,
  // Record and Keep on the right. Its tabs: the input, the trigger, and what this session kept.
  // Each slice is kept or dropped by its toggle (decision 110): dropped by default while previewing, kept while armed; a
  // drop is let go with the buffer, warning as it nears its edge, and a kept slice the buffer let go stays at the
  // flow's left, the buffer running on their right. The slice chosen that the buffer lets go is in limbo, held until
  // another is chosen and said so; dropping a kept one asks first. Pause holds the buffer as it is.
  import { inputDevices, type InputDevice } from '@yggi/cell-ui/web';
  import { Spectrum, Tuner, Waterfall } from '@yggi/cell-ui/widgets';
  import { PEAK_BLOCK, ROLLING_BOUNDS, TAKE_BOUNDS, type SliceSeen } from '../core';
  import Choice from '../ui/Choice.svelte';
  import Expand from '../ui/Expand.svelte';
  import Field from '../ui/Field.svelte';
  import KeepButton from '../ui/KeepButton.svelte';
  import KeyList from '../ui/KeyList.svelte';
  import LiveFlow, { type FlowKept, type FlowSpan } from '../ui/LiveFlow.svelte';
  import Bar from '../ui/Bar.svelte';
  import Pill from '../ui/Pill.svelte';
  import PlayButton from '../ui/PlayButton.svelte';
  import Popover from '../ui/Popover.svelte';
  import SliceCards, { type SliceCard } from '../ui/SliceCards.svelte';
  import Slider from '../ui/Slider.svelte';
  import Tabs from '../ui/Tabs.svelte';
  import Workbench from '../ui/Workbench.svelte';
  import { dbSaid } from '../ui/levels';
  import { playhead, stop } from './audio';
  import { clocks } from './clock.svelte';
  import { RECORDER_COMMANDS, keysOf, listen, type RecorderCommandId } from './commands';
  import Icon from './Icon.svelte';
  import MicHelp from './MicHelp.svelte';
  import { pictures } from './pictures.svelte';
  import { recorder as r } from './record.svelte';
  import TakeRow from './TakeRow.svelte';

  let devices = $state.raw<InputDevice[]>([]);
  const host = typeof location === 'undefined' ? 'this site' : location.host;
  let tab = $state(last.tab);
  // the scope is the flow's own now (decision 093); under it, one live picture of the input more, or none
  const UNDERS = [
    { value: 'spectrum', label: 'Spectrum', short: 'Spectr.', hint: 'what sounds, by frequency' },
    { value: 'waterfall', label: 'Waterfall', short: 'Fall', hint: 'the spectrum over the last 6 s' },
    { value: 'tuner', label: 'Tuner', short: 'Tuner', hint: 'the pitch against A4' },
  ] as const;
  const unders = $derived([...UNDERS.filter((u) => pictures.runs(u.value)), { value: 'none' as const, label: 'The flow alone', short: 'None' }]);
  let under = $state<Under>(last.under && last.under !== ('scope' as Under) ? last.under : pictures.runs('spectrum') ? 'spectrum' : 'none');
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
  /** A take on the leading device's Start, to its Stop (decision 106): the input opened first. */
  const onStart = async () => (r.onClock ? r.armOnClock(false) : (await ready()) && r.armOnClock(true));
  const leader = $derived(clocks.leader());
  const monitor = () => (r.monitoring = !r.monitoring);
  /** The ring made again at its new length, while nothing is recorded. */
  const resize = () => r.capture && r.mode === 'preview' && void r.open();

  const rate = $derived(r.capture?.rate ?? 48000);
  const blocks = $derived(Math.ceil(r.ring.capacity / PEAK_BLOCK));
  /** The picture's first frame: its time 0. */
  const base = $derived((Math.floor(r.ring.end / PEAK_BLOCK) - blocks) * PEAK_BLOCK);
  const duration = $derived((blocks * PEAK_BLOCK) / rate);
  /** The rolling buffer as the flow's history: its newest block ends where the ring does. */
  const history = $derived(
    r.ringPeaks.length ? { minmax: r.ringPeaks, blockSeconds: PEAK_BLOCK / rate, newest: (r.ring.end - Math.floor(r.ring.end / PEAK_BLOCK) * PEAK_BLOCK) / rate } : undefined,
  );
  /** The keep area's slices: kept, or the one in limbo, that the ring has let go, oldest first (decision 110). */
  const keptArea = $derived(r.slices.filter((s) => s.from < r.ring.start && (r.standing(s) === 'kept' || r.standing(s) === 'limbo')));
  /** The slices the picture holds, oldest first, numbered by their place in it: the picture's, the cards' and the keys'. */
  const shown = $derived([...keptArea, ...r.slices.filter((s) => !keptArea.includes(s) && (s.to ?? r.ring.end) > base)]);
  const chosenAt = $derived(shown.findIndex((s) => s.id === r.chosen));
  const chosen = $derived(chosenAt >= 0 ? shown[chosenAt] : undefined);
  const len = (s: SliceSeen) => ((s.to ?? r.ring.end) - s.from) / rate;
  const ago = (s: SliceSeen) => (r.ring.end - s.from) / rate;
  /** What a slice is called until named: the word for its sound, else how long ago it began. */
  const called = (s: SliceSeen) => r.infos.get(s.id)?.word ?? `${ago(s).toFixed(1)} s ago`;
  const cards = $derived<SliceCard[]>(
    shown.map((s) => {
      const st = r.standing(s);
      const info = r.infos.get(s.id);
      return {
        key: s.id,
        seconds: len(s),
        name: r.names.get(s.id) ?? '',
        placeholder: called(s),
        info,
        tags: r.ticked.get(s.id) ?? new Set(),
        standing: st,
        keep: r.keeps(s),
        says: st === 'soon' ? `${r.keeps(s) ? '' : 'dropped in '}${Math.ceil(r.leftOf(s))} s${r.keeps(s) ? ' left' : ''}` : undefined,
        open: s.to === undefined,
      };
    }),
  );
  const kept = $derived<FlowKept[]>(
    keptArea.map((s, i) => ({
      key: s.id,
      minmax: r.slicePeaks.get(s.id) ?? new Float32Array(0),
      tone: r.standing(s) === 'limbo' ? 'limbo' : 'kept',
      label: String(i + 1),
      name: r.names.get(s.id) ?? called(s),
      chosen: r.chosen === s.id,
    })),
  );
  const spans = $derived<FlowSpan[]>(
    shown.slice(keptArea.length).map((s, j) => ({
      key: s.id,
      from: (r.ring.end - s.from) / rate,
      to: s.to === undefined ? 0 : (r.ring.end - s.to) / rate,
      tone: r.standing(s),
      keep: r.keeps(s),
      label: String(keptArea.length + j + 1),
      name: r.names.get(s.id) ?? called(s),
      chosen: r.chosen === s.id,
      open: s.to === undefined,
    })),
  );
  /** The trigger on the flow's line: none while it is off. */
  const trigger = {
    get on() {
      return r.triggerOn ? r.trigger : null;
    },
    set on(v: number | null) {
      if (v !== null) r.trigger = v;
    },
  };
  const canKeep = $derived(!!chosen && chosen.to !== undefined && r.standing(chosen) !== 'gone' && r.standing(chosen) !== 'kept');
  /** Edit: the slice chosen kept and opened, or one kept opened, or with none chosen the last take. */
  const canEdit = $derived(chosen ? canKeep || r.standing(chosen) === 'kept' : r.takes.length > 0);
  const toggleInput = () => (r.capture ? !r.armed && r.close() : void open());
  const choose = (i: number) => shown[i] && r.choose(shown[i]!.id);
  const hear = (i: number) => shown[i] && r.standing(shown[i]!) !== 'gone' && (r.choose(shown[i]!.id), void r.hearSlice(shown[i]!.id));
  const toggleAt = (i: number) => shown[i] && (r.choose(shown[i]!.id), void r.toggle(shown[i]!.id));
  /** The slice chosen, in limbo: gone from the buffer, held only while it stays chosen. */
  const limbo = $derived(chosen && r.standing(chosen) === 'limbo' ? chosen : undefined);

  /** A command by name, from a key now and a MIDI binding later (decision 092). */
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
        return r.choose(live[next]!.id);
      }
      case 'arm':
        return void arm();
      case 'record':
        return void record();
      case 'keep':
        return r.keepSlice();
      case 'drop':
        return void r.toggle();
      case 'pause':
        return r.pause();
      case 'monitor':
        return monitor();
      case 'edit':
        return r.edit();
      case 'input':
        return toggleInput();
      case 'trigger':
        return void (r.trigger = Math.round(TAKE_BOUNDS.trigger[0] + (value ?? 0) * (TAKE_BOUNDS.trigger[1] - TAKE_BOUNDS.trigger[0])));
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

  const STATE = { waiting: 'waiting', triggered: 'triggered', releasing: 'releasing', recording: 'recording' } as const;
  const status = $derived(
    !r.capture
      ? 'Closed'
      : r.paused
        ? 'Paused: the buffer held'
        : r.mode === 'direct'
          ? 'Recording directly'
          : r.mode === 'armed'
            ? r.state === 'waiting'
              ? 'Armed: waiting for the trigger'
              : `Armed: ${STATE[r.state]}`
            : `Preview: ${STATE[r.state]}`,
  );
  const recording = $derived(r.mode === 'direct' || (r.mode === 'armed' && (r.state === 'recording' || r.state === 'releasing')));
  const tone = $derived(!r.capture || r.paused ? 'quiet' : recording ? 'warn' : r.mode === 'armed' ? 'live' : 'normal');
  const under_ = $derived(r.current ? (r.ring.end - r.current.from) / rate : 0);
</script>

<Expand bind:open={r.sheet} label="Sample recorder" fill expand={() => 'Open the sample recorder'}>
  {#snippet peek()}
    <div class="peek">
      {#if r.capture}
        <LiveFlow
          compact
          source={r.capture.tap}
          gain={r.gain}
          {history}
          seconds={duration}
          {spans}
          {kept}
          paused={r.paused}
          trigger={trigger.on}
          bind:clip={r.clip}
          label="The input now and its last {Math.round(duration)} s"
          onchoose={(k) => r.choose(Number(k))}
        />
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
          {#if r.capture}<span class="soft small device-line">{r.triggerOn ? `Trigger ${r.trigger} dBFS: drag its line` : 'Trigger off'}</span>{/if}
          <span data-grow></span>
          <Choice label="Under the flow" bind:value={under} options={unders} />
          <Popover label="Keys" class="ghost icon" title="Keys">
            {#snippet button()}<Icon name="keyboard" />{/snippet}
            <KeyList keys={keysOf(RECORDER_COMMANDS)}>
              Tap a slice on the picture or its card to choose it; its card's Keep or Drop says what happens to it. Kept slices stay at the left once the buffer lets them go. Drag
              the trigger's line.
            </KeyList>
          </Popover>
          <a class="tune" href="#/settings/record" title="Which pictures run here, and how they look" aria-label="The recorder's settings"><Icon name="settings" /></a>
        {/snippet}

        {#snippet stage()}
          <div class="pics" class:alone={under === 'none' || !r.capture}>
            <div class="wave">
              {#if r.capture}
                <LiveFlow
                  source={r.capture.tap}
                  gain={r.gain}
                  {history}
                  seconds={duration}
                  {spans}
                  {kept}
                  paused={r.paused}
                  writing={r.current ? under_ : undefined}
                  bind:trigger={trigger.on}
                  range={TAKE_BOUNDS.trigger}
                  bind:clip={r.clip}
                  label="The input now at the right, flowing left into its last {Math.round(duration)} s"
                  onchoose={(k) => r.choose(Number(k))}
                />
                {#if r.current}<span class="badge">{r.current.direct ? '● direct' : '● take'} · {under_.toFixed(1)} s</span>{/if}
              {:else}
                <div class="blank">
                  <p class="soft">What comes in will play live at the right and flow left into the input's last {r.seconds} s, each sound the trigger finds marked over it.</p>
                  <button class="primary" onclick={open}>Open the input</button>
                </div>
              {/if}
            </div>
            {#if r.capture && under !== 'none'}
              <div class="graph">
                {#if under === 'spectrum'}<Spectrum tap={r.capture.tap} look={pictures.tube} pitch={pictures.byPitch} label="The input's spectrum" />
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
        {/snippet}

        {#snippet strip()}
          <SliceCards
            slices={cards}
            follow
            selected={chosenAt >= 0 ? chosenAt : undefined}
            label="Slices in the rolling buffer"
            empty={r.capture
              ? r.triggerOn
                ? `Each sound over ${r.trigger} dBFS is marked here as it comes.`
                : 'With the trigger off, nothing is marked: Arm or Record takes one take.'
              : 'Nothing yet: open the input.'}
            onplay={hear}
            onchoose={choose}
            onname={(i, name) => shown[i] && r.name(shown[i]!.id, name)}
            ontag={(i, tag) => shown[i] && r.tag(shown[i]!.id, tag)}
            ontoggle={toggleAt}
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
                <div class="params cell-ui-grid">
                  {#if r.capture}
                    <Field name="Input" group span={2}>
                      <div class="row cell-ui-row">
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
                <div class="params cell-ui-grid">
                  <Field name="Gain" value={dbSaid(r.gain)}>
                    <Slider min={TAKE_BOUNDS.gain[0]} max={TAKE_BOUNDS.gain[1]} step="0.5" bind:value={r.gain} ondblclick={() => (r.gain = 0)} aria-label="Gain" />
                  </Field>
                  <Field name="Trigger" value={r.triggerOn ? dbSaid(r.trigger, 0, 'dBFS') : 'off'} group>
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
                    ? `A slice starts ${r.preRoll} ms before the trigger and ${r.releaseOn ? `ends ${r.release} ms below it` : 'runs to its length'}; armed, each is kept with ${r.margin} ms either side. Record keeps everything, the slices its cuts.`
                    : 'No trigger: Arm and Record take one take now, to its length or until stopped.'}
                </p>
              {:else}
                <Bar>
                  <span class="soft small">{r.takes.length ? `${r.takes.length} this session, in recordings/takes` : 'Every take is a recording the moment it ends.'}</span>
                  {#snippet end()}{#if r.takes.length}<button class="ghost" onclick={() => r.clearList()} title="The pages stay in the library">
                        Clear the list
                      </button>{/if}{/snippet}
                </Bar>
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
            {#if limbo}<span class="limbo" role="alert">
                Slice {chosenAt + 1} has left the buffer: held only while chosen. Keep it, or it is dropped when you choose another.
              </span>
            {:else if chosen}<span class={r.standing(chosen)}>
                Slice {chosenAt + 1}: {r.standing(chosen) === 'held' || r.standing(chosen) === 'soon'
                  ? r.keeps(chosen)
                    ? chosen.to === undefined
                      ? 'kept once it ends'
                      : 'kept'
                    : `dropped in ${Math.ceil(r.leftOf(chosen))} s unless kept`
                  : r.standing(chosen) === 'kept'
                    ? 'kept'
                    : 'let go'}
              </span>{/if}
            {#if r.saving}<span class="soft">saving {r.saving}…</span>{/if}
            {#if r.clip}<span class="clip">clipped {r.clip === 'gain' ? 'by the gain' : 'at the input'}</span>{/if}
          </p>
        {/snippet}
        {#snippet actions()}
          <button
            class="ghost input"
            aria-pressed={!!r.capture}
            onclick={toggleInput}
            disabled={!!r.capture && r.armed}
            title={r.capture ? 'Close the input (I): its buffer let go' : 'Open the input (I)'}
            aria-label={r.capture ? 'Close the input' : 'Open the input'}
          >
            <Icon name="plug" /><span class="wide">{r.capture ? 'Close' : 'Open'}</span>
          </button>
          <button
            class="ghost pause"
            aria-pressed={r.paused}
            onclick={() => r.pause()}
            disabled={!r.capture || r.armed}
            title={r.paused ? 'Let the buffer run on (P)' : 'Pause (P): the buffer held as it is, nothing going in; the scope and the meter run on'}
            aria-label={r.paused ? 'Let the buffer run on' : 'Pause the buffer'}
          >
            <Icon name={r.paused ? 'play' : 'pause'} /><span class="wide">{r.paused ? 'Run on' : 'Pause'}</span>
          </button>
          <button class="arm" aria-pressed={r.mode === 'armed'} onclick={arm} title="Arm (A): each slice kept with its margin">
            <span class="lamp"></span>{r.mode === 'armed' ? 'Armed' : 'Arm'}
          </button>
          <PlayButton
            kind="record"
            playing={r.mode === 'direct'}
            stopLabel="Stop recording"
            title="Record (R): everything from now, the slices only cutting it"
            onplay={record}
            onstop={record}
          />
          {#if leader || r.onClock}
            <button class="arm" aria-pressed={r.onClock} onclick={onStart} title={`A take on ${leader?.title ?? 'the leader'}'s Start, to its Stop: armed on the clock`}>
              <span class="lamp"></span>{r.onClock ? 'On its Start' : 'On Start'}
            </button>
          {/if}
          <button
            class="edit"
            disabled={!canEdit}
            onclick={() => r.edit()}
            title="Edit (E): the slice chosen kept and opened in the sample editor; with none chosen, the last take"
            aria-label="Edit"
          >
            <Icon name="edit" /><span class="wide">Edit</span>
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
  .device-line {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .edit {
    font-weight: 600;
  }
  .recorder-sheet {
    --pane: 9.5rem;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .tune {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: var(--ctl);
    min-height: var(--ctl);
    color: var(--soft);
  }
  /* the stage: the meter beside the pictures, the buffer over a live picture of the input as the editor's are */
  .pics {
    height: 100%;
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
  .badge {
    position: absolute;
    top: 0.25rem;
    right: 0.4rem;
    color: var(--warn);
    font-size: 0.85em;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
  }
  .params {
    --lay-gap: var(--cell-ui-space-3) var(--cell-ui-space-5);
  }
  .row {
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
  .arm,
  .recorder-sheet :global(.cell-ui-play.record) {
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
  .monitor {
    display: flex;
    gap: var(--cell-ui-space-2);
    align-items: center;
  }
  .monitor :global(input) {
    width: 5rem;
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
  .status .limbo {
    color: var(--warn);
    font-weight: 600;
    white-space: normal;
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
    /* the foot in one row: hear, stop, arm, record, keep; the monitor is the Input tab's here */
    .monitor,
    .status,
    .device,
    .device-line,
    .wide {
      display: none;
    }
    .arm,
    .recorder-sheet :global(.cell-ui-play.record) {
      min-width: 0;
      flex: 1;
    }
  }
</style>
