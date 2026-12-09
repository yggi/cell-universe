<script lang="ts">
  // Sounds on an atlas (cell-universe decision 103, staged for cell-ui's ui layer, decision 061): each point a cartouche
  // where its shape places it (scattered, a row of a stack, a cell of a grid), a circle while its length at the zoom's
  // scale is shorter than it is tall and a pill once longer, its outline as heavy as it is loud, its waveform inside
  // once it is tall enough, tinted along its time by its shade; a scatter balanced by `layout` (at most so many marks,
  // pushed free of each other, grown where there is room, a crowd a cluster that opens as the atlas zooms or is tapped).
  // Dragged to pan, wheeled or pinched to zoom, a region ticked by a Shift-drag or the tick tool; a point tapped is
  // chosen, twice opened; focused, the arrows choose the nearest that way and Enter opens it. On a phone (narrower than
  // `NARROW`) its margins are slim and its tools a row at its foot. It knows no page: points in, keys out. Calm as it
  // moves: a scatter laid out again only once the view has moved past `HOLD` (`nextBasis`), between times its marks
  // carried by the view; each new layout started from the last (`prior`) and eased into over `EASE_MS`, a mark that
  // splits emerging from its cluster, a mark that joins one moving into it as it fades, the marks setting off one after
  // another from where the zoom is about (`STAGGER_MS`), so a step's splits ripple outward rather than burst at once; while
  // a gesture goes on, laid again at most every `RELAYOUT_MS`. Each mark drawn about its own centre and moved by a
  // translate, so a view moving rewrites one attribute a mark; its ring, its waveform's path and its shade's stops kept
  // while its size holds. While its points are still arriving (`busy`), a bar and a line say how far along they are.
  import { untrack } from 'svelte';
  import {
    between,
    fitting,
    frameOf,
    nextBasis,
    onScreen,
    priorOf,
    transition,
    type Frame,
    held,
    layout,
    slackened,
    SLACK,
    stretched,
    zoomStretched,
    type Stretch,
    toScreen,
    marginOf,
    NARROW,
    SCATTER,
    shadeStops,
    WAVE_FROM,
    wavePath,
    WHOLE,
    wordOf,
    type AtlasPoint,
    type Item,
    type Shape,
    type View,
  } from './atlas';
  import Glyph from './Glyph.svelte';
  import Spinner from './Spinner.svelte';

  let {
    points,
    label,
    shape = SCATTER,
    rules = [],
    words = { top: 'short', bottom: 'long', left: 'noise', right: 'sine' },
    ticked = () => false,
    chosen,
    wave,
    shade,
    onchoose,
    onopen,
    ontick,
    busy,
  }: {
    points: readonly AtlasPoint[];
    /** What the atlas shows, for a screen reader. */
    label: string;
    /** How the points stand: scattered (the default), a stack of rows, a grid. */
    shape?: Shape;
    /** Rows ruled across a scatter, by where they stand down it (0 to 1). */
    rules?: readonly { readonly v: number; readonly label: string }[];
    /** The words at its four edges; null for none. */
    words?: { readonly top: string; readonly bottom: string; readonly left: string; readonly right: string } | null;
    ticked?: (key: string) => boolean;
    chosen?: string | undefined;
    /** A point's waveform as peaks 0 to 255, asked only while its cartouche is tall enough to show one. */
    wave?: (key: string) => ArrayLike<number> | undefined;
    /** A point's shade along its time, two bytes a column (hue, strength), to tint its waveform by. */
    shade?: (key: string) => ArrayLike<number> | undefined;
    onchoose?: (key: string) => void;
    onopen?: (key: string) => void;
    /** Keys ticked by a region, added to what is ticked or in its place. */
    ontick?: (keys: string[], add: boolean) => void;
    /** Points still arriving: how many of how many are in, and what is being done to the rest ("Measuring"). */
    busy?: { readonly done: number; readonly of: number; readonly what: string } | undefined;
  } = $props();

  const uid = $props.id();
  let box = $state<HTMLDivElement>();
  let w = $state(0);
  let h = $state(0);
  let view = $state<View>(WHOLE);
  // how far the person pulled the view past its bounds (zoomed out past the whole, in past the deepest, panned past an
  // edge): drawn as a rubber band gives, and let go back once they stop pulling
  let stretch = $state.raw<Stretch>(SLACK);
  const drawn = $derived(stretched(view, stretch, w, h));
  const LET_GO_MS = 320;
  let letting = 0;
  let resting: ReturnType<typeof setTimeout> | undefined;
  function pull(s: Stretch): void {
    cancelAnimationFrame(letting);
    clearTimeout(resting);
    stretch = s;
  }
  function letGo(after = 0): void {
    clearTimeout(resting);
    if (stretch === SLACK) return;
    if (after) {
      resting = setTimeout(() => letGo(), after);
      return;
    }
    const from = stretch;
    const t0 = performance.now();
    cancelAnimationFrame(letting);
    const step = (ms: number) => {
      const t = Math.min(1, Math.max(0, (ms - t0) / LET_GO_MS));
      stretch = t < 1 ? slackened(from, 1 - (1 - t) ** 3) : SLACK;
      if (t < 1) letting = requestAnimationFrame(step);
    };
    letting = requestAnimationFrame(step);
  }
  /** The view zoomed by `f` about a point, what goes past its bounds pulled as a stretch. */
  function zoomTo(from: View, was: Stretch, f: number, cx: number, cy: number): void {
    const z = zoomStretched(from, was, f, cx, cy, w, h);
    view = z.view;
    pull(z.stretch.k === 1 && !z.stretch.dx && !z.stretch.dy ? SLACK : z.stretch);
  }
  $effect(() => () => (cancelAnimationFrame(letting), clearTimeout(resting)));
  let tickTool = $state(false);
  let brush = $state<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  let hover = $state<{ p: AtlasPoint; x: number; y: number } | null>(null);

  // the shape as a value of its own: a prop is read through its parent's getter, so what reads `shape` would run again
  // whenever what the parent made it from changes (every point measured), though the shape is the same
  const form = $derived(shape);

  // the view the layout was made at: a scatter's held while the view moves a little, and laid again at most every
  // `RELAYOUT_MS` while it keeps moving (the last view laid once it rests); the others' always the view's
  const RELAYOUT_MS = 240;
  let basis = $state.raw<View>(WHOLE);
  let laidAt = 0;
  let rebasing: ReturnType<typeof setTimeout> | undefined;
  function rebase(): void {
    rebasing = undefined;
    const next = nextBasis(basis, view, w, h);
    if (next === basis) return;
    const wait = laidAt + RELAYOUT_MS - performance.now();
    if (wait > 0) rebasing ??= setTimeout(rebase, wait);
    else ((laidAt = performance.now()), (basis = next));
  }
  $effect.pre(() => {
    const v = view;
    const scattered = form.kind === 'scatter';
    untrack(() => {
      if (scattered) rebase();
      else basis = v;
    });
  });
  $effect(() => () => clearTimeout(rebasing));
  // where the last zoom was about, on the screen: a new layout's marks set off from there outward
  let focus: [number, number] | null = null;
  // how far each point's mark stood from its place in the layout before, px
  let prior = new Map<string, readonly [number, number]>();
  // the points laid out: those given, but while a layout is being eased into, what arrives waits for it to end, so
  // points measured one by one move the atlas in calm steps rather than retargeting it every few frames
  let settled = $state.raw<readonly AtlasPoint[]>(untrack(() => points));
  let waiting = false;
  const laid = $derived(w ? layout(settled, form, basis, w, h, prior) : null);

  // one layout eased into from what is drawn, each mark over `EASE_MS`, in and out, so it sets off gently rather than
  // lurching at the start; each mark setting off up to `STAGGER_MS` after the first, the further from the zoom's focus
  // the later; `t` from 0 to 1 over the whole
  const EASE_MS = 360;
  const STAGGER_MS = 260;
  const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
  type Leaving = { readonly item: Item; readonly from: Frame; readonly to: Frame; readonly delay: number };
  type Anim = { items: readonly Item[]; from: Map<string, Frame>; to: Map<string, Frame>; leaving: Leaving[]; delay: Map<string, number>; span: number };
  let anim = $state.raw<Anim | null>(null);
  let t = $state(1);
  /** A mark's own progress, 0 to 1, eased, when the whole is at `t`. */
  const progress = (delay: number) => (anim && t < 1 ? ease(Math.min(1, Math.max(0, (t * anim.span - delay) / EASE_MS))) : 1);
  let raf = 0;
  $effect.pre(() => {
    const p = points;
    untrack(() => {
      if (t < 1 && anim) waiting = true;
      else settled = p;
    });
  });
  let last: { points: readonly AtlasPoint[]; shape: Shape } | null = null;
  const frameAt = (key: string): Frame | undefined => {
    const a = anim?.from.get(key);
    const b = anim?.to.get(key);
    return a && b ? between(a, b, progress(anim!.delay.get(key) ?? 0)) : b;
  };
  $effect(() => {
    const l = laid;
    if (!l) return;
    untrack(() => {
      const to = new Map(l.items.map((i) => [i.key, frameOf(i, basis)]));
      if (form.kind === 'scatter') prior = priorOf(l, basis, w, h);
      // a stack or a grid only follows the view, which carries it already: no easing unless what it shows changed
      const still = form.kind !== 'scatter' && last?.points === settled && last?.shape === form;
      last = { points: settled, shape: form };
      const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!anim || still || reduce) {
        anim = { items: l.items, from: to, to, leaving: [], delay: new Map(), span: EASE_MS };
        t = 1;
        return;
      }
      const now = new Map<string, Frame>();
      for (const it of anim.items) now.set(it.key, frameAt(it.key)!);
      const { from, leaving: going } = transition(now, anim.items, l.items, to);
      // the further a mark's place on the screen from the focus, the later it sets off; the screen's middle without one
      const [fx, fy] = focus ?? [w / 2, h / 2];
      const far = Math.max(1, Math.hypot(w, h) * 0.6);
      const after = (f: Frame) => {
        const s = onScreen(f, drawn);
        return STAGGER_MS * Math.min(1, Math.hypot(s.x - fx, s.y - fy) / far);
      };
      const delay = new Map<string, number>();
      for (const it of l.items) delay.set(it.key, after(to.get(it.key)!));
      const leaving = going.map((g) => ({ ...g, delay: after(g.from) }));
      anim = { items: l.items, from, to, leaving, delay, span: EASE_MS + STAGGER_MS };
      cancelAnimationFrame(raf);
      t = 0;
      const t0 = performance.now();
      const span = anim.span;
      const step = (ms: number) => {
        t = Math.min(1, (ms - t0) / span);
        if (t < 1) raf = requestAnimationFrame(step);
        else {
          anim = anim && { ...anim, leaving: [] };
          if (waiting) ((waiting = false), (settled = points));
        }
      };
      raf = requestAnimationFrame(step);
    });
  });
  $effect(() => () => cancelAnimationFrame(raf));

  // what is drawn: each mark at its frame on the screen now
  const shown = $derived(
    (anim?.items ?? []).map((it) => {
      const f = onScreen(frameAt(it.key)!, drawn);
      return { it, ...f };
    }),
  );
  const gone = $derived(t < 1 && anim ? anim.leaving.map((l) => ({ it: l.item, ...onScreen(between(l.from, l.to, progress(l.delay)), drawn) })) : []);
  const byKey = $derived(new Map((anim?.items ?? []).map((i) => [i.key, i])));
  const clusters = $derived(anim ? anim.items.filter((i) => i.cluster).length : 0);
  // a cluster's word drawn once in its neighbourhood: the largest first, none within four marks of one of the same word
  const clusterWords = $derived.by(() => {
    const out = new Map<string, string>();
    if (!laid || !anim) return out;
    const drawn: { x: number; y: number; word: string }[] = [];
    const reach = Math.max(4 * laid.size, 96) / basis.k;
    for (const it of anim.items.filter((i) => i.cluster).sort((a, b) => b.points.length - a.points.length)) {
      const word = wordOf(it.points);
      const f = anim.to.get(it.key)!;
      if (!word || drawn.some((d) => d.word === word && Math.hypot(d.x - f.x, d.y - f.y) < reach)) continue;
      drawn.push({ x: f.x, y: f.y, word });
      out.set(it.key, word);
    }
    return out;
  });

  // another atlas (another query, another crate, another arrangement: its label) starts at the whole of it; points
  // arriving as they are measured leave the view where it is
  $effect(() => {
    void label;
    void form;
    untrack(() => {
      view = WHOLE;
      prior = new Map();
    });
  });

  $effect(() => {
    if (!box) return;
    const ro = new ResizeObserver(() => {
      w = box!.clientWidth;
      h = box!.clientHeight;
      view = held(view, w, h);
    });
    ro.observe(box);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = box!.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      // one wheel gesture keeps the centre it started about while the pointer stays put, though the marks move under it
      const same = gesture && e.timeStamp - gesture.at < 400 && Math.hypot(px - gesture.px, py - gesture.py) < 8;
      const [cx, cy] = same ? [gesture!.cx, gesture!.cy] : about(e.target, px, py);
      gesture = { at: e.timeStamp, px, py, cx, cy };
      focus = [cx, cy];
      zoomTo(view, stretch, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0012)), cx, cy);
      // a wheel gives no end: the band is let go once it has been still a moment
      letGo(160);
    };
    box.addEventListener('wheel', wheel, { passive: false });
    return () => (ro.disconnect(), box!.removeEventListener('wheel', wheel));
  });

  let gesture: { at: number; px: number; py: number; cx: number; cy: number } | null = null;
  // a zoom over a mark is about its points' place, not where it was pushed to, so it stays in view as it opens
  function about(target: EventTarget | null, x: number, y: number): [number, number] {
    const it = itemAt(target);
    if (!it) return [x, y];
    const at = it.points.map((p) => toScreen(p, drawn, w, h, form));
    return [at.reduce((s, a) => s + a[0], 0) / at.length, at.reduce((s, a) => s + a[1], 0) / at.length];
  }

  // a name under its mark kept inside the atlas: about 6 px a letter at 11 px, its middle held that far from each side
  const nameX = (x: number, name: string) => {
    const half = Math.min(w / 2, name.length * 3.1 + 3);
    return Math.min(w - half, Math.max(half, x));
  };
  const visible = (i: { x: number; y: number; w: number; h: number }) => i.x + i.w / 2 > -8 && i.x - i.w / 2 < w + 8 && i.y + i.h / 2 > -40 && i.y - i.h / 2 < h + 40;

  // a cluster's ring: up to 24 of its sounds' colours, in the order of their hues, around it; worked out once a cluster
  const rings = new WeakMap<Item, string[]>();
  function ring(it: Item): string[] {
    let r = rings.get(it);
    if (!r) {
      const s = [...it.points].sort((a, b) => (a.hue ?? 999) - (b.hue ?? 999));
      const n = Math.min(24, s.length);
      r = Array.from({ length: n }, (_, i) => s[Math.floor((i * s.length) / n)]!.colour);
      rings.set(it, r);
    }
    return r;
  }
  // a waveform's path about its mark's centre and a shade's stops, kept while the mark's size and its peaks hold, so a
  // view moving redraws neither; forgotten past 600 of each
  const paths = new Map<string, { peaks: ArrayLike<number>; w: number; h: number; d: string }>();
  function pathOf(key: string, peaks: ArrayLike<number>, pw: number, ph: number): string {
    const was = paths.get(key);
    if (was && was.peaks === peaks && Math.abs(was.w - pw) < 0.5 && Math.abs(was.h - ph) < 0.5) return was.d;
    if (paths.size > 600) paths.clear();
    const d = wavePath(peaks, 0, 0, pw, ph);
    paths.set(key, { peaks, w: pw, h: ph, d });
    return d;
  }
  const stopsKept = new Map<string, { shade: ArrayLike<number> | undefined; stops: ReturnType<typeof shadeStops> }>();
  function stopsOf(key: string, s: ArrayLike<number> | undefined): ReturnType<typeof shadeStops> {
    const was = stopsKept.get(key);
    if (was && was.shade === s) return was.stops;
    if (stopsKept.size > 600) stopsKept.clear();
    const stops = shadeStops(s ?? []);
    stopsKept.set(key, { shade: s, stops });
    return stops;
  }

  // pointers: one drags or ticks, two pinch
  const fingers = new Map<number, [number, number]>();
  let drag: { x: number; y: number; from: View; moved: boolean; target: EventTarget | null } | null = null;
  let pinch: { d: number; from: View; cx: number; cy: number } | null = null;
  const local = (e: PointerEvent): [number, number] => {
    const r = box!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const itemAt = (t: EventTarget | null): Item | undefined => {
    const key = (t as Element | null)?.closest?.('[data-item]')?.getAttribute('data-item');
    return key ? byKey.get(key) : undefined;
  };
  function down(e: PointerEvent): void {
    if ((e.target as Element).closest('.tools')) return;
    box!.setPointerCapture(e.pointerId);
    const [x, y] = local(e);
    fingers.set(e.pointerId, [x, y]);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()] as [[number, number], [number, number]];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, from: view, cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 };
      drag = null;
      brush = null;
      return;
    }
    if (tickTool || e.shiftKey) brush = { x0: x, y0: y, x1: x, y1: y };
    else drag = { x, y, from: view, moved: false, target: e.target };
  }
  function move(e: PointerEvent): void {
    const [x, y] = local(e);
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [x, y]);
    if (pinch && fingers.size === 2) {
      const [a, b] = [...fingers.values()] as [[number, number], [number, number]];
      zoomTo(pinch.from, SLACK, Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, pinch.cx, pinch.cy);
      focus = [pinch.cx, pinch.cy];
      return;
    }
    if (brush) {
      brush = { ...brush, x1: x, y1: y };
      return;
    }
    if (drag) {
      if (Math.abs(x - drag.x) + Math.abs(y - drag.y) > 4) drag.moved = true;
      if (drag.moved) {
        focus = null;
        const want = { k: drag.from.k, x: drag.from.x + x - drag.x, y: drag.from.y + y - drag.y };
        view = held(want, w, h);
        const dx = want.x - view.x;
        const dy = want.y - view.y;
        pull(dx || dy ? { ...SLACK, dx, dy } : SLACK);
      }
      return;
    }
    const it = itemAt(e.target);
    hover = it && !it.cluster && e.pointerType === 'mouse' ? { p: it.points[0]!, x, y } : null;
  }
  function up(e: PointerEvent): void {
    fingers.delete(e.pointerId);
    letGo();
    if (fingers.size < 2) pinch = null;
    if (brush) {
      const x0 = Math.min(brush.x0, brush.x1);
      const x1 = Math.max(brush.x0, brush.x1);
      const y0 = Math.min(brush.y0, brush.y1);
      const y1 = Math.max(brush.y0, brush.y1);
      if (x1 - x0 > 4 || y1 - y0 > 4)
        ontick?.(
          shown.filter((d) => d.x >= x0 && d.x <= x1 && d.y >= y0 && d.y <= y1).flatMap((d) => d.it.points.map((p) => p.key)),
          e.shiftKey || tickTool,
        );
      brush = null;
      return;
    }
    if (drag && !drag.moved) {
      const it = itemAt(drag.target);
      if (it?.cluster) {
        view = fitting(it.points, view, w, h, form);
        focus = [w / 2, h / 2];
      } else if (it) onchoose?.(it.key);
    }
    drag = null;
  }
  function dbl(e: MouseEvent): void {
    const it = itemAt(e.target);
    if (it && !it.cluster) onopen?.(it.key);
  }
  function zoomBy(f: number): void {
    focus = null;
    // at a bound, a button or a key pulls the band a step and lets it go, so it is seen that there is no further
    zoomTo(view, SLACK, f, w / 2, h / 2);
    letGo(90);
  }
  const STEP: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  /** The sound an arrow moves the choice to: the nearest that way, straying sideways counted twice; the top left first. */
  function stepped(dx: number, dy: number): string | undefined {
    const marks = shown.filter((d) => !d.it.cluster && visible(d));
    const from = marks.find((d) => d.it.points[0]!.key === chosen);
    if (!from) return marks.sort((a, b) => a.y + a.x - (b.y + b.x))[0]?.it.points[0]!.key;
    let best: { key: string; score: number } | undefined;
    for (const d of marks) {
      const along = (d.x - from.x) * dx + (d.y - from.y) * dy;
      if (d === from || along <= 0) continue;
      const score = along + 2 * Math.abs((d.x - from.x) * dy - (d.y - from.y) * dx);
      if (!best || score < best.score) best = { key: d.it.points[0]!.key, score };
    }
    return best?.key;
  }
  function keys(e: KeyboardEvent): void {
    const step = STEP[e.key];
    if (step) {
      const key = stepped(...step);
      if (key) onchoose?.(key);
    } else if (e.key === 'Enter' && chosen) onopen?.(chosen);
    else if (e.key === '+' || e.key === '=') zoomBy(1.6);
    else if (e.key === '-') zoomBy(1 / 1.6);
    else if (e.key === '0') view = WHOLE;
    else if (e.key === 'Escape') brush = null;
    else return;
    e.preventDefault();
  }
