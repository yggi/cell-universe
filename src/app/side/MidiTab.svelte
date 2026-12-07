<script lang="ts">
  // The MIDI tab (decision 076): the connection, the devices on MIDI with their pages, the clocks they
  // send, followed, and the MIDI log's last messages, listened to, paused and recorded from here. The clock the app runs
  // on (decision 080): who leads, a device heard sending one offered to lead, and the run the app sends while it leads.
  import { COMPUTER, isStream, positionText } from '../../core';
  import { clocks, DEFAULT_BPM } from '../clock.svelte';
  import { devices } from '../devices.svelte';
  import Icon from '../Icon.svelte';
  import { keepRecording } from '../keep-trace';
  import { midiLog } from '../midilog.svelte';
  import { playback } from '../playback.svelte';
  import { playClock } from '../player';
  import { hrefOf } from '../route.svelte';
  import { session } from '../session.svelte';
  import Section from './Section.svelte';

  const TAIL = 14;
  const tail = $derived(
    midiLog.entries
      .filter((e) => !isStream(e.d.kind))
      .slice(-TAIL)
      .reverse(),
  );
  const titleOf = (name?: string) => (name ? (session.library?.pages.get(name)?.title ?? name) : '');
  // the clocks are followed while this tab shows, and again when MIDI connects
  $effect(() => {
    void devices.midi;
    return clocks.watch();
  });
  const clockRuns = $derived(playback.playing('clock'));
  let bpmText = $state('');
  function runClock() {
    const bpm = Number(bpmText) || clocks.chosen?.tempo || DEFAULT_BPM;
    if (bpmText) clocks.setTempo(bpm);
    playClock(bpm);
  }
  let adding = $state('');
  async function add(f: (typeof devices.found)[number]) {
    adding = f.name;
    try {
      const audio = devices.companion(f);
      await devices.add({ midi: f, ...(audio ? { audio } : {}) });
    } finally {
      adding = '';
    }
  }
</script>

