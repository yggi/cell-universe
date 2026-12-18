<script lang="ts" module>
  export interface Pad {
    /** The note it plays. */
    readonly key: number;
    /** What is printed on the device: `Drum 1`, `A 1`. */
    readonly label: string;
    /** What it was last read to hold, where known: its sound's name. */
    readonly name?: string;
  }
</script>

<script lang="ts">
  // A voice of drums' pads to strike (cell-universe decisions 118 and 179): the keyboard's surface laid out as a grid,
  // 1 to 64 pads, as many to a row as `columns` (4 to 8 where unsaid, by how many), each pad its note. Every finger a
  // pointer of its own, so pads are struck together and a finger sliding across them strikes each it crosses; struck
  // lower is louder; Space or Enter on the focused one. As the keyboard, `shown` is lit faintly, to be read, and what
  // sounds (the pads held here, and `sounding` from elsewhere) lit full. It says what is struck and let go (`onnote`)
  // and plays nothing itself.
  import { Touches, type NoteEvent } from './surface.svelte';

  /** The most pads drawn. */
  const MOST = 64;

  let {
    pads,
    label,
    columns,
    shown,
    sounding,
    onnote,
  }: {
    pads: readonly Pad[];
    /** What they are, for a reader: `Drums of Circuit Tracks`. */
    label: string;
    /** Pads to a row, 1 to 8. */
    columns?: number | undefined;
    /** Notes to read, lit faintly. */
    shown?: ReadonlySet<number> | undefined;
    /** Notes sounding from elsewhere, lit as the pads held here are. */
    sounding?: ReadonlySet<number> | undefined;
    onnote?: ((e: NoteEvent) => void) | undefined;
  } = $props();

  const drawn = $derived(pads.slice(0, MOST));
  const cols = $derived(Math.max(1, Math.min(8, Math.round(columns ?? Math.min(8, Math.max(4, drawn.length))))));
  const touches = new Touches(() => onnote);
  $effect(() => {
    void drawn;
    return touches.letGo;
  });
  const isOn = (n: number) => touches.holds(n) || !!sounding?.has(n);
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class="pads"
  role="group"
  aria-label={label}
  style:--cols={cols}
  onpointerdown={touches.pointer}
  onpointermove={touches.pointer}
  onpointerup={touches.pointer}
  onpointercancel={touches.pointer}
  onlostpointercapture={touches.pointer}
>
  {#each drawn as p (p.key)}
    <button
      type="button"
      class="pad"
      class:lit={isOn(p.key)}
      class:shown={!isOn(p.key) && !!shown?.has(p.key)}
      aria-label={p.name ? `${p.label}, ${p.name}` : p.label}
      aria-pressed={isOn(p.key)}
      title="{p.label}{p.name ? ` · ${p.name}` : ''} · note {p.key}"
      data-note={p.key}
      onkeydown={(e) => touches.key(e, p.key)}
      onkeyup={(e) => touches.key(e, p.key)}
    >
      <span class="name">{p.label}</span>
      {#if p.name}<span class="held">{p.name}</span>{/if}
    </button>
  {/each}
</div>

<style>
  .pads {
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    display: grid;
    grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
    gap: var(--cell-ui-space-3);
    max-width: calc(var(--cols) * 6.5rem);
  }
  .pad {
    aspect-ratio: 1;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: flex-start;
    gap: var(--cell-ui-space-1);
    padding: var(--cell-ui-space-3);
    background: var(--cell-ui-raise);
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: var(--cell-ui-radius);
    color: var(--cell-ui-text);
    font-family: var(--cell-ui-sans);
    text-align: left;
    touch-action: none;
    user-select: none;
    min-width: 0;
    transition: background 60ms var(--cell-ui-ease);
  }
  .pad:hover {
    background: var(--cell-ui-hover);
  }
  .pad.shown {
    background: var(--cell-ui-accent-soft);
    border-color: var(--cell-ui-accent);
  }
  .pad.lit {
    background: var(--cell-ui-accent);
    border-color: var(--cell-ui-accent);
    color: var(--cell-ui-accent-ink);
  }
  .name {
    font-size: 0.8rem;
    font-weight: 600;
  }
  .held {
    font-family: var(--cell-ui-mono);
    font-size: 0.7rem;
    opacity: 0.75;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
