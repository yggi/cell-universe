<script lang="ts">
  // A part's strip on the Mixer (decision 193): its level a fader standing, its pan a knob beside it, muted, soloed. One
  // for the stage's table and for the Mixer's face on its graph, the part's colour its own (--part). Under them a small
  // knob an effect the parts share, how much of the part goes to it (decision 197).
  import { Fader, Knob } from '@yggi/cell-ui/ui';
  import type { Strip } from '../../core/format/play';

  let {
    label,
    strip,
    mixed,
    soloed = false,
    solos = true,
    shut = false,
    sends = [],
    onsend,
    onchange,
  }: {
    label: string;
    strip?: Strip | undefined;
    /** Whether its level and pan are this mixer's; false, its device's own; undefined, it plays on nothing. */
    mixed?: boolean | undefined;
    /** Whether any part is soloed: one that isn't is quiet then. */
    soloed?: boolean;
    /** Whether it can be soloed: a shared effect can't, it is heard with whichever part is. */
    solos?: boolean;
    /** Shut to its summary: its level in words, no fader or knob. */
    shut?: boolean;
    /** The effects it may send to, by name, and how much it does, 0 to 1. */
    sends?: readonly { readonly name: string; readonly amount: number }[];
    onsend?: ((effect: string, amount: number) => void) | undefined;
    onchange: (change: Partial<Omit<Strip, 'part'>>) => void;
  } = $props();

  const level = $derived(strip?.level ?? 1);
  const pan = $derived(strip?.pan ?? 0);
  const percent = $derived(`${Math.round(level * 100)} %`);
  const panWords = $derived(Math.abs(pan) < 0.025 ? 'middle' : `${Math.round(Math.abs(pan) * 100)} % ${pan < 0 ? 'left' : 'right'}`);
  const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
</script>

<span class="strip">
  {#if mixed && !shut}
    <Fader value={level} label="{label}: level" tint="var(--part)" readout={percent} onmove={(x) => onchange({ level: Math.round(clamp01(x) * 100) / 100 })} />
    <Knob
      value={(pan + 1) / 2}
      rest={0.5}
      centre={0.5}
      tint="var(--part)"
      label="{label}: pan"
      readout={panWords}
      onmove={(x) => onchange({ pan: Math.round((clamp01(x) * 2 - 1) * 20) / 20 })}
    />
  {:else if mixed}<span class="sum">{strip?.mute ? 'muted' : percent}</span>
  {:else if mixed === false}<span class="sum" title="Mixed on its device: its level and pan are the device’s own">on its device</span>{/if}
  <span class="ms">
    <button
      type="button"
      class="ghost small"
      aria-pressed={!!strip?.mute}
      aria-label="Mute {label}"
      title="Mute: {label} not heard as it plays"
      onclick={() => onchange({ mute: !strip?.mute })}
    >
      M
    </button>
    {#if solos}<button
        type="button"
        class="ghost small"
        class:quiet={soloed && !strip?.solo}
        aria-pressed={!!strip?.solo}
        aria-label="Solo {label}"
        title="Solo: only the soloed parts heard"
        onclick={() => onchange({ solo: !strip?.solo })}
      >
        S
      </button>{/if}
  </span>
  {#if mixed && !shut && sends.length}
    <span class="sends" role="group" aria-label="{label}: its sends">
      {#each sends as s (s.name)}
        <span class="send" title="{label} to {s.name}, after its strip">
          <Knob
            value={s.amount}
            rest={0}
            tint="var(--part)"
            label="{label}: to {s.name}"
            readout="{Math.round(s.amount * 100)} %"
            onmove={(x) => onsend?.(s.name, Math.round(clamp01(x) * 100) / 100)}
          />
          <span class="to">{s.name}</span>
        </span>
      {/each}
    </span>
  {/if}
</span>

<style>
  /* its fader down the left, its pan knob over M S */
  .strip {
    display: grid;
    grid-template-columns: auto auto;
    justify-content: start;
    align-items: center;
    column-gap: 0.35rem;
    row-gap: 0.15rem;
    --cell-ui-fader: 3.4rem;
    --cell-ui-unit: 1.9rem;
  }
  .strip :global(.fader) {
    grid-row: span 2;
    width: 1.5rem;
    height: 3.6rem;
  }
  .strip :global(.knob) {
    justify-self: center;
  }
  .sum {
    grid-column: 1 / -1;
    font-size: 0.78rem;
    color: var(--soft);
  }
  .ms {
    display: inline-flex;
    gap: 0.15rem;
  }
  .ms button {
    min-width: 1.6rem;
    padding: 0.1rem 0.3rem;
    font-weight: 600;
  }
  .ms button[aria-pressed='true'] {
    background: color-mix(in srgb, var(--part) 30%, var(--raise));
  }
  .sends {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    --cell-ui-unit: 1.5rem;
  }
  .send {
    display: grid;
    justify-items: center;
    max-width: 4rem;
  }
  .to {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.7rem;
    color: var(--soft);
  }
  .ms .quiet {
    opacity: 0.5;
  }
</style>