<Section title="Connection">
  {#snippet actions()}{#if devices.midi}<button onclick={() => devices.scan()} title="List the MIDI ports again">
        <Icon name="sync" size="0.9em" /> Look again
      </button>{/if}{/snippet}
  <p><span class="dot" class:on={!!devices.midi}></span> <strong>{devices.midi ? 'Connected' : 'Not connected'}</strong></p>
  {#if !devices.midi}<button class="primary" onclick={() => devices.connect()}>Connect MIDI</button>{/if}
  {#if devices.error}<p class="warn small">{devices.error}</p>{/if}
</Section>

<Section title="Devices">
  {#snippet actions()}<a class="small" href={hrefOf('devices')}>All devices</a>{/snippet}
  {#if devices.found.length}
    <ul class="rows">
      {#each devices.found as f ((f.output ?? f.input)!.id)}
        {@const page = devices.pageFor(f)}
        <li>
          <span class="dot" class:on={!page || devices.reading !== page.name} class:warn={!!page && devices.reading === page.name}></span>
          <span class="grow" title={f.name}>
            {#if page}<a href={hrefOf('devices', page.name)}>{page.title}</a>{:else}{f.name}{/if}
          </span>
          <span class="tagline">{[f.input && 'in', f.output && 'out'].filter(Boolean).join(' · ')}</span>
          {#if !page}<button class="ghost" disabled={adding === f.name || !session.library} onclick={() => void add(f)}>Add</button>{/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p class="soft small">{devices.midi ? 'No device on MIDI. Plug one in; it shows here as it comes.' : 'Connect MIDI to see the devices on it.'}</p>
  {/if}
</Section>

<Section title="Clock">
  {#snippet actions()}{#if clocks.chosen}<button class="ghost" onclick={() => void clocks.choose(undefined)} title="Nobody leads: the app follows no clock and sends none">
        Let nobody lead
      </button>{/if}{/snippet}
  <p class="small" aria-label="The app's clock">
    {#if !clocks.chosen}
      Nobody leads: the app follows no clock and sends none. A device heard sending one can lead; a setup's page chooses one too.
    {:else if clocks.chosen.leader === COMPUTER}
      This computer leads{clocks.chosen.followers.length ? `, sending to ${clocks.chosen.followers.map(titleOf).join(', ')}` : ''}{clocks.run
        ? `: running at ${clocks.run.bpm} BPM`
        : ' while a performance plays'}.
    {:else}
      {titleOf(clocks.chosen.leader)} leads; a performance follows its tempo, and its Start and Stop where armed.
    {/if}
  </p>
  {#if clocks.leads()}
    <p class="run">
      <input type="number" min="20" max="300" step="0.1" placeholder={String(clocks.chosen?.tempo ?? DEFAULT_BPM)} bind:value={bpmText} aria-label="The clock's tempo" /> BPM
      {#if clockRuns}<button onclick={() => playback.stop()}><Icon name="stop" size="0.9em" /> Stop the clock</button>
      {:else}<button disabled={!clocks.plugged().length} title="Send the followers Start and a clock until stopped" onclick={runClock}>
          <Icon name="play" size="0.9em" /> Run the clock
        </button>{/if}
    </p>
  {/if}
  {#if clocks.heard.length}
    <ul class="rows" aria-label="Clocks heard">
      {#each clocks.heard as c (c.id)}
        {@const found = devices.foundAt('rx', c.id)}
        {@const page = found && devices.pageFor(found)}
        <li>
          <span class="state" title={c.running ? 'Running' : 'Stopped'}>{c.running ? '▶' : '■'}</span>
          <span class="grow" title={c.port}>{page?.title ?? c.port}</span>
          <span class="num">{c.bpm !== undefined ? `${c.bpm.toFixed(1)} BPM` : 'no clock'}</span>
          {#if c.position !== undefined}<span class="num soft" title="Bar, beat and sixteenth">{positionText(c.position)}</span>{/if}
          {#if page && clocks.chosen?.leader !== page.name}<button
              class="ghost"
              title="Follow its clock: its tempo a performance's, its Start and Stop"
              onclick={() => void clocks.choose({ leader: page.name, followers: [] })}
            >
              Lead
            </button>{/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p class="soft small">No clock heard. A device sending MIDI clock shows its tempo, whether it runs and where it is; nothing is sent to it.</p>
  {/if}
</Section>

<Section title="MIDI log">
  {#snippet actions()}
    {#if devices.midi}
      {#if midiLog.on}
        <button aria-pressed={midiLog.paused} onclick={() => (midiLog.paused = !midiLog.paused)}>{midiLog.paused ? 'Go on' : 'Pause'}</button>
        {#if midiLog.recording}
          <button class="rec" onclick={() => void keepRecording()}><span class="dot warn"></span> Stop · {midiLog.recording.count}</button>
        {:else}
          <button onclick={() => midiLog.record()} disabled={!session.library}><span class="dot"></span> Record</button>
        {/if}
      {:else}
        <button onclick={() => midiLog.start()}>Listen</button>
      {/if}
    {/if}
  {/snippet}
  {#if tail.length}
    <ol class="log" aria-label="The last messages">
      {#each tail as e (e.id)}
        <li class={e.dir}>
          <span class="dir" title={e.dir === 'tx' ? 'Sent by this app' : 'Received'}>{e.dir === 'tx' ? '→' : '←'}</span>
          <span class="who">{e.device ? titleOf(e.device) : e.port}</span>
          <span class="what">{e.control?.name ?? e.d.text}</span>
        </li>
      {/each}
    </ol>
  {:else}
    <p class="soft small">{midiLog.on ? 'Nothing yet. Play a device, or send it something from its page.' : 'Listen to see what goes over the wire.'}</p>
  {/if}
  <p class="small"><a href={hrefOf('midi')}>The whole log</a>: filters, learning controls, a tap for a vendor's tool.</p>
</Section>

<style>
  .state {
    width: 1rem;
    text-align: center;
    color: var(--accent);
    flex: none;
  }
  .run {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  .run input {
    width: 5rem;
  }
  .rec {
    color: var(--warn);
    border-color: var(--warn);
  }
  .log {
    list-style: none;
    margin: 0 0 0.5rem;
    padding: 0;
    font: 0.75rem var(--mono);
  }
  .log li {
    display: grid;
    grid-template-columns: 1rem minmax(0, 7rem) minmax(0, 1fr);
    gap: 0.4rem;
    padding: 0.15rem 0;
    border-top: 1px solid var(--line);
  }
  .log li:first-child {
    border-top: 0;
  }
  .log span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tx .dir {
    color: var(--accent);
  }
  .who {
    color: var(--soft);
  }
</style>
