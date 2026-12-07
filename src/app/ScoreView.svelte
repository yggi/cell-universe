<script lang="ts">
  // A MIDI score: its notes drawn as cell-ui's roll in seconds as they play (decision 025), played through a target (a
  // device's voice, an instrument of cells', this browser; decision 067) at a tempo and a swing, as the app's one playback
  // with its loop and readhead (decision 067); its keys and a tapped note heard on the target's channel, or in the browser.
  import { Roll } from '@yggi/cell-ui/widgets';
  import { onDestroy } from 'svelte';
  import { bpm, readMidi } from '../core';
  import { hold, timed } from './player';
  import { pictures } from './pictures.svelte';
  import { playback } from './playback.svelte';
  import { chosen, targets as declared, type AuditionTarget } from './targets.svelte';
  import TargetPicker from './TargetPicker.svelte';
  import { playThrough } from './through';
  import Slider from '../ui/Slider.svelte';
  import Icon from './Icon.svelte';

  // `title` and `page`: what the transport says plays, and where it links
  let { bytes, title = 'A score', page }: { bytes: Uint8Array; title?: string; page?: string } = $props();

  const key = `score:${Math.random().toString(36).slice(2)}`;
  const file = $derived(readMidi(bytes));
  let tempo = $state(1);
  let swingAmount = $state(0.5);
  const targets = $derived(declared());
  const drums = $derived(!('problem' in file) && file.notes.length > 0 && file.notes.every((n) => n.channel === 9));
  let picked = $state<string | undefined>();
  const target = $derived(targets.find((t) => t.id === picked) ?? chosen.for(drums, targets));
  let problem = $state('');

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

  const playing = $derived(playback.playing(key));
  let playhead = $state<number | undefined>();
  $effect(() => {
    if (!playing) return void (playhead = undefined);
    let frame = 0;
    const follow = () => {
      playhead = playback.at();
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  });

  const held = new Map<number, () => void>();
  function press(note: number, velocity: number) {
    held.get(note)?.();
    const out = target?.kind === 'midi' ? target.output?.() : undefined;
    held.set(note, hold(note, velocity, out, target?.channel));
  }
  function release(note: number) {
    held.get(note)?.();
    held.delete(note);
  }
  onDestroy(() => held.forEach((off) => off()));

  function choose(t: AuditionTarget) {
    picked = t.id;
    chosen.choose(t);
  }
  async function start() {
    if ('problem' in file || !target) return;
    problem = '';
    try {
      await playThrough(file, target, { key, title, ...(page ? { page } : {}), tempo, swing: swingAmount });
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    }
  }
  // (what this view started stops with it)
  onDestroy(() => (playback.playing(key) || playback.preparing === key) && playback.stop());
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
    <TargetPicker {targets} chosen={target} onchoose={choose} compact />
    <a class="tune" href="#/settings/pictures" title="How pictures look" aria-label="The pictures' settings"><Icon name="settings" /></a>
    <button class="icon" aria-label="Loop" aria-pressed={playback.loop} title="Loop: what plays comes round at its end" onclick={() => playback.setLoop(!playback.loop)}>
      <Icon name="loop" />
    </button>
    {#if playing || playback.preparing === key}<button class="primary" onclick={() => playback.stop()} aria-busy={!playing}><Icon name="stop" />Stop</button>{:else}<button
        class="primary"
        onclick={start}
      >
        <Icon name="play" />Play
      </button>{/if}
  </div>
  {#if problem}<p class="warn">{problem}</p>{/if}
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
