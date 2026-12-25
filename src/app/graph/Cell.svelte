<script lang="ts">
  // What a row says in one column of its node (decision 207): how far up, a word, a switch, or a dash where nothing told it.
  import type { NetCell } from '../../core';

  let { value, label }: { value: NetCell | undefined; label: string } = $props();
  const percent = (x: number) => `${Math.round(Math.max(0, Math.min(1, x)) * 100)}%`;
</script>

{#if value?.is === 'bar'}
  <span class="bar" class:centre={value.centre} role="img" aria-label="{label} {percent(value.share)}" title="{label}: {percent(value.share)}">
    <i style:width={value.centre ? undefined : percent(value.share)} style:left={value.centre ? percent(value.share) : undefined}></i>
  </span>
{:else if value?.is === 'words'}
  <span class="words" class:ships={value.ships} title={value.ships ? `${value.words}, as it ships: not read yet` : value.words}>{value.words}</span>
{:else if value?.is === 'switch'}
  <span class="words" class:ships={!value.on}>{value.on ? 'on' : 'off'}</span>
{:else}
  <span class="unread" title="{label}: not read yet">–</span>
{/if}

<style>
  .bar {
    display: block;
    position: relative;
    height: 4px;
    border-radius: 2px;
    background: var(--line);
  }
  .bar i {
    display: block;
    height: 100%;
    border-radius: 2px;
    background: var(--soft);
  }
  .bar.centre i {
    position: absolute;
    top: -3px;
    width: 3px;
    height: 10px;
    margin-left: -1px;
    background: var(--text);
  }
  .words {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font: 10.5px var(--mono);
    color: var(--soft);
  }
  .ships,
  .unread {
    color: var(--faint);
  }
</style>
