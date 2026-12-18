<script lang="ts">
  // An instrument of cells' knobs on its page (decisions 122 and 125): its signature's optional parameters (decision
  // 105), heard as they turn while its keys auto-play; what they auto-play is the play panel's, above. A knob learns a
  // controller's control onto the setup the app runs on, and that control turns it here as in a performance (decision 129).
  import type { ItemPage, SetupControl } from '../core';
  import { controlName } from '../core/perform/learn';
  import { instrument } from './instrument.svelte';
  import { knobLearn } from './knob-learn.svelte';
  import { setups } from './setups.svelte';
  import { Slider } from '@yggi/cell-ui/ui';
  import Icon from './Icon.svelte';

  let { page }: { page: ItemPage } = $props();

  $effect(() => void instrument.panel(page));
  const knobs = $derived(instrument.panels[page.name] ?? []);

  $effect(() =>
    knobLearn.attach((c: SetupControl, x: number) => {
      const k = c.to === page.name && !c.voice ? knobs.find((k) => k.name === c.knob) : undefined;
      if (k) instrument.turn(page, k, Math.round(x * 1000) / 1000);
    }),
  );
  const learnTitle = (name: string): string => {
    const c = knobLearn.controlOf({ to: page.name, knob: name });
    return knobLearn.isLearning({ to: page.name, knob: name })
      ? 'Move a control on a controller… (click to stop learning)'
      : c
        ? `${name} turned by ${controlName(c, knobLearn.deviceTitle(c))}, here and wherever this instrument plays (click to let it go)`
        : `Learn ${name} from a controller's knob, kept on ${setups.loadedPage()?.title ?? 'a setup of what is plugged in'}`;
  };
  function learnClick(name: string) {
    const t = { to: page.name, knob: name };
    if (knobLearn.isLearning(t)) knobLearn.cancel();
    else if (knobLearn.controlOf(t)) void knobLearn.unbind(t);
    else void knobLearn.learn(t);
  }
</script>

{#if knobs.length}
  <section class="instrument" aria-label="Knobs">
    <div class="knobs">
      {#each knobs as k (k.name)}
        {@const v = instrument.value(page, k)}
        <label class="knob" title={k.live ? `${k.name}: heard as it turns` : `${k.name}: heard on the next beat${k.why ? ` (${k.why})` : ''}`}>
          <span class="name">{k.name}</span>
          <Slider min="0" max="1" step="0.01" value={v} aria-label={k.name} oninput={(x) => instrument.turn(page, k, x)} />
          <span class="num">{v.toFixed(2)}</span>
          <button
            type="button"
            class="ghost learn"
            class:bound={!!knobLearn.controlOf({ to: page.name, knob: k.name })}
            aria-pressed={knobLearn.isLearning({ to: page.name, knob: k.name })}
            aria-label="{k.name}: {learnTitle(k.name)}"
            title={learnTitle(k.name)}
            onclick={(e) => {
              e.preventDefault();
              learnClick(k.name);
            }}
          >
            {knobLearn.isLearning({ to: page.name, knob: k.name }) ? 'move…' : (knobLearn.controlOf({ to: page.name, knob: k.name })?.cc ?? 'learn')}
          </button>
        </label>
      {/each}
      {#if instrument.turned(page)}<button type="button" class="ghost" onclick={() => instrument.reset(page)}><Icon name="undo" />Defaults</button>{/if}
    </div>
  </section>
{/if}

<style>
  .knobs {
    display: flex;
    flex-wrap: wrap;
    gap: var(--cell-ui-space-3) var(--cell-ui-space-5);
    align-items: center;
  }
  .knob {
    display: grid;
    grid-template-columns: 4.5rem minmax(7rem, 12rem) 2.5rem auto;
    gap: var(--cell-ui-space-3);
    align-items: center;
  }
  .learn {
    font-size: 0.7rem;
    padding: 0 0.25rem;
    color: var(--soft);
    font-variant-numeric: tabular-nums;
  }
  .learn.bound {
    color: var(--ok);
  }
  .learn[aria-pressed='true'] {
    color: var(--warn);
  }
  .name {
    font-family: var(--mono);
    font-size: 0.85rem;
  }
</style>
