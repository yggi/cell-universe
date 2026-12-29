<script lang="ts">
  // A group of notes on its card (decision 193 step 4): Arrange, which splits them, a line for each part with processors of
  // its own, and Merge, which makes them one again. A part may hold a group in turn, drawn by this same face inside it.
  import {
    ARRANGE_FEATURE,
    KEY_NAMES,
    MERGE_FEATURE,
    TRANSPOSE_FEATURE,
    TRANSPOSE_STEPS,
    drumWords,
    engineOfFeature,
    eventEngineOf,
    groupOf,
    groupOfPage,
    groupValues,
    intervalName,
    mergeRulesOf,
    newGroup,
    takesWords,
    withPart,
    withPartFeatures,
    withoutPart,
    type EventGroup,
    type ItemPage,
    type FeatureValues,
  } from '../../core';
  import { LAYERS_DEEP, LAYERS_MOST, FEATURES_MOST } from '../../core/format/play';
  import { freeFace, freeKeyOf, freeValue } from '../../core/perform/face';
  import type { Control } from '@yggi/cells/edit';
  import { groupHex } from '@yggi/cell-ui/dsp';
  import { Transpose } from '@yggi/cell-ui/ui';
  import { PickButton, type PickRow } from '../../ui/pick';
  import { eventControls } from '../audio-chain';
  import { isEventProcessor } from '../auditions.svelte';
  import { everyPage, pageNamed } from '../remotes.svelte';
  import { listPick, pageChoice } from '../pick.svelte';
  import { pageHref } from '../route.svelte';
  import Face from './Face.svelte';
  import Icon from '../Icon.svelte';
  import MergeFace from './MergeFace.svelte';
  import SplitFace from './SplitFace.svelte';
  import Self from './GroupFace.svelte';

  let {
    group,
    label,
    drums = false,
    range,
    struck = [],
    depth = 0,
    onchange,
  }: {
    group: EventGroup;
    /** Whose notes it splits, for a reader. */
    label: string;
    /** Whether they are a part's of drums: told apart by drum first, and run through what drums can go through alone. */
    drums?: boolean;
    /** The lowest and highest key among them, which its keyboard shows. */
    range: readonly [number, number];
    /** The drums struck, by key. */
    struck?: readonly number[];
    /** How many groups it stands in. */
    depth?: number;
    onchange: (g: EventGroup) => void;
  } = $props();

  const keyName = (n: number) => `${KEY_NAMES[n % 12]}${Math.floor(n / 12) - 1}`;
  const takes = (i: number) => takesWords(group, i, keyName, drumWords);
  const tint = (i: number) => groupHex(depth * 3 + i);

  /** Each processor of cells' controls, by page, read once. */
  let controls = $state.raw<Readonly<Record<string, readonly Control[]>>>({});
  const asked = new Set<string>();
  $effect(() => {
    for (const name of group.parts.flatMap((p) => p.features))
      if (engineOfFeature(name) === undefined && name !== TRANSPOSE_FEATURE && !asked.has(name)) {
        asked.add(name);
        void eventControls(name).then((c) => (controls = { ...controls, [name]: c }));
      }
  });
  /** The processor whose controls are open, by its part and its place. */
  let opened = $state<string | null>(null);

  const titleOf = (name: string) => {
    const engine = engineOfFeature(name);
    return engine !== undefined ? (eventEngineOf(engine)?.label ?? engine) : (pageNamed(name)?.title ?? name.split('/').pop() ?? name);
  };
  const faceOf = (name: string, here: FeatureValues | undefined) => ({
    params: freeFace(controls[name]!, (c) => {
      const v = here?.[freeKeyOf(c, controls[name]!)];
      return typeof v === 'number' ? v : typeof v === 'string' ? freeValue(c, v) : c.value;
    }),
  });
  function setValues(part: number, n: number, values: FeatureValues | undefined) {
    const { features, values: was } = group.parts[part]!;
    onchange(
      withPartFeatures(
        group,
        part,
        features,
        features.map((_, i) => (i === n ? values : was?.[i])),
      ),
    );
  }
  function turned(part: number, n: number, name: string, param: string, x: number | string | boolean) {
    const all = controls[name] ?? [];
    const c = all.find((k) => String(k.index) === param);
    if (c) setValues(part, n, { ...group.parts[part]!.values?.[n], [freeKeyOf(c, all)]: c.choices?.length && typeof x === 'string' ? x : Number(x) });
  }
  function takeOff(part: number, n: number) {
    const { features, values } = group.parts[part]!;
    opened = null;
    onchange(
      withPartFeatures(
        group,
        part,
        features.filter((_, i) => i !== n),
        features.map((_, i) => values?.[i]).filter((_, i) => i !== n),
      ),
    );
  }

  // what a part's notes may go through: every processor of events, a group while there is depth for one; drums only what
  // moves or joins them, since a processor of cells reads the chords a part plays
  const pick = $derived(
    listPick('group-part', 'A processor for this part', [
      ...(depth + 1 < LAYERS_DEEP ? [{ value: ARRANGE_FEATURE, title: 'Arrange', about: 'Split into parts again', kind: 'events' as const, source: 'computer' as const }] : []),
      { value: MERGE_FEATURE, title: 'Merge', about: 'One note at a time, or a key struck once', kind: 'events' as const, source: 'computer' as const },
      { value: TRANSPOSE_FEATURE, title: 'Transpose', about: 'Its notes moved by semitones', kind: 'events' as const, source: 'computer' as const },
      ...(drums
        ? []
        : everyPage()
            .filter((x): x is ItemPage => isEventProcessor(x as ItemPage) && x.name !== TRANSPOSE_FEATURE)
            .sort((a, b) => a.title.localeCompare(b.title))
            .map((x) => pageChoice(x, 'events'))),
    ]),
  );
  function add(part: number, row: PickRow) {
    const id = pick.valueOf(row);
    const { features, values } = group.parts[part]!;
    const page = pageNamed(id) as ItemPage | undefined;
    const held = page?.engine === 'arrange' ? groupOfPage(page.meta) : id === ARRANGE_FEATURE ? newGroup(drums) : undefined;
    const here = held ? groupValues(held) : id === TRANSPOSE_FEATURE && drums ? { shift: 0, drums: 'move' } : undefined;
    onchange(withPartFeatures(group, part, [...features, held ? ARRANGE_FEATURE : id], [...features.map((_, i) => values?.[i]), here]));
  }
