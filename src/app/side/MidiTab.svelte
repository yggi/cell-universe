<script lang="ts">
  // The MIDI tab (decision 076): the connection, the devices on MIDI as a grid of what passes each way (decision 096), the clocks they
  // send, followed, and the MIDI log's last messages, listened to, paused and recorded from here. The clock the app runs
  // on (decisions 080 and 095) is `ClockDeck`'s.
  import { isStream } from '../../core';
  import { clocks } from '../clock.svelte';
  import { devices } from '../devices.svelte';
  import Icon from '../Icon.svelte';
  import { keepRecording } from '../keep-trace';
  import { midiLog } from '../midilog.svelte';
  import { hrefOf } from '../route.svelte';
  import { session } from '../session.svelte';
  import MidiGrid from './MidiGrid.svelte';
  import { Keys } from '@yggi/webmidi/ui/panels';
  import { patchbay } from '../patch.svelte';
  import ClockDeck from './ClockDeck.svelte';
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
  <MidiGrid />
</Section>

<Section title="Clock">
  <ClockDeck />
</Section>

<Section title="Keys">
  <div class="keys">
    <Keys low={48} high={72} label="This computer's keys" onstrike={(n, v) => patchbay.keys([0x90, n, v])} onunstrike={(n) => patchbay.keys([0x80, n, 0])} />
  </div>
  <p class="soft small">
    {patchbay.keysCrossed() ? 'Played into the devices the patch crosses them to, with the mouse or a finger.' : 'Cross Keys to a device in a setup’s patch to play it from here.'}
  </p>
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
  .keys {
    --wm-keys-height: 5rem;
    margin-bottom: 0.4rem;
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
