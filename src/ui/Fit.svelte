<script lang="ts">
  // What it holds drawn whole in the room it is given (cell-universe decision 134): scaled until it fits both ways,
  // centred, down where it is larger and, up to `max`, up where it is smaller (1, its own size, unless asked). Its room
  // is what its parent leaves it (it fills a flex column); where its parent gives it no height (a page that scrolls, as
  // a phone's), it fits by width and takes the height it then needs. `min` is the least it is scaled to, past which it
  // scrolls, so a phone's face stays touchable.
  import type { Snippet } from 'svelte';

  /** `middle`: centred down its room too, not at its top. */
  let { min = 0.5, max = 1, middle = false, children }: { min?: number; max?: number; middle?: boolean; children: Snippet } = $props();
  let room = $state<HTMLDivElement>();
  let held = $state<HTMLDivElement>();
  let size = $state({ w: 0, h: 0, rw: 0, rh: 0 });
  $effect(() => {
    if (!room || !held) return;
    const measure = () => (size = { w: held!.offsetWidth, h: held!.offsetHeight, rw: room!.clientWidth, rh: room!.clientHeight });
    const watch = new ResizeObserver(measure);
    watch.observe(room);
    watch.observe(held);
    measure();
    return () => watch.disconnect();
  });
  /** The height it asked its room for, where the room had none: not a height the room has of its own. */
  let asked = $state(0);
  /** Whether its room has a height of its own to fit into, more than it asked for. */
  const bounded = $derived(size.rh > asked + 1);
  const scale = $derived(size.w && size.h && size.rw ? Math.max(min, Math.min(max, size.rw / size.w, bounded ? size.rh / size.h : Infinity)) : 1);
  $effect(() => {
    asked = bounded ? 0 : Math.ceil(size.h * scale);
  });
</script>

<div class="fit" class:middle class:scrolls={scale === min} style:min-height={asked ? `${asked}px` : undefined} bind:this={room}>
  <div class="box" style:width="{size.w * scale}px" style:height="{size.h * scale}px">
    <div class="held" bind:this={held} style:transform="scale({scale})">{@render children()}</div>
  </div>
</div>

<style>
  .fit {
    flex: 1 1 0;
    min-height: 0;
    min-width: 0;
    display: flex;
    overflow: hidden;
  }
  .fit.scrolls {
    overflow: auto;
  }
  /* centred by its margins, so what scrolls past its room is reached from its start too */
  .box {
    position: relative;
    flex-shrink: 0;
    margin: 0 auto;
  }
  .middle .box {
    margin: auto;
  }
  .held {
    position: absolute;
    left: 0;
    top: 0;
    width: max-content;
    transform-origin: 0 0;
  }
</style>
