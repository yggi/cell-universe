<script lang="ts">
  // What Arrange splits notes by (decision 193), and where: a keyboard or the velocities cut into zones, the drums each
  // given to a part, or nothing, a copy each. One for a group of processors and for a part split over its voices.
  import { KEY_NAMES, drumWords, groupBy, takesWords, withDrum, withEdge, type ArrangeBy, type EventGroup } from '../../core';
  import { Zones } from '@yggi/cell-ui/ui';
  import { Keys, keyStops } from '@yggi/cell-ui/widgets';

  let {
    group,
    label,
    drums = false,
    range,
    struck = [],
    tint,
    onchange,
  }: {
    group: EventGroup;
    /** Whose notes it splits, for a reader. */
    label: string;
    drums?: boolean;
    range: readonly [number, number];
    struck?: readonly number[];
    /** Each part's colour, by its place. */
    tint: (i: number) => string;
    onchange: (g: EventGroup) => void;
  } = $props();

  const BY: readonly { value: ArrangeBy; label: string; title: string }[] = [
    { value: 'range', label: 'key', title: 'Split by key: the low notes to one part, the high to another' },
    { value: 'drum', label: 'drum', title: 'Split by drum: the kick to one part, the hats to another' },
    { value: 'velocity', label: 'velocity', title: 'Split by how hard each note is struck' },
    { value: 'copy', label: 'nothing: a copy each', title: 'Every note to every part' },
  ];
  const byOptions = $derived(BY.filter((b) => b.value !== 'drum' || drums || group.by === 'drum'));

  const keyName = (n: number) => `${KEY_NAMES[n % 12]}${Math.floor(n / 12) - 1}`;
  const takes = (i: number) => takesWords(group, i, keyName, drumWords);
  const zones = $derived(group.parts.map((_, i) => ({ name: takes(i), tint: tint(i) })));

  // the keyboard its edges stand on: whole octaves round what is played and every edge, two at least
  const span = $derived.by(() => {
    const low = Math.max(0, Math.floor(Math.min(range[0], ...group.at) / 12) * 12);
    const high = Math.min(127, Math.max(low + 24, Math.ceil((Math.max(range[1], ...group.at) + 1) / 12) * 12));
    return { low, high };
  });
  const stops = $derived(keyStops(span.low, span.high).filter((k) => k.note > 0));
  const nearest = (x: number) => stops.reduce((a, b) => (Math.abs(b.at - x) < Math.abs(a.at - x) ? b : a));
  const edges = $derived(group.by === 'velocity' ? group.at.map((v) => v / 128) : group.at.map((n) => stops.find((k) => k.note === n)?.at ?? 0));
</script>

<!-- (a list, not buttons side by side: four don't fit a part's column) -->
<label class="by">
  <span class="soft">By</span>
  <select class="ghost small" aria-label="{label}: split by" value={group.by} onchange={(e) => onchange(groupBy(group, e.currentTarget.value as ArrangeBy))}>
    {#each byOptions as b (b.value)}<option value={b.value} title={b.title}>{b.label}</option>{/each}
  </select>
</label>
{#if group.by === 'range'}
  <Zones
    label="{label}: split at"
    {zones}
    {edges}
    stops={stops.map((k) => k.at)}
    read={(x) => keyName(nearest(x).note)}
    onmove={(i, x) => onchange(withEdge(group, i, nearest(x).note))}
  >
    <Keys low={span.low} high={span.high} fit={false} height="44px" label="{label}: the keys it splits" onnote={() => {}} />
  </Zones>
{:else if group.by === 'velocity'}
  <Zones label="{label}: split at" {zones} {edges} least={1 / 128} read={(x) => String(Math.round(x * 128))} onmove={(i, x) => onchange(withEdge(group, i, Math.round(x * 128)))} />
{:else if group.by === 'drum'}
  <div class="drums" role="group" aria-label="{label}: which part each drum goes to">
    {#each struck as key (key)}
      {@const found = group.drums.findIndex((d) => d.includes(key))}
      {@const at = found < 0 ? group.parts.length - 1 : found}
      <button
        type="button"
        class="small drum"
        style:--part={tint(at)}
        title="Goes to part {at + 1}; press for the next"
        aria-label="{drumWords(key)}: part {at + 1}"
        onclick={() => onchange(withDrum(group, key, (at + 1) % group.parts.length))}
      >
        {drumWords(key)}
      </button>
    {/each}
  </div>
{/if}

<style>
  .by {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-width: 0;
  }
  .soft {
    font-size: 0.85em;
    color: var(--soft);
  }
  .by select {
    min-width: 0;
  }
  .drums {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }
  .drum {
    border-color: var(--part);
    box-shadow: inset 0 -2px 0 var(--part);
  }
</style>
