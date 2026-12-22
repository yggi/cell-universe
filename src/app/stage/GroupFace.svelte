<script lang="ts">
  // A group of notes on its card (decision 193 step 4): Arrange, which splits them, a line for each part with processors of
  // its own, and Merge, which makes them one again. A part may hold a group in turn, drawn by this same face inside it.
  import {
    ARRANGE_STAGE,
    KEY_NAMES,
    MERGE_STAGE,
    TRANSPOSE_STAGE,
    TRANSPOSE_STEPS,
    drumWords,
    engineOfStage,
    eventEngineOf,
    groupBy,
    groupOf,
    groupOfPage,
    groupValues,
    intervalName,
    mergeRulesOf,
    newGroup,
    takesWords,
    withDrum,
    withEdge,
    withPart,
    withPartStages,
    withoutPart,
    type ArrangeBy,
    type EventGroup,
    type ItemPage,
    type StageValues,
  } from '../../core';
  import { LAYERS_DEEP, LAYERS_MOST, STAGE_MOST } from '../../core/format/play';
  import { freeFace, freeKeyOf, freeValue } from '../../core/perform/face';
  import type { Control } from '@yggi/cells/edit';
  import { groupHex } from '@yggi/cell-ui/dsp';
  import { Transpose, Zones } from '@yggi/cell-ui/ui';
  import { Keys, keyStops } from '@yggi/cell-ui/widgets';
  import { PickButton, type PickRow } from '../../ui/pick';
  import { eventControls } from '../audio-chain';
  import { isEventProcessor } from '../auditions.svelte';
  import { everyPage, pageNamed } from '../remotes.svelte';
  import { listPick, pageChoice } from '../pick.svelte';
  import { pageHref } from '../route.svelte';
  import Face from './Face.svelte';
  import Icon from '../Icon.svelte';
  import MergeFace from './MergeFace.svelte';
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

  const BY: readonly { value: ArrangeBy; label: string; title: string }[] = [
    { value: 'range', label: 'key', title: 'Split by key: the low notes to one part, the high to another' },
    { value: 'drum', label: 'drum', title: 'Split by drum: the kick to one part, the hats to another' },
    { value: 'velocity', label: 'velocity', title: 'Split by how hard each note is struck' },
    { value: 'copy', label: 'nothing: a copy each', title: 'Every note to every part' },
  ];
  const byOptions = $derived(BY.filter((b) => b.value !== 'drum' || drums || group.by === 'drum'));

  const keyName = (n: number) => `${KEY_NAMES[n % 12]}${Math.floor(n / 12) - 1}`;
  const takes = (i: number) => takesWords(group, i, keyName, drumWords);
  const tint = (i: number) => groupHex(depth * 3 + i);
  const zones = $derived(group.parts.map((_, i) => ({ name: takes(i), tint: tint(i) })));

  // the keyboard its edges stand on: whole octaves round what is played and every edge, two at least
  const span = $derived.by(() => {
    const low = Math.max(0, Math.floor(Math.min(range[0], ...group.at) / 12) * 12);
    const high = Math.min(127, Math.max(low + 24, Math.ceil((Math.max(range[1], ...group.at) + 1) / 12) * 12));
    return { low, high };
  });
  const stops = $derived(keyStops(span.low, span.high).filter((k) => k.note > 0));
  const nearest = (x: number) => stops.reduce((a, b) => (Math.abs(b.at - x) < Math.abs(a.at - x) ? b : a));
  const edges = $derived(group.by === 'velocity' ? group.at.map((v) => v / 128) : group.at.map((n) => stops.find((k) => k.note === n)?.at ?? 0));

  /** Each processor of cells' controls, by page, read once. */
  let controls = $state.raw<Readonly<Record<string, readonly Control[]>>>({});
  const asked = new Set<string>();
  $effect(() => {
    for (const name of group.parts.flatMap((p) => p.stages))
      if (engineOfStage(name) === undefined && name !== TRANSPOSE_STAGE && !asked.has(name)) {
        asked.add(name);
        void eventControls(name).then((c) => (controls = { ...controls, [name]: c }));
      }
  });
  /** The processor whose controls are open, by its part and its place. */
  let opened = $state<string | null>(null);

  const titleOf = (name: string) => {
    const engine = engineOfStage(name);
    return engine !== undefined ? (eventEngineOf(engine)?.label ?? engine) : (pageNamed(name)?.title ?? name.split('/').pop() ?? name);
  };
  const faceOf = (name: string, here: StageValues | undefined) => ({
    params: freeFace(controls[name]!, (c) => {
      const v = here?.[freeKeyOf(c, controls[name]!)];
      return typeof v === 'number' ? v : typeof v === 'string' ? freeValue(c, v) : c.value;
    }),
  });
  function setValues(part: number, n: number, values: StageValues | undefined) {
    const { stages, values: was } = group.parts[part]!;
    onchange(
      withPartStages(
        group,
        part,
        stages,
        stages.map((_, i) => (i === n ? values : was?.[i])),
      ),
    );
  }
  function turned(part: number, n: number, name: string, param: string, x: number | string | boolean) {
    const all = controls[name] ?? [];
    const c = all.find((k) => String(k.index) === param);
    if (c) setValues(part, n, { ...group.parts[part]!.values?.[n], [freeKeyOf(c, all)]: c.choices?.length && typeof x === 'string' ? x : Number(x) });
  }
  function takeOff(part: number, n: number) {
    const { stages, values } = group.parts[part]!;
    opened = null;
    onchange(
      withPartStages(
        group,
        part,
        stages.filter((_, i) => i !== n),
        stages.map((_, i) => values?.[i]).filter((_, i) => i !== n),
      ),
    );
  }

  // what a part's notes may go through: every processor of events, a group while there is depth for one; drums only what
  // moves or joins them, since a processor of cells reads the chords a part plays
  const pick = $derived(
    listPick('group-part', 'A processor for this part', [
      ...(depth + 1 < LAYERS_DEEP ? [{ value: ARRANGE_STAGE, title: 'Arrange', about: 'Split into parts again', kind: 'events' as const, source: 'computer' as const }] : []),
      { value: MERGE_STAGE, title: 'Merge', about: 'One note at a time, or a key struck once', kind: 'events' as const, source: 'computer' as const },
      { value: TRANSPOSE_STAGE, title: 'Transpose', about: 'Its notes moved by semitones', kind: 'events' as const, source: 'computer' as const },
      ...(drums
        ? []
        : everyPage()
            .filter((x): x is ItemPage => isEventProcessor(x as ItemPage) && x.name !== TRANSPOSE_STAGE)
            .sort((a, b) => a.title.localeCompare(b.title))
            .map((x) => pageChoice(x, 'events'))),
    ]),
  );
  function add(part: number, row: PickRow) {
    const id = pick.valueOf(row);
    const { stages, values } = group.parts[part]!;
    const page = pageNamed(id) as ItemPage | undefined;
    const held = page?.engine === 'arrange' ? groupOfPage(page.meta) : id === ARRANGE_STAGE ? newGroup(drums) : undefined;
    const here = held ? groupValues(held) : id === TRANSPOSE_STAGE && drums ? { shift: 0, drums: 'move' } : undefined;
    onchange(withPartStages(group, part, [...stages, held ? ARRANGE_STAGE : id], [...stages.map((_, i) => values?.[i]), here]));
  }