</script>

{#snippet mark(d: { it: Item; x: number; y: number; w: number; h: number; o: number }, live: boolean)}
  {@const it = d.it}
  {#if it.cluster}
    {@const r = d.w / 2}
    {@const colours = ring(it)}
    {@const C = 2 * Math.PI * r}
    {@const some = it.points.some((p) => ticked(p.key))}
    <g data-item={live ? it.key : undefined} class="cluster" opacity={d.o} transform="translate({d.x.toFixed(1)} {d.y.toFixed(1)})">
      <circle class="disc" class:some {r} />
      <g transform="rotate(-90)">
        {#each colours as col, i (i)}
          <circle {r} fill="none" stroke={col} stroke-width="3.5" stroke-dasharray="{C / colours.length} {C}" stroke-dashoffset={(-C * i) / colours.length} />
        {/each}
      </g>
      <text class="count" y="4" text-anchor="middle">{it.points.length}</text>
    </g>
  {:else}
    {@const p = it.points[0]!}
    {@const on = ticked(p.key)}
    {@const big = d.h >= WAVE_FROM}
    {@const peaks = big && wave ? wave(p.key) : undefined}
    {@const stops = peaks && shade ? stopsOf(p.key, shade(p.key)) : []}
    {@const id = `${uid}-${it.key.replace(/[^\w-]/g, '_')}`}
    <g
      data-item={live ? it.key : undefined}
      data-key={live ? p.key : undefined}
      class="mark"
      class:chosen={chosen === p.key}
      opacity={d.o}
      transform="translate({d.x.toFixed(1)} {d.y.toFixed(1)})"
    >
      {#if on || chosen === p.key}<rect class="halo" x={-d.w / 2 - 4} y={-d.h / 2 - 4} width={d.w + 8} height={d.h + 8} rx={d.h / 2 + 4} />{/if}
      <rect
        x={-d.w / 2}
        y={-d.h / 2}
        width={d.w}
        height={d.h}
        rx={d.h / 2}
        fill={p.colour}
        fill-opacity={on ? 0.55 : peaks ? 0.14 : 0.26}
        stroke={p.colour}
        stroke-width={0.6 + 2.8 * p.weight}
      />
      {#if peaks}
        {#if stops.length > 1}
          <defs>
            <linearGradient {id} gradientUnits="userSpaceOnUse" x1={-d.w / 2} x2={d.w / 2} y1="0" y2="0">
              {#each stops as s, i (i)}<stop offset={s.at} stop-color={s.colour} />{/each}
            </linearGradient>
          </defs>
        {/if}
        <path class="wave" d={pathOf(p.key, peaks, d.w, d.h)} stroke={stops.length > 1 ? `url(#${id})` : p.colour} />
      {/if}
    </g>
  {/if}
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class="atlas"
  data-zoomable
  class:ticking={tickTool}
  class:narrow={w > 0 && w < NARROW}
  bind:this={box}
  role="figure"
  aria-label={label}
  data-zoom={view.k}
  data-moving={t < 1 ? '' : undefined}
  tabindex="0"
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
  onpointerleave={() => (hover = null)}
  ondblclick={dbl}
  onkeydown={keys}
>
  {#if w && laid}
    <svg width={w} height={h} viewBox="0 0 {w} {h}" aria-hidden="true">
      {#if form.kind === 'scatter'}
        {#each rules as r (r.label)}
          {@const m = marginOf(w)}
          {@const y = (m.top + r.v * (h - m.top - m.bottom)) * drawn.k + drawn.y}
          {#if y > 12 && y < h - 4}
            <line class="rule" x1="0" x2={w} y1={y} y2={y} />
            <text class="rulet" x="8" y={y - 4}>{r.label}</text>
          {/if}
        {/each}
      {/if}
      {#if words}
        <text class="edge" x={w / 2} y="14" text-anchor="middle">{words.top}</text>
        <text class="edge" x={w / 2} y={h - 7} text-anchor="middle">{words.bottom}</text>
        <text class="edge" x="12" y={h / 2} text-anchor="middle" transform="rotate(-90 12 {h / 2})">{words.left}</text>
        <text class="edge" x={w - 10} y={h / 2} text-anchor="middle" transform="rotate(90 {w - 10} {h / 2})">{words.right}</text>
      {/if}

      {#each laid.cells as c, i (i)}
        {#if visible({ x: c.x, y: c.y, w: c.d, h: c.d })}
          <circle class="cell" cx={c.x} cy={c.y} r={c.d / 2} />
          {#if c.word && !c.filled}<text class="cellword" x={c.x} y={c.y + c.d / 2 - 6} text-anchor="middle">{c.word}</text>{/if}
        {/if}
      {/each}

      <!-- what goes away, under what stays, then what stays -->
      {#each gone as d (d.it.key)}
        {#if visible(d)}<g class="going">{@render mark(d, false)}</g>{/if}
      {/each}
      {#each shown as d (d.it.key)}
        {#if visible(d)}{@render mark(d, true)}{/if}
      {/each}

      <!-- the names and the clusters' words over every mark, so no mark drawn later covers a name -->
      {#each shown as d (d.it.key)}
        {@const word = clusterWords.get(d.it.key)}
        {@const p = d.it.points[0]!}
        {#if !d.it.cluster && visible(d)}
          {#if form.kind === 'rows'}
            {#if d.h >= 14}<text class="name" x={d.x - d.w / 2 + d.h / 2} y={d.y - d.h / 2 - 4} opacity={d.o}>{p.label}</text>{/if}
          {:else if d.h >= WAVE_FROM && (form.kind !== 'grid' || d.w >= 56)}
            <text class="name" x={nameX(d.x, p.label)} y={d.y + d.h / 2 + 13} text-anchor="middle" opacity={d.o}>{p.label}</text>
          {/if}
        {:else if word && visible(d)}<text class="name" x={nameX(d.x, word)} y={d.y + d.h / 2 + 13} text-anchor="middle" opacity={d.o}>{word}</text>{/if}
      {/each}

      {#if brush}
        <rect class="brush" x={Math.min(brush.x0, brush.x1)} y={Math.min(brush.y0, brush.y1)} width={Math.abs(brush.x1 - brush.x0)} height={Math.abs(brush.y1 - brush.y0)} />
      {/if}
    </svg>
    <span class="read">×{view.k.toFixed(1)} · {shown.length} drawn{clusters ? ` · ${clusters} cluster${clusters > 1 ? 's' : ''}` : ''}</span>
  {/if}

  {#if busy && busy.done < busy.of}
    <div class="busy" class:empty={!points.length} role="status">
      <div class="track"><div class="fill" style:width="{(100 * busy.done) / Math.max(1, busy.of)}%"></div></div>
      <span class="said"><Spinner label={busy.what} /> {busy.what} <span class="num">{busy.done}</span> of <span class="num">{busy.of}</span></span>
    </div>
  {/if}

  <div class="tools">
    <button title="Zoom in (+)" aria-label="Zoom in" onclick={() => zoomBy(1.6)}><Glyph shape="plus" /></button>
    <button title="Zoom out (−)" aria-label="Zoom out" onclick={() => zoomBy(1 / 1.6)}><Glyph shape="minus" /></button>
    <button title="All of it (0)" aria-label="All of it" onclick={() => (view = WHOLE)}><Glyph shape="expand" /></button>
    <button title="Tick a region (or Shift-drag)" aria-label="Tick a region" aria-pressed={tickTool} onclick={() => (tickTool = !tickTool)}>
      <Glyph shape="M5 5h3M11 5h2M16 5h3v3M19 11v2M19 16v3h-3M13 19h-2M8 19H5v-3M5 13v-2M5 8V5" />
    </button>
  </div>

  {#if hover}
    <div class="tip" style:left="{Math.min(hover.x + 14, Math.max(0, w - 230))}px" style:top="{Math.max(4, hover.y - 48)}px">
      <b>{hover.p.label}</b>{#if hover.p.detail}<span>{hover.p.detail}</span>{/if}
    </div>
  {/if}
</div>

<style>
  .atlas {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 0;
    overflow: hidden;
    background: var(--cell-ui-field);
    touch-action: none;
    cursor: grab;
    outline: none;
    user-select: none;
  }
  .atlas:focus-visible {
    box-shadow: inset 0 0 0 1px var(--cell-ui-line-strong);
  }
  .atlas.ticking {
    cursor: crosshair;
  }
  svg {
    position: absolute;
    inset: 0;
    display: block;
    font-family: var(--cell-ui-sans);
  }
  .rule {
    stroke: var(--cell-ui-line);
    stroke-dasharray: 2 4;
  }
  .rulet {
    font: 11px var(--cell-ui-mono);
    fill: var(--cell-ui-faint);
    paint-order: stroke;
    stroke: var(--cell-ui-field);
    stroke-width: 3px;
  }
  .edge {
    font-size: 11px;
    fill: var(--cell-ui-faint);
  }
  .mark {
    cursor: pointer;
  }
  .going {
    pointer-events: none;
  }
  .halo {
    fill: none;
    stroke: var(--cell-ui-text);
    stroke-width: 1.2;
    stroke-dasharray: 2 2;
  }
  .chosen .halo {
    stroke-dasharray: none;
  }
  .wave {
    fill: none;
    stroke-width: 1.4;
    stroke-linecap: round;
    opacity: 0.9;
    pointer-events: none;
  }
  .name {
    font-size: 11px;
    fill: var(--cell-ui-soft);
    paint-order: stroke;
    stroke: var(--cell-ui-field);
    stroke-width: 3px;
    pointer-events: none;
  }
  .cell {
    fill: none;
    stroke: var(--cell-ui-line);
    stroke-dasharray: 2 3;
  }
  .cellword {
    font: 10px var(--cell-ui-mono);
    fill: var(--cell-ui-faint);
    pointer-events: none;
  }
  .cluster {
    cursor: zoom-in;
  }
  .disc {
    fill: var(--cell-ui-panel);
    stroke: var(--cell-ui-line-strong);
  }
  .disc.some {
    fill: var(--cell-ui-accent-soft);
  }
  .count {
    font: 12px var(--cell-ui-mono);
    fill: var(--cell-ui-text);
    pointer-events: none;
  }
  .brush {
    fill: var(--cell-ui-accent-soft);
    stroke: var(--cell-ui-text);
    stroke-dasharray: 4 3;
  }
  .read {
    position: absolute;
    left: 8px;
    bottom: 6px;
    font: 11px var(--cell-ui-mono);
    color: var(--cell-ui-faint);
    pointer-events: none;
  }
  /* the points still arriving: a bar along the top and a line under it; over the middle while none are drawn */
  .busy {
    position: absolute;
    inset: 0 0 auto 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    pointer-events: none;
  }
  .busy.empty {
    inset: 0;
    justify-content: center;
  }
  .track {
    position: absolute;
    inset: 0 0 auto 0;
    height: 3px;
    background: var(--cell-ui-line);
  }
  .fill {
    height: 100%;
    background: var(--cell-ui-accent);
    transition: width 0.3s var(--cell-ui-ease, ease-out);
  }
  .said {
    margin-top: 10px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px;
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: 999px;
    background: var(--cell-ui-panel);
    box-shadow: var(--cell-ui-shadow);
    font-size: 12px;
    color: var(--cell-ui-soft);
  }
  .busy.empty .said {
    margin-top: 0;
    font-size: 13px;
  }
  .said .num {
    font-family: var(--cell-ui-mono);
    color: var(--cell-ui-text);
  }
  .tools {
    position: absolute;
    right: 8px;
    top: 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  /* on a phone, a row at the foot, where the margin is kept for it, so no mark is under it */
  .narrow .tools {
    top: auto;
    bottom: 8px;
    flex-direction: row;
  }
  .narrow .read {
    bottom: 14px;
  }
  .tools button {
    width: var(--cell-ui-ctl-s);
    height: var(--cell-ui-ctl-s);
    display: grid;
    place-items: center;
    padding: 0;
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-panel);
    color: var(--cell-ui-soft);
    cursor: pointer;
  }
  .tools button:hover {
    color: var(--cell-ui-text);
  }
  .tools button[aria-pressed='true'] {
    background: var(--cell-ui-text);
    color: var(--cell-ui-field);
  }
  .tip {
    position: absolute;
    pointer-events: none;
    max-width: 220px;
    padding: 5px 8px;
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-panel);
    box-shadow: var(--cell-ui-shadow);
    font-size: 12px;
    color: var(--cell-ui-text);
    display: flex;
    flex-direction: column;
  }
  .tip span {
    font: 11px var(--cell-ui-mono);
    color: var(--cell-ui-soft);
  }
</style>
