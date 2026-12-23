<script lang="ts">
  // The notes a processor holds now, or the chord it gives, on its node (cell-universe#442): the chord's name where
  // cells reads one, then its notes; a dash while nothing sounds.
  import { chordName, keyWord, type Inside } from '../../core/perform/inside';

  let { kind, keys }: { kind: Inside; keys: readonly number[] } = $props();
  const name = $derived(chordName(keys));
</script>

<div class="keys" data-holds={kind} title={kind === 'held' ? 'The notes it is given now, which it plays its own way' : 'The chord it gives now'}>
  {#if name}<strong>{name}</strong>{/if}
  <span class:none={!keys.length}>{keys.length ? keys.map(keyWord).join(' ') : kind === 'held' ? 'none held' : 'no chord'}</span>
</div>

<style>
  .keys {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
    white-space: nowrap;
  }
  strong {
    font: 600 13px var(--sans);
    color: var(--text);
  }
  span {
    overflow: hidden;
    text-overflow: ellipsis;
    font: 10px var(--mono);
    color: var(--soft);
  }
  .none {
    color: var(--faint);
  }
</style>
