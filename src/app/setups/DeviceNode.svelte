<script lang="ts">
  // A node of a setup's graph (decisions 051 and 053, cell-universe#80): a device, or the computer, plugged in or not,
  // with its jacks' streams as anchors, each in its signal's colour: a device's inputs on its left, its USB cable and
  // its outputs on its right; the computer's USB and its own audio interfaces all on its left, the side its devices
  // stand on. On a setup's page a route is drawn from an output to an input that carries the same. Its part in the
  // setup's clock is a badge under its head (decision 095), the leader's beating while the clock runs.
  // What passes inside it (cell-universe#282) is drawn between its two sides: a jack's signal on to another (its `through`),
  // its mix, its effects and its recorder as boxes (decision 142), each line from the row it takes to the row it gives.
  // Its checks by hand still open are a mark on its head (153), the voices a performance plays on it lit in their parts'
  // colours (141, 154), an input's meters beside its row (110); a device the setup leaves out is faint with an Add, one
  // away says so.
  import { Handle, Position, type Node, type NodeProps } from '@xyflow/svelte';
  import { groupHex } from '@yggi/cell-ui/dsp';
  import { HEAD, NODE_WIDE, NODE_WIDTH, ROW, levelDb, type ClockRole, type DevicePage, type Driver, type Found, type Passage } from '../../core';
  import DeviceIcon from '../item/DeviceIcon.svelte';

  type Row = { key: string; label: string; signal: string; title: string; connectable: boolean; source: boolean; peaks?: readonly number[] | undefined };
  type Data = {
    title: string;
    sub: string;
    online: boolean;
    driver?: Driver | undefined;
    page?: DevicePage | undefined;
    found?: Found | undefined;
    href?: string | undefined;
    left: Row[];
    right: Row[];
    clock?: ClockRole | undefined;
    beat?: number | undefined;
    /** What passes inside it, its ends by stream key; the USB row takes its USB streams'. */
    inside?: readonly Passage[];
    usbKeys?: readonly string[];
    /** Its checks by hand still open, in a line, and whether one is set otherwise than the setup needs. */
    hand?: { readonly count: number; readonly differs: boolean; readonly words: string } | undefined;
    /** The voices a performance plays on it now, each its part's place (its colour) and words. */
    voices?: readonly { readonly part: number; readonly words: string }[];
    /** How it stands against the setup: left out (here, not in it, with an Add), away (in it, not here). */
    standing?: 'outside' | 'away' | undefined;
    onadd?: (() => void) | undefined;
  };
  let { data }: NodeProps<Node<Data, 'device'>> = $props();
  const height = $derived(HEAD + ROW * Math.max(data.left.length, data.right.length));
  const top = (i: number) => HEAD + ROW * i + ROW / 2;
  const inside = $derived(data.inside ?? []);
  const wide = $derived(inside.length > 0);
  /** The width of a node, and of its lane between its two sides where something passes inside it. */
  const WIDTH = NODE_WIDTH;
  const WIDE = NODE_WIDE;
  const LANE = { from: 116, to: WIDE - 116 };
  // where a stream's row stands: its side and its height; a USB stream at the USB row
  const rowAt = (key: string): { x: number; y: number } | undefined => {
    const k = data.usbKeys?.includes(key) ? 'usb' : key;
    const l = data.left.findIndex((r) => r.key === k);
    if (l >= 0) return { x: LANE.from, y: top(l) };
    const r = data.right.findIndex((x) => x.key === k);
    return r >= 0 ? { x: LANE.to, y: top(r) } : undefined;
  };
  const BOX = { w: 54, h: 16, gap: 4 };
  // each box (a mix, an effect, a recorder) at the middle of what it joins, pushed down off the one above it
  const drawn = $derived.by(() => {
    const lines: { d: string; kind: string; title: string }[] = [];
    const boxes: { x: number; y: number; label: string; kind: string; title: string }[] = [];
    const mid = (LANE.from + LANE.to) / 2;
    const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      const dx = Math.max(16, Math.abs(b.x - a.x) / 2);
      const back = b.x <= a.x;
      return `M ${a.x} ${a.y} C ${a.x + (back ? -dx : dx)} ${a.y}, ${b.x + (back ? dx : -dx)} ${b.y}, ${b.x} ${b.y}`;
    };
    let floor = HEAD;
    const placed = inside
      .filter((p) => p.label)
      .map((p) => {
        const ends = [...p.from, ...p.to].map(rowAt).filter((e) => !!e);
        const want = ends.length ? ends.reduce((s, e) => s + e.y, 0) / ends.length : height / 2;
        return { p, want };
      })
      .sort((a, b) => a.want - b.want);
    for (const { p, want } of placed) {
      const y = Math.max(want, floor + BOX.h / 2 + BOX.gap);
      floor = y + BOX.h / 2;
      const title = `${p.label}${p.voices ? `, ${p.voices} voices of its own` : ''}: ${p.seen}`;
      boxes.push({ x: mid - BOX.w / 2, y: y - BOX.h / 2, label: p.label, kind: p.kind, title });
      for (const f of p.from.map(rowAt)) if (f) lines.push({ d: curve(f, { x: mid - BOX.w / 2, y }), kind: p.kind, title });
      for (const t of p.to.map(rowAt)) if (t) lines.push({ d: curve({ x: mid + BOX.w / 2, y }, t), kind: p.kind, title });
    }
    for (const p of inside.filter((x) => !x.label)) {
      const a = rowAt(p.from[0]!);
      const b = rowAt(p.to[0]!);
      if (a && b) lines.push({ d: curve(a, b), kind: 'thru', title: `passes through: ${p.seen}` });
    }
    return { lines, boxes };
  });
  const meter = (peaks: readonly number[] | undefined) => (peaks ?? []).slice(0, 2).map((p) => Math.max(0, Math.min(1, (levelDb(p) + 60) / 60)));
