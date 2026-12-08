<script lang="ts">
  // A lamp (cell-universe decision 089, staged for cell-ui's ui layer, decision 061): one window of an annunciator, a
  // word or two and a reading, grey while all is well and dark while there is nothing to say. Working, it stands on a
  // turning hairline, and live on one that throbs to the beat; amber asks the person to look and pulses until they have,
  // red warns and stays until what it says is fixed; when either clears, the hairline shows green a moment. It is a
  // link or a button where it leads somewhere, its sentence its name.
  import Hairline from './Hairline.svelte';

  type State = 'off' | 'normal' | 'working' | 'live' | 'look' | 'warn';
  let {
    label,
    state: tone,
    says,
    value = '',
    beat = 500,
    seen = false,
    href,
    onopen,
  }: {
    label: string;
    state: State;
    says: string;
    value?: string;
    beat?: number;
    /** A lamp that asks to look, once looked at: steady, not pulsing. */
    seen?: boolean;
    href?: string | undefined;
    onopen?: (() => void) | undefined;
  } = $props();

  // the moment a look or a warning clears
  let was: State | undefined;
  let cleared = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const now = tone;
    if ((was === 'look' || was === 'warn') && now !== 'look' && now !== 'warn') {
      cleared = true;
      clearTimeout(timer);
      timer = setTimeout(() => (cleared = false), 1600);
    }
    was = now;
    return () => clearTimeout(timer);
  });
  const name = $derived(`${label}: ${says}`);
</script>

{#snippet face()}
  <span class="cell-ui-caps">{label}</span>
  <span class="value">{value}</span>
  {#if cleared}<Hairline verdict="clear" />
  {:else if tone === 'working'}<Hairline motion="rotating" />
  {:else if tone === 'live'}<Hairline motion="throbbing" {beat} />{/if}
{/snippet}

{#if href}
  <a class="lamp {tone}" class:seen {href} title={says} aria-label={name}>{@render face()}</a>
{:else if onopen}
  <button type="button" class="lamp {tone}" class:seen title={says} aria-label={name} onclick={onopen}>{@render face()}</button>
{:else}
  <span class="lamp {tone}" class:seen title={says} role="img" aria-label={name}>{@render face()}</span>
{/if}

<style>
  .lamp {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: stretch;
    gap: 1px;
    min-width: 0;
    min-height: 40px;
    margin: 0;
    padding: 0.3rem 0.5rem;
    overflow: hidden;
    border: 1px solid var(--cell-ui-line);
    border-radius: 0;
    background: var(--cell-ui-panel);
    color: var(--cell-ui-text);
    font: 600 0.62rem/1.25 var(--cell-ui-mono);
    letter-spacing: 0.08em;
    text-align: left;
    text-decoration: none;
    text-transform: uppercase;
    cursor: default;
  }
  a.lamp,
  button.lamp {
    cursor: pointer;
  }
  a.lamp:hover,
  button.lamp:hover {
    border-color: var(--cell-ui-line-strong);
  }
  .value {
    overflow: hidden;
    font-weight: 400;
    letter-spacing: 0.02em;
    text-overflow: ellipsis;
    text-transform: none;
    white-space: nowrap;
  }
  .off {
    color: var(--cell-ui-faint);
  }
  .look {
    border-color: var(--cell-ui-look);
    background: var(--cell-ui-look);
    color: var(--cell-ui-accent-ink);
    animation: pulse 1.4s ease-in-out infinite alternate;
  }
  .look.seen {
    background: var(--cell-ui-panel);
    color: var(--cell-ui-look);
    animation: none;
  }
  .warn {
    border-color: var(--cell-ui-danger);
    background: var(--cell-ui-danger);
    color: var(--cell-ui-accent-ink);
  }
  @keyframes pulse {
    to {
      background: color-mix(in srgb, var(--cell-ui-look) 35%, var(--cell-ui-panel));
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .look {
      animation: none;
    }
  }
</style>
