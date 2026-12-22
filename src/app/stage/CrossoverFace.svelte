<script lang="ts">
  // A group of sound on its card (decision 193 step 6): Crossover, which splits it, over the spectrum of what reaches it, a
  // line for each part with processors of its own and its strip on the group's Mixer. A part may hold a group in turn,
  // drawn by this same face inside it.
  import type { Control } from '@yggi/cells/edit';
  import type { Tap } from '@yggi/cell-ui/web';
  import { groupHex } from '@yggi/cell-ui/dsp';
  import { Zones } from '@yggi/cell-ui/ui';
  import { Spectrum } from '@yggi/cell-ui/widgets';
  import {
    AXIS_HIGH,
    AXIS_LOW,
    CROSSOVER_MOST,
    CROSSOVER_STAGE,
    MIXER_PICK,
    axisAt,
    axisHertz,
    bandWords,
    canSplitBy,
    hertz,
    soundGroupBy,
    soundGroupOf,
    soundGroupPicked,
    soundGroupTitle,
    soundGroupValues,
    withBand,
    withBandEdge,
    withBandStages,
    withBandStrip,
    withoutBand,
    type CrossoverBy,
    isSoundEngine,
    type ItemPage,
    type LibraryPage,
    type SoundGroup,
    type StageValues,
  } from '../../core';
  import { LAYERS_DEEP, LAYERS_LEAST, STAGE_MOST } from '../../core/format/play';
  import { freeFace, freeKeyOf, freeValue } from '../../core/perform/face';
  import { PickButton, type PickRow } from '../../ui/pick';
  import { audioControls, chainTexts } from '../audio-chain';
  import Icon from '../Icon.svelte';
  import { listPick, pageChoice } from '../pick.svelte';
  import { pageNamed } from '../remotes.svelte';
  import { pageHref } from '../route.svelte';
  import Face from './Face.svelte';
  import MixStrip from './MixStrip.svelte';
  import Self from './CrossoverFace.svelte';

  let {
    group,
    label,
    processors,
    tap,
    depth = 0,
    onchange,
  }: {
    group: SoundGroup;
    /** Whose sound it splits, for a reader. */
    label: string;
    /** What a part may go through: every processor of audio here. */
    processors: readonly LibraryPage[];
    /** What reaches it, as it plays. */
    tap?: Tap | undefined;
    /** How many groups it stands in. */
    depth?: number;
    onchange: (g: SoundGroup) => void;
  } = $props();

  const BY: readonly { value: CrossoverBy; label: string; title: string }[] = [
    { value: 'frequency', label: 'frequency', title: 'Bands: the low of the sound to one part, the high to another' },
    { value: 'sides', label: 'middle and sides', title: 'What both sides share to one part, what tells them apart to the other' },
    { value: 'channels', label: 'left and right', title: 'The left to one part, the right to the other' },
    { value: 'copy', label: 'nothing: a copy each', title: 'The whole sound to every part: they add up, louder than one' },
  ];
  const tint = (i: number) => groupHex(depth * 3 + i);
  const takes = (i: number) => {
    if (group.by !== 'frequency') return '';
    const [lo, hi] = [group.at[i - 1], group.at[i]];
    return lo === undefined ? `below ${hertz(hi!)}` : hi === undefined ? `${hertz(lo)} and up` : `${hertz(lo)} to ${hertz(hi)}`;
  };
  const zones = $derived(group.parts.map((_, i) => ({ name: bandWords(group, i), tint: tint(i) })));
  const soloed = $derived(group.parts.some((p) => p.solo));

  /** Each processor of cells' controls, by page, read once. */
  let controls = $state.raw<Readonly<Record<string, readonly Control[]>>>({});
  const asked = new Set<string>();
  $effect(() => {
    for (const name of group.parts.flatMap((p) => p.stages))
      if (name !== CROSSOVER_STAGE && !asked.has(name)) {
        asked.add(name);
        void chainTexts([name]).then((t) => (controls = { ...controls, [name]: 'why' in t || !t.texts[0] ? [] : audioControls(t.texts[0]) }));
      }
  });
  /** The processor whose controls are open, by its part and its place. */
  let opened = $state<string | null>(null);

  const titleOf = (name: string, here?: StageValues) =>
    name === CROSSOVER_STAGE ? soundGroupTitle(soundGroupOf(here)) : (pageNamed(name)?.title ?? name.split('/').pop() ?? name);
  const faceOf = (name: string, here: StageValues | undefined) => ({
    params: freeFace(controls[name]!, (c) => {
      const v = here?.[freeKeyOf(c, controls[name]!)];
      return typeof v === 'number' ? v : typeof v === 'string' ? freeValue(c, v) : c.value;
    }),
  });
  /** A part's processors set anew, each with its values. */
  const setStages = (part: number, all: readonly (readonly [string, StageValues | undefined])[]) =>
    onchange(
      withBandStages(
        group,
        part,
        all.map((x) => x[0]),
        all.map((x) => x[1]),
      ),
    );
  const stagesAt = (part: number) => group.parts[part]!.stages.map((s, i) => [s, group.parts[part]!.values?.[i]] as const);
  const setValues = (part: number, n: number, values: StageValues | undefined) =>
    setStages(
      part,
      stagesAt(part).map((x, i) => (i === n ? [x[0], values] : x)),
    );
  function turned(part: number, n: number, name: string, param: string, x: number | string | boolean) {
    const all = controls[name] ?? [];
    const c = all.find((k) => String(k.index) === param);
    if (c) setValues(part, n, { ...group.parts[part]!.values?.[n], [freeKeyOf(c, all)]: c.choices?.length && typeof x === 'string' ? x : Number(x) });
  }
  function takeOff(part: number, n: number) {
    opened = null;
    setStages(
      part,
      stagesAt(part).filter((_, i) => i !== n),
    );
  }

  const pick = $derived(
    listPick('sound-part', 'A processor for this part', [
      ...(depth + 1 < LAYERS_DEEP
        ? [
            { value: CROSSOVER_STAGE, title: 'Crossover', about: 'Split into parts again', kind: 'audio' as const, source: 'computer' as const },
            { value: MIXER_PICK, title: 'Mixer', about: 'Beside copies of itself', kind: 'audio' as const, source: 'computer' as const },
          ]
        : []),
      ...processors.filter((x) => depth + 1 < LAYERS_DEEP || !isSoundEngine((x as ItemPage).engine)).map((x) => pageChoice(x, 'audio')),
    ]),
  );
  function add(part: number, row: PickRow) {
    const id = pick.valueOf(row);
    const held = soundGroupPicked(id, pageNamed(id) as ItemPage | undefined);
    setStages(part, [...stagesAt(part), held ? [CROSSOVER_STAGE, soundGroupValues(held)] : [id, undefined]]);
  }
