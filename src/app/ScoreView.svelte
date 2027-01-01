<script lang="ts">
  // A score, its notes a MIDI file's or a piece's as cells writes them (#520): its notes drawn as cell-ui's roll in seconds as they play (decision 025), its readhead the one
  // playback's (decision 067), and performed in one place (decision 069): each part on its voices, moved, looped, kept.
  // A key or a tapped note is heard on the first voice, moved as it is. Small on the page, a tap there moving where it
  // plays (decision 185); large in a sheet from its badge, where its keys play, it zooms and its notes are edited (decision 079).
  import { Roll } from '@yggi/cell-ui/widgets';
  import { closesDraft, drafts } from './drafts.svelte';
  import { ChangesBar } from '../ui/changes';
  import { Expand } from '@yggi/cell-ui/ui';
  import { onDestroy, untrack, type Snippet } from 'svelte';
  import type { FeatureValues } from '../core/format/play';
  import { eventsOfVoicing } from '../core/perform/rig';
  import type { RollPick } from '@yggi/cell-ui/widgets';
  import { bpm, isDrumScore, stepAt, readMidi, scorePartsOf, withNote, withNotes, withoutNote, type ItemPage, type NoteToWrite, type Performance, type ScorePart } from '../core';
  import { saveScore, savedInPlace } from './score-save';
  import { hold, timed } from './player';
  import { pictures } from './pictures.svelte';
  import { playback } from './playback.svelte';
  import Stage from './stage/Stage.svelte';
  import { targets as declared } from './targets.svelte';
  import Icon from './Icon.svelte';
  import StepGrid from './StepGrid.svelte';
  import { contentOf, stepEdits } from './step-edits.svelte';
  import { cellsPlayerOf } from '../core/cells/player';
  import { isItem } from '../core';
  import { scoreTextOf } from './pieces.svelte';
  import { pageNamed } from './remotes.svelte';

  // `page`: the score's page, where there is one; `preset`: a kept performance of it, which it starts from; `key`: who plays it
  let {
    bytes,
    title = 'A score',
    page,
    preset,
    key = `score:${page?.name ?? preset?.name ?? Math.random().toString(36).slice(2)}`,
    heard,
    seed,
    subject,
    mini = false,
    input,
    onset,
  }: {
    bytes: Uint8Array;
    title?: string;
    page?: ItemPage;
    preset?: ItemPage;
    key?: string;
    /** What it plays as, drawn in its place (an event processor's page: the score through it, decision 185 step 6); not edited here. */
    heard?: Uint8Array;
    /** What its stage starts as, where the page it stands on says. */
    seed?: Performance;
    /** The feature the page it stands on is (an event processor's): its card lit and kept on the stage. */
    subject?: string;
    /** Its stage a ministage (decision 190 step 3): a processor's page auditioning it. */
    mini?: boolean;
    /** What its parts' input cells hold, where the page chooses it (the score run through a processor). */
    input?: Snippet<[ScorePart]> | undefined;
    /** Told the values its `subject` is set to on the stage, on the first part it is on, as they change. */
    onset?: (values: FeatureValues | undefined) => void;
  } = $props();

  // a drum score's steps changed here (decision 118): what is heard and drawn till they are saved or reverted
  // (an edit of the file as it was: a file saved or read anew leaves it behind)
  // (by its content: the library changing elsewhere hands the view the same file anew)
  // (its page left, its bytes go before it does: read once more on its way out, it is still what it was)
  let last = untrack(() => bytes);
  const given = $derived((last = (bytes as Uint8Array | null | undefined) ?? last));
  const content = $derived(contentOf(given));
  const edited = $derived(stepEdits.get(key));
  const saved = $derived(readMidi(given));
  const file = $derived(edited?.of === content ? readMidi(edited.bytes) : saved);
  const drums = $derived(!heard && !('problem' in saved) && isDrumScore(saved));
  const shownRead = $derived(heard ? readMidi(heard) : undefined);
  /** What its roll draws: what it plays as, where that is given and read, else its notes. */
  const shown = $derived(shownRead && !('problem' in shownRead) ? shownRead : file);
  let perf = $state<Performance | undefined>();
  const tempo = $derived(perf?.tempo ?? 1);
  const swingAmount = $derived(perf?.swing ?? 0.5);
  const by = $derived(perf?.transpose ?? 0);
  // (by what they say: a performance is written anew at each change of anything)
  const setTo = $derived.by(() => {
    const v = subject === undefined ? undefined : perf?.voicings.find((x) => eventsOfVoicing(x).includes(subject));
    return JSON.stringify(v?.eventValues?.[eventsOfVoicing(v).indexOf(subject!)]);
  });
  $effect(() => {
    const values = setTo === undefined ? undefined : (JSON.parse(setTo) as FeatureValues);
    untrack(() => onset?.(values));
  });

  // its notes coloured by part where it has several (cell-ui's decision 008, #235): a part's group its place among the
  // parts, as the performer lists them and draws their swatches; by pitch, or in the beam, as the pictures say otherwise
  const parts = $derived('problem' in file ? [] : scorePartsOf(file));
  /** How often its tempo changes: one said again as it was is none (what holds a piece's file open to its end). */
  const tempoChanges = $derived('problem' in file ? 0 : file.tempos.filter((t, i) => i > 0 && t.micros !== file.tempos[i - 1]!.micros).length);
  let byPart = $state(true);
  const colour = $derived(byPart && parts.length > 1 ? 'group' : pictures.byPitch ? 'pitch' : 'beam');
  // the part chosen in the performer (decision 154): its notes lit on the roll, the others' faint; a note added goes into it
  let selected = $state<string | undefined>();
  const part = $derived(
    Math.max(
      0,
      parts.findIndex((p) => p.id === selected),
    ),
  );
  const notes = $derived.by(() => {
    const f = shown;
    if ('problem' in f) return [];
    const group = new Map(parts.map((p, i) => [`${p.track}:${p.channel}`, i]));
    const lit = parts.length > 1 ? part : -1;
    return timed(f, tempo, swingAmount).map((n, i) => {
      const g = group.get(`${f.notes[i]!.track}:${f.notes[i]!.channel}`);
      return {
        start: n.at,
        end: n.at + n.length,
        pitch: n.channel === 9 ? n.key : Math.max(0, Math.min(127, n.key + by)),
        velocity: lit < 0 || g === lit ? n.velocity / 127 : 0,
        group: g,
      };
    });
  });
  const duration = $derived(notes.reduce((m, n) => Math.max(m, n.end), 0));
  let view = $state<[number, number] | undefined>();
  let rows = $state<[number, number] | undefined>();
  $effect(() => {
    // a new score, a new tempo: shown whole again (a note edited keeps the view)
    void saved;
    void tempo;
    view = undefined;
    rows = undefined;
  });

  const playing = $derived(playback.playing(key));
  // its notes edited on the large roll (#235 item 3), beyond drums, whose steps are their grid's (decision 118): a tap
  // on a note takes it away, a tap beside one adds one on the sixteenth it falls in in the part chosen, as long as chosen;
  // kept, heard and played as the steps' changes are, till saved or reverted
  const editable = $derived(!heard && !drums && !('problem' in saved));
  let editing = $state(false);
  let sixteenths = $state(2);
  const changed = $derived(edited?.of === content);
  // its notes' draft (decision 201): one change, kept or reverted whole
  $effect(() => {
    const p = page;
    if (!p) return;
    const at = `${p.name}#its notes`;
    if (!changed || drums || 'problem' in saved || 'problem' in file) return void drafts.say(at, undefined);
    const was = saved.notes.length;
    const n = file.notes.length;
    drafts.say(at, {
      page: p.name,
      title: p.title,
      kind: 'its notes',
      saved: { notes: was },
      now: { notes: n === was ? `${n}, moved` : n },
      label: () => 'Its notes',
      detail: () => (n === was ? `${n} notes, moved` : `${was} → ${n} notes`),
      set: () => revertNotes(),
      write: () => saveNotes(),
    });
  });
  // (closed with its draft open: listed as it was till it opens again)
  closesDraft(() => `${page?.name}#its notes`);

  // a score of cells' own text (decision 154): its page's, or the page a kept performance performs; played as it is
  // where its notes are as kept
  const scorePage = $derived(page ?? (preset?.source && 'page' in preset.source ? pageNamed(preset.source.page) : undefined));
  let ownText = $state<string | undefined>();
  $effect(() => {
    const s = scorePage;
    ownText = undefined;
    if (!s || !isItem(s) || !s.cells) return;
    let gone = false;
    void scoreTextOf(s)
      .then((t) => !gone && (ownText = t))
      .catch(() => {});
    return () => (gone = true);
  });
  // a MIDI score's own cells player where it has no text of cells (decision 187): its notes in cells, every one where
  // it was, its tempo and swing its bar's free()s, each part a voice put on an instrument by writing its line anew
  const player = $derived.by(() => {
    const s = scorePage;
    if ((s && isItem(s) && s.cells) || 'problem' in saved) return undefined;
    const p = cellsPlayerOf(saved, title);
    return 'why' in p ? undefined : p;
  });
  const current = $derived(changed ? edited!.bytes : bytes);
  function edit(next: readonly NoteToWrite[]) {
    const out = withNotes(current, next);
    if ('problem' in out) return;
    if (contentOf(out) === content) stepEdits.delete(key);
    else stepEdits.set(key, { of: content, bytes: out });
  }
  function pickToEdit(p: RollPick) {
    if ('problem' in file) return;
    if (p.index >= 0 && p.note) return edit(withoutNote(file.notes, p.index));
    const into = parts[Math.min(part, parts.length - 1)] ?? { track: file.tracks.length > 1 ? 1 : 0, channel: 0 };
    const k = into.channel === 9 ? p.pitch : p.pitch - by;
    if (k < 0 || k > 127) return;
    const tick = stepAt(file, p.time, tempo, swingAmount);
    edit(withNote(file.notes, { track: into.track, channel: into.channel, key: k, velocity: 100, tick, ticks: (sixteenths * file.ppq) / 4 }));
    press(p.pitch, 100);
    setTimeout(() => release(p.pitch), 200);
  }
  function revertNotes() {
    stepEdits.delete(key);
  }
  function saveNotes() {
    const p = page;
    if (!p || !changed) return;
    const by = key;
    const was = edited!;
    saveScore({
      page: p,
      bytes: was.bytes,
      what: 'its notes',
      copy: { dir: 'scores', title: `${p.title}, my edit`, about: `[[${p.name}]] with its notes edited.`, tags: [...p.tags] },
      done: () => stepEdits.get(by) === was && stepEdits.delete(by),
    });
  }

  // where Play starts it (decision 143): a tap on the large roll's time, away from a note; shown while it rests
  let from = $state(0);
  $effect(() => {
    void saved;
    void tempo;
    from = 0;
  });
  let performer = $state<{ seek: (at: number) => void } | undefined>();
  /** Where Play starts it, moved by a tap on the roll or the time bar: played from there at once where it plays. */
  const seek = (at: number) => (performer ? performer.seek(at) : (from = Math.max(0, Math.min(at, duration))));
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
  // (what this view started plays on once it is closed, on the current setup's stage, till stopped: decision 201)
  const clockOf = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;
