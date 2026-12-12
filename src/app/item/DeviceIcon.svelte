<script lang="ts">
  // A device's icon (cell-universe#60): its look as its driver declares it (`src/core/devices/look.ts`), drawn with what
  // is known of it now: dim while it isn't there, a light while it is, a ring while it is read; a knob turned and a fader
  // set where its parameter is known (decision 074), a button lit while its switch is on, a pad or a key lit in the
  // note's pitch colour as it passes on its ports (decision 089: no green for online, the device itself drawn solid). One drawing in every size: a card's, a pill's, a setup's node.
  import { lookHeight, lookOf, spread, type DevicePage, type Driver, type Found, type LookPart, type ParameterDomain } from '../../core';
  import { pitchHex } from '@yggi/cell-ui/dsp';
  import { activity } from '../activity.svelte';
  import { states } from '../states.svelte';

  let {
    driver,
    page,
    found,
    online = false,
    reading = false,
    height = 40,
    opens,
  }: {
    driver: Driver | undefined;
    page?: DevicePage | undefined;
    found?: Found | undefined;
    online?: boolean;
    reading?: boolean;
    /** Its height in pixels; its width follows its look. */
    height?: number;
    /** Where each of its driver's tools is (decision 146): a part of its look that names one opens it. */
    opens?: Readonly<Record<string, string>> | undefined;
  } = $props();

  const look = $derived(lookOf(driver));
  const H = $derived(lookHeight(look));
  const values = $derived(page ? states.of(page).values : {});
  const domains = $derived(new Map((driver?.parameters ?? []).map((p) => [p.id, p.domain])));
  const passing = $derived(found ? activity.on([found.output?.id, found.input?.id, ...(found.others ?? []).flatMap((o) => [o.output?.id, o.input?.id])]) : undefined);

  /** A bound parameter's value from 0 to 1, or nothing while it is unknown. */
  function level(id: string | undefined): number | undefined {
    const known = id ? values[id] : undefined;
    if (!known) return undefined;
    const d: ParameterDomain | undefined = domains.get(id!);
    if (!d || d.kind === 'switch') return known.value / 127;
    if (d.kind === 'range') return (known.value - d.lo) / Math.max(1, d.hi - d.lo);
    const i = d.choices.findIndex((c) => c.from === known.value);
    return d.choices.length > 1 ? Math.max(0, i) / (d.choices.length - 1) : 0;
  }
  const on = (id: string | undefined) => (level(id) ?? 0) >= 0.5;

  const WHITE = [0, 2, 4, 5, 7, 9, 11];
  /** Where a note's key is on a strip of white keys: its white key's place, or the black key after which place. */
  function keyOf(note: number, count: number): { white: boolean; at: number } {
    const pc = note % 12;
    const w = WHITE.indexOf(pc);
    const octave = Math.floor(note / 12) * 7;
    return w >= 0 ? { white: true, at: (octave + w) % count } : { white: false, at: (octave + WHITE.indexOf(pc - 1)) % count };
  }
  const hasBlack = (i: number) => [0, 1, 3, 4, 5].includes(i % 7);
  const grid = (p: LookPart & { cols: number; rows: number }) => {
    const gap = Math.min(p.w / p.cols, p.h / p.rows) * 0.18;
    const cw = (p.w - gap * (p.cols - 1)) / p.cols;
    const ch = (p.h - gap * (p.rows - 1)) / p.rows;
    return Array.from({ length: p.cols * p.rows }, (_, i) => ({ i, x: p.x + (i % p.cols) * (cw + gap), y: p.y + Math.floor(i / p.cols) * (ch + gap), w: cw, h: ch }));
  };
  const what = $derived(`${driver ? `${driver.maker} ${driver.name}` : 'A device'}, ${reading ? 'being read' : online ? 'online' : 'offline'}`);
</script>

<svg
  class="icon"
  class:online
  class:reading
  style:--hit={passing?.note !== undefined ? pitchHex(60 + (passing.note % 12)) : 'var(--accent)'}
  viewBox="-2 -2 104 {H + 4}"
  style:height="{height}px"
  style:width="{(height * 104) / (H + 4)}px"
  role={opens && Object.keys(opens).length ? 'group' : 'img'}
  aria-label={what}
