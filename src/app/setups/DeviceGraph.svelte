<script lang="ts">
  // One device's graph (decision 177): the device in the middle with its jacks a row each, and the wires of the setup
  // that touch it, each from the device at its other end to the jack it uses: what comes into it on the left, what it
  // sends and its USB cable to this computer on the right. The setup is the loaded one where it holds the device, else
  // what is plugged in now. Each wire drawn as the setup's diagram draws it (`WireRun`), each device at an other end a
  // plate that leads to its page, lit by what asks for attention about it (decision 175). On a narrow pane the wires are
  // words under their jacks.
  import { driverOf, isHost, LOCAL_DRIVER, SIGNAL_NAMES, stateOf, type DevicePage, type Jack, type Node, type Wire, type WireState } from '../../core';
  import { MediaQuery } from 'svelte/reactivity';
  import { Hairline } from '@yggi/cell-ui/ui';
  import { attention } from '../attention/attention.svelte';
  import { clocks } from '../clock.svelte';
  import { devices } from '../devices.svelte';
  import { endOf } from '../host-page';
  import DeviceIcon from '../item/DeviceIcon.svelte';
  import { hrefOf, pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import { jackOf } from '../device/tiers';
  import WireRun, { RUN_HUES } from './WireRun.svelte';
  import ComputerChains from './ComputerChains.svelte';

  let { page }: { page: DevicePage } = $props();

  const still = new MediaQuery('(prefers-reduced-motion: reduce)');
  const id = $derived(endOf(page));
  /** The setup it is drawn in: the loaded one where it holds the device, else what is plugged in now. */
  const loaded = $derived((void session.library, setups.loadedPage()));
  const inLoaded = $derived(!!loaded && (isHost(id) || loaded.devices.includes(id)));
  const setup = $derived.by(() => {
    void [devices.found, devices.audio, session.library];
    return inLoaded && loaded ? setups.folded(loaded).setup : setups.current();
  });
  const graph = $derived.by(() => {
    void [devices.found, devices.audio];
    return setups.graph(setup);
  });
  const plugged = $derived.by(() => {
    void [devices.found, devices.audio];
    return setups.plugged();
  });
  const me = $derived(graph.nodes.find((n) => n.id === id));
  const jacks = $derived<readonly Jack[]>(me?.jacks ?? driverOf(page.driver)?.jacks ?? []);
  const wires = $derived(graph.wires.filter((w) => w.from === id || w.to === id));
  const wireState = (w: Wire): WireState => stateOf(w, plugged, setups.checks[w.key]);
  const clock = $derived(setups.clock(setup, graph));
  const ticking = $derived(!!clocks.run || !!clocks.leading()?.running);
  const moving = (w: Wire) => !still.current && (w.key === setups.checking || (ticking && clock.carries.includes(w.key)));
  const online = (n: string) => isHost(n) || plugged.midi(n) || plugged.audioIn(n) || plugged.audioOut(n);

  /** The wire's other end (an interface of this computer's its own page), and the jack it uses here (its USB socket for a cable's wire, `port` where no jack carries it). */
  const other = (w: Wire) => {
    const end = w.from === id ? w.to : w.from;
    // an end on one of this computer's own audio interfaces is that interface's page (cell-universe#80)
    return isHost(end) && w.port && w.via !== 'usb' ? w.port : end;
  };
  const jackHere = (w: Wire): string => jackOf(w.from === id ? w.out : w.in) ?? (w.via === 'usb' ? (jacks.find((j) => j.usb)?.id ?? 'usb') : 'port');
  /** A cable's wires drawn as one, as the setup's diagram draws a USB cable. */
  type Link = { key: string; other: string; jack: string; into: boolean; wires: Wire[] };
  const links = $derived.by((): Link[] => {
    const out = new Map<string, Link>();
    for (const w of wires) {
      const usb = w.via === 'usb';
      const key = usb ? w.cable : w.key;
      const l = out.get(key);
      if (l) l.wires.push(w);
      else out.set(key, { key, other: other(w), jack: jackHere(w), into: !usb && w.to === id, wires: [w] });
    }
    return [...out.values()];
  });
  /** Its jacks a row each, those its driver lists and any a wire names that it does not. */
  type Row = { id: string; label: string; note: string; used: number };
  const rows = $derived.by((): Row[] => {
    const named = jacks.map((j) => ({ id: j.id, label: j.label, note: j.connector, used: 0 }));
    for (const l of links) if (!named.some((r) => r.id === l.jack)) named.push({ id: l.jack, label: l.jack === 'port' ? 'Its port' : l.jack, note: '', used: 0 });
    for (const r of named) r.used = links.filter((l) => l.jack === r.id).length;
    return named;
  });
  /** The devices at the other ends: left those that only send into it, right the rest. */
  type Side = { id: string; node?: Node };
  const ends = (left: boolean): Side[] => {
    const ids = [...new Set(links.map((l) => l.other))].filter((o) => links.filter((l) => l.other === o).every((l) => l.into) === left);
    return ids.map((o) => ({ id: o, node: graph.nodes.find((n) => n.id === o) }));
  };
  const lefts = $derived(ends(true));
  const rights = $derived(ends(false));

  const worst = (ws: readonly Wire[]): WireState => {
    const RANK: Record<WireState, number> = { failed: 3, unverified: 2, verified: 1, absent: 0 };
    const there = ws.map(wireState);
    return there.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), there.find((s) => s !== 'absent') ?? 'absent');
  };
  const titleOf = (n: string) => (isHost(n) ? 'This computer' : setups.title(n));
  const pageOf = (n: string) => (isHost(n) ? undefined : session.library?.pages.get(n));
  const hrefFor = (n: string) => {
    const p = pageOf(n);
    return isHost(n) ? hrefOf('devices', 'computer') : p ? pageHref(p) : undefined;
  };

  // the geometry: across a wide pane, what sends into it in a column at its left and the rest at its right, the wires
  // turning in the gaps; down a narrower one, those above and below it, the wires running down its sides to its jacks
  let w = $state(0);
  const narrow = $derived(w > 0 && w < 260);
  const down = $derived(w < 560);
  const PAD = 12;
  const ROW = 28;
  const HEAD = 58;
  const SH = 50;
  const SGAP = 10;
  /** Down its sides: the room each side leaves for the wires' lanes. */
  const LANES = 30;
  type Box = { x: number; y: number; w: number };
  const sideW = $derived(Math.round(Math.min(190, Math.max(112, w * 0.25))));
  const midH = $derived(HEAD + Math.max(1, rows.length) * ROW + 6);
  const stackH = (n: number) => n * SH + Math.max(0, n - 1) * SGAP;
  /** Down: a side's plates in rows across the pane, as many to a row as fit, from `y`. */
  function rowsOf(side: readonly Side[], y: number): { boxes: Map<string, Box>; h: number } {
    const cols = Math.max(1, Math.min(side.length, Math.floor((w - 2 * PAD + SGAP) / (120 + SGAP))));
    const bw = Math.min(200, (w - 2 * PAD - (cols - 1) * SGAP) / cols);
    const lines = Math.ceil(side.length / cols);
    const boxes = new Map(
      side.map((s, i) => {
        const inLine = Math.min(cols, side.length - Math.floor(i / cols) * cols);
        const x0 = (w - (inLine * bw + (inLine - 1) * SGAP)) / 2;
        return [s.id, { x: x0 + (i % cols) * (bw + SGAP), y: y + Math.floor(i / cols) * (SH + SGAP), w: bw }] as const;
      }),
    );
    return { boxes, h: lines ? stackH(lines) : 0 };
  }
  const layout = $derived.by(() => {
    if (down) {
      const top = rowsOf(lefts, PAD);
      const midY = PAD + (top.h ? top.h + 34 + lefts.length * 6 : 0);
      const mid: Box & { h: number } = { x: PAD + LANES, y: midY, w: w - 2 * PAD - 2 * LANES, h: midH };
      const bottom = rowsOf(rights, midY + midH + 34 + rights.length * 6);
      return { mid, boxes: new Map([...top.boxes, ...bottom.boxes]), height: midY + midH + (bottom.h ? 34 + rights.length * 6 + bottom.h : 0) + PAD };
    }
    const sides = (lefts.length ? 1 : 0) + (rights.length ? 1 : 0);
    const midW = Math.round(Math.min(280, Math.max(160, w - 2 * PAD - sides * (sideW + 56))));
    // the gap a wire turns in, beside a side's column, at most 160 px wide
    const gapW = Math.min(160, Math.max(56, sides ? (w - 2 * PAD - sides * sideW - midW) / sides : 0));
    // one side alone: the device and that side centred together
    const one = Math.max(PAD, (w - (sideW + gapW + midW)) / 2);
    const both = lefts.length > 0 && rights.length > 0;
    const leftX = both ? PAD : one;
    const midX = both ? Math.round((w - midW) / 2) : lefts.length ? one + sideW + gapW : rights.length ? one : Math.round((w - midW) / 2);
    const rightX = both ? w - PAD - sideW : one + midW + gapW;
    const height = Math.max(midH, stackH(lefts.length), stackH(rights.length)) + 2 * PAD;
    const topOf = (n: number) => PAD + Math.max(0, (height - 2 * PAD - stackH(n)) / 2);
    const boxes = new Map<string, Box>([
      ...lefts.map((s, i) => [s.id, { x: leftX, y: topOf(lefts.length) + i * (SH + SGAP), w: sideW }] as const),
      ...rights.map((s, i) => [s.id, { x: rightX, y: topOf(rights.length) + i * (SH + SGAP), w: sideW }] as const),
    ]);
    return { mid: { x: midX, y: PAD + Math.max(0, (height - 2 * PAD - midH) / 2), w: midW, h: midH }, boxes, height };
  });
  const rowY = (jack: string) =>
    layout.mid.y +
    HEAD +
    Math.max(
      0,
      rows.findIndex((r) => r.id === jack),
    ) *
      ROW +
    ROW / 2;

  type Run = { key: string; d: string; state: WireState; signal: string; moving: boolean; title: string; lit: boolean };
  const runs = $derived.by((): Run[] => {
    if (narrow || !w) return [];
    const lanes = { left: 0, right: 0 };
    const { mid, boxes } = layout;
    return links.map((l) => {
      const into = lefts.some((s) => s.id === l.other);
      const box = boxes.get(l.other)!;
      const many = links.filter((x) => x.other === l.other);
      const nth = many.indexOf(l) - (many.length - 1) / 2;
      const y2 = rowY(l.jack);
      const lane = into ? lanes.left++ : lanes.right++;
      let d: string;
      if (down) {
        // from the plate's foot (or to its head) along a lane between it and the device, down the device's side to the jack
        const xp = box.x + box.w / 2 + nth * 8;
        const side = into ? mid.x - 8 - ((lane * 6) % (LANES - 10)) : mid.x + mid.w + 8 + ((lane * 6) % (LANES - 10));
        if (into) {
          const yl = box.y + SH + 14 + lane * 6;
          d = `M${xp} ${box.y + SH} V${yl} H${side} V${y2} H${mid.x}`;
        } else {
          const yl = mid.y + mid.h + 14 + lane * 6;
          d = `M${mid.x + mid.w} ${y2} H${side} V${yl} H${xp} V${box.y}`;
        }
      } else {
        const y1 = box.y + SH / 2 + nth * 7;
        const x1 = into ? box.x + box.w : box.x;
        const x2 = into ? mid.x : mid.x + mid.w;
        const gap = Math.abs(x2 - x1);
        const turn = into ? x1 + 14 + ((lane * 8) % Math.max(8, gap - 28)) : x1 - 14 - ((lane * 8) % Math.max(8, gap - 28));
        d = `M${x1} ${y1} H${turn} V${y2} H${x2}`;
      }
      const usb = l.wires[0]!.via === 'usb';
      const state = worst(l.wires);
      const words = l.wires.map((x) => `${SIGNAL_NAMES[x.signal]} ${wireState(x)}`).join(', ');
      return {
        key: l.key,
        d,
        state,
        signal: usb ? 'usb' : l.wires[0]!.signal,
        moving: l.wires.some(moving),
        title: usb ? `${page.title}'s USB cable: ${words}` : `${SIGNAL_NAMES[l.wires[0]!.signal]} ${into ? `from ${titleOf(l.other)}` : `to ${titleOf(l.other)}`}, ${state}`,
        lit: l.wires.some((x) => !!attention.freshFor({ key: `wire:${x.key}` })),
      };
    });
  });
  /** A link's signal in a word, beside its jack. */
  const tagOf = (l: Link) => (l.wires[0]!.via === 'usb' ? 'USB' : SIGNAL_NAMES[l.wires[0]!.signal]);
  const grad = $props.id();
  /** What a jack's wires reach, in words, on a narrow pane. */
  const reach = (jack: string) =>
    links.filter((l) => l.jack === jack).map((l) => `${l.into ? '←' : '→'} ${titleOf(l.other)}${l.wires[0]!.via === 'usb' ? '' : ` · ${SIGNAL_NAMES[l.wires[0]!.signal]}`}`);
  const meFresh = $derived(attention.freshFor({ subject: page.name }));
  const meLasting = $derived(attention.lasting(page.name));
  const here = $derived(online(id));
