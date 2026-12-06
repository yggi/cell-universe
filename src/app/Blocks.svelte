<script lang="ts">
  // A subject's body as its providers declare it (decision 037): every block that fits, in order, each given the subject
  // or what its declaration makes of it; in a card, only those shown compact.
  import { blocksHere, type AnyBlock, type Subject } from './contrib';

  let { subject, compact = false }: { subject: Subject; compact?: boolean } = $props();
  const blocks = $derived(blocksHere(subject, compact));
  const propsOf = (b: AnyBlock) => (b.props ? (b.props as (s: Subject, c: boolean) => Record<string, unknown>)(subject, compact) : { subject, compact });
  const textOf = (b: AnyBlock) => (typeof b.text === 'function' ? (b.text as (s: Subject) => string)(subject) : b.text);
</script>

{#each blocks as b (b.id)}
  {#if b.component}
    {@const C = b.component}
    <C {...propsOf(b)} />
  {:else if b.text}
    <p class="soft">{textOf(b)}</p>
  {/if}
{/each}

<style>
  p {
    margin: 0;
  }
</style>
