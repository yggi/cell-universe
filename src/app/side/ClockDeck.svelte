<script lang="ts">
  // The MIDI tab's clock (decisions 076, 080 and 095): who leads, chosen in one place; while this computer leads, its
  // own run as a deck (where it is, its tempo moved, tapped or typed while it runs, Start from the top, Continue from
  // where it stopped, Stop) and the devices that follow it, each plugged in or not with its offset; while a device
  // leads, its clock as heard; and every clock heard on an input, any of which may lead.
  import { inputDevices, type InputDevice } from '@yggi/cell-ui/web';
  import { COMPUTER, isHost, hostLeads, hostWords, positionText, PULSE_CHECK, tapTempo, TEMPO_RANGE, type DevicePage, type SetupClock } from '../../core';
  import { clocks } from '../clock.svelte';
  import { devices } from '../devices.svelte';
  import Icon from '../Icon.svelte';
  import { session } from '../session.svelte';
  import Dot from '../../ui/Dot.svelte';
  import NumberField from '../../ui/NumberField.svelte';
  import PlayButton from '../../ui/PlayButton.svelte';

  const titleOf = (name: string) => session.library?.pages.get(name)?.title ?? name.split('/').pop() ?? name;
  const chosen = $derived(clocks.chosen);
  const own = $derived(hostLeads(chosen));
  const runs = $derived(clocks.runs());
  // the devices that could follow this computer: those plugged in that take MIDI, and those already chosen
  const candidates = $derived.by((): readonly DevicePage[] => {
    void devices.found;
    const pages = devices.pages();
    const named = new Set(chosen?.followers ?? []);
    return pages.filter((p) => named.has(p.name) || !!devices.foundFor(p)?.output);
  });
  // who may lead: nobody, this computer, a device heard sending a clock, or one that is plugged in
  const leaders = $derived.by((): readonly DevicePage[] => {
    void [devices.found, clocks.heard];
    return devices.pages().filter((p) => p.name === chosen?.leader || !!devices.foundFor(p)?.input);
  });
  const plugged = $derived.by(() => {
    void [devices.found, chosen];
    return new Set(clocks.plugged().map((p) => p.device));
  });
  const leading = $derived(own ? undefined : clocks.leading());
  const tempo = $derived(runs ? (clocks.run?.bpm ?? clocks.own.bpm) : (chosen?.tempo ?? clocks.own.bpm));
  const place = $derived(Math.floor(runs ? clocks.place : clocks.own.place));

  function lead(value: string) {
    if (!value) return void clocks.choose(undefined);
    if (isHost(value)) {
      const followers = chosen && isHost(chosen.leader) ? chosen.followers : candidates.map((p) => p.name).filter((n) => n !== chosen?.leader);
      return void clocks.choose({ leader: COMPUTER, followers, ...(chosen?.tempo !== undefined ? { tempo: chosen.tempo } : {}) });
    }
    if (runs) clocks.halt();
    void clocks.choose({ leader: value, followers: [] });
  }
  function follow(name: string, on: boolean) {
    const c = chosen;
    if (!c) return;
    const next: SetupClock = { ...c, followers: on ? [...c.followers, name] : c.followers.filter((f) => f !== name) };
    void clocks.choose(next);
  }
  let taps: number[] = [];
  function tap() {
    const t = performance.now() / 1000;
    taps = [...taps.filter((x) => t - x < 8), t].slice(-8);
    const bpm = tapTempo(taps);
    if (bpm !== undefined && bpm >= TEMPO_RANGE.lo && bpm <= TEMPO_RANGE.hi) clocks.setTempo(bpm);
  }

  // a pulse jack heard on an audio input (decision 106): which input, and how many pulses a quarter it sends
  let inputs = $state<InputDevice[]>([]);
  let pulseInput = $state('');
  let perQuarter = $state<number>(PULSE_CHECK.rate);
  const listInputs = () => void inputDevices().then((d) => (inputs = d));
</script>

