<script lang="ts">
  // Who chooses the output, said where it is chosen (decision 046): nothing while the app does, the system's choice and
  // the devices it may have taken otherwise, since a browser that lists none of its own can't be told where to play.
  import { routing } from './routing';

  const r = $derived(routing());
</script>

{#each r.words as w, i (i)}<p class={i === 1 ? 'warn small' : 'soft small'}>{w}</p>{/each}

<style>
  p {
    margin: 0 0 0.4rem;
  }
  .small {
    font-size: 0.8rem;
  }
  .warn {
    color: var(--warn);
  }
</style>
