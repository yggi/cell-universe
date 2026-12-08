<script lang="ts">
  // A status dot (decision 107): a device plugged in or not, a port open, a wire checked; its tone the one word `Tone`
  // has, its title what it says to a reader.
  import type { Tone } from './tone';

  let { tone = 'off', title }: { tone?: Tone; title?: string } = $props();
</script>

<span class="cell-ui-dot {tone}" {title} role={title ? 'img' : undefined} aria-label={title}></span>
