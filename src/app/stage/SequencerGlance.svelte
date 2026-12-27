<script lang="ts">
  // A sequencer's steps on its node of a play's graph (cell-universe#442): as it is set on this stage, and the step heard
  // now, followed a frame at a time.
  import type { FeatureValues } from '../../core';
  import { withFeatureValues } from '../../core/cells/events';
  import { sequenceOf, stepAt } from '../../core/cells/sequence';
  import StepGlance from './StepGlance.svelte';

  let { text, values, place }: { text: string; values: FeatureValues | undefined; place: () => number | undefined } = $props();
  const sequence = $derived(sequenceOf(withFeatureValues(text, values)));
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
