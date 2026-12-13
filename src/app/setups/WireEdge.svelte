<script lang="ts">
  // A wire of a setup's graph (decisions 051 and 053), from an output on one node's right to an input on another's left:
  // its colour its state, its weight its signal, its arrow its way; a signal moving along it while it is verified or
  // being checked. A USB cable is one line with no arrow, its streams going both ways (cell-universe#80). A wire that
  // carries the setup's clock glows (decision 080). A wire an evaluation found and the setup lacks is dashed in the
  // accent, its label `found` (decision 109). A wire is lit while the app sees MIDI or sound pass on it, and dim while
  // idle (cell-universe#282); a control bound is a dotted wire with no arrow, labelled with what it turns (decision 129).
  import { BaseEdge, EdgeLabel, getBezierPath, type Edge, type EdgeProps } from '@xyflow/svelte';
  import { labelAt, roundedPath, type Point } from '../../core';

  type Data = {
    state: string;
    signal: string;
    label: string;
    flowing: boolean;
    clock?: boolean;
    proposed?: boolean;
    lit?: boolean;
    control?: boolean;
    selected: boolean;
    /** Its path's corners, routed in lanes between the columns (cell-universe#282); none, a curve. */
    points?: readonly Point[] | undefined;
    kin: boolean;
    bundle: boolean;
    marker: string;
    still: boolean;
  };
  let { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps<Edge<Data, 'wire'>> = $props();

  // a wire back to the left of where it starts (the computer's own output to a device's input) loops out wide
  // routed, its ends where its handles are drawn and its first and last runs level with them
  const routed = $derived.by(() => {
    const p = data?.points;
    if (!p || p.length < 2) return undefined;
    const pts = p.map((x) => ({ ...x }));
    pts[0] = { x: sourceX, y: sourceY };
    pts[1] = { ...pts[1]!, y: sourceY };
    pts[pts.length - 1] = { x: targetX, y: targetY };
    pts[pts.length - 2] = { ...pts[pts.length - 2]!, y: targetY };
    return pts;
  });
  const drawn = $derived.by((): [string, number, number] => {
    if (!routed) {
      const [d, x, y] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, curvature: targetX < sourceX ? 0.6 : 0.3 });
      return [d, x, y];
    }
    const at = labelAt(routed, false);
    return [roundedPath(routed), at.x, at.y];
  });
</script>

{#if data}
  <g
    class="wire {data.state} {data.signal}"
    class:selected={data.selected}
    class:kin={data.kin}
    class:bundle={data.bundle}
    class:clock={data.clock}
    class:flowing={data.flowing}
    class:proposed={data.proposed}
    class:lit={data.lit}
    class:control={data.control}
    data-wire={id}
  >
    <BaseEdge path={drawn[0]} markerEnd={data.bundle || data.control ? undefined : `url(#${data.marker}-${data.state})`} interactionWidth={data.control ? 0 : 14} />
    {#if data.flowing && !data.still}
      <circle r={data.signal === 'audio' ? 3.5 : 2.5} class="pulse">
        <animateMotion dur={data.signal === 'audio' ? '1.4s' : '1s'} repeatCount="indefinite" path={drawn[0]} />
      </circle>
    {/if}
  </g>
  <!-- above every wire, so a label stays read where wires cross (a route's channels, cell-universe#204) -->
  <!-- a USB cable's label beside the device it leaves (its 9 px monospace, half a character a 2.75 px), so it reads as that device's -->
  {#if data.label}<EdgeLabel
      x={data.bundle ? sourceX + 10 + data.label.length * 2.75 : drawn[1]}
      y={data.bundle ? sourceY - 9 : drawn[2] - 8}
      class="wire-label {data.state}{data.proposed ? ' proposed' : ''}{data.lit ? ' lit' : ''}{data.control ? ' control' : ''}"
    >
      {data.label}
    </EdgeLabel>{/if}
{/if}

<style>
  /* a wire that carries the clock glows only while it runs */
  .clock.flowing :global(.svelte-flow__edge-path) {
    filter: drop-shadow(0 0 2px var(--accent));
  }
  .wire :global(.svelte-flow__edge-path) {
    stroke: var(--soft);
    stroke-width: 1.5;
    stroke-dasharray: 5 4;
  }
  .wire.audio :global(.svelte-flow__edge-path) {
    stroke-width: 2.5;
  }
  .wire.bundle :global(.svelte-flow__edge-path) {
    stroke-width: 2.5;
  }
  .wire.verified :global(.svelte-flow__edge-path) {
    stroke: var(--text);
    stroke-dasharray: none;
  }
  .wire.failed :global(.svelte-flow__edge-path) {
    stroke: var(--warn);
    stroke-dasharray: none;
  }
  .wire.absent :global(.svelte-flow__edge-path) {
    stroke: var(--faint);
    stroke-dasharray: 1 5;
    opacity: 0.7;
  }
  .wire.selected :global(.svelte-flow__edge-path),
  .wire.kin :global(.svelte-flow__edge-path) {
    filter: drop-shadow(0 0 3px var(--accent));
  }
  .wire.proposed :global(.svelte-flow__edge-path) {
    stroke: var(--accent);
    stroke-dasharray: 7 5;
    opacity: 0.85;
  }

  /* idle, a wire is dim; lit while something passes on it */
  .wire.verified:not(.lit) :global(.svelte-flow__edge-path) {
    opacity: 0.75;
  }
  .wire.lit :global(.svelte-flow__edge-path) {
    stroke: var(--accent);
    opacity: 1;
    filter: drop-shadow(0 0 3px var(--accent));
  }
  .wire.control :global(.svelte-flow__edge-path) {
    stroke: var(--k-transform);
    stroke-width: 1.5;
    stroke-dasharray: 1 4;
    stroke-linecap: round;
    opacity: 0.9;
  }
  :global(.wire-label.control) {
    color: var(--k-transform);
  }
  :global(.wire-label.lit) {
    color: var(--accent);
  }

  .pulse {
    fill: var(--accent);
  }
  :global(.wire-label) {
    font-family: var(--mono);
    font-size: 9px;
    color: var(--soft);
    background: color-mix(in srgb, var(--bg) 80%, transparent);
    padding: 0 3px;
    border-radius: 3px;
    pointer-events: none !important;
    white-space: nowrap;
    /* above a chosen wire too, which the graph lifts */
    z-index: 5000 !important;
  }
  :global(.wire-label.proposed) {
    color: var(--accent);
  }
  :global(.wire-label.failed) {
    color: var(--warn);
  }
</style>
