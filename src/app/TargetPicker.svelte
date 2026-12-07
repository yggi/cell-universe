<script lang="ts">
  // Where notes are heard, chosen (decision 068): the targets declared now by what they belong to (each device's voices,
  // cells' instruments, this browser), what the one chosen is in a line, and, for one the app renders or synthesises, the
  // output it is heard through, chosen here as a device's "Play through it" chooses it (decision 046).
  import OutputPicker from './OutputPicker.svelte';
  import { grouped, type AuditionTarget } from './targets.svelte';

  let {
    targets,
    chosen,
    onchoose,
    label = 'Through',
    compact = false,
    withOutput = true,
  }: {
    targets: readonly AuditionTarget[];
    chosen?: AuditionTarget;
    onchoose: (t: AuditionTarget) => void;
    label?: string;
    compact?: boolean;
    /** Whether a rendered target shows the output it is heard on here; off where it is shown once for many. */
    withOutput?: boolean;
  } = $props();

  const groups = $derived(grouped(targets));
  const rendered = $derived(!!chosen && chosen.kind !== 'midi');
</script>

<span class="picker" class:compact>
  <label>
    <span class="label">{label}</span>
    <select
      value={chosen?.id ?? ''}
      onchange={(e) => {
        const t = targets.find((x) => x.id === e.currentTarget.value);
        if (t) onchoose(t);
      }}
      aria-label={label}
    >
      {#each groups as g (g.group)}
        <optgroup label={g.group}>
          {#each g.targets as t (t.id)}
            <option value={t.id} title={t.about}>{t.label}{t.role === 'drums' ? ' · drums' : t.role === 'passed' ? ' · passed on' : ''}</option>
          {/each}
        </optgroup>
      {/each}
    </select>
  </label>
  {#if rendered && withOutput}<OutputPicker />{/if}
  {#if chosen?.about && !compact}<span class="about soft">{chosen.about}</span>{/if}
</span>

<style>
  .picker {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.8rem;
    align-items: center;
  }
  select {
    width: auto;
    max-width: 16rem;
  }
  label {
    display: inline-flex;
    gap: 0.35rem;
    align-items: center;
  }
  .about {
    flex-basis: 100%;
    font-size: 0.8rem;
  }
  .soft {
    color: var(--soft);
  }
</style>
