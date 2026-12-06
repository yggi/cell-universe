<script lang="ts">
  // A MIDI score: its notes drawn as cell-ui's roll in seconds as they play (decision 025), played through the browser or
  // a MIDI output, at a tempo and a swing; its keys and a tapped note heard the same way.
  import { Roll } from '@yggi/cell-ui/widgets';
  import { onDestroy } from 'svelte';
  import { bpm, readMidi } from '../core';
  import { devices } from './devices.svelte';
  import { hold, play, timed, type Playing } from './player';
  import { pictures } from './pictures.svelte';
  import { theme } from './theme.svelte';
  import Slider from './widgets/Slider.svelte';
  import Icon from './Icon.svelte';

  let { bytes }: { bytes: Uint8Array } = $props();

  const file = $derived(readMidi(bytes));
  let tempo = $state(1);
  let swingAmount = $state(0.5);
  let out = $state('');
  let playing = $state<Playing | null>(null);
  const outputs = $derived(devices.midi ? devices.midi.ports().outputs : []);

  const notes = $derived('problem' in file ? [] : timed(file, tempo, swingAmount).map((n) => ({ start: n.at, end: n.at + n.length, pitch: n.key, velocity: n.velocity / 127 })));
  const duration = $derived(notes.reduce((m, n) => Math.max(m, n.end), 0));
  let view = $state<[number, number] | undefined>();
  let rows = $state<[number, number] | undefined>();
  $effect(() => {
    // a new score, a new tempo: shown whole again
    void duration;
    view = undefined;
    rows = undefined;
  });

  let playhead = $state<number | undefined>();
  let frame = 0;
  const follow = () => {
    const t = playing?.at();
    playhead = t !== undefined && t >= 0 ? t : undefined;
    frame = playing ? requestAnimationFrame(follow) : 0;
  };
  onDestroy(() => cancelAnimationFrame(frame));

  const held = new Map<number, () => void>();
  function press(note: number, velocity: number) {
    held.get(note)?.();
    held.set(note, hold(note, velocity, out ? devices.midi?.output(out) : undefined));
  }
  function release(note: number) {
    held.get(note)?.();
    held.delete(note);
  }
  onDestroy(() => held.forEach((off) => off()));

  function start() {
    if ('problem' in file) return;
    playing?.stop();
    const output = out ? devices.midi?.output(out) : undefined;
    const p = play(timed(file, tempo, swingAmount), output);
    playing = p;
    cancelAnimationFrame(frame);
    follow();
    setTimeout(() => playing === p && stop(), p.seconds * 1000 + 500);
  }
  function stop() {
    playing?.stop();
    playing = null;
    playhead = undefined;
  }
  $effect(() => () => playing?.stop());
</script>

{#if 'problem' in file}
  <p class="warn">{file.problem}</p>
{:else}
  {#if notes.length}
    <div class="roll">
      <Roll
        {notes}
        {duration}
        {playhead}
        bind:view
        bind:pitches={rows}
        onpress={press}
        onrelease={release}
        onpick={(p) => p.note && (press(p.note.pitch, Math.round((p.note.velocity ?? 0.8) * 127)), setTimeout(() => release(p.note!.pitch), 250))}
        look={pictures.look}
        colour={pictures.byPitch ? 'pitch' : 'beam'}
        label="The score's notes"
      />
    </div>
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
    <label>Tempo <Slider min="0.5" max="2" step="0.01" bind:value={tempo} /> <span class="num">{Math.round(bpm(file.tempos[0]!) * tempo)} BPM</span></label>
    <label>Swing <Slider min="0.5" max="0.75" step="0.01" bind:value={swingAmount} /> <span class="num">{Math.round(swingAmount * 100)} %</span></label>
    <label>
      Through <select bind:value={out}>
        <option value="">this browser</option>
        {#each outputs as o (o.id)}<option value={o.id}>{o.name}</option>{/each}
      </select>
    </label>
    <a class="tune" href="#/settings/pictures" title="How pictures look" aria-label="The pictures' settings"><Icon name="settings" /></a>
    {#if playing}<button class="primary" onclick={stop}><Icon name="stop" />Stop</button>{:else}<button class="primary" onclick={start}><Icon name="play" />Play</button>{/if}
  </div>
  {#if !devices.midi}<p class="soft">Connect MIDI on the Devices view to play it through a device.</p>{/if}
{/if}

<style>
  .roll {
    height: 220px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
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
  .num {
    min-width: 4.5rem;
    font-variant-numeric: tabular-nums;
  }
  .tune {
    display: inline-flex;
    align-items: center;
    color: var(--soft);
  }
</style>
