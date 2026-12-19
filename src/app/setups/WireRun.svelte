<script lang="ts" module>
  import { pitchHex } from '@yggi/cell-ui/dsp';

  /** The moving colours of a signal along a wire, the twelve pitch classes by the hub's pitch colour (v2) round to C again, defined once in each drawing's `<defs>` under `id`. */
  export const RUN_COLOURS: readonly string[] = Array.from({ length: 13 }, (_, i) => pitchHex(60 + (i % 12)));
</script>

<script lang="ts">
  // A wire as a setup's drawings draw it (decision 089), shared by the setup's diagram and a device's graph (decision
  // 177): its run square, drawn by its state (checked solid, not yet checked dashed, failed red, absent dotted), wider
  // for audio and wider still for a USB cable, the hairline's colours moving along it only while a signal does, and its
  // signal's tag beside it.
  import type { WireState } from '../../core';

  let {
    d,
    state,
    signal,
    moving = false,
    label = '',
    lx = 0,
    ly = 0,
    title,
    gradient,
    lit = false,
  }: {
    d: string;
    state: WireState;
    signal: string;
    moving?: boolean;
    label?: string;
    lx?: number;
    ly?: number;
    title: string;
    /** The id of the drawing's moving gradient (`RUN_COLOURS`). */
    gradient: string;
    /** Something about it asks for attention now (decision 175). */
    lit?: boolean;
  } = $props();
</script>

<g class="run {state} {signal}" class:lit><title>{title}</title><path {d} /></g>
{#if moving}<path class="signal" {d} stroke="url(#{gradient})" />{/if}
{#if label}<text class="tag" x={lx} y={ly}>{label.toUpperCase()}</text>{/if}

<style>
  .run path,
  .signal {
    fill: none;
    stroke-linecap: square;
    stroke-linejoin: miter;
  }
  .run path {
    stroke: var(--soft);
    stroke-width: 1.5;
    stroke-dasharray: 5 4;
  }
  .run.audio path {
    stroke-width: 2.5;
  }
  .run.usb path {
    stroke-width: 3;
  }
  .run.verified path {
    stroke: color-mix(in srgb, var(--text) 78%, transparent);
    stroke-dasharray: none;
  }
  .run.failed path {
    stroke: var(--warn);
    stroke-dasharray: none;
  }
  .run.absent path {
    stroke: var(--faint);
    stroke-dasharray: 1 5;
  }
  .run.lit path {
    stroke: var(--text);
  }
  .signal {
    stroke-width: 1.5;
  }
  .tag {
    font: 600 8.5px var(--mono);
    letter-spacing: 0.1em;
    fill: var(--soft);
  }
</style>
