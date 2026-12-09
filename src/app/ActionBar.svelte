<script lang="ts">
  import { typing } from '../ui/typing';
  import { inView } from '../ui/inView';
  // The actions for where the person is (decision 034), as providers declared them: the primary filled and first,
  // those shown beside it, the rest behind ⋯, the dangerous last. A key an action names runs it here. In a head that runs
  // out of room (decision 134) those shown are their icons; on a phone's (decision 135) they fold behind ⋯ too, first.
  import { actionsHere, type AnyAction as Action, type Subject } from './contrib';
  import { here } from './here.svelte';
  import Icon from './Icon.svelte';
  import { session } from './session.svelte';

  import type { Rank } from './contrib/types';

  /** `only` the actions of these ranks (a card's primary); `keys`: whether a key an action names runs it from here. */
  let { subject = here.subject, only, keys = true }: { subject?: Subject; only?: readonly Rank[]; keys?: boolean } = $props();
  const all = $derived(actionsHere(subject).filter((a) => !only || only.includes(a.rank ?? 'shown')));
  const bar = $derived(all.filter((a) => (a.rank ?? 'shown') !== 'more'));
  const more = $derived(all.filter((a) => a.rank === 'more').sort((a, b) => Number(!!a.danger) - Number(!!b.danger)));
  /** Those shown beside the primary, which a phone's head folds behind ⋯. */
  const folds = $derived(bar.filter((a) => a.rank !== 'primary'));
  const off = (a: Action) => session.busy && !a.idle;
  const run = (a: Action) => {
    open = false;
    void (a.run as (s: Subject) => unknown)(subject);
  };

  let open = $state(false);
  let box = $state<HTMLElement>();
  $effect(() => {
    if (!open) return;
    [...(box?.querySelectorAll<HTMLElement>('[role=menuitem]:not(:disabled)') ?? [])].find((b) => b.offsetParent !== null)?.focus();
    const away = (e: PointerEvent) => !box?.contains(e.target as Node) && (open = false);
    addEventListener('pointerdown', away);
    return () => removeEventListener('pointerdown', away);
  });
  function menuKeys(e: KeyboardEvent): void {
    const items = [...(box?.querySelectorAll<HTMLElement>('[role=menuitem]:not(:disabled)') ?? [])].filter((b) => b.offsetParent !== null);
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') open = false;
    else if (e.key === 'ArrowDown') items[(i + 1) % items.length]?.focus();
    else if (e.key === 'ArrowUp') items[(i - 1 + items.length) % items.length]?.focus();
    else return;
    e.preventDefault();
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (!keys || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    const a = all.find((x) => x.key === e.key);
    if (a && !off(a)) {
      e.preventDefault();
      run(a);
    }
  }}
/>

{#if all.length}
  <div class="actions" role="toolbar" aria-label="Actions">
    {#each bar as a (a.id)}
      <button
        class:primary={a.rank === 'primary'}
        class:iconed={!!a.icon}
        class:folds={a.rank !== 'primary'}
        aria-label={a.label}
        disabled={off(a)}
        title={a.hint ? `${a.label}: ${a.hint}` : a.label}
        onclick={() => run(a)}
      >
        {#if a.icon}<Icon name={a.icon} />{/if}<span class="name">{a.label}</span>
      </button>
    {/each}
    {#if more.length || folds.length}
      <span class="more" class:only-folds={!more.length} bind:this={box}>
        <button class="dots" aria-haspopup="menu" aria-expanded={open} aria-label="More actions" title="More" onclick={() => (open = !open)}><Icon name="more" /></button>
        {#if open}
          <!-- svelte-ignore a11y_interactive_supports_focus -->
          <div class="menu" role="menu" tabindex="-1" onkeydown={menuKeys} use:inView>
            {#each folds as a (a.id)}
              <button role="menuitem" class="folded" disabled={off(a)} onclick={() => run(a)}>
                <span>{a.label}</span>{#if a.key}<kbd>{a.key}</kbd>{:else if a.hint}<span class="hint">{a.hint}</span>{/if}
              </button>
            {/each}
            {#each more as a (a.id)}
              <button role="menuitem" class:danger={a.danger} disabled={off(a)} onclick={() => run(a)}>
                <span>{a.label}</span>{#if a.key}<kbd>{a.key}</kbd>{:else if a.hint}<span class="hint">{a.hint}</span>{/if}
              </button>
            {/each}
          </div>
        {/if}
      </span>
    {/if}
  </div>
{/if}

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
  }
  .actions > button,
  .dots {
    min-height: 30px;
    padding: 0 0.7rem;
    font-size: 0.82rem;
  }
  .more {
    position: relative;
  }
  .dots {
    padding: 0 0.55rem;
    font-weight: 800;
    letter-spacing: 0.05em;
  }
  .menu {
    position: absolute;
    right: 0;
    top: calc(100% + 4px);
    z-index: 30;
    min-width: 13rem;
    display: flex;
    flex-direction: column;
    padding: 0.25rem 0;
    background: var(--panel);
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
  }
  .menu button {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    border: 0;
    border-radius: 0;
    background: transparent;
    min-height: 32px;
    padding: 0 0.8rem;
    text-align: left;
    font-weight: 500;
    font-size: 0.85rem;
  }
  .menu button:hover:not(:disabled),
  .menu button:focus-visible {
    background: var(--hover);
    outline: none;
  }
  .menu .danger {
    color: var(--warn);
    border-top: 1px solid var(--line);
  }
  .hint {
    color: var(--faint);
    font-size: 0.75rem;
  }
  kbd {
    font: 0.68rem var(--mono);
    border: 1px solid var(--line-strong);
    border-radius: 2px;
    padding: 0 0.3rem;
    color: var(--soft);
  }
  /* in a compact head that runs out of room (decision 134), an action with an icon is its icon, its name its title */
  @container cell-ui-head (max-width: 56rem) {
    .actions > button.iconed:not(.primary) .name {
      display: none;
    }
    .actions > button.iconed:not(.primary) {
      padding: 0 0.55rem;
    }
  }
  /* on a phone's head (decision 135), the primary and ⋯ alone: what was shown beside the primary is first behind ⋯ */
  .menu .folded,
  .more.only-folds {
    display: none;
  }
  @container cell-ui-head (max-width: 30rem) {
    .actions > button.folds {
      display: none;
    }
    .more.only-folds {
      display: inline;
    }
    .menu .folded {
      display: flex;
    }
  }
  @media (pointer: coarse) {
    .actions > button,
    .dots,
    .menu button {
      min-height: 44px;
    }
  }
</style>
