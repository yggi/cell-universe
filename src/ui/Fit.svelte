<script lang="ts">
  // What it holds drawn whole in the room it is given (cell-universe decision 134): scaled until it fits both ways,
  // centred, down where it is larger and, up to `max`, up where it is smaller (1, its own size, unless asked). Its room
  // is what its parent leaves it (it fills a flex column); `min` is the least it is scaled to, past which it scrolls, so
  // a phone's face stays touchable.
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
  const scale = $derived(size.w && size.h && size.rw && size.rh ? Math.max(min, Math.min(max, size.rw / size.w, size.rh / size.h)) : 1);
</script>

<div class="fit" class:middle class:scrolls={scale === min} bind:this={room}>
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
    justify-content: center;
    align-items: flex-start;
    overflow: hidden;
  }
  .fit.middle {
    align-items: center;
  }
  .fit.scrolls {
    overflow: auto;
  }
  .box {
    position: relative;
    flex-shrink: 0;
  }
  .held {
    position: absolute;
    left: 0;
    top: 0;
    width: max-content;
    transform-origin: 0 0;
  }
</style>
