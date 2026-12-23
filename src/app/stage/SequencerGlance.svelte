<script lang="ts">
  // A sequencer's steps on its node of a play's graph (cell-universe#442): as it is set on this stage, and the step heard
  // now, followed a frame at a time.
  import type { StageValues } from '../../core';
  import { withStageValues } from '../../core/cells/events';
  import { sequenceOf, stepAt } from '../../core/cells/sequence';
  import StepGlance from './StepGlance.svelte';

  let { text, values, place }: { text: string; values: StageValues | undefined; place: () => number | undefined } = $props();
  const sequence = $derived(sequenceOf(withStageValues(text, values)));
  let step = $state<number>();
  $effect(() => {
    let frame = 0;
    const s = sequence;
    const follow = () => {
      step = 'problem' in s ? undefined : stepAt(s, place());
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  });
</script>

{#if !('problem' in sequence)}<StepGlance steps={sequence.steps} at={step} />{/if}
