<script lang="ts">
  import Icon from './Icon.svelte';
  // What the app said, to read again (decision 023): a bell in the bar with how many came since it was last opened; the
  // last forty, the newest first, each with its time and its action while that still means something; and the library's
  // changes kept (decision 061), each undone from here, the agent's marked.
  import { changes, undoChange } from './changes.svelte';
  import { notices } from './notify.svelte';
  import { session } from './session.svelte';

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
  <button class="ghost icon" aria-label="Notifications{notices.unread ? `, ${notices.unread} new` : ''}" aria-expanded={open} title="Notifications" onclick={flip}>
    <Icon name="bell" />{#if notices.unread}<span class="badge num">{notices.unread > 9 ? '9+' : notices.unread}</span>{/if}
  </button>
  {#if open}
    <div class="pop" role="dialog" aria-label="Notifications">
      <div class="head">
        <span class="label">Notifications</span>
        <button class="ghost" onclick={() => notices.clear()} disabled={!notices.history.length}>Clear</button>
      </div>
      {#if !notices.history.length}
        <p class="soft empty">Nothing yet.</p>
      {:else}
        <ol>
          {#each notices.history as n (n.id)}
            <li class={n.tone}>
              <span class="glyph" aria-hidden="true"><Icon name={GLYPH[n.tone]} size="0.8em" /></span>
              <p>{n.text}<time class="num">{time(n.at)}</time></p>
            </li>
          {/each}
        </ol>
      {/if}
      {#if changes.list.length}
        <div class="head"><span class="label">Changes</span></div>
        <ol class="changes" aria-label="Changes">
          {#each changes.list as c (c.id)}
            <li class:undone={c.undone}>
              <p>
                {c.what}<time class="num">{time(c.at)}{c.by === 'agent' ? ' · by the agent' : ''}{c.undone ? ' · undone' : ''}</time>
              </p>
              {#if !c.undone}<button class="ghost" onclick={() => undoChange(c.id)} disabled={session.busy}>Undo</button>{/if}
            </li>
          {/each}
        </ol>
      {/if}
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
    background: var(--accent);
    color: var(--bg);
    font-size: 0.6rem;
    font-weight: 800;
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
    background: var(--panel);
    border: 1px solid var(--line-strong);
    box-shadow: var(--shadow);
    border-radius: var(--radius);
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.3rem 0.4rem 0.3rem 0.8rem;
    border-bottom: 1px solid var(--line);
    position: sticky;
    top: 0;
    background: var(--panel);
  }
  .empty {
    padding: 1rem;
    margin: 0;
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
    border-bottom: 1px solid var(--line);
    font-size: 0.82rem;
  }
  li p {
    margin: 0;
    flex: 1;
    overflow-wrap: anywhere;
  }
  .changes li {
    align-items: center;
  }
  .undone p {
    color: var(--soft);
  }
  time {
    display: block;
    color: var(--faint);
    font-size: 0.7rem;
  }
  .glyph {
    flex: none;
    width: 1rem;
    text-align: center;
    font-weight: 800;
    color: var(--ok);
  }
  .info .glyph {
    color: var(--soft);
  }
  .warn .glyph {
    color: var(--accent);
  }
  .error .glyph {
    color: var(--warn);
  }
  @media (pointer: coarse) {
    .icon {
      min-width: 44px;
    }
  }
</style>
