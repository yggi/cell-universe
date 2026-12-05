<script lang="ts">
  // A MIDI score: its notes drawn as a roll, played through the browser or a MIDI output, at a tempo and a swing.
  import { bpm, readMidi } from '../core';
  import { devices } from './devices.svelte';
  import { play, timed, type Playing } from './player';

  let { bytes }: { bytes: Uint8Array } = $props();

  const file = $derived(readMidi(bytes));
  let tempo = $state(1);
  let swingAmount = $state(0.5);
  let out = $state('');
  let playing = $state<Playing | null>(null);
  const outputs = $derived(devices.midi ? devices.midi.ports().outputs : []);

  const roll = $derived.by(() => {
    if ('problem' in file || !file.notes.length) return null;
    const lo = Math.min(...file.notes.map((n) => n.key));
    const hi = Math.max(...file.notes.map((n) => n.key));
    return { lo, hi, end: Math.max(1, file.end) };
  });

  function start() {
    if ('problem' in file) return;
    playing?.stop();
    const output = out ? devices.midi?.output(out) : undefined;
    const p = play(timed(file, tempo, swingAmount), output);
    playing = p;
    setTimeout(() => playing === p && (playing = null), p.seconds * 1000 + 500);
  }
  function stop() {
    playing?.stop();
    playing = null;
  }
  $effect(() => () => playing?.stop());
</script>

{#if 'problem' in file}
  <p class="warn">{file.problem}</p>
{:else}
  {#if roll}
    <svg viewBox="0 0 {roll.end} {roll.hi - roll.lo + 1}" preserveAspectRatio="none" role="img" aria-label="Piano roll">
      {#each file.notes as n, i (i)}
        <rect x={n.tick} y={roll.hi - n.key} width={Math.max(n.ticks, roll.end / 400)} height="1" class:drum={n.channel === 9} opacity={0.4 + (n.velocity / 127) * 0.6} />
      {/each}
    </svg>
  {/if}
  <p class="soft">
    {file.tracks.length} track{file.tracks.length === 1 ? '' : 's'}{file.tracks.some((t) => t.name)
      ? ` (${file.tracks
          .map((t) => t.name)
          .filter(Boolean)
          .join(', ')})`
      : ''} · {file.notes.length} notes ·
    {bpm(file.tempos[0]!)} BPM{file.tempos.length > 1 ? `, ${file.tempos.length - 1} tempo change${file.tempos.length > 2 ? 's' : ''}` : ''}{file.meters[0]
      ? ` · ${file.meters[0].numerator}/${file.meters[0].denominator}`
      : ''}
  </p>
  <div class="controls">
    <label>Tempo <input type="range" min="0.5" max="2" step="0.01" bind:value={tempo} /> <span class="num">{Math.round(bpm(file.tempos[0]!) * tempo)} BPM</span></label>
    <label>Swing <input type="range" min="0.5" max="0.75" step="0.01" bind:value={swingAmount} /> <span class="num">{Math.round(swingAmount * 100)} %</span></label>
    <label>
      Through <select bind:value={out}>
        <option value="">this browser</option>
        {#each outputs as o (o.id)}<option value={o.id}>{o.name}</option>{/each}
      </select>
    </label>
    {#if playing}<button onclick={stop}>■ Stop</button>{:else}<button onclick={start}>▶ Play</button>{/if}
  </div>
  {#if !devices.midi}<p class="soft">Connect MIDI on the Devices view to play it through a device.</p>{/if}
{/if}

<style>
  svg {
    width: 100%;
    height: 140px;
    border: 1px solid var(--line);
    border-radius: 6px;
    display: block;
  }
  rect {
    fill: var(--accent);
  }
  rect.drum {
    fill: var(--warn);
  }
  .soft {
    color: var(--soft);
    font-size: 0.9em;
    margin: 0;
  }
  .warn {
    color: var(--warn);
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    align-items: center;
  }
  label {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  select {
    min-height: 44px;
    font: inherit;
    border-radius: 6px;
    border: 1px solid var(--line);
    background: var(--bg);
    color: inherit;
  }
  input[type='range'] {
    min-height: 44px;
  }
  .num {
    min-width: 4.5rem;
    font-variant-numeric: tabular-nums;
  }
</style>