<label class="who cell-ui-row nowrap">
  <span class="label">Leads</span>
  <select value={chosen?.leader ?? ''} aria-label="Who leads the app's clock" onchange={(e) => lead((e.currentTarget as HTMLSelectElement).value)}>
    <option value="">Nobody</option>
    <option value={COMPUTER}>{hostWords()}</option>
    {#each leaders as p (p.name)}<option value={p.name}>{p.title}</option>{/each}
  </select>
</label>

{#if !chosen}
  <p class="soft small">Nobody leads: the app follows no clock and sends none. Choose this computer to send its followers a clock, Start and Stop.</p>
{:else if own}
  <div class="deck" class:runs aria-label="This computer's clock">
    <div class="readout cell-ui-row">
      <span class="place num" title="Bar, beat and sixteenth" aria-label="Where the clock is">{positionText(place)}</span>
      <span class="tempo cell-ui-row nowrap">
        <NumberField
          value={tempo}
          min={TEMPO_RANGE.lo}
          max={TEMPO_RANGE.hi}
          step={0.1}
          nudge={1}
          label="The clock's tempo"
          down={() => 'Slower'}
          up={() => 'Faster'}
          onchange={(v) => clocks.setTempo(v)}
        />
        <span class="soft small">BPM</span>
        <button class="ghost" title="Tap the tempo: three taps or more" onclick={tap}><Icon name="tap" size="0.9em" /> Tap</button>
      </span>
    </div>
    <div class="buttons cell-ui-row">
      <button class="ghost" disabled={runs || place === 0} title="Back to the top: the next run starts at 1.1.1" aria-label="To the top" onclick={() => clocks.setPlace(0)}>
        <Icon name="top" size="0.9em" />
      </button>
      <PlayButton
        playing={runs}
        primary
        label="Start"
        disabled={!runs && !plugged.size}
        title={runs ? 'Send Stop: the followers stop where they are' : 'Send Start and a clock: the followers start from the top'}
        onplay={() => clocks.begin('top')}
        onstop={() => clocks.halt()}
      />
      {#if !runs}
        <button
          disabled={!plugged.size || place === 0}
          title="Send Song Position and Continue: the followers go on from {positionText(place)}"
          onclick={() => clocks.begin('place')}
        >
          <Icon name="resume" size="0.9em" /> Continue
        </button>
      {/if}
    </div>
    {#if !plugged.size}<p class="warn small">No follower is plugged in: choose one below, or plug it in.</p>{/if}
  </div>
  {#if candidates.length}
    <ul class="rows" aria-label="Who follows this computer">
      {#each candidates as p (p.name)}
        {@const on = chosen.followers.includes(p.name)}
        <li>
          <label class="grow">
            <input type="checkbox" checked={on} onchange={(e) => follow(p.name, e.currentTarget.checked)} />
            <Dot tone={plugged.has(p.name) ? 'ok' : 'off'} title={plugged.has(p.name) ? 'Plugged in' : 'Not plugged in'} />
            {p.title}
          </label>
          {#if on}<label class="offset cell-ui-row nowrap" title="Its latency: its clock and notes sent this much earlier, so they land with the rest; kept on its page">
              <input
                type="number"
                min="0"
                max="1000"
                step="1"
                value={clocks.latency(p.name)}
                onchange={(e) => clocks.setLatency(p.name, Number(e.currentTarget.value))}
                aria-label="{p.title}'s latency"
              />
              <span class="soft small">ms</span>
            </label>{/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p class="soft small">No device to follow it: plug one in that takes MIDI.</p>
  {/if}
{:else}
  <div class="deck" class:runs={!!leading?.running} aria-label="The leader's clock">
    <div class="readout cell-ui-row">
      <span class="place num" title="Bar, beat and sixteenth">{leading?.position !== undefined ? positionText(leading.position) : '–.–.–'}</span>
      <span class="tempo cell-ui-row nowrap"><span class="num">{leading?.bpm !== undefined ? leading.bpm.toFixed(1) : '–'}</span> <span class="soft small">BPM</span></span>
    </div>
    <p class="small">
      {#if !leading}{titleOf(chosen.leader)} leads, and isn't heard: plug it in and let it send its clock.
      {:else}{titleOf(chosen.leader)} {leading.running ? 'runs' : 'is stopped'}; a performance follows its tempo, and its Start and Stop where armed.{/if}
    </p>
  </div>
{/if}

{#if clocks.heard.length}
  <h3 class="label heard">Heard</h3>
  <ul class="rows" aria-label="Clocks heard">
    {#each clocks.heard as c (c.id)}
      {@const found = devices.foundAt('rx', c.id)}
      {@const page = found && devices.pageFor(found)}
      <li>
        <span class="state" title={c.running ? 'Running' : 'Stopped'}><Icon name={c.running ? 'play' : 'stop'} size="0.7em" /></span>
        <span class="grow" title={c.port}>{page?.title ?? c.port}</span>
        <span class="num">{c.bpm !== undefined ? `${c.bpm.toFixed(1)} BPM` : 'no clock'}</span>
        {#if c.position !== undefined}<span class="num soft" title="Bar, beat and sixteenth">{positionText(c.position)}</span>{/if}
        {#if page && chosen?.leader !== page.name}<button class="ghost" title="Follow its clock: its tempo a performance's, its Start and Stop" onclick={() => lead(page.name)}>
            Lead
          </button>{/if}
      </li>
    {/each}
  </ul>
{:else if !own}
  <p class="soft small">No clock heard. A device sending MIDI clock shows its tempo, whether it runs and where it is.</p>
{/if}

<h3 class="label heard">Pulses</h3>
<div class="pulses cell-ui-row" role="group" aria-label="Pulses heard on an audio input">
  <select class="input" aria-label="The input its pulse jack is patched to" bind:value={pulseInput} onfocus={listInputs}>
    <option value="">The default input</option>
    {#each inputs as i (i.id)}<option value={i.id}>{i.label}</option>{/each}
  </select>
  <select aria-label="Pulses a quarter" bind:value={perQuarter}>
    {#each PULSE_CHECK.rates as n (n)}<option value={n}>{n} a quarter</option>{/each}
  </select>
  <button
    class="ghost"
    disabled={clocks.hearingPulses}
    title="Listen {PULSE_CHECK.seconds} s for a Sync out's pulses on this input, and say their tempo"
    onclick={() => void clocks.hearPulses(pulseInput, perQuarter)}
  >
    {clocks.hearingPulses ? 'Listening…' : 'Hear pulses'}
  </button>
</div>
{#if clocks.pulses}<p class="small" class:soft={clocks.pulses.ok} class:warn={!clocks.pulses.ok} role="status">{clocks.pulses.words}</p>{/if}

<style>
  .pulses select {
    min-width: 0;
    flex: 1 1 6rem;
  }
  .pulses .input {
    flex-basis: 100%;
  }
  .who {
    margin-bottom: var(--cell-ui-space-4);
  }
  .who select {
    flex: 1;
    min-width: 0;
  }
  .deck {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: var(--cell-ui-space-4);
    margin-bottom: var(--cell-ui-space-4);
  }
  .deck.runs {
    border-color: var(--accent);
  }
  .readout {
    justify-content: space-between;
  }
  .place {
    font-size: 1.5rem;
    letter-spacing: 0.02em;
  }
  .runs .place {
    color: var(--accent);
  }
  .tempo,
  .offset {
    --lay-gap: var(--cell-ui-space-2);
  }
  .tempo :global(input) {
    width: 4.5rem;
  }
  .buttons {
    margin-top: 0.5rem;
  }
  .deck p {
    margin: 0.5rem 0 0;
  }
  .offset input {
    width: 4rem;
  }
  .state {
    width: 1rem;
    text-align: center;
    color: var(--accent);
    flex: none;
  }
  .heard {
    margin: 0.6rem 0 0.3rem;
  }
</style>
