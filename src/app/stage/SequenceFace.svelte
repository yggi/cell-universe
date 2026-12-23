<script lang="ts">
  // A sequence set at its face, a device's or a stage's of a play alike (decisions 200 and 203): its controls, how many
  // steps it has, its steps drawn on, and a pattern taken from a score, or from one kept, and kept itself (decision 205). It says what is drawn as it is drawn
  // (`ondraw`) and when the hand lets go, whole (`onlift`), and keeps nothing itself but the hand.
  // Where it may be recorded into (`record`, decision 204), keys are written into its steps while the switch is on.
  import { isItem, type MidiFile } from '../../core';
  import { PATTERN_TAG, patternPage } from '../../core/cells/pattern';
  import { sequenceOf, STEPS_MOST, type Drawn, type Sequence } from '../../core/cells/sequence';
  import { instrumentText } from '../../core/cells/through';
  import type { FaceParam } from '../../core/perform/face';
  import { cleared, REST } from '../../core/perform/steps';
  import { Keys } from '@yggi/cell-ui/widgets';
  import { snipParts, scoreSteps, type ScoreSteps } from '../../core/perform/score-steps';
  import { isEventProcessor, midiOf, scores } from '../auditions.svelte';
  import { cells } from '../cells.svelte';
  import { keep } from '../changes.svelte';
  import { notify } from '../notify.svelte';
  import { pageChoice } from '../pick.svelte';
  import { everyPage } from '../remotes.svelte';
  import { now, session } from '../session.svelte';
  import { stepRecording } from '../step-recording.svelte';
  import PickList from '../PickList.svelte';
  import Face from './Face.svelte';
  import SnipPattern from './SnipPattern.svelte';
  import StepLanes from './StepLanes.svelte';

  let {
    sequence,
    at,
    label,
    switches = [],
    record,
    ondraw,
    onlift,
    ontake,
    onswitch,
  }: {
    sequence: Sequence;
    /** The step heard now, from 0, while it plays. */
    at?: number | undefined;
    /** Whose sequence it is: `Channel 3`. */
    label: string;
    /** Choices of how it is played, set at once. */
    switches?: readonly FaceParam[];
    /**
     * How keys are written into it (`unheard`, only the pattern sounds them, not the key as it is struck): the id its part's keys come by, how many ticks into its pattern it is heard (none
     * while it stands), a key of its own keyboard struck or let go (velocity 0), and the switch turned on.
     */
    record?:
      | {
          readonly id: string;
          readonly place: () => number | undefined;
          readonly onkey: (key: number, velocity: number) => void;
          readonly onstart?: () => void;
          readonly unheard?: boolean;
        }
      | undefined;
    ondraw: (drawn: Drawn) => void;
    onlift: () => void;
    ontake: (got: ScoreSteps) => void | Promise<void>;
    onswitch?: ((name: string, value: string) => void) | undefined;
  } = $props();

  const LONG = 'steps';
  // (its length is taken once the hand lets go: turned shorter and back, the steps past it are still there)
  let long = $state<number>();
  const knobs = $derived<FaceParam[]>([
    ...switches,
    ...sequence.params,
    { name: LONG, label: 'steps', domain: { kind: 'range', lo: 1, hi: STEPS_MOST, step: 1 }, value: long ?? sequence.steps.length, rest: 16 },
  ]);
  // (turned by a key, or its double press, nothing lets go: sent once it rests)
  const REST_MS = 500;
  let held = false;
  let rests: ReturnType<typeof setTimeout> | undefined;
  function turn(name: string, x: FaceParam['value']) {
    if (switches.some((s) => s.name === name)) return onswitch?.(name, String(x));
    if (name === LONG) long = Number(x);
    else ondraw({ params: { [name]: Number(x) } });
    clearTimeout(rests);
    if (!held) rests = setTimeout(lift, REST_MS);
  }
  function lift() {
    clearTimeout(rests);
    held = false;
    if (long !== undefined) ondraw({ long });
    long = undefined;
    onlift();
  }
  // Keys written into its steps (decision 204): the nearest while it is heard, else the one chosen
  const transpose = $derived(sequence.params.find((p) => p.label === 'transpose'));
  const recordId = $derived(record?.id);
  const recording = $derived(recordId !== undefined && stepRecording.id === recordId);
  const toggleRecord = () => {
    if (!record) return;
    if (recording) return stepRecording.stop(record.id);
    record.onstart?.();
    stepRecording.start(record.id, {
      now: () => ({
        steps: sequence.steps,
        every: 24 / sequence.rate,
        transpose: Number(transpose?.value ?? 0),
        place: record?.place(),
      }),
      write: (steps) => (ondraw({ steps }), onlift()),
    });
  };
  // (the face gone, or another's in its place: nothing is written unseen)
  $effect(() => {
    const id = recordId;
    return () => void (id && stepRecording.stop(id));
  });
  let stands = $state(true);
  $effect(() => {
    if (!recording) return;
    let frame = 0;
    const follow = () => {
      stands = record?.place() === undefined;
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  });
  const chosen = $derived(recording && stands ? Math.min(stepRecording.chosen, sequence.steps.length - 1) : undefined);

  // A pattern taken: one kept in the library, or a score's, whole where that is one part that fits, else snipped
  const patterns = $derived(
    everyPage()
      .filter(isItem)
      .filter((p) => p.tags.includes(PATTERN_TAG) && isEventProcessor(p)),
  );
  const lines = $derived(scores().filter((p) => !p.tags.includes('drums')));
  const choices = $derived([...patterns.map((p) => ({ ...pageChoice(p, 'events'), group: 'Patterns' })), ...lines.map((p) => ({ ...pageChoice(p, 'score'), group: 'Scores' }))]);
  let snip = $state.raw<{ readonly file: MidiFile; readonly page: string; readonly title: string } | null>(null);
  /** Where its steps came from, for the name they are kept under. */
  let from = $state.raw<{ readonly title: string; readonly page: string } | null>(null);
  async function take(got: ScoreSteps, title: string, page: string) {
    snip = null;
    await ontake(got);
    from = { title, page };
    if (got.left.length) notify(`${title}: ${got.left.join(', ')}.`);
  }
  async function choose(name: string) {
    snip = null;
    try {
      const pattern = patterns.find((p) => p.name === name);
      if (pattern) {
        const s = sequenceOf(instrumentText(await cells.textOf(pattern)) ?? '');
        if ('problem' in s) return void notify(`${pattern.title} can’t be its steps: ${s.problem}.`, 'warn');
        const moved = Number(s.params.find((p) => p.label === 'transpose')?.value ?? 0);
        return await take({ steps: s.steps, rate: s.rate, transpose: moved, left: [] }, pattern.title, pattern.name);
      }
      const score = lines.find((p) => p.name === name);
      if (!score) return;
      const file = await midiOf(score);
      const got = scoreSteps(file, STEPS_MOST);
      if ('steps' in got && !got.left.some((x) => x.startsWith('only'))) return await take(got, score.title, score.name);
      if (!snipParts(file).length) return void notify(`${score.title} can’t be its steps: ${'problem' in got ? got.problem : 'it has no notes'}.`, 'warn');
      snip = { file, page: score.name, title: score.title };
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), 'error');
    }
  }
  /** Its steps as a page of the library, named after what they came from. */
  const keepPattern = () =>
    session.task('Keeping the pattern…', async () => {
      const made = patternPage(from?.title ?? 'Pattern', sequence, { taken: session.taken, added: now(), source: from?.page });
      await keep({ say: `Kept as ${made.name}, among the patterns to take steps from.`, write: [made.file] });
    });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="sequence"
  class:stacked={switches.length > 0}
  onpointerdowncapture={() => (held = true)}
  onpointerupcapture={() => (held = false)}
  onpointercancelcapture={() => (held = false)}
