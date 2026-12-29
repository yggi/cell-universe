<script lang="ts">
  // A device's own clock over its Stage (its driver's `transport`): started and stopped as a play is, its tempo and where it
  // comes from beside it. Stopping lets go every key held too: a sequence a key holds would start it again. While it
  // follows another's clock, that one starts it.
  import { deviceClockFace, type DeviceStageKnows, type Driver } from '../../core';
  import type { FaceParam } from '../../core/perform/face';
  import Icon from '../Icon.svelte';
  import Face from '../stage/Face.svelte';

  let {
    driver,
    knows,
    running,
    disabled,
    onset,
  }: {
    driver: Driver;
    knows: DeviceStageKnows;
    /** Whether something of it is heard to run now, whoever started it. */
    running: boolean;
    disabled: boolean;
    onset: (parameter: string, value: FaceParam['value']) => void;
  } = $props();
  const clock = $derived(driver.transport);
  const face = $derived(deviceClockFace(driver, knows));
  const on = $derived(running || !!face?.playing);
  function press() {
    if (!clock) return;
    onset(clock.play, !on);
    if (on && clock.silence) onset(clock.silence, true);
  }
</script>

{#if clock && face}
  <div class="clock" role="group" aria-label="Its clock">
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled || (!on && face.follows)}
      title={!on && face.follows ? 'It follows another clock: start that one' : undefined}
      onclick={press}
    >
      <Icon name={on ? 'stop' : 'play'} />{on ? 'Stop' : 'Play'}
    </button>
    <Face face={{ params: face.params }} label="Clock" onchange={onset} {disabled} />
  </div>
{/if}

<style>
  .clock {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1.25rem;
    margin-bottom: 0.75rem;
  }
</style>
