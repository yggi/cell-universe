<script lang="ts">
  // A setup's diagram (decision 089; called a mimic until decision 138), as a control room draws its plant: each device a plate with its icon,
  // what it is and how it stands, its USB cable dropping to the bus bar that is this computer's, the routes between
  // devices run square through the gaps, each wire drawn by its state (checked solid, not yet checked dashed, failed
  // red, absent dotted), and the hairline's colour moving along a wire only while a signal does (a check, the clock).
  // A device of the setup that is not here is greyed in an amber frame. A plate chosen stands on the hairline, and its
  // actions are the strip's below; on a narrow screen the plates are a list. The graph to edit is the setup's page.
  import { isHost, LOCAL_DRIVER, SIGNAL_NAMES, stateOf, type Node, type Wire, type WireState } from '../../core';
  import { MediaQuery } from 'svelte/reactivity';
  import Hairline from '../../ui/Hairline.svelte';
  import { clocks } from '../clock.svelte';
  import { devices } from '../devices.svelte';
  import DeviceIcon from '../item/DeviceIcon.svelte';
  import { setups, type SetupShape } from '../setups.svelte';
  import { attention } from '../attention/attention.svelte';

  let {
    setup,
    chosen = null,
    onchoose,
    ticking = false,
  }: {
    setup: SetupShape;
    chosen?: string | null;
    onchoose?: (node: string | null) => void;
    /** Whether the setup's clock runs now, so the wires that carry it move. */
    ticking?: boolean;
  } = $props();

  const still = new MediaQuery('(prefers-reduced-motion: reduce)');
  const graph = $derived.by(() => {
    void [devices.found, devices.audio];
    return setups.graph(setup);
  });
  const plugged = $derived.by(() => {
    void [devices.found, devices.audio];
    return setups.plugged();
  });
  const wireState = (w: Wire): WireState => stateOf(w, plugged, setups.checks[w.key]);
  const online = (n: string) => isHost(n) || plugged.midi(n) || plugged.audioIn(n) || plugged.audioOut(n);
  const clock = $derived(setups.clock(setup, graph));
  const RANK: Record<WireState, number> = { failed: 3, unverified: 2, verified: 1, absent: 0 };
  const worst = (ws: readonly Wire[]): WireState => {
    const there = ws.map(wireState).filter((s) => s !== 'absent');
    return there.length ? there.reduce((a, b) => (RANK[b] > RANK[a] ? b : a)) : 'absent';
  };
  const moving = (ws: readonly Wire[]) => !still.current && ws.some((w) => w.key === setups.checking || (ticking && clock.carries.includes(w.key)));

  const computer = $derived(graph.nodes.find((n) => isHost(n.id)));
  const plates = $derived(graph.nodes.filter((n) => !isHost(n.id)));
  const role = (n: Node): string => {
    const c = setup.clock;
    if (!c) return '';
    if (c.leader === n.id) return `leads${clocks.run ? ` ${clocks.run.bpm}` : ''}`;
    return c.followers.includes(n.id) ? 'follows' : '';
  };
  const sub = (n: Node) => (n.driver ? (n.title === n.driver.name ? n.driver.maker : `${n.driver.maker} ${n.driver.name}`) : n.device ? '' : 'no such device page');

  // the geometry: plates in rows left of the bus, the computer at the right, the lanes of each row's wires below it
  let w = $state(0);
  let h = $state(0);
  // a few devices on a large board are drawn larger, as a plant's few machines are
  const big = $derived(plates.length <= 4 && w > 760 && h > 420);
  const PW = $derived(big ? 232 : w && w < 520 ? 150 : 188);
  const PH = $derived(big ? 104 : 86);
  const GAP_X = 34;
  const LANE = 9;
  const narrow = $derived(w > 0 && w < 330);
  const CW = $derived(w && w < 600 ? 120 : 168);
  const busX = $derived(w - CW - 34);
  const cols = $derived(Math.max(1, Math.floor((busX - 30 + GAP_X) / (PW + GAP_X))));
  const rows = $derived(Math.max(1, Math.ceil(plates.length / cols)));
  const usbOf = (n: string) => graph.wires.filter((x) => x.via === 'usb' && (x.from === n || x.to === n));
  const cables = $derived(graph.wires.filter((x) => x.via !== 'usb'));
  const rowOf = (i: number) => Math.floor(i / cols);
  // each row's lanes: its plates' USB cables (the leftmost lowest, so no drop crosses a run), then its cables' runs
  const lanesIn = (r: number) => plates.filter((_, i) => rowOf(i) === r).length + cables.filter((c) => rowOf(plates.findIndex((p) => p.id === c.from)) === r).length;
  const gapOf = (r: number) => 18 + lanesIn(r) * LANE;
  const tops = $derived.by(() => {
    // the rows spread down the board, the lanes below each, the whole of it centred where there is room
    const gaps = Array.from({ length: rows }, (_, r) => gapOf(r));
    const need = rows * PH + gaps.reduce((a, b) => a + b, 0);
    const spare = Math.max(0, h - 28 - need);
    const out: number[] = [];
    let y = 14 + Math.min(spare / 2, Math.max(0, spare - 40 * rows) / 2);
    for (let r = 0; r < rows; r++) {
      out.push(y);
      y += PH + gaps[r]! + Math.min(40, spare / rows);
    }
    return out;
  });
  const at = (i: number) => ({ x: 16 + (i % cols) * (PW + GAP_X), y: tops[rowOf(i)] ?? 14 });
  const place = $derived(new Map(plates.map((p, i) => [p.id, { ...at(i), i }])));

  type Run = { key: string; d: string; state: WireState; signal: string; moving: boolean; label: string; lx: number; ly: number; title: string };
  const runs = $derived.by((): Run[] => {
    if (narrow || !w) return [];
    const out: Run[] = [];
    const used = new Map<number, number>();
    const lane = (r: number, k?: number) => {
      const n = k ?? used.get(r) ?? 0;
      if (k === undefined) used.set(r, n + 1);
      return (tops[r] ?? 0) + PH + 10 + n * LANE;
    };
    // USB: down from the plate's right, along its row's lane, into the bus
    for (let row = 0; row < rows; row++) {
      const inRow = plates.filter((_, i) => rowOf(i) === row);
      const n = inRow.length;
      inRow.forEach((p, c) => {
        const ws = usbOf(p.id);
        if (!ws.length) return;
        const at = place.get(p.id)!;
        const x = at.x + PW - 22;
        const y = lane(row, n - 1 - c);
        out.push({
          key: ws[0]!.cable,
          d: `M${x} ${at.y + PH} V${y} H${busX}`,
          state: worst(ws),
          signal: 'usb',
          moving: moving(ws),
          label: '',
          lx: x + 4,
          ly: y - 3,
          title: `${p.title}'s USB cable: ${ws.map((x) => `${SIGNAL_NAMES[x.signal]} ${wireState(x)}`).join(', ')}`,
        });
      });
      used.set(row, n);
    }
    // a route: down from its device, along its row's lane, then to the other device or into the computer
    cables.forEach((c, k) => {
      const a = place.get(c.from);
      const b = place.get(c.to);
      const from = a ?? place.get(c.to);
      if (!from) return;
      const row = rowOf(from.i);
      const y = lane(row);
      const x1 = from.x + 18 + (k % 4) * 8;
      let d: string;
      if (a && b) {
        const x2 = b.x + 30 + (k % 4) * 8;
        const end = b.y > a.y ? b.y : b.y + PH;
        d = `M${x1} ${a.y + PH} V${y} H${x2} V${end}`;
      } else d = `M${x1} ${from.y + PH} V${y} H${w - CW - 12}`;
      const state = wireState(c);
      out.push({
        key: c.key,
        d,
        state,
        signal: c.signal,
        moving: moving([c]),
        label: SIGNAL_NAMES[c.signal],
        lx: x1 + 4,
        ly: y - 3,
        title: `${SIGNAL_NAMES[c.signal]} from ${setups.title(c.port && isHost(c.from) ? c.port : c.from)} to ${setups.title(c.port && isHost(c.to) ? c.port : c.to)}, ${state}`,
      });
    });
    return out;
  });
  const bottom = $derived(Math.max(...runs.map((r) => Number(/V(\d+(?:\.\d+)?) H/.exec(r.d)?.[1] ?? 0)), (tops.at(-1) ?? 0) + PH));
  // the computer and its bus the board's height, or the plates' where they run below it
  const tall = $derived(Math.max(PH, bottom + 6 - 14, h - 28));
  const usbState = $derived(worst(graph.wires.filter((x) => x.via === 'usb')));
  const ports = $derived(Object.values(computer?.ports ?? {}));
  const interfaces = $derived([...new Map(ports.map((p) => [p.device, p.title])).values()]);
  const grad = $props.id();
  const USB_WORDS: Record<WireState, string> = { verified: 'checked', unverified: 'unchecked', failed: 'failed', absent: 'absent' };
  const choose = (n: string) => onchoose?.(chosen === n ? null : n);
