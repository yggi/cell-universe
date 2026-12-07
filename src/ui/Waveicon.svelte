<script lang="ts">
  // A sound's outline as a small icon (cell-universe decision 023): each column's peak (0–255) mirrored about the
  // middle, in the text's colour. `onseen` is called once it first comes near the screen, so an app reads an outline
  // only for what is shown; until `outline` arrives a flat line holds its place.
  let { outline, onseen, width = 28, height = 14 }: { outline: Uint8Array | undefined; onseen?: () => void; width?: number; height?: number } = $props();

  let seen = false;
  let el = $state<SVGSVGElement>();
  $effect(() => {
    if (!el || seen || !onseen) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting) || seen) return;
        seen = true;
        io.disconnect();
        onseen();
      },
      { rootMargin: '200px' },
    );
    io.observe(el);
    return () => io.disconnect();
  });
  const path = $derived.by(() => {
    if (!outline?.length) return '';
    const w = width / outline.length;
    const mid = height / 2;
    return [...outline]
      .map((v, i) => `M${(i * w + w / 2).toFixed(2)} ${(mid - Math.max(0.5, (v / 255) * mid)).toFixed(2)}V${(mid + Math.max(0.5, (v / 255) * mid)).toFixed(2)}`)
      .join('');
  });
</script>

<!-- a wide icon's bars as wide as its columns allow, so a card's waveform reads as one -->
<svg
  class="wave"
  class:pending={!path}
  bind:this={el}
  {width}
  {height}
  viewBox="0 0 {width} {height}"
  preserveAspectRatio="none"
  style:stroke-width={outline?.length ? Math.max(1.4, (width / outline.length) * 0.6) : undefined}
  aria-hidden="true"
>
  {#if path}<path d={path} />{:else}<line x1="0" x2={width} y1={height / 2} y2={height / 2} />{/if}
</svg>

<style>
  .wave {
    flex: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linecap: round;
    opacity: 0.85;
  }
  .pending {
    opacity: 0.35;
  }
</style>