>
  <div class="settings">
    <Face face={{ params: knobs }} label="{label}’s sequence" onchange={turn} onlift={lift} />
    <div class="whole">
      <PickList
        scope="pattern"
        label="{label}’s steps from a score"
        none="Steps from…"
        value={undefined}
        class="small"
        {choices}
        disabled={!choices.length}
        title={choices.length ? 'A pattern kept in the library, or a part of a score, as its steps in place of these' : 'No pattern and no score with notes in the library'}
        onchoose={(name) => void choose(name)}
      />
      <button
        type="button"
        class="ghost small"
        disabled={!sequence.steps.some((s) => s.notes.length)}
        title="These steps, their rate and transposition kept in the library, for any sequencer to take"
        onclick={() => void keepPattern()}
      >
        Keep
      </button>
      <button
        type="button"
        class="ghost small"
        disabled={!sequence.steps.some((s) => s.notes.length)}
        title="Every step a rest, over C4 again; its other controls as they are"
        onclick={() => {
          // (a score's transposition came with its notes, and goes with them: what is written next isn't octaves off)
          ondraw({ steps: cleared(sequence.steps), ...(transpose ? { params: { [transpose.name]: 0 } } : {}) });
          lift();
        }}
      >
        Clear
      </button>
      {#if record}
        <button
          type="button"
          class="ghost small record"
          aria-pressed={recording}
          title="Keys are written into its steps: the nearest while it plays, the one chosen while it stands. They don’t move or start the pattern meanwhile."
          onclick={toggleRecord}
        >
          <i></i>Record
        </button>
      {/if}
      {#if recording}
        <button
          type="button"
          class="ghost small"
          disabled={chosen === undefined || !sequence.steps[chosen]?.notes.length}
          title="The step chosen a rest"
          onclick={() => {
            ondraw({ steps: sequence.steps.map((s, i) => (i === chosen ? REST : s)) });
            lift();
          }}
        >
          Clear step
        </button>
        <label class="small" title="While it stands, a key whose note is on the step already takes it off">
          <input type="checkbox" bind:checked={stepRecording.toggles} /> Keys toggle notes
        </label>
      {/if}
    </div>
  </div>
  <div class="drawn">
    {#if snip}
      {@const s = snip}
      <SnipPattern file={s.file} title={s.title} ontake={(got, bars) => void take(got, `${s.title}, ${bars}`, s.page)} onclose={() => (snip = null)} />
    {/if}
    <StepLanes
      steps={sequence.steps}
      {at}
      label="{label}’s steps"
      onchange={(steps) => ondraw({ steps })}
      onlift={lift}
      {chosen}
      onchoose={recording && stands ? (i) => stepRecording.choose(i) : undefined}
    />
    {#if recording}
      <Keys low={48} high={72} switcher label="Keys written into {label}’s steps" height="4rem" onnote={(e) => record?.onkey(e.note, e.on ? e.velocity : 0)} />
      <p class="soft small says">
        {chosen === undefined ? 'What you play goes to the step nearest.' : `What you play goes on step ${chosen + 1}; let go of all keys, the next is chosen.`}{record?.unheard
          ? ' It is heard as its step comes round.'
          : ''}
      </p>
    {/if}
  </div>
</div>

<style>
  .sequence {
    display: grid;
    grid-template-columns: 9.5rem minmax(0, 1fr);
    gap: 1.5rem;
    align-items: start;
  }
  /* with switches beside its controls, they stand in a row over the steps, which keep the whole width */
  .stacked {
    grid-template-columns: minmax(0, 1fr);
  }
  .whole {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
  }
  .settings {
    display: grid;
    gap: 0.75rem;
    justify-items: start;
  }
  .drawn {
    display: grid;
    gap: 0.5rem;
    min-width: 0;
  }
  .says {
    margin: 0;
  }
  .record i {
    display: inline-block;
    width: 0.55em;
    height: 0.55em;
    margin-right: 0.4em;
    border-radius: 50%;
    background: var(--soft);
  }
  .record[aria-pressed='true'] i {
    background: var(--warn);
  }
  .drawn > :global(.lanes) {
    overflow-x: auto;
  }
  @media (max-width: 640px) {
    .sequence {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