</script>

{#snippet plateOf(s: Side)}
  {@const p = pageOf(s.id)}
  {@const fresh = attention.freshFor({ subject: s.id })}
  {@const lasting = attention.lasting(s.id)}
  {@const href = hrefFor(s.id)}
  <svelte:element
    this={href ? 'a' : 'div'}
    {href}
    class="plate side {lasting?.tone ?? ''}"
    class:off={!online(s.id)}
    class:moment={!!fresh}
    title={fresh?.says ?? lasting?.says ?? titleOf(s.id)}
  >
    <DeviceIcon
      driver={isHost(s.id) ? LOCAL_DRIVER : (s.node?.driver ?? (p?.kind === 'device' ? driverOf((p as DevicePage).driver) : undefined))}
      page={p?.kind === 'device' ? (p as DevicePage) : undefined}
      found={p?.kind === 'device' ? devices.foundFor(p as DevicePage) : undefined}
      online={online(s.id)}
      height={26}
    />
    <span class="words"><b>{titleOf(s.id)}</b><span class="sub">{online(s.id) ? (isHost(s.id) ? 'the bus' : 'here') : 'not here'}</span></span>
    {#if fresh}<Hairline intensity="bright" />{/if}
  </svelte:element>
{/snippet}

<div class="graph" class:narrow bind:clientWidth={w} aria-label="{page.title} in the setup">
  {#if !w}
    <!-- measured first -->
  {:else if narrow}
    <div class="plate me {meLasting?.tone ?? ''}" class:off={!here} class:moment={!!meFresh}>
      <div class="head">
        <DeviceIcon driver={driverOf(page.driver)} {page} found={devices.foundFor(page)} online={here} height={30} />
        <span class="words"><b>{page.title}</b><span class="sub">{here ? 'here' : 'not here'}</span></span>
      </div>
      <ul class="jacks">
        {#each rows as r (r.id)}
          <li class:used={r.used > 0}>
            <b>{r.label}</b>
            {#each reach(r.id) as line (line)}<span class="sub">{line}</span>{/each}
          </li>
        {/each}
      </ul>
      {#if meFresh}<Hairline intensity="bright" />{/if}
    </div>
  {:else}
    <div class="canvas" style:height="{layout.height}px">
      <svg class="wires" width={w} height={layout.height} aria-hidden="true">
        <defs>
          <linearGradient id="{grad}-run" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="240" y2="0" spreadMethod="repeat">
            {#each RUN_HUES as hue, i (i)}<stop offset={i / 12} stop-color="hsl({hue} 85% 62%)" />{/each}
            <animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="240 0" dur="2.4s" repeatCount="indefinite" />
          </linearGradient>
        </defs>
        {#each runs as r (r.key)}
          <WireRun d={r.d} state={r.state} signal={r.signal} moving={r.moving} title={r.title} gradient="{grad}-run" lit={r.lit} />
        {/each}
      </svg>
      <div class="board">
        {#each [...lefts, ...rights] as s (s.id)}
          {@const b = layout.boxes.get(s.id)!}
          <div class="at" style:left="{b.x}px" style:top="{b.y}px" style:width="{b.w}px" style:height="{SH}px">{@render plateOf(s)}</div>
        {/each}
        <div class="at" style:left="{layout.mid.x}px" style:top="{layout.mid.y}px" style:width="{layout.mid.w}px" style:height="{layout.mid.h}px">
          <div class="plate me {meLasting?.tone ?? ''}" class:off={!here} class:moment={!!meFresh} title={meFresh?.says ?? meLasting?.says}>
            <div class="head">
              <DeviceIcon driver={driverOf(page.driver)} {page} found={devices.foundFor(page)} online={here} height={32} />
              <span class="words">
                <b>{page.title}</b>
                <span class="sub">{here ? (inLoaded ? `in ${loaded?.title}` : 'plugged in now') : 'not here'}</span>
              </span>
            </div>
            <ul class="jacks" aria-label="Its jacks">
              {#each rows as r (r.id)}
                <li class:used={r.used > 0} title={r.note}>
                  <b>{r.label}</b>
                  {#each links.filter((l) => l.jack === r.id) as l (l.key)}
                    <span class="tag {runs.find((x) => x.key === l.key)?.state ?? ''}" title={titleOf(l.other)}>{tagOf(l)}</span>
                  {/each}
                </li>
              {:else}
                <li class="sub">no jacks its driver knows</li>
              {/each}
            </ul>
            {#if meFresh}<Hairline intensity="bright" />{/if}
          </div>
        </div>
      </div>
    </div>
  {/if}
  {#if w && !links.length}
    <p class="none soft">
      {here ? 'No wire of the setup touches it yet' : 'It is not here'}: <a href={hrefOf('setups', inLoaded && loaded ? loaded.name : 'now')}>the setup</a>.
    </p>
  {/if}
  <!-- the computer opens into what it plays, a row a chain (decision 184, #350 step 7) -->
  {#if isHost(id)}<div class="chains"><ComputerChains page={inLoaded ? loaded : undefined} /></div>{/if}
</div>

<style>
  .chains {
    flex: none;
    padding: 0.5rem 0.75rem;
  }
  .graph {
    display: flex;
    flex-direction: column;
    min-width: 0;
    height: 100%;
    overflow: auto;
  }
  /* centred down the room it has, from the top once it is taller */
  .canvas {
    position: relative;
    flex: none;
    margin-block: auto;
  }
  .wires {
    position: absolute;
    inset: 0 auto auto 0;
    overflow: visible;
    pointer-events: none;
    z-index: 1;
  }
  .board {
    position: absolute;
    inset: 0;
  }
  .at {
    position: absolute;
  }
  .plate {
    position: relative;
    display: flex;
    gap: 0.55rem;
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    padding: 0.45rem 0.6rem;
    overflow: hidden;
    border: 1px solid var(--line-strong);
    background: var(--panel);
    color: var(--text);
    text-decoration: none;
  }
  .plate.side {
    align-items: center;
  }
  a.plate:hover {
    background: var(--hover);
    border-color: var(--soft);
  }
  .plate.me {
    flex-direction: column;
    gap: 0;
    padding: 0;
    border-color: var(--soft);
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
    border-style: dashed;
    border-color: var(--look);
    background: transparent;
    color: var(--soft);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    height: 58px;
    box-sizing: border-box;
    padding: 0 0.65rem;
    border-bottom: 1px solid var(--line);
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
  .jacks {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .jacks li {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    height: 28px;
    padding: 0 0.65rem;
    color: var(--soft);
    font-size: 0.76rem;
  }
  .jacks li + li {
    border-top: 1px solid color-mix(in srgb, var(--line) 50%, transparent);
  }
  .jacks li b {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .jacks li.used {
    color: var(--text);
  }
  .tag {
    font: 600 0.55rem var(--mono);
    letter-spacing: 0.1em;
    color: var(--soft);
  }
  .tag.failed {
    color: var(--warn);
  }
  .narrow .plate.me {
    height: auto;
  }
  .narrow .jacks li {
    flex-wrap: wrap;
    height: auto;
    min-height: 28px;
    padding: 0.3rem 0.65rem;
  }
  .narrow .jacks li b {
    flex-basis: 100%;
  }
  .none {
    margin: 0.5rem 0 0;
    font-size: 0.8rem;
  }
</style>