</script>

<div class="group-face" role="group" aria-label="{label}, arranged">
  <!-- (a list, not buttons side by side: four don't fit a part's column) -->
  <label class="by">
    <span class="soft">By</span>
    <select class="ghost small" aria-label="{label}: split by" value={group.by} onchange={(e) => onchange(groupBy(group, e.currentTarget.value as ArrangeBy))}>
      {#each byOptions as b (b.value)}<option value={b.value} title={b.title}>{b.label}</option>{/each}
    </select>
  </label>
  {#if group.by === 'range'}
    <Zones
      label="{label}: split at"
      {zones}
      {edges}
      stops={stops.map((k) => k.at)}
      read={(x) => keyName(nearest(x).note)}
      onmove={(i, x) => onchange(withEdge(group, i, nearest(x).note))}
    >
      <Keys low={span.low} high={span.high} fit={false} height="44px" label="{label}: the keys it splits" onnote={() => {}} />
    </Zones>
  {:else if group.by === 'velocity'}
    <Zones
      label="{label}: split at"
      {zones}
      {edges}
      least={1 / 128}
      read={(x) => String(Math.round(x * 128))}
      onmove={(i, x) => onchange(withEdge(group, i, Math.round(x * 128)))}
    />
  {:else if group.by === 'drum'}
    <div class="drums" role="group" aria-label="{label}: which part each drum goes to">
      {#each struck as key (key)}
        {@const found = group.drums.findIndex((d) => d.includes(key))}
        {@const at = found < 0 ? group.parts.length - 1 : found}
        <button
          type="button"
          class="small drum"
          style:--part={tint(at)}
          title="Goes to part {at + 1}; press for the next"
          aria-label="{drumWords(key)}: part {at + 1}"
          onclick={() => onchange(withDrum(group, key, (at + 1) % group.parts.length))}
        >
          {drumWords(key)}
        </button>
      {/each}
    </div>
  {/if}
  <ol class="group-parts">
    {#each group.parts as p, i (i)}
      <li style:--part={tint(i)} data-group-part={i}>
        <span class="group-head">
          <span class="takes">{group.by === 'copy' ? `copy ${i + 1}` : takes(i)}</span>
          {#if group.parts.length > 2}
            <button type="button" class="ghost icon" aria-label="Take part {i + 1} off {label}" onclick={() => onchange(withoutPart(group, i))}><Icon name="close" /></button>
          {/if}
        </span>
        {#each p.stages as name, n (n)}
          {@const here = p.values?.[n]}
          {@const page = engineOfStage(name) === undefined ? pageNamed(name) : undefined}
          {@const id = `${i}:${n}`}
          <span class="card group-stage" data-event={name}>
            <a href={page && name !== TRANSPOSE_STAGE ? pageHref(page) : undefined}>{titleOf(name)}</a>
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
            {#if name === ARRANGE_STAGE}
              <div class="inner">
                <Self group={groupOf(here)} label="{label}, part {i + 1}" {drums} {range} {struck} depth={depth + 1} onchange={(g) => setValues(i, n, groupValues(g, here))} />
              </div>
            {:else if name === MERGE_STAGE}
              <div class="inner"><MergeFace rules={mergeRulesOf(here)} label="Merge on part {i + 1} of {label}" onchange={(r) => setValues(i, n, { ...here, ...r })} /></div>
            {:else if name === TRANSPOSE_STAGE}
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
        {#if p.stages.length < STAGE_MOST}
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
  .by {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-width: 0;
  }
  .soft {
    font-size: 0.85em;
    color: var(--soft);
  }
  .by select {
    min-width: 0;
  }
  .drums {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }
  .drum {
    border-color: var(--part);
    box-shadow: inset 0 -2px 0 var(--part);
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
  .group-stage {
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
