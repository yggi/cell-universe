<script lang="ts">
  // A grid of lights (cell-universe decision 164, staged for cell-ui's ui layer, decision 061): a device's LEDs as they
  // shine, `width` × `height` of them, three bytes of RGB each, rows top-down; each a round dot on the dark, a dark one
  // still drawn faintly so the grid shows. Drawn on a canvas, redrawn as `rgb` changes; its name says what it shows.
  let { width, height, rgb, label }: { width: number; height: number; rgb: Uint8Array | null; label: string } = $props();

  let canvas = $state<HTMLCanvasElement>();
  const CELL = 12;

  $effect(() => {
    const c = canvas?.getContext('2d');
    if (!c) return;
    c.clearRect(0, 0, width * CELL, height * CELL);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 3;
        const [r, g, b] = rgb ? [rgb[i] ?? 0, rgb[i + 1] ?? 0, rgb[i + 2] ?? 0] : [0, 0, 0];
        c.fillStyle = r + g + b > 0 ? `rgb(${r} ${g} ${b})` : 'rgb(255 255 255 / 0.06)';
        c.beginPath();
        c.arc(x * CELL + CELL / 2, y * CELL + CELL / 2, CELL * 0.4, 0, Math.PI * 2);
        c.fill();
      }
  });
</script>

<div role="img" aria-label={label}>
  <canvas class="leds" bind:this={canvas} width={width * CELL} height={height * CELL} style:aspect-ratio="{width} / {height}" aria-hidden="true"></canvas>
</div>

<style>
  .leds {
    display: block;
    width: 100%;
    max-height: 100%;
    border-radius: var(--cell-ui-radius);
    background: #000;
  }
</style>
