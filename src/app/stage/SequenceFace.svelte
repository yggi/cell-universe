<script lang="ts">
  // A sequence set at its face, a device's or a stage's of a play alike (decisions 200 and 203): its controls, how many
  // steps it has, its steps drawn on, and a pattern taken from a score of one part. It says what is drawn as it is drawn
  // (`ondraw`) and when the hand lets go, whole (`onlift`), and keeps nothing itself but the hand.
  import { STEPS_MOST, type Drawn, type Sequence } from '../../core/cells/sequence';
  import type { FaceParam } from '../../core/perform/face';
  import { cleared } from '../../core/perform/steps';
  import { scoreSteps, type ScoreSteps } from '../../core/perform/score-steps';
  import { midiOf, scores } from '../auditions.svelte';
  import { notify } from '../notify.svelte';
  import { pageChoice } from '../pick.svelte';
  import PickList from '../PickList.svelte';
  import Face from './Face.svelte';
  import StepLanes from './StepLanes.svelte';

  let {
    sequence,
    at,
    label,
    switches = [],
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
  // A pattern taken from a score of one part: every score offered but those tagged as what one instrument's steps can't be
  const NOT_A_LINE = ['drums', 'band'];
  const lines = $derived(scores().filter((p) => !p.tags.some((t) => NOT_A_LINE.includes(t))));
  async function takeScore(name: string) {
    const score = lines.find((p) => p.name === name);
    if (!score) return;
    try {
      const got = scoreSteps(await midiOf(score), STEPS_MOST);
      if ('problem' in got) return void notify(`${score.title} can’t be its steps: ${got.problem}.`, 'warn');
      await ontake(got);
      if (got.left.length) notify(`${score.title}: ${got.left.join(', ')}.`);
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), 'error');
    }
  }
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
        none="Steps from a score…"
        value={undefined}
        class="small"
        choices={lines.map((p) => pageChoice(p, 'score'))}
        disabled={!lines.length}
        title={lines.length ? 'A bassline, a melody or chords as its steps, in place of these' : 'No score of one part in the library'}
        onchoose={(name) => void takeScore(name)}
      />
      <button
        type="button"
        class="ghost small"
        disabled={!sequence.steps.some((s) => s.notes.length)}
        title="Every step a rest, its controls as they are"
        onclick={() => {
          ondraw({ steps: cleared(sequence.steps) });
          lift();
        }}
      >
        Clear
      </button>
    </div>
  </div>
  <StepLanes steps={sequence.steps} {at} label="{label}’s steps" onchange={(steps) => ondraw({ steps })} onlift={lift} />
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
  .sequence > :global(.lanes) {
    overflow-x: auto;
  }
  @media (max-width: 640px) {
    .sequence {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
