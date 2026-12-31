<script lang="ts">
  // An instrument of cells' knobs on its page (decisions 122 and 125): its signature's optional parameters (decision
  // 105), heard as they turn while its keys auto-play; what they auto-play is the play panel's, above. A knob learns a
  // controller's control onto the setup the app runs on, and that control turns it here as in a performance (decision 129).
  import type { ItemPage, SetupControl } from '../core';
  import { controlName } from '../core/perform/learn';
  import { instrument } from './instrument.svelte';
  import { knobLearn } from './knob-learn.svelte';
  import { ccNamed } from './names.svelte';
  import { setups } from './setups.svelte';
  import { knobFace } from '../core/perform/face';
  import Icon from './Icon.svelte';
  import Face from './stage/Face.svelte';

  let { page }: { page: ItemPage } = $props();

  $effect(() => void instrument.panel(page));
  const knobs = $derived(instrument.panels[page.name] ?? []);
  // its knobs as a face (the one stage, step 1): each a knob, its learn button beside it
  const face = $derived({ params: knobFace(knobs, (k) => instrument.value(page, k)) });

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
        ? `${name} turned by ${controlName(c, knobLearn.deviceTitle(c), ccNamed(c.from, c))}, here and wherever this instrument plays (click to let it go)`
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
      <Face
        {face}
        onchange={(name, x) => {
          const k = knobs.find((k) => k.name === name);
          if (k) instrument.turn(page, k, Number(x));
        }}
      >
        {#snippet after(p)}
          <button
            type="button"
            class="ghost learn"
            class:bound={!!knobLearn.controlOf({ to: page.name, knob: p.name })}
            aria-pressed={knobLearn.isLearning({ to: page.name, knob: p.name })}
            aria-label="{p.name}: {learnTitle(p.name)}"
            title={learnTitle(p.name)}
            onclick={() => learnClick(p.name)}
          >
            {knobLearn.isLearning({ to: page.name, knob: p.name }) ? 'move…' : (knobLearn.controlOf({ to: page.name, knob: p.name })?.cc ?? 'learn')}
          </button>
        {/snippet}
      </Face>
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
</style>