</script>

{#snippet tools()}
  <span class="tools" role="group" aria-label="Its notes">
    {#if !('problem' in file) && notes.length}<button
        type="button"
        class="ghost small"
        aria-pressed={editing}
        title={editing ? 'Taps hear and play from the roll again' : 'Tap a note to take it away, or beside one to add one'}
        onclick={() => (editing = !editing)}
      >
        Edit notes
      </button>{/if}
    {#if editing}
      {#if parts.length > 1}<label class="soft">
          Into <select aria-label="The part a note is added to" bind:value={selected}>
            {#each parts as p (p.id)}<option value={p.id}>{p.label}</option>{/each}
          </select>
        </label>{/if}
      <label class="soft">
        Length <select aria-label="An added note's length" bind:value={sixteenths}>
          {#each [[1, '1/16'], [2, '1/8'], [4, '1/4'], [8, '1/2'], [16, '1']] as [n, l] (n)}<option value={n}>{l}</option>{/each}
        </select>
      </label>
    {/if}
    {#if changed && page}
      <ChangesBar
        inline
        label="Its notes changed"
        changes={drafts.changesOf(`${page.name}#its notes`)}
        summary="Its notes changed, not saved yet."
        changed
        keep={{ kind: 'here', label: savedInPlace(page) ? 'Save notes' : 'Save as a score of my own', onkeep: saveNotes }}
        onrevert={revertNotes}
      />
    {/if}
  </span>
{/snippet}

{#if 'problem' in file}
  <p class="warn">{file.problem}</p>
{:else}
  <!-- the roll and what it says, the rack's first row: the score page holds the stage (decision 190 step 2) -->
  {#snippet scoreRow()}
    {#if notes.length}
      <Expand label="{title}, its notes" live>
        {#snippet peek()}
          <!-- a tap moves where it plays (decision 185): played from there at once where it plays; its badge opens it large -->
          <div class="peek">
            <Roll {notes} {duration} {playhead} keys={false} look={pictures.look} {colour} label="The score's notes" onpick={(p) => seek(p.time)} />
          </div>
        {/snippet}
        {#snippet large()}
          <div class="roll" class:editing>
            <Roll
              {notes}
              {duration}
              {playhead}
              bind:view
              bind:pitches={rows}
              onnote={(e) => (e.on ? press(e.note, e.velocity) : release(e.note))}
              onpick={(p) =>
                editing ? pickToEdit(p) : p.note ? (press(p.note.pitch, Math.round((p.note.velocity ?? 0.8) * 127)), setTimeout(() => release(p.note!.pitch), 250)) : seek(p.time)}
              look={pictures.look}
              {colour}
              label="The score's notes"
            />
          </div>
        {/snippet}
        {#snippet head()}
          {#if editable}{@render tools()}{/if}
        {/snippet}
      </Expand>
    {/if}
    <p class="soft">
      {file.tracks.length} track{file.tracks.length === 1 ? '' : 's'}{file.tracks.some((t) => t.name)
        ? ` (${file.tracks
            .map((t) => t.name)
            .filter(Boolean)
            .join(', ')})`
        : ''} · {'problem' in shown ? file.notes.length : shown.notes.length} notes{heard ? ' as it plays' : ''} ·
      {bpm(file.tempos[0]!)} BPM{tempoChanges ? `, ${tempoChanges} tempo change${tempoChanges > 1 ? 's' : ''}` : ''}{file.meters[0]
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
    {#if editable && changed && page}{@render tools()}{/if}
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
        <button type="button" class="ghost small" title="Play it from the top again" onclick={() => seek(0)}>from the top</button>
      </p>{/if}
  {/snippet}
  <Stage
    bind:this={performer}
    {file}
    {key}
    {title}
    {page}
    {preset}
    {seed}
    {subject}
    bind:from
    {duration}
    text={changed ? undefined : (ownText ?? player)}
    bind:performance={perf}
    bind:selected
    score={scoreRow}
    {mini}
    {input}
  />
{/if}

<style>
  .peek {
    height: 96px;
  }
  /* the pointer says what a tap does (the stage plan of 2026-12-22): moves where it plays on the peek, puts a note while editing */
  .peek :global(.roll) {
    cursor: pointer;
  }
  .roll.editing :global(.roll) {
    cursor: crosshair;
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
  .tools {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
  .tune {
    display: inline-flex;
    align-items: center;
    color: var(--soft);
  }
</style>
