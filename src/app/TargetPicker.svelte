<script lang="ts">
  // Where notes are heard, chosen (decision 068): the targets declared now in the shared chooser (decision 154), searched
  // and filtered by what they belong to (each device's voices, this computer's instruments of cells and its synth) and
  // by what they play (their tags: bass, pad, drums), those that fit the part first; what the one chosen is in a line,
  // and, for one the app renders or synthesises, the output it is heard through, chosen here as a device's "Play
  // through it" chooses it (decision 046).
  import Chooser, { type ChooserItem } from '../ui/Chooser.svelte';
  import OutputPicker from './OutputPicker.svelte';
  import type { AuditionTarget } from './targets.svelte';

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

  const items = $derived(
    targets.map((t): ChooserItem => ({
      id: t.id,
      label: t.label,
      group: t.group,
      // (a device's voice says what it is; an instrument of cells says it by its tags, every one rendered alike)
      ...(t.about && t.kind !== 'cells' ? { detail: t.about } : {}),
      tags: [...new Set([...(t.tags ?? []), ...(t.role === 'drums' ? ['drums'] : t.role === 'passed' ? ['passed on'] : []), ...(t.kind === 'cells' ? ['cells'] : [])])],
    })),
  );
  const rendered = $derived(!!chosen && chosen.kind !== 'midi');
</script>

<span class="picker" class:compact>
  {#if showLabel}<span class="label">{label}</span>{/if}
  <Chooser
    {items}
    value={chosen?.id}
    {label}
    {compact}
    {suggested}
    suggestedLabel="Fits this part"
    search="Search instruments and voices"
    onchoose={(id) => {
      const t = targets.find((x) => x.id === id);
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
