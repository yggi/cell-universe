<script lang="ts">
  // What an app said, to read again (cell-universe decision 023): a bell in the bar with how many came since it was last
  // opened; the last ones kept, the newest first, each with its time; and below them what the app hands in (its changes).
  import type { Snippet } from 'svelte';
  import Glyph from './Glyph.svelte';
  import { inView } from './inView';
  import type { Notices } from './notices.svelte';

  let {
    notices,
    label = 'Notifications',
    clear = 'Clear',
    empty = 'Nothing yet.',
    fresh = (n: number) => `${n} new`,
    children,
  }: { notices: Notices; label?: string; clear?: string; empty?: string; fresh?: (n: number) => string; children?: Snippet } = $props();
  let open = $state(false);
  let root = $state<HTMLElement>();
  const GLYPH = { ok: 'check', info: 'info', warn: 'info', error: 'close' } as const;
  const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const flip = () => {
    open = !open;
    if (open) notices.read();
  };
</script>

<svelte:window onpointerdown={(e) => open && root && !root.contains(e.target as Node) && (open = false)} onkeydown={(e) => open && e.key === 'Escape' && (open = false)} />

<div class="bell" bind:this={root}>
  <button class="ghost icon" aria-label="{label}{notices.unread ? `, ${fresh(notices.unread)}` : ''}" aria-expanded={open} title={label} onclick={flip}>
    <Glyph shape="bell" />{#if notices.unread}<span class="badge">{notices.unread > 9 ? '9+' : notices.unread}</span>{/if}
  </button>
  {#if open}
    <div class="pop" role="dialog" aria-label={label} use:inView>
      <div class="head">
        <span class="title">{label}</span>
        <button class="ghost" onclick={() => notices.clear()} disabled={!notices.history.length}>{clear}</button>
      </div>
      {#if !notices.history.length}
        <p class="empty">{empty}</p>
      {:else}
        <ol>
          {#each notices.history as n (n.id)}
            <li class={n.tone}>
              <span class="glyph" aria-hidden="true"><Glyph shape={GLYPH[n.tone]} size="0.8em" /></span>
              <p>{n.text}<time>{time(n.at)}</time></p>
            </li>
          {/each}
        </ol>
      {/if}
      {@render children?.()}
    </div>
  {/if}
</div>

<style>
  .bell {
    position: relative;
    flex: none;
  }
  .icon {
    min-width: 36px;
    padding: 0 0.5rem;
    font-size: 1rem;
    position: relative;
  }
  .badge {
    position: absolute;
    top: 2px;
    right: 0;
    min-width: 15px;
    height: 15px;
    border-radius: 8px;
    background: var(--cell-ui-accent);
    color: var(--cell-ui-field);
    font: 800 0.6rem var(--cell-ui-mono);
    line-height: 15px;
    text-align: center;
  }
  .pop {
    position: absolute;
    right: 0;
    top: calc(100% + 6px);
    z-index: 40;
    width: min(24rem, calc(100vw - 32px));
    max-height: min(28rem, 70dvh);
    overflow-y: auto;
    background: var(--cell-ui-panel);
    border: 1px solid var(--cell-ui-line-strong);
    box-shadow: var(--cell-ui-shadow);
    border-radius: var(--cell-ui-radius);
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.3rem 0.4rem 0.3rem 0.8rem;
    border-bottom: 1px solid var(--cell-ui-line);
    position: sticky;
    top: 0;
    background: var(--cell-ui-panel);
  }
  .title {
    font: 650 0.7rem/1 var(--cell-ui-sans);
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: var(--cell-ui-faint);
  }
  .empty {
    padding: 1rem;
    margin: 0;
    color: var(--cell-ui-soft);
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    gap: 0.6rem;
    padding: 0.5rem 0.8rem;
    border-bottom: 1px solid var(--cell-ui-line);
    font-size: 0.82rem;
  }
  li p {
    margin: 0;
    flex: 1;
    overflow-wrap: anywhere;
  }
  time {
    display: block;
    font-family: var(--cell-ui-mono);
    font-variant-numeric: tabular-nums;
    color: var(--cell-ui-faint);
    font-size: 0.7rem;
  }
  .glyph {
    flex: none;
    width: 1rem;
    text-align: center;
    font-weight: 800;
    color: var(--cell-ui-ok);
  }
  .info .glyph {
    color: var(--cell-ui-soft);
  }
  .warn .glyph {
    color: var(--cell-ui-accent);
  }
  .error .glyph {
    color: var(--cell-ui-danger);
  }
  @media (pointer: coarse) {
    .icon {
      min-width: 44px;
    }
  }
</style>
