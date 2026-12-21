<script lang="ts">
  // What moves along a lit wire, on the setup's graph and the stage's (decision 189): so many marks spread along its
  // path, each `seconds` from end to end, in `fill`; started once, so the wire around them is never drawn anew while lit.
  let { path, count = 1, seconds, r, fill }: { path: string; count?: number; seconds: number; r: number; fill: string } = $props();
</script>

{#each { length: count }, i (i)}
  <circle {r} style:fill>
    <animateMotion dur="{seconds}s" begin="-{(i / count) * seconds}s" repeatCount="indefinite" {path} />
  </circle>
{/each}

<style>
  circle {
    pointer-events: none;
  }
</style>