</script>

<div
  class="node"
  class:on={data.online}
  class:outside={data.standing === 'outside'}
  class:away={data.standing === 'away'}
  class:playing={!!data.voices?.length}
  style="height: {height}px; width: {wide ? WIDE : WIDTH}px{data.voices?.length ? `; --part: ${groupHex(data.voices[0]!.part)}` : ''}"
>
  {#if wide}
    <svg class="inside" width={WIDE} {height} aria-hidden="true">
      {#each drawn.lines as l, i (i)}<path class="pass {l.kind}" d={l.d}><title>{l.title}</title></path>{/each}
      {#each drawn.boxes as b, i (i)}
        <g class="box {b.kind}">
          <title>{b.title}</title>
          <rect x={b.x} y={b.y} width={BOX.w} height={BOX.h} rx="3" />
          <text x={b.x + BOX.w / 2} y={b.y + BOX.h / 2}>{b.label}</text>
        </g>
      {/each}
    </svg>
  {/if}
  <div class="head">
    <DeviceIcon driver={data.driver} page={data.page} found={data.found} online={data.online} height={30} />
    <span class="text">
      {#if data.href}<a class="title nodrag" href={data.href}>{data.title}</a>{:else}<span class="title">{data.title}</span>{/if}
      {#if data.sub}<span class="sub">{data.sub}</span>{/if}
    </span>
    {#if data.clock}<span
        class="role {data.clock.role}"
        class:ticking={!!data.beat && data.clock.role !== 'waits'}
        style={data.beat ? `animation-duration: ${data.beat}ms` : undefined}
        title="Its part in the setup's clock"
      >
        {data.clock.words}
      </span>{/if}
    {#if data.hand}<span class="hand" class:differs={data.hand.differs} title={data.hand.words}>✋ {data.hand.count}</span>{/if}
    {#if data.onadd}<button class="add nodrag" type="button" title="Add it to the setup" onclick={data.onadd}>Add</button>{/if}
  </div>
  {#if data.voices?.length}
    <span class="voices" aria-label="Playing on it now">
      {#each data.voices as v, i (i)}<span class="voice" style:--part={groupHex(v.part)} title={v.words}>{v.words}</span>{/each}
    </span>
  {/if}
  {#each data.left as r, i (r.key)}
    <Handle
      type={r.source ? 'source' : 'target'}
      id={r.key}
      position={Position.Left}
      isConnectable={r.connectable}
      class="sig-{r.signal}"
      style="top: {top(i)}px"
      title={r.title}
    />
    <span class="row in" class:usb={r.signal === 'usb'} class:narrow={wide} style="top: {top(i)}px" title={r.title}>{r.label}</span>
    {#if r.peaks}<span class="meter in" style="top: {top(i)}px" title="Its level now">
        {#each meter(r.peaks) as m, c (c)}<span class="bar" style:height="{Math.round(m * 100)}%"></span>{/each}
      </span>{/if}
  {/each}
  {#each data.right as r, i (r.key)}
    <Handle
      type={r.source ? 'source' : 'target'}
      id={r.key}
      position={Position.Right}
      isConnectable={r.connectable}
      class="sig-{r.signal}"
      style="top: {top(i)}px"
      title={r.title}
    />
    <span class="row out" class:usb={r.signal === 'usb'} class:narrow={wide} style="top: {top(i)}px" title={r.title}>{r.label}</span>
    {#if r.peaks}<span class="meter out" style="top: {top(i)}px" title="Its level now">
        {#each meter(r.peaks) as m, c (c)}<span class="bar" style:height="{Math.round(m * 100)}%"></span>{/each}
      </span>{/if}
  {/each}
  <!-- where a wire with no jack of its own ends: hidden, never drawn from -->
  <Handle type="target" position={Position.Left} isConnectable={false} class="bare" style="top: {HEAD / 2}px" />
  <Handle type="source" position={Position.Right} isConnectable={false} class="bare" style="top: {HEAD / 2}px" />
</div>

<style>
  .role {
    position: absolute;
    top: -0.65rem;
    right: 0.5rem;
    font: var(--fs-xs) var(--mono);
    padding: 0 0.35rem;
    border-radius: var(--radius);
    border: 1px solid var(--line);
    background: var(--panel);
    color: var(--soft);
    white-space: nowrap;
  }
  .role.leads,
  .role.follows {
    color: var(--accent);
    border-color: var(--accent);
  }
  .role.waits {
    color: var(--warn);
    border-color: var(--warn);
  }
  .role.ticking {
    animation: beat 500ms ease-out infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .role.ticking {
      animation: none;
    }
  }
  @keyframes beat {
    from {
      background: var(--accent-soft);
    }
    to {
      background: var(--panel);
    }
  }
  .hand {
    position: absolute;
    top: -0.65rem;
    left: 0.5rem;
    font: var(--fs-xs) var(--mono);
    padding: 0 0.35rem;
    border-radius: var(--radius);
    border: 1px solid var(--line);
    background: var(--panel);
    color: var(--soft);
  }
  .hand.differs {
    color: var(--warn);
    border-color: var(--warn);
  }
  .add {
    margin-left: auto;
    min-height: 0;
    padding: 0.1rem 0.5rem;
    font-size: var(--fs-xs);
  }
  .voices {
    position: absolute;
    bottom: -0.7rem;
    left: 0.5rem;
    right: 0.5rem;
    display: flex;
    gap: 0.25rem;
    overflow: hidden;
    pointer-events: none;
  }
  .voice {
    font: var(--fs-xs) var(--mono);
    padding: 0 0.35rem;
    border-radius: var(--radius);
    background: color-mix(in srgb, var(--part) 22%, var(--panel));
    border: 1px solid var(--part);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 10rem;
  }
  .node.playing {
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--part) 60%, transparent);
  }
  .node.outside {
    opacity: 0.55;
    border-style: dotted;
  }
  .node.away {
    opacity: 0.7;
  }
  .inside {
    position: absolute;
    left: 0;
    top: 0;
    pointer-events: none;
    overflow: visible;
  }
  .inside :global(path.pass) {
    fill: none;
    stroke: var(--faint);
    stroke-width: 1.2;
  }
  .inside :global(path.pass.thru) {
    stroke-dasharray: 3 3;
  }
  .inside :global(path.pass.mix),
  .inside :global(path.pass.effect) {
    stroke: color-mix(in srgb, var(--accent) 55%, var(--faint));
  }
  .inside :global(.box rect) {
    fill: var(--raise, var(--panel));
    stroke: var(--line-strong);
  }
  .inside :global(.box text) {
    font: 9px var(--mono);
    fill: var(--soft);
    text-anchor: middle;
    dominant-baseline: central;
  }
  .meter {
    position: absolute;
    display: flex;
    gap: 1px;
    align-items: flex-end;
    height: 12px;
    transform: translateY(-50%);
  }
  .meter.in {
    left: 1px;
  }
  .meter.out {
    right: 1px;
  }
  .bar {
    width: 3px;
    background: var(--accent);
    border-radius: 1px;
  }
  .node {
    position: relative;
    width: 250px;
    background: var(--panel);
    border: 1px solid var(--line-strong);
    border-radius: 8px;
    color: var(--text);
  }
  .node:not(.on) {
    border-style: dashed;
    color: var(--soft);
  }
  .head {
    display: flex;
    gap: 0.55rem;
    align-items: center;
    height: 44px;
    padding: 0 0.8rem;
    border-bottom: 1px solid var(--line);
  }
  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .title {
    color: inherit;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sub {
    font-size: var(--fs-xs);
    color: var(--soft);
  }
  .row {
    position: absolute;
    max-width: 118px;
    transform: translateY(-50%);
    font-size: 10.5px;
    line-height: 1;
    color: var(--soft);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .row.in {
    left: 10px;
  }
  .row.out {
    right: 10px;
    text-align: right;
  }
  .row.narrow {
    max-width: 100px;
  }
  .node :global(.svelte-flow__handle) {
    width: 9px;
    height: 9px;
    border: 2px solid var(--panel);
  }
  .node :global(.svelte-flow__handle.bare) {
    opacity: 0;
    pointer-events: none;
  }
  .node :global(.sig-audio) {
    background: var(--accent);
  }
  .node :global(.sig-midi) {
    background: var(--k-static);
  }
  .node :global(.sig-clock) {
    background: var(--k-transform);
  }
  .row.usb {
    font-family: var(--mono);
    color: var(--text);
  }
  .node :global(.sig-usb) {
    background: var(--text);
    border-radius: 2px;
  }
  .node :global(.sig-storage),
  .node :global(.sig-network) {
    background: var(--faint);
  }
</style>
