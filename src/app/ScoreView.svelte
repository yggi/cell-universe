<script lang="ts">
  // A MIDI score: its notes drawn as cell-ui's roll in seconds as they play (decision 025), its readhead the one
  // playback's (decision 067), and performed in one place (decision 069): each part on its voices, moved, looped, kept.
  // A key or a tapped note is heard on the first voice, moved as it is. Small on the page, large in a sheet on a tap,
  // where its keys play and it zooms (decision 079).
  import { Roll } from '@yggi/cell-ui/widgets';
  import Expand from '../ui/Expand.svelte';
  import { onDestroy } from 'svelte';
  import { bpm, isDrumScore, readMidi, scorePartsOf, type ItemPage, type Performance } from '../core';
  import { hold, timed } from './player';
  import { pictures } from './pictures.svelte';
  import { playback } from './playback.svelte';
  import Performer from './Performer.svelte';
  import { targets as declared } from './targets.svelte';
  import Icon from './Icon.svelte';
  import StepGrid from './StepGrid.svelte';
  import { contentOf, stepEdits } from './step-edits.svelte';

  // `page`: the score's page, where there is one; `preset`: a kept performance of it, which it starts from; `key`: who plays it
  let {
    bytes,
    title = 'A score',
    page,
    preset,
    key = `score:${page?.name ?? preset?.name ?? Math.random().toString(36).slice(2)}`,
  }: { bytes: Uint8Array; title?: string; page?: ItemPage; preset?: ItemPage; key?: string } = $props();

  // a drum score's steps changed here (decision 118): what is heard and drawn till they are saved or reverted
  // (an edit of the file as it was: a file saved or read anew leaves it behind)
  // (by its content: the library changing elsewhere hands the view the same file anew)
  const content = $derived(contentOf(bytes));
  const edited = $derived(stepEdits.get(key));
  const saved = $derived(readMidi(bytes));
  const file = $derived(edited?.of === content ? readMidi(edited.bytes) : saved);
  const drums = $derived(!('problem' in saved) && isDrumScore(saved));
  let perf = $state<Performance | undefined>();
  const tempo = $derived(perf?.tempo ?? 1);
  const swingAmount = $derived(perf?.swing ?? 0.5);
  const by = $derived(perf?.transpose ?? 0);

  // its notes coloured by part where it has several (cell-ui's decision 008, #235): a part's group its place among the
  // parts, as the performer lists them and draws their swatches; by pitch, or in the beam, as the pictures say otherwise
  const parts = $derived('problem' in file ? [] : scorePartsOf(file));
  let byPart = $state(true);
  const colour = $derived(byPart && parts.length > 1 ? 'group' : pictures.byPitch ? 'pitch' : 'beam');
  const notes = $derived.by(() => {
    if ('problem' in file) return [];
    const group = new Map(parts.map((p, i) => [`${p.track}:${p.channel}`, i]));
    return timed(file, tempo, swingAmount).map((n, i) => ({
      start: n.at,
      end: n.at + n.length,
      pitch: n.channel === 9 ? n.key : Math.max(0, Math.min(127, n.key + by)),
      velocity: n.velocity / 127,
      group: group.get(`${file.notes[i]!.track}:${file.notes[i]!.channel}`),
    }));
  });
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
  // where Play starts it (decision 142): a tap on the large roll's time, away from a note; shown while it rests
  let from = $state(0);
  $effect(() => {
    void duration;
    from = 0;
  });
  let playhead = $state<number | undefined>();
  $effect(() => {
    if (!playing) return void (playhead = from > 0 ? from : undefined);
    let frame = 0;
    const follow = () => {
      playhead = playback.at();
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  });

  // a key held on the first voice of the performance, moved by its own semitones too
  const first = $derived(perf?.voicings[0]);
  const held = new Map<number, () => void>();
  function press(note: number, velocity: number) {
    held.get(note)?.();
    const target = first ? declared().find((t) => t.id === first.to) : undefined;
    const out = target?.kind === 'midi' ? target.output?.() : undefined;
    held.set(note, hold(Math.max(0, Math.min(127, note + (first?.transpose ?? 0))), velocity, out, target?.channel));
  }
  function release(note: number) {
    held.get(note)?.();
    held.delete(note);
  }
  onDestroy(() => held.forEach((off) => off()));
  // (what this view started stops with it)
  onDestroy(() => (playback.playing(key) || playback.preparing === key) && playback.stop());
  const clockOf = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;
</script>

{#if 'problem' in file}
  <p class="warn">{file.problem}</p>
{:else}
  {#if notes.length}
    <Expand label="{title}, its notes">
      {#snippet peek()}
        <div class="peek">
          <Roll {notes} {duration} {playhead} keys={false} look={pictures.look} {colour} label="The score's notes" />
        </div>
      {/snippet}
      {#snippet large()}
        <div class="roll">
          <Roll
            {notes}
            {duration}
            {playhead}
            bind:view
            bind:pitches={rows}
            onpress={press}
            onrelease={release}
            onpick={(p) =>
              p.note
                ? (press(p.note.pitch, Math.round((p.note.velocity ?? 0.8) * 127)), setTimeout(() => release(p.note!.pitch), 250))
                : (from = Math.max(0, Math.min(p.time, duration)))}
            look={pictures.look}
            {colour}
            label="The score's notes"
          />
        </div>
      {/snippet}
    </Expand>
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
    {#if parts.length > 1}<button
        type="button"
        class="ghost small"
        aria-pressed={byPart}
        title={byPart ? 'Its notes coloured by part, as the parts below; click to colour them as the pictures say' : 'Colour its notes by part, as the parts below'}
        onclick={() => (byPart = !byPart)}
      >
        {byPart ? 'by part' : 'as pictured'}
      </button>{/if}
    <a class="tune" href="#/settings/pictures" title="How pictures look" aria-label="The pictures' settings"><Icon name="settings" /></a>
  </p>
  {#if drums && !('problem' in saved)}
    {#key content}<StepGrid
        {file}
        {saved}
        {page}
        at={playhead === undefined ? undefined : Math.floor((playhead * tempo) / ((saved.tempos[0]?.micros ?? 500000) / 4e6) + 1e-6)}
        edit={key}
        of={content}
      />{/key}
  {/if}
  {#if from > 0}<p class="soft from">
      Plays from {clockOf(from)}
      <button type="button" class="ghost small" title="Play it from the top again" onclick={() => (from = 0)}>from the top</button>
    </p>{/if}
  <Performer {file} {key} {title} {page} {preset} {from} bind:performance={perf} />
{/if}

<style>
  .peek {
    height: 96px;
  }
  .roll {
    height: 100%;
    min-height: 240px;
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
  .tune {
    display: inline-flex;
    align-items: center;
    color: var(--soft);
  }
</style>
