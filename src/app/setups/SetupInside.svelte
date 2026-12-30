<script lang="ts">
  // What passes inside a device of a setup (cell-universe#282), drawn between its node's two sides: a jack's signal on to
  // another (its `through`), its mix, its effects and its recorder as boxes (decision 142), each line from the row it takes
  // to the row it gives; and an input's meters at its row's edge (110).
  import { insideOf, isHost, levelDb, USB_ROW, type Node } from '../../core';
  import { NET_HEAD, type NetNode } from '../../core/graph';

  let { node, drawn, levels }: { node: Node; drawn: NetNode; levels: ReadonlyMap<string, readonly number[]> } = $props();
  const inside = $derived(insideOf(node));
  const usbKeys = $derived(new Set(node.anchors.filter((a) => a.jack.usb).map((a) => a.key)));
  /** Between the words of its two sides: as wide as the longest on each leaves it. */
  const words = (side: 'in' | 'out') => Math.max(0, ...drawn.rows.filter((r) => r.side === side).map((r) => r.label.length * 6.4)) + 18;
  const lane = $derived({ from: words('in'), to: drawn.w - words('out') });
  // where a stream's row stands: its side and its height; a USB stream at the USB row
  const rowAt = (key: string): { x: number; y: number } | undefined => {
    const r = drawn.rows.find((x) => x.id === (usbKeys.has(key) ? USB_ROW : key));
    return r && { x: r.side === 'out' ? lane.to : lane.from, y: r.y };
  };
  const BOX = { w: 54, h: 16, gap: 4 };
  // each box (a mix, an effect, a recorder) at the middle of what it joins, pushed down off the one above it
  const passed = $derived.by(() => {
    const lines: { d: string; kind: string; title: string }[] = [];
    const boxes: { x: number; y: number; label: string; kind: string; title: string }[] = [];
    const mid = (lane.from + lane.to) / 2;
    const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      const dx = Math.max(16, Math.abs(b.x - a.x) / 2);
      const back = b.x <= a.x;
      return `M ${a.x} ${a.y} C ${a.x + (back ? -dx : dx)} ${a.y}, ${b.x + (back ? dx : -dx)} ${b.y}, ${b.x} ${b.y}`;
    };
    let floor = NET_HEAD;
    const placed = inside
      .filter((p) => p.label)
      .map((p) => {
        const ends = [...p.from, ...p.to].map(rowAt).filter((e) => !!e);
        const want = ends.length ? ends.reduce((s, e) => s + e.y, 0) / ends.length : drawn.h / 2;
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
  // (over a USB cable what reaches the computer sounds on that cable's row, an interface's on its port)
  const metered = $derived(
    drawn.rows.flatMap((r) => {
      const port = node.ports?.[node.anchors.find((a) => a.key === r.id && a.stream.direction === 'in')?.jack.id ?? ''];
      const peaks = port ? levels.get(port.device) : !isHost(node.id) && r.id === USB_ROW ? levels.get(node.id) : undefined;
      return peaks ? [{ id: r.id, y: r.y, side: r.side, peaks: peaks.slice(0, 2).map((p) => Math.max(0, Math.min(1, (levelDb(p) + 60) / 60))) }] : [];
    }),
  );
</script>

{#if inside.length}
  <svg class="inside" width={drawn.w} height={drawn.h} aria-hidden="true">
    {#each passed.lines as l, i (i)}<path class="pass {l.kind}" d={l.d}><title>{l.title}</title></path>{/each}
    {#each passed.boxes as b, i (i)}
      <g class="box {b.kind}">
        <title>{b.title}</title>
        <rect x={b.x} y={b.y} width={BOX.w} height={BOX.h} rx="3" />
        <text x={b.x + BOX.w / 2} y={b.y + BOX.h / 2}>{b.label}</text>
      </g>
    {/each}
  </svg>
{/if}
{#each metered as m (m.id)}
  <span class="meter {m.side}" style="top: {m.y}px" title="Its level now">
    {#each m.peaks as p, c (c)}<span class="bar" style:height="{Math.round(p * 100)}%"></span>{/each}
  </span>
{/each}

<style>
  .inside {
    position: absolute;
    left: 0;
    top: 0;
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
</style>
