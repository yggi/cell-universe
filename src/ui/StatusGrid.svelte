<script lang="ts" module>
  type State = 'off' | 'normal' | 'working' | 'live' | 'look' | 'warn';
  export interface StatusItem {
    readonly id: string;
    readonly label: string;
    readonly state: State;
    readonly says: string;
    readonly value?: string | undefined;
    readonly unit?: string | undefined;
    readonly detail?: string | undefined;
    readonly level?: number | undefined;
    readonly beat?: number | undefined;
    readonly href?: string | undefined;
    readonly open?: (() => void) | undefined;
    /** A lamp that asked to look, once looked at. */
    readonly seen?: boolean | undefined;
  }
</script>

<script lang="ts">
  // A status grid (cell-universe decision 174, staged for cell-ui's ui layer, decision 061): how things stand, each
  // reading once, in fixed places. The few that matter most as gauges, their reading large, on top; the rest as an
  // annunciator's lamps beneath, so a reading is never shown twice and is always found where it was.
  import Gauge from './Gauge.svelte';
  import Lamp from './Lamp.svelte';

  let {
    items,
    large = [],
    cols = 3,
  }: {
    items: readonly StatusItem[];
    /** The ids drawn as gauges, in this order. */
    large?: readonly string[];
    /** How many lamps a row. */
    cols?: number;
  } = $props();
  const gauges = $derived(large.flatMap((id) => items.filter((i) => i.id === id)));
  const lamps = $derived(items.filter((i) => !large.includes(i.id)));
</script>

<div class="cell-ui-status">
  {#if gauges.length}
    <div class="gauges">
      {#each gauges as g (g.id)}
        <Gauge label={g.label} state={g.state} says={g.says} value={g.value} unit={g.unit} detail={g.detail} level={g.level} beat={g.beat} href={g.href} />
      {/each}
    </div>
  {/if}
  {#if lamps.length}
    <div class="lamps" style:--cols={cols}>
      {#each lamps as l (l.id)}
        <Lamp label={l.label} state={l.state} says={l.says} value={l.value} beat={l.beat} seen={l.seen} href={l.href} onopen={l.open} />
      {/each}
    </div>
  {/if}
</div>

<style>
  .cell-ui-status {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .gauges {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
    gap: 1px;
    background: var(--cell-ui-line);
    border: 1px solid var(--cell-ui-line);
  }
  .lamps {
    display: grid;
    grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
    gap: 3px;
  }
</style>
