<script lang="ts">
  // A stage's transport (decision 185, step 2): one row for every page that plays: Play and Stop, Pause (stopped where it
  // is, so Play goes on from there), the take where it records, Loop, the tempo and the swing, then a time bar: where it
  // plays, read each frame from the one playback while it plays (decision 067), where Play starts it while it rests
  // (decision 143), moved to seek. `children` stand after the swing (a transposition). It keeps nothing itself.
  import type { Snippet } from 'svelte';
  import { PlayButton, Slider } from '@yggi/cell-ui/ui';
  import Icon from '../Icon.svelte';
  import { playback } from '../playback.svelte';

  let {
    key,
    busy = false,
    changed = false,
    loop,
    bpm,
    tempo,
    swing,
    tempoRange,
    swingRange,
    duration,
    from,
    onplay,
    onpause,
    onstop,
    onloop,
    ontempo,
    onswing,
    onseek,
    record,
    children,
  }: {
    /** Who plays under the one playback: its readhead read while it plays. */
    key: string;
    busy?: boolean | undefined;
    /** Its tempo, swing or loop changed from what the page starts it as, not kept yet: a dot in its corner, as the stage's. */
    changed?: boolean | undefined;
    loop: boolean;
    /** Its tempo as written, in BPM; `tempo` the share it plays at (0.5 to 2). */
    bpm: number;
    tempo: number;
    swing: number;
    /** The tempo its score's text offers, in BPM (decision 187: the transport is the score's face); else a half to twice. */
    tempoRange?: { readonly lo: number; readonly hi: number } | null | undefined;
    /** The swing its score's text offers; else straight to a triplet's and past (0.5 to 0.75). */
    swingRange?: { readonly lo: number; readonly hi: number } | null | undefined;
    /** Its length as played, in seconds; 0 where it isn't known. */
    duration: number;
    /** Seconds into it where Play starts it. */
    from: number;
    onplay: () => void;
    /** Stopped where it is: the seconds it had reached. */
    onpause: (at: number) => void;
    onstop: () => void;
    onloop: (on: boolean) => void;
    ontempo: (share: number) => void;
    onswing: (swing: number) => void;
    /** The time bar moved: seconds into it. */
    onseek: (at: number) => void;
    /** A button beside Play (a take). */
    record?: Snippet | undefined;
    children?: Snippet | undefined;
  } = $props();

  const playing = $derived(playback.playing(key));
  let at = $state<number | undefined>();
  $effect(() => {
    if (!playing) return void (at = undefined);
    let raf = 0;
    const frame = () => {
      at = playback.at();
      raf = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(raf);
  });
  const shown = $derived(at ?? from);
  const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;
</script>

<div class="transport" class:changed role="group" aria-label="Transport" data-changed={changed || undefined}>
  <div class="buttons">
    <PlayButton playing={playing || busy} {busy} primary stopLabel={busy ? 'Starting…' : 'Stop'} {onplay} {onstop} />
    <button type="button" class="icon" aria-label="Pause" title="Pause: Play goes on from here" disabled={!playing} onclick={() => onpause(playback.at() ?? from)}>
      <Icon name="pause" />
    </button>
    {@render record?.()}
    <button type="button" class="icon" aria-label="Loop" aria-pressed={loop} title="Loop: it comes round at its end" onclick={() => onloop(!loop)}>
      <Icon name="loop" />
    </button>
  </div>
  <label class="slide">
    <span class="label">Tempo</span>
    <Slider
      min={tempoRange ? String(Math.ceil((tempoRange.lo / bpm) * 100) / 100) : '0.5'}
      max={tempoRange ? String(Math.floor((tempoRange.hi / bpm) * 100) / 100) : '2'}
      step="0.01"
      value={tempo}
      oninput={ontempo}
    />
    <span class="num">{Math.round(bpm * tempo)} BPM</span>
  </label>
  <label class="slide">
    <span class="label">Swing</span>
    <Slider min={String(swingRange?.lo ?? 0.5)} max={String(swingRange?.hi ?? 0.75)} step="0.01" value={swing} oninput={onswing} />
    <span class="num">{Math.round(swing * 100)} %</span>
  </label>
  {@render children?.()}
  {#if duration > 0}
    <label class="slide time">
      <Slider min="0" max={duration} step="0.01" value={Math.min(shown, duration)} aria-label="Where it plays" oninput={onseek} />
      <span class="num" data-at={shown.toFixed(2)}>{clock(Math.min(shown, duration))} / {clock(duration)}</span>
    </label>
  {/if}
</div>

<style>
  .transport.changed {
    position: relative;
  }
  .transport.changed::after {
    content: '';
    position: absolute;
    top: 4px;
    right: 4px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--look, var(--accent));
    pointer-events: none;
  }
  .transport {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem 1rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
  }
  .buttons {
    display: inline-flex;
    gap: 0.4rem;
    align-items: center;
  }
  .slide {
    display: inline-flex;
    gap: 0.5rem;
    align-items: center;
  }
  .slide :global(input[type='range']) {
    width: 6rem;
  }
  .slide .num {
    min-width: 3.6rem;
    color: var(--soft);
    font-variant-numeric: tabular-nums;
  }
  .time {
    flex: 1 1 14rem;
  }
  .time :global(input[type='range']) {
    flex: 1;
    width: auto;
    min-width: 8rem;
  }
  .label {
    font-size: var(--fs-xs);
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--soft);
  }
</style>
