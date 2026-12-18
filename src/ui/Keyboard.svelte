<script lang="ts" module>
  /** A key struck (`on`) or let go, and how hard. */
  export interface NoteEvent {
    readonly note: number;
    readonly velocity: number;
    readonly on: boolean;
  }
</script>

<script lang="ts">
  // A keyboard to play and to read (cell-universe decision 178), staged for cell-ui: the keys of a span (`low` to `high`),
  // moved by octaves on its switcher, as many octaves as fit its width before a key is narrower than a finger (28 px for a
  // mouse, 44 on touch), its height its own. Every finger is a pointer of its own, so chords are played with several,
  // and a finger sliding across keys plays each it crosses; a key struck lower is louder. Two things are drawn and kept
  // apart: `shown`, notes lit faintly to be read (a score playing elsewhere, a chord to find), and what sounds, the keys
  // held here and `sounding` (notes played from elsewhere), lit full; each in its pitch class's hue. It says what is
  // struck and let go (`onnote`) and plays nothing itself; without `onnote` it is only read.
  import { MediaQuery } from 'svelte/reactivity';
  import Glyph from './Glyph.svelte';
  import { fitSpan, hueOf, keyboardLayout, keyName, KEY_MIN, shiftSpan, velocityAt, type Span } from './keyboard';

  let {
    low,
    high,
    shift = $bindable(0),
    switcher = false,
    label = 'Keyboard',
    shown,
    sounding,
    onnote,
    height = '5rem',
  }: {
    /** The span wanted, C to C: shown whole where it fits, else its middle octaves. */
    low: number;
    high: number;
    /** Octaves it is moved by, within MIDI's notes. */
    shift?: number;
    /** Whether its octave switcher is drawn. */
    switcher?: boolean;
    label?: string;
    /** Notes to read, lit faintly. */
    shown?: ReadonlySet<number> | undefined;
    /** Notes sounding from elsewhere, lit as the keys held here are. */
    sounding?: ReadonlySet<number> | undefined;
    onnote?: ((e: NoteEvent) => void) | undefined;
    /** Its keys' height, as CSS takes it. */
    height?: string;
  } = $props();

  const coarse = new MediaQuery('(pointer: coarse)');
  let width = $state(0);
  const wanted = $derived<Span>(shiftSpan({ low, high }, shift));
  const span = $derived(fitSpan(wanted, width, coarse.current ? KEY_MIN.coarse : KEY_MIN.fine));
  const layout = $derived(keyboardLayout(span.low, span.high));
  /** How far down a black key reaches, of the keyboard's height. */
  const BLACK = 0.62;

  /** The note each pointer holds (-1 off the keys, still down), and the notes held here, one entry a finger. */
  const fingers = new Map<number, number>();
  let down = $state<number[]>([]);
  const hit = (note: number, velocity: number) => ((down = [...down, note]), onnote?.({ note, velocity, on: true }));
  const lift = (note: number) => {
    const at = down.indexOf(note);
    if (at < 0) return;
    down = down.filter((_, i) => i !== at);
    // (two fingers on one key: it sounds until the last lifts)
    if (!down.includes(note)) onnote?.({ note, velocity: 0, on: false });
  };
  /** Every key held let go: as the span moves, or the keyboard goes. */
  const letGo = () => {
    fingers.clear();
    for (const n of [...new Set(down)]) {
      down = down.filter((d) => d !== n);
      onnote?.({ note: n, velocity: 0, on: false });
    }
  };
  $effect(() => {
    void [span.low, span.high];
    return letGo;
  });

  /** The key under a point, black keys first where they reach, and how hard it is struck there; null outside the keys. */
  function keyAt(el: HTMLElement, e: PointerEvent): { note: number; velocity: number } | null {
    const rect = el.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return null;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = e.clientY - rect.top;
    if (x < 0 || x >= 100 || y < 0 || y > rect.height) return null;
    const over = (black: boolean) => layout.find((k) => k.black === black && x >= k.left && x < k.left + k.width);
    const black = y < rect.height * BLACK ? over(true) : undefined;
    const key = black ?? over(false);
    return key ? { note: key.note, velocity: velocityAt(y, rect.height * (black ? BLACK : 1)) } : null;
  }

  function pointer(e: PointerEvent) {
    if (!onnote) return;
    const el = e.currentTarget as HTMLElement;
    if (e.type === 'pointerdown') {
      e.preventDefault();
      try {
        el.setPointerCapture?.(e.pointerId);
      } catch {
        // (a pointer already gone)
      }
    } else if (!fingers.has(e.pointerId)) return;
    const held = fingers.get(e.pointerId);
    const now = e.type === 'pointerdown' || e.type === 'pointermove' ? keyAt(el, e) : null;
    if (now?.note === held) return;
    if (held !== undefined) lift(held);
    if (now) (fingers.set(e.pointerId, now.note), hit(now.note, now.velocity));
    else if (e.type === 'pointermove') fingers.set(e.pointerId, -1);
    else fingers.delete(e.pointerId);
  }

  const isKey = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter';
  const isOn = (n: number) => down.includes(n) || !!sounding?.has(n);
  const C = (n: number) => `C${Math.floor(n / 12) - 1}`;