</script>

<div class="sound-face" role="group" aria-label="{label}, split">
  <label class="by">
    <span class="soft">By</span>
    <select class="ghost small" aria-label="{label}: sound split by" value={group.by} onchange={(e) => onchange(soundGroupBy(group, e.currentTarget.value as CrossoverBy))}>
      {#each BY as b (b.value)}
        {@const can = canSplitBy(group, b.value)}
        <option value={b.value} disabled={!can} title={can ? b.title : `Makes ${CROSSOVER_MOST[b.value]} parts at most: take one off first`}>{b.label}</option>
      {/each}
    </select>
  </label>
  {#if group.by === 'frequency'}
    <Zones label="{label}: bands" {zones} edges={group.at.map(axisAt)} read={(_, i) => hertz(group.at[i]!)} onmove={(i, x) => onchange(withBandEdge(group, i, axisHertz(x)))}>
      <div class="spectrum">
        {#if tap}<Spectrum {tap} lowHz={AXIS_LOW} highHz={AXIS_HIGH} hold={false} label="{label}: the spectrum of what reaches it" />{/if}
      </div>
    </Zones>
  {/if}
  <ol class="sound-parts">
    {#each group.parts as p, i (i)}
      {@const name = bandWords(group, i)}
      <li style:--part={tint(i)} data-sound-part={i}>
        <span class="part-head">
          <strong>{name}</strong>
          <span class="soft">{takes(i)}</span>
          {#if group.parts.length > LAYERS_LEAST}
            <button type="button" class="ghost icon" aria-label="Take {name} off {label}" onclick={() => ((opened = null), onchange(withoutBand(group, i)))}>
              <Icon name="close" />
            </button>
          {/if}
        </span>
        <span class="through">
          {#each p.stages as stage, n (n)}
            {@const here = p.values?.[n]}
            {@const page = stage === CROSSOVER_STAGE ? undefined : pageNamed(stage)}
            {@const id = `${i}:${n}`}
            <span class="card part-stage" data-part-audio={stage}>
              <a href={page ? pageHref(page) : undefined}>{titleOf(stage, here)}</a>
              {#if controls[stage]?.length}
                <button
                  type="button"
                  class="ghost icon"
                  aria-label="{titleOf(stage, here)}’s controls on {name} of {label}"
                  aria-pressed={opened === id}
                  onclick={() => (opened = opened === id ? null : id)}
                >
                  <Icon name="settings" />
                </button>
              {/if}
              <button type="button" class="ghost icon" aria-label="Take {titleOf(stage, here)} off {name} of {label}" onclick={() => takeOff(i, n)}><Icon name="close" /></button>
              {#if stage === CROSSOVER_STAGE}
                <div class="inner">
                  <Self group={soundGroupOf(here)} label="{label}, {name}" {processors} depth={depth + 1} onchange={(g) => setValues(i, n, soundGroupValues(g, here))} />
                </div>
              {:else if opened === id && controls[stage]?.length}
                <div class="inner"><Face face={faceOf(stage, here)} label="{titleOf(stage, here)} on {name}" onchange={(k, x) => turned(i, n, stage, k, x)} /></div>
              {/if}
            </span>
          {/each}
          {#if p.stages.length < STAGE_MOST}
            <PickButton
              chosen="+ audio"
              label="{label}: {name} through a processor"
              class="ghost small add"
              scope={pick.scope}
              search={pick.search}
              onpick={(row) => add(i, row)}
            />
          {/if}
        </span>
        <MixStrip label="{label}, {name}" strip={{ part: name, ...p }} mixed {soloed} onchange={(x) => onchange(withBandStrip(group, i, x))} />
      </li>
    {/each}
  </ol>
  {#if group.parts.length < CROSSOVER_MOST[group.by]}
    <button type="button" class="ghost small more" aria-label="One more part of {label}" onclick={() => onchange(withBand(group))}>
      + {group.by === 'copy' ? 'copy' : 'band'}
    </button>
  {/if}
</div>

<style>
  .sound-face {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    width: 100%;
    min-width: 0;
  }
  .by,
  .part-head {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-width: 0;
  }
  .by select {
    min-width: 0;
  }
  .soft {
    font-size: 0.85em;
    color: var(--soft);
  }
  .spectrum {
    height: 5.5rem;
  }
  .sound-parts {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  /* its processors, and its strip at the end of the line, under them where the card is narrow */
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: start;
    gap: 0.3rem 0.5rem;
    min-width: 0;
    padding: 0.15rem 0 0.15rem 0.5rem;
    border-left: 3px solid var(--part);
  }
  .part-head {
    flex: 1 0 100%;
  }
  .part-head button {
    margin-left: auto;
  }
  .through {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem;
    flex: 1 1 6rem;
    min-width: 0;
  }
  .part-stage {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.2rem;
    max-width: 100%;
    min-width: 0;
  }
  .inner {
    flex: 1 0 100%;
    min-width: 0;
  }
  .more {
    align-self: start;
  }
</style>