</script>

{#snippet plate(n: Node)}
  {@const on = online(n.id)}
  {@const r = role(n)}
  <span class="icon">
    <DeviceIcon
      driver={n.driver}
      page={n.device}
      found={n.device ? devices.foundFor(n.device) : undefined}
      online={on}
      reading={devices.reading === n.id}
      height={narrow ? 30 : big ? 48 : 36}
    />
  </span>
  <span class="words">
    <b>{n.title}</b>
    <span class="sub">{on ? sub(n) : 'in this setup, not here'}</span>
    {#if r}<span class="sub role">{r}</span>{/if}
    {#if on && usbOf(n.id).length}<span class="sub usb {worst(usbOf(n.id))}">USB {USB_WORDS[worst(usbOf(n.id))]}</span>{/if}
  </span>
  {#if chosen === n.id || attention.freshFor({ subject: n.id })}<Hairline intensity="bright" />{:else if devices.reading === n.id}<Hairline
      motion="rotating"
    />{:else if r.startsWith('leads') && clocks.run}<Hairline motion="throbbing" beat={60_000 / clocks.run.bpm} />{/if}
{/snippet}

<div class="diagram" class:narrow bind:clientWidth={w} bind:clientHeight={h}>
  {#if narrow}
    <ul class="list">
      {#each plates as n (n.id)}
        <li>
          <button
            class="plate {attention.lasting(n.id)?.tone ?? ''}"
            class:off={!online(n.id)}
            class:chosen={chosen === n.id}
            class:moment={!!attention.freshFor({ subject: n.id })}
            title={attention.freshFor({ subject: n.id })?.says ?? attention.lasting(n.id)?.says}
            aria-pressed={chosen === n.id}
            onclick={() => choose(n.id)}
          >
            {@render plate(n)}
          </button>
        </li>
      {/each}
    </ul>
  {:else if w}
    <svg class="wires" width={w} height={Math.max(h, bottom + 30)} aria-hidden="true">
      <defs>
        <linearGradient id="{grad}-run" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="240" y2="0" spreadMethod="repeat">
          {#each [0, 15, 30, 42.5, 55, 120, 157.5, 195, 232.5, 270, 295, 320, 360] as hue, i (i)}<stop offset={i / 12} stop-color="hsl({hue} 85% 62%)" />{/each}
          <animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="240 0" dur="2.4s" repeatCount="indefinite" />
        </linearGradient>
      </defs>
      <!-- the bus: this computer's USB, every device's cable into it -->
      {#if plates.some((p) => usbOf(p.id).length)}
        <path class="bus {usbState}" d="M{busX} 14 V{tall + 14} M{busX} {Math.round(14 + tall / 2)} H{w - CW - 12}" />
        <text class="tag" x={busX - 4} y={tall + 10} text-anchor="end">USB</text>
      {/if}
      {#each runs as r (r.key)}
        <g class="run {r.state} {r.signal}"><title>{r.title}</title><path d={r.d} /></g>
        {#if r.moving}<path class="signal" d={r.d} stroke="url(#{grad}-run)" />{/if}
        {#if r.label}<text class="tag" x={r.lx} y={r.ly}>{r.label.toUpperCase()}</text>{/if}
      {/each}
    </svg>
    {#each plates as n (n.id)}
      {@const p = place.get(n.id)!}
      <button
        class="plate {attention.lasting(n.id)?.tone ?? ''}"
        class:off={!online(n.id)}
        class:chosen={chosen === n.id}
        class:moment={!!attention.freshFor({ subject: n.id })}
        title={attention.freshFor({ subject: n.id })?.says ?? attention.lasting(n.id)?.says}
        style:left="{p.x}px"
        style:top="{p.y}px"
        style:width="{PW}px"
        style:height="{PH}px"
        aria-pressed={chosen === n.id}
        onclick={() => choose(n.id)}
      >
        {@render plate(n)}
      </button>
    {/each}
    {#if computer}
      <div class="computer" style:width="{CW}px" style:height="{tall}px">
        <div class="head">
          <DeviceIcon driver={LOCAL_DRIVER} online height={26} />
          <b>This computer</b>
        </div>
        {#if interfaces.length}
          <div class="part">
            <span class="label">Audio</span>{#each interfaces as t (t)}<span class="line">{t}</span>{/each}
          </div>
        {/if}
        <div class="part">
          <span class="label">USB</span><span class="line num">
            {plates.filter((p) => usbOf(p.id).length && online(p.id)).length} of {plates.filter((p) => usbOf(p.id).length).length} here
          </span>
        </div>
        {#if devices.midi}<div class="part"><span class="label">MIDI</span><span class="line num">{devices.found.length} answering</span></div>{/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .diagram {
    position: relative;
    height: 100%;
    min-height: 220px;
    overflow: auto;
  }
  .diagram.narrow {
    min-height: 0;
  }
  .wires {
    position: absolute;
    inset: 0 auto auto 0;
    overflow: visible;
  }
  .run path,
  .bus,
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
  .signal {
    stroke-width: 1.5;
  }
  .bus {
    stroke: var(--line-strong);
    stroke-width: 7;
  }
  .bus.failed {
    stroke: var(--warn);
  }
  .tag {
    font: 600 8.5px var(--mono);
    letter-spacing: 0.1em;
    fill: var(--soft);
  }
  .plate {
    position: absolute;
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
    margin: 0;
    padding: 0.6rem 0.65rem;
    overflow: hidden;
    border: 1px solid var(--line-strong);
    border-radius: 0;
    background: var(--panel);
    color: var(--text);
    text-align: left;
    font: inherit;
    justify-content: flex-start;
  }
  .plate:hover:not(:disabled) {
    background: var(--hover);
    border-color: var(--soft);
  }
  .plate.chosen {
    border-color: var(--text);
    background: var(--raise);
  }
  /* what asks for attention on it (decision 175): a moment on the hairline, a lasting look amber, a warning red */
  .plate.moment {
    border-color: var(--text);
  }
  .plate.look {
    border-color: var(--look);
  }
  .plate.warn {
    border-color: var(--warn);
  }
  .plate.off {
    border: 1px dashed var(--look);
    background: transparent;
    color: var(--soft);
  }
  .plate.off .sub {
    color: var(--look);
  }
  .icon {
    flex: none;
    padding-top: 2px;
  }
  .words {
    display: flex;
    flex-direction: column;
    min-width: 0;
    gap: 1px;
  }
  .words b {
    overflow: hidden;
    font-size: 0.84rem;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sub {
    overflow: hidden;
    font: 0.68rem var(--mono);
    color: var(--soft);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .role {
    color: var(--text);
  }
  .usb.failed {
    color: var(--warn);
  }
  .computer {
    position: absolute;
    top: 14px;
    right: 12px;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--line-strong);
    background: var(--panel);
    overflow: hidden;
  }
  .computer .head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.55rem 0.65rem;
    font-size: 0.84rem;
  }
  .part {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 0.45rem 0.65rem;
    border-top: 1px solid var(--line);
  }
  .part .label {
    font-size: 0.6rem;
  }
  .line {
    overflow: hidden;
    font: 0.7rem var(--mono);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .list {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .list .plate {
    position: relative;
    justify-content: flex-start;
    width: 100%;
    min-height: 54px;
    align-items: center;
    border-width: 0 0 1px;
  }
  .list .plate.off {
    border: 1px dashed var(--look);
  }
</style>
