<script lang="ts">
  import { FORMAT, KINDS } from './core';
</script>

<main>
  <h1>cell-universe</h1>
  <p>A library for every musical device and format. Planning: the library's format is {FORMAT}, its kinds {KINDS.join(', ')}.</p>
</main>

<style>
  :global(body) {
    margin: 0;
    font-family: system-ui, sans-serif;
    background: Canvas;
    color: CanvasText;
  }
  main {
    padding: 1rem;
    max-width: 60rem;
  }
</style>