</script>

<div class="group-face" role="group" aria-label="{label}, arranged">
  <SplitFace {group} {label} {drums} {range} {struck} {tint} {onchange} />
  <ol class="group-parts">
    {#each group.parts as p, i (i)}
      <li style:--part={tint(i)} data-group-part={i}>
        <span class="group-head">
          <span class="takes">{group.by === 'copy' ? `copy ${i + 1}` : takes(i)}</span>
          {#if group.parts.length > 2}
            <button type="button" class="ghost icon" aria-label="Take part {i + 1} off {label}" onclick={() => onchange(withoutPart(group, i))}><Icon name="close" /></button>
          {/if}
        </span>
        {#each p.features as name, n (n)}
          {@const here = p.values?.[n]}
          {@const page = engineOfFeature(name) === undefined ? pageNamed(name) : undefined}
          {@const id = `${i}:${n}`}
          <span class="card group-feature" data-event={name}>
            <a href={page && name !== TRANSPOSE_FEATURE ? pageHref(page) : undefined}>{titleOf(name)}</a>
            {#if controls[name]?.length}
              <button
                type="button"
                class="ghost icon"
                aria-label="{titleOf(name)}’s controls on part {i + 1} of {label}"
                aria-pressed={opened === id}
                onclick={() => (opened = opened === id ? null : id)}
              >
                <Icon name="settings" />
              </button>
            {/if}
            <button type="button" class="ghost icon" aria-label="Take {titleOf(name)} off part {i + 1} of {label}" onclick={() => takeOff(i, n)}><Icon name="close" /></button>
            {#if name === ARRANGE_FEATURE}
              <div class="inner">
                <Self group={groupOf(here)} label="{label}, part {i + 1}" {drums} {range} {struck} depth={depth + 1} onchange={(g) => setValues(i, n, groupValues(g, here))} />
              </div>
            {:else if name === MERGE_FEATURE}
              <div class="inner"><MergeFace rules={mergeRulesOf(here)} label="Merge on part {i + 1} of {label}" onchange={(r) => setValues(i, n, { ...here, ...r })} /></div>
            {:else if name === TRANSPOSE_FEATURE}
              <div class="inner">
                <Transpose
                  compact
                  value={typeof here?.shift === 'number' ? here.shift : 0}
                  steps={TRANSPOSE_STEPS}
                  name={intervalName}
                  label="Part {i + 1} of {label}, transposed"
                  onchange={(shift) => setValues(i, n, { ...here, shift })}
                />
              </div>
            {:else if opened === id && controls[name]?.length}
              <div class="inner"><Face face={faceOf(name, here)} label="{titleOf(name)} on part {i + 1}" onchange={(k, x) => turned(i, n, name, k, x)} /></div>
            {/if}
          </span>
        {/each}
        {#if p.features.length < FEATURES_MOST}
          <PickButton
            chosen="+ processor"
            label="{label}: part {i + 1} through a processor"
            class="ghost small add"
            scope={pick.scope}
            search={pick.search}
            onpick={(row) => add(i, row)}
          />
        {/if}
      </li>
    {/each}
  </ol>
  {#if group.parts.length < LAYERS_MOST}<button type="button" class="ghost small more" aria-label="One more part of {label}" onclick={() => onchange(withPart(group))}>
      + part
    </button>{/if}
  <div class="join">
    <span class="card-name">Merge</span>
    <MergeFace rules={group.join} label="{label}, merged" onchange={(join) => onchange({ ...group, join })} />
  </div>
</div>

<style>
  .group-face {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    width: 100%;
    min-width: 0;
  }
  .group-parts {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.35rem;
    min-width: 0;
    padding: 0.25rem 0 0.25rem 0.5rem;
    border-left: 3px solid var(--part);
  }
  .group-head {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    flex: 1 0 100%;
    min-width: 0;
  }
  .takes {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.85em;
    color: var(--soft);
  }
  .group-feature {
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
  .join {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding-top: 0.4rem;
    border-top: 1px solid var(--line);
  }
  .card-name {
    font-weight: 600;
  }
</style>
