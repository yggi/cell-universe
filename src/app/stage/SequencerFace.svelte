<script lang="ts">
  // A sequencer of cells on a play's stage (decision 203): the same face as a device's, its steps and controls kept as
  // the values of the feature it is used as, over its page's own piece, and the two switches of how it is played.
  import { withFeatureValues } from '../../core/cells/events';
  import { drawnOn, sequenceOf, sequenceValues, setTo, stepAt, takenBy, type Drawn, type Sequence } from '../../core/cells/sequence';
  import type { FeatureValues } from '../../core';
  import type { FaceParam } from '../../core/perform/face';
  import { PLAYED_BY, RUNS, TRANSPOSES, playedByOf } from '../../core/perform/play-rules';
  import type { ComponentProps } from 'svelte';
  import SequenceFace from './SequenceFace.svelte';

  let {
    text,
    values,
    label,
    place,
    record,
    onset,
  }: {
    /** Its page's piece. */
    text: string;
    values: FeatureValues | undefined;
    label: string;
    /** How many ticks into its pattern it is heard now. */
    place: () => number | undefined;
    /** How keys are written into its steps where it is used (decision 204), where they may be. */
    record?: ComponentProps<typeof SequenceFace>['record'];
    onset: (values: FeatureValues) => void;
  } = $props();

  const kept = $derived(sequenceOf(withFeatureValues(text, values)));
  // (what is drawn shown at once, kept once the hand lets go; what is kept anew takes its place)
  let drawn = $state.raw<{ readonly on: unknown; readonly sequence: Sequence } | null>(null);
  const sequence = $derived('problem' in kept ? null : drawn?.on === kept ? drawn.sequence : kept);

  const by = $derived(playedByOf(values));
  const RUN_WORDS = { transport: 'Transport', gate: 'Gate', trigger: 'Trigger' } as const;
  const MOVE_WORDS = { off: 'Off', beat: 'Beat', bar: 'Bar', loop: 'Loop' } as const;
  const switches = $derived<FaceParam[]>([
    {
      name: 'run',
      label: 'runs by',
      about:
        'Transport: with the play, from its start. Gate: the same, heard only while a key is held. Trigger: the first key starts it, each further key starts it again, the last let go stops it.',
      domain: { kind: 'choice', choices: RUNS.map((r) => RUN_WORDS[r]) },
      value: RUN_WORDS[by.run],
      rest: RUN_WORDS[PLAYED_BY.run],
    },
    {
      name: 'transpose',
      label: 'keys move it',
      about: 'The key struck last of those held moves the pattern, from C4, at the next beat, bar or lap of it; let go of all, it is back on C4. Off: keys don’t move it.',
      domain: { kind: 'choice', choices: TRANSPOSES.map((t) => MOVE_WORDS[t]) },
      value: MOVE_WORDS[by.transpose],
      rest: MOVE_WORDS[PLAYED_BY.transpose],
    },
  ]);

  function draw(d: Drawn) {
    if (sequence) drawn = { on: kept, sequence: drawnOn(sequence, d) };
  }
  function keep() {
    if (drawn?.on !== kept) return;
    onset({ ...values, ...sequenceValues(text, setTo(drawn.sequence)) });
  }

  // the step heard, followed a frame at a time while one is
  let ticks = $state<number>();
  $effect(() => {
    let frame = 0;
    const follow = () => {
      ticks = place();
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  });
</script>

{#if sequence}
  <SequenceFace
    {sequence}
    at={stepAt(sequence, ticks)}
    {label}
    {switches}
    {record}
    ondraw={draw}
    onlift={keep}
    ontake={(got) => (draw(takenBy(sequence, got)), keep())}
    onswitch={(name, x) => onset({ ...values, [name]: x.toLowerCase() })}
  />
{:else if 'problem' in kept}<p class="soft small">Its steps aren’t shown: {kept.problem}.</p>{/if}