>
  <title>{what}</title>
  {#if look.body !== 'none'}<rect class="body" x="0" y="0" width="100" height={H} rx="4" fill={look.body} />{/if}
  {#snippet drawn(p: LookPart)}
    {#if p.kind === 'rect'}
      <rect x={p.x} y={p.y} width={p.w} height={p.h} rx={p.round ?? 1} fill={p.fill ?? look.ink} />
    {:else if p.kind === 'screen'}
      <rect x={p.x} y={p.y} width={p.w} height={p.h} rx="1" class="screen" />
      {#if online}<rect x={p.x + p.w * 0.12} y={p.y + p.h * 0.4} width={p.w * 0.6} height={p.h * 0.18} class="glow" />{/if}
    {:else if p.kind === 'knobs'}
      {@const s = spread(p, p.count)}
      {@const r = (Math.min(s.each, p.h) / 2) * 0.78}
      {#each s.xs as x, i (i)}
        {@const v = level(p.bind?.[i])}
        {@const a = ((v ?? 0.5) * 270 - 135) * (Math.PI / 180)}
        {@const cy = p.y + p.h / 2}
        <circle cx={x} {cy} {r} fill={p.fill ?? look.ink} />
        <line x1={x} y1={cy} x2={x + Math.sin(a) * r * 0.85} y2={cy - Math.cos(a) * r * 0.85} class="pointer" class:known={v !== undefined} />
      {/each}
    {:else if p.kind === 'faders'}
      {@const s = spread(p, p.count)}
      {#each s.xs as x, i (i)}
        {@const v = level(p.bind?.[i])}
        {@const cap = Math.max(2, p.h * 0.16)}
        <line x1={x} y1={p.y} x2={x} y2={p.y + p.h} class="slot" />
        <rect x={x - s.each * 0.28} y={p.y + (1 - (v ?? 0.5)) * (p.h - cap)} width={s.each * 0.56} height={cap} rx="0.6" class="cap" class:known={v !== undefined} />
      {/each}
    {:else if p.kind === 'buttons'}
      {#each grid(p) as c (c.i)}
        <rect x={c.x} y={c.y} width={c.w} height={c.h} rx="0.8" fill={on(p.bind?.[c.i]) ? (p.lit ?? 'var(--hit)') : (p.fill ?? look.ink)} opacity={on(p.bind?.[c.i]) ? 1 : 0.55} />
      {/each}
    {:else if p.kind === 'pads'}
      {@const cells = grid(p)}
      {@const lit = passing?.note !== undefined ? passing.note % cells.length : -1}
      {#each cells as c (c.i)}
        <rect x={c.x} y={c.y} width={c.w} height={c.h} rx="1" fill={c.i === lit ? (p.lit ?? 'var(--hit)') : (p.fill ?? look.ink)} class:hit={c.i === lit} />
      {/each}
    {:else if p.kind === 'keys'}
      {@const kw = p.w / p.count}
      {@const hit = passing?.note !== undefined ? keyOf(passing.note, p.count) : undefined}
      {#each Array.from({ length: p.count }, (_, i) => i) as i (i)}
        <rect x={p.x + i * kw + 0.25} y={p.y} width={kw - 0.5} height={p.h} rx="0.6" class="white" class:hit={hit?.white && hit.at === i} />
      {/each}
      {#each Array.from({ length: p.count - 1 }, (_, i) => i).filter(hasBlack) as i (i)}
        <rect x={p.x + (i + 1) * kw - kw * 0.3} y={p.y} width={kw * 0.6} height={p.h * 0.6} rx="0.4" class="black" class:hit={hit && !hit.white && hit.at === i} />
      {/each}
    {:else if p.kind === 'din'}
      {@const r = Math.min(p.w, p.h) / 2}
      {@const cx = p.x + p.w / 2}
      {@const cy = p.y + p.h / 2}
      <circle {cx} {cy} r={r * 0.9} class="socket" />
      {#each [-90, -45, 0, 45, 90] as d (d)}
        {@const a = ((d - 90) * Math.PI) / 180}
        <circle cx={cx + Math.cos(a) * r * 0.5} cy={cy + Math.sin(a) * r * 0.5} r={r * 0.1} fill={look.ink} />
      {/each}
    {/if}
  {/snippet}
  {#each look.parts as p, n (n)}
    {@const to = p.tool ? opens?.[p.tool] : undefined}
    {#if to}<a href={to} class="opens" aria-label="Open its {p.tool}"><title>Open its {p.tool}</title>{@render drawn(p)}</a>{:else}{@render drawn(p)}{/if}
  {/each}
  <circle class="led" cx="96" cy="4" r="2.6" class:rx={passing?.dir === 'rx'} class:tx={passing?.dir === 'tx'} />
</svg>

<style>
  .icon {
    flex: none;
    display: block;
    overflow: visible;
  }
  .icon:not(.online) {
    opacity: 0.4;
    filter: grayscale(1);
  }
  .body {
    stroke: color-mix(in srgb, var(--text) 18%, transparent);
    stroke-width: 0.8;
  }
  .reading .body {
    stroke: var(--accent);
    stroke-width: 2;
    animation: pulse 0.9s ease-in-out infinite alternate;
  }
  @keyframes pulse {
    to {
      stroke-opacity: 0.3;
    }
  }
  .screen {
    fill: #0d1512;
  }
  .glow {
    fill: #dfe5ec;
    opacity: 0.55;
  }
  .pointer {
    stroke: #fff;
    stroke-width: 1;
    stroke-linecap: round;
    opacity: 0.35;
  }
  .pointer.known {
    opacity: 0.95;
  }
  .slot {
    stroke: #000;
    stroke-width: 1.2;
    opacity: 0.6;
  }
  .cap {
    fill: #c9ced6;
    opacity: 0.55;
  }
  .cap.known {
    fill: #f2f4f7;
    opacity: 1;
  }
  .white {
    fill: #e9eaec;
  }
  .black {
    fill: #121315;
  }
  .white.hit,
  .black.hit {
    fill: var(--hit);
  }
  .opens {
    cursor: pointer;
  }
  .opens:hover,
  .opens:focus-visible {
    filter: brightness(1.35);
    outline: none;
  }
  .socket {
    fill: #0f1013;
  }
  .led {
    fill: var(--faint);
  }
  .online .led {
    fill: var(--soft);
  }
  .online .led.rx,
  .online .led.tx {
    fill: var(--text);
  }
</style>
