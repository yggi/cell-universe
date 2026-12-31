<script lang="ts">
  // Where notes are heard, chosen (decision 068): the targets declared now in the pick window (decision 191, in place of
  // decision 154's chooser), found and faceted by what they belong to (each device's voices, this computer's instruments
  // of cells and its synth) and by what they play (their tags: bass, pad, drums), those that fit the part first; what the one chosen is in a line,
  // and, for one the app renders or synthesises, the output it is heard through, chosen here as a device's "Play
  // through it" chooses it (decision 046).
  import { PickButton } from '../ui/pick';
  import OutputPicker from './OutputPicker.svelte';
  import { listPick } from './pick.svelte';
  import { offered, type AuditionTarget } from './targets.svelte';

  let {
    targets,
    chosen,
    onchoose,
    label = 'Through',
    compact = false,
    withOutput = true,
    suggested = [],
    showLabel = true,
  }: {
    targets: readonly AuditionTarget[];
    chosen?: AuditionTarget;
    onchoose: (t: AuditionTarget) => void;
    label?: string;
    compact?: boolean;
    /** Whether a rendered target shows the output it is heard on here; off where it is shown once for many. */
    withOutput?: boolean;
    /** The targets that fit what is played, by id: shown first. */
    suggested?: readonly string[];
    showLabel?: boolean;
  } = $props();

  // (those that fit the part a group of their own, first; each else under what it belongs to)
  const pick = $derived(
    listPick(
      'voice',
      label,
      [...offered(targets, chosen?.id)]
        .sort((a, b) => Number(suggested.includes(b.id)) - Number(suggested.includes(a.id)))
        .map((t) => ({
          value: t.id,
          title: t.label,
          group: suggested.includes(t.id) ? 'Fits this part' : t.group,
          // (a device's voice says what it is; an instrument of cells says it by its tags, every one rendered alike)
          ...(t.about && t.kind !== 'cells' ? { about: t.about } : {}),
          tags: [...new Set([...(t.tags ?? []), ...(t.role === 'drums' ? ['drums'] : t.role === 'passed' ? ['passed on'] : []), ...(t.kind === 'cells' ? ['cells'] : [])])],
          kind: 'voice' as const,
        })),
    ),
  );
  const rendered = $derived(!!chosen && chosen.kind !== 'midi');
</script>

<span class="picker" class:compact>
  {#if showLabel}<span class="label">{label}</span>{/if}
  <PickButton
    chosen={pick.titleOf(chosen?.id, 'Choose a voice')}
    {label}
    title={chosen ? `${chosen.group}: ${chosen.label}` : undefined}
    class="ghost small voice-pick"
    scope={pick.scope}
    search={pick.search}
    onpick={(r) => {
      const t = targets.find((x) => x.id === pick.valueOf(r));
      if (t) onchoose(t);
    }}
  />
  {#if rendered && withOutput}<OutputPicker />{/if}
  {#if chosen?.about && !compact}<span class="about soft">{chosen.about}</span>{/if}
</span>

<style>
  .picker {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.8rem;
    align-items: center;
    min-width: 0;
  }
  .about {
    flex-basis: 100%;
    font-size: 0.8rem;
  }
  .soft {
    color: var(--soft);
  }
</style>
