<script lang="ts">
  // The chromatic hairline (cell-universe decision 089, staged for cell-ui's ui layer, decision 061): the one accent, the
  // twelve pitch classes as the hub's pitch-colour contract hues them (`--cell-ui-spectrum`) on a line two pixels thin.
  // Its motion says what is happening: steady for what is chosen or current, rotating while something works with no
  // number to show, pulsing while it waits on the person, throbbing on the beat while something is live. Its intensity
  // says how it stands: dark at rest, bright now, greyed where it can't. A verdict gathers the spectrum on one colour:
  // warn stays until it is fixed, look pulses until it is seen, clear shows a moment and goes. It draws along the edge
  // of the box it sits in (its parent positioned), or as a line of its own; it says nothing to a reader, the words
  // beside it do.
  let {
    motion = 'steady',
    intensity = 'dark',
    verdict = undefined,
    edge = 'bottom',
    beat = 500,
  }: {
    motion?: 'steady' | 'rotating' | 'pulsing' | 'throbbing';
    intensity?: 'dark' | 'bright' | 'greyed';
    verdict?: 'warn' | 'look' | 'clear' | undefined;
    /** Along which edge of its positioned parent it draws, or `line` for a line in the flow. */
    edge?: 'bottom' | 'top' | 'line';
    /** A beat's length in milliseconds, for throbbing: the tempo it is live at. */
    beat?: number;
  } = $props();
</script>

<span class="hairline {motion} {intensity} {edge}" data-verdict={verdict} style:--beat="{Math.max(120, beat)}ms" aria-hidden="true"></span>

<style>
  .hairline {
    position: absolute;
    display: block;
    overflow: hidden;
    pointer-events: none;
    background: var(--cell-ui-spectrum);
  }
  .bottom {
    left: 0;
    right: 0;
    bottom: 0;
    height: 2px;
  }
  .top {
    left: 0;
    right: 0;
    top: 0;
    height: 2px;
  }
  .line {
    position: relative;
    width: 100%;
    height: 2px;
  }
  .dark {
    opacity: 0.55;
  }
  .bright {
    filter: drop-shadow(0 0 3px color-mix(in srgb, var(--cell-ui-text) 45%, transparent));
  }
  .greyed {
    opacity: 0.35;
    filter: grayscale(1);
  }
  /* rotating: the spectrum twice over a strip twice as wide, slid by one, so the turn has no seam (C meets C) */
  .rotating {
    background: none;
  }
  .rotating::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 200%;
    background: var(--cell-ui-spectrum);
    background-size: 50% 100%;
    background-repeat: repeat-x;
    animation: turn 2.4s linear infinite;
  }
  .pulsing {
    animation: pulse 1.4s ease-in-out infinite alternate;
  }
  .throbbing {
    animation: throb var(--beat) ease-out infinite;
  }
  /* a verdict: the colour laid over the spectrum */
  .hairline::after {
    content: '';
    position: absolute;
    inset: 0;
    opacity: 0;
    transition: opacity 400ms var(--cell-ui-ease);
  }
  [data-verdict='warn']::after {
    background: var(--cell-ui-danger);
    opacity: 1;
  }
  [data-verdict='look']::after {
    background: var(--cell-ui-look);
    opacity: 1;
    animation: pulse 1.4s ease-in-out infinite alternate;
  }
  [data-verdict='clear']::after {
    background: var(--cell-ui-ok);
    animation: clear 1.6s var(--cell-ui-ease) forwards;
  }
  [data-verdict] {
    opacity: 1;
    filter: none;
  }
  @keyframes turn {
    to {
      transform: translateX(-50%);
    }
  }
  @keyframes pulse {
    from {
      opacity: 0.2;
    }
  }
  @keyframes throb {
    0% {
      opacity: 1;
      filter: brightness(1.4);
    }
    40%,
    100% {
      opacity: 0.35;
    }
  }
  @keyframes clear {
    0%,
    60% {
      opacity: 1;
    }
    100% {
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .hairline,
    .hairline::before,
    .hairline::after {
      animation: none;
    }
  }
</style>