</script>

<div class="cell-ui-keyboard" bind:clientWidth={width}>
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div
    class="keys"
    class:inert={!onnote}
    role="group"
    aria-label={label}
    style:height
    onpointerdown={pointer}
    onpointermove={pointer}
    onpointerup={pointer}
    onpointercancel={pointer}
    onlostpointercapture={pointer}
  >
    {#each layout as k (k.note)}
      <button
        type="button"
        class="key"
        class:black={k.black}
        class:on={isOn(k.note)}
        class:shown={!isOn(k.note) && !!shown?.has(k.note)}
        aria-label={keyName(k.note)}
        aria-pressed={isOn(k.note)}
        disabled={!onnote}
        data-note={k.note}
        style:left="{k.left}%"
        style:width="{k.width}%"
        style:--hue={hueOf(k.note)}
        onkeydown={(e) => isKey(e) && !e.repeat && (e.preventDefault(), hit(k.note, 100))}
        onkeyup={(e) => isKey(e) && (e.preventDefault(), lift(k.note))}
      >
        {#if !k.black && k.note % 12 === 0}<span aria-hidden="true">{keyName(k.note)}</span>{/if}
      </button>
    {/each}
  </div>
  {#if switcher}
    <div class="switch" role="group" aria-label="Octave">
      <button type="button" aria-label="Octave down" disabled={shiftSpan(wanted, -1) === wanted} onclick={() => (shift -= 1)}>
        <Glyph shape="minus" size="0.9em" />
      </button>
      <span class="where" title="The keys' lowest and highest C">
        {C(span.low)}–{C(span.high)}{#if shift}<span> · {shift > 0 ? '+' : '−'}{Math.abs(shift)} oct</span>{/if}
      </span>
      <button type="button" aria-label="Octave up" disabled={shiftSpan(wanted, 1) === wanted} onclick={() => (shift += 1)}>
        <Glyph shape="plus" size="0.9em" />
      </button>
    </div>
  {/if}
</div>

<style>
  .cell-ui-keyboard {
    display: flex;
    flex-direction: column;
    gap: var(--cell-ui-space-3);
    min-width: 0;
  }
  .keys {
    position: relative;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    border-radius: var(--cell-ui-radius);
    overflow: hidden;
    background: #16171a;
  }
  .key {
    position: absolute;
    top: 0;
    bottom: 0;
    min-height: 0;
    margin: 0;
    padding: 0 0 0.25rem;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    border: 1px solid #16171a;
    border-radius: 0 0 4px 4px;
    background: #f2f2ee;
    color: #6b6e75;
    font: 0.6rem var(--cell-ui-mono);
    cursor: pointer;
  }
  .key.black {
    z-index: 1;
    bottom: 38%;
    border-color: #0c0c0e;
    background: #1f2125;
  }
  .inert .key {
    cursor: default;
  }
  /* a note to read: its hue, faint */
  .key.shown {
    background: color-mix(in srgb, hsl(var(--hue) 85% 62%) 35%, #f2f2ee);
  }
  .key.black.shown {
    background: color-mix(in srgb, hsl(var(--hue) 85% 62%) 45%, #1f2125);
  }
  /* a note sounding: its hue, full */
  .key.on,
  .key.black.on {
    background: hsl(var(--hue) 85% 62%);
    color: #16171a;
  }
  .key:focus-visible {
    outline: 2px solid var(--cell-ui-accent);
    outline-offset: -3px;
    z-index: 2;
  }
  .switch {
    display: flex;
    align-items: center;
    gap: var(--cell-ui-space-3);
  }
  .switch button {
    min-width: var(--cell-ui-ctl-s);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .where {
    color: var(--cell-ui-soft);
    font: 0.75rem var(--cell-ui-mono);
  }
</style>
