<script lang="ts">
  // A microcell device's light on its face's screen (decision 164, yggi/microcell#14): its frame asked for over its
  // configuration port, one request at a time and at most ten a second, while the page is shown and the device is
  // here; the engine chosen and its channel beside it. Nothing is asked while it is away: the grid stays dark.
  import { readFrame, type LightFrame } from '../../../core';
  import LedGrid from '../../../ui/LedGrid.svelte';
  import { devices } from '../../devices.svelte';
  import type { ScreenProps } from '../face';

  let { page, face, choice }: ScreenProps = $props();

  const GAP = 100;
  let frame = $state<LightFrame | null>(null);
  const here = $derived(!!devices.foundFor(page)?.output);
  const label = $derived(face.choices.find((c) => c.id === choice)?.label ?? '');

  $effect(() => {
    if (!here) return;
    let live = true;
    void (async () => {
      while (live) {
        const started = performance.now();
        if (document.visibilityState === 'visible') {
          const got = await devices.withLink(page, (link) => readFrame(link));
          if (live && typeof got !== 'string' && got) frame = got;
        }
        await new Promise((r) => setTimeout(r, Math.max(0, GAP - (performance.now() - started))));
      }
    })();
    return () => {
      live = false;
    };
  });
</script>

<div class="light">
  <LedGrid width={frame?.width ?? 16} height={frame?.height ?? 16} rgb={frame?.rgb ?? null} label={`${page.title}'s light${frame ? '' : ', not read yet'}`} />
  <span class="what">{label}{here ? '' : ' · not here'}</span>
</div>

<style>
  .light {
    display: grid;
    grid-template-columns: minmax(0, 12rem) auto;
    align-items: end;
    gap: 0.5rem;
  }
  .what {
    color: var(--soft);
    font: 600 0.62rem/1.2 var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
</style>
