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
  // A device's drum pads as a row of squares to strike, as Keys draws a pitched voice's keys: each pad its note, struck
  // by pointer (held until let go) or by Space or Enter on the one focused; a pad lit while its note sounds, from the hand
  // or from a score auto-played. Wraps onto rows where they are many (an EP-133's twelve), four to a row at least.
  let {
    pads,
    label,
    lit = new Set<number>(),
    onstrike,
    onunstrike,
  }: {
    pads: readonly Pad[];
    /** What they are, for a reader: `Drums of Circuit Tracks`. */
    label: string;
    lit?: ReadonlySet<number>;
    onstrike: (key: number, velocity: number) => void;
    onunstrike: (key: number) => void;
  } = $props();

  /** The pads held now, by the pointer holding each. */
  const held = new Map<number, number>();
  let down = $state<ReadonlySet<number>>(new Set());
  const mark = () => (down = new Set(held.values()));

  function strike(e: PointerEvent, key: number) {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    held.set(e.pointerId, key);
    mark();
    onstrike(key, 100);
  }
  function letGo(e: PointerEvent) {
    const key = held.get(e.pointerId);
    if (key === undefined) return;
    held.delete(e.pointerId);
    mark();
    onunstrike(key);
  }
  function keyDown(e: KeyboardEvent, key: number) {
    if ((e.key !== ' ' && e.key !== 'Enter') || e.repeat) return;
    e.preventDefault();
    held.set(-1 - key, key);
    mark();
    onstrike(key, 100);
  }
  function keyUp(e: KeyboardEvent, key: number) {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    held.delete(-1 - key);
    mark();
    onunstrike(key);
  }
</script>

<div class="pads" role="group" aria-label={label} style:--cols={Math.min(8, Math.max(4, pads.length))}>
  {#each pads as p (p.key)}
    <button
      type="button"
      class="pad"
      class:lit={lit.has(p.key) || down.has(p.key)}
      aria-label={p.name ? `${p.label}, ${p.name}` : p.label}
      title="{p.label}{p.name ? ` · ${p.name}` : ''} · note {p.key}"
      onpointerdown={(e) => strike(e, p.key)}
      onpointerup={letGo}
      onpointercancel={letGo}
      onkeydown={(e) => keyDown(e, p.key)}
      onkeyup={(e) => keyUp(e, p.key)}
    >
      <span class="name">{p.label}</span>
      {#if p.name}<span class="held">{p.name}</span>{/if}
    </button>
  {/each}
</div>

<style>
  .pads {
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
