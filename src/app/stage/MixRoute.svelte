<script lang="ts">
  // Where a strip is mixed into (decision 193 step 5): the play's mixer, a group of its parts, or a new one with another.
  import { canGroup, groupTakes, groupTogether, groupsAround, mixGroupsOf, putInGroup, type Performance } from '../../core';

  let {
    play,
    name,
    label,
    names,
    base = 'Group',
    onchange,
  }: {
    play: Performance;
    /** The strip's part or group, by its name in the mix. */
    name: string;
    label: string;
    /** Every part mixed here, by its name in the mix and in words. */
    names: readonly { readonly name: string; readonly label: string }[];
    /** What a new group with another is called. */
    base?: string | ((other: string) => string);
    onchange: (p: Performance) => void;
  } = $props();

  const groups = $derived(mixGroupsOf(play));
  const at = $derived(groupsAround(groups, name)[0]?.name ?? '');
  const into = $derived(groups.filter((g) => g.name === at || groupTakes(play, g.name, name)));
  // (two alone together in one group are that group already)
  const alone = $derived(groups.find((g) => g.name === at)?.parts.length === 2);
  const withs = $derived(alone ? [] : [...names, ...groups.map((g) => ({ name: g.name, label: g.name }))].filter((x) => canGroup(play, name, x.name)));

  function choose(value: string) {
    if (!value.startsWith('with:')) return onchange(putInGroup(play, name, value.slice(5) || undefined));
    const other = value.slice(5);
    onchange(
      groupTogether(
        play,
        name,
        other,
        names.map((x) => x.name),
        typeof base === 'string' ? base : base(other),
      ),
    );
  }
</script>

{#if into.length || withs.length}
  <select
    class="ghost small route"
    aria-label="{label}: mixed into"
    title="Where it is mixed: the play’s mixer, or a group with processors and a strip of its own"
    value="into:{at}"
    onchange={(e) => {
      const { value } = e.currentTarget;
      // (it shows where it is, whatever was asked, until it is there)
      e.currentTarget.value = `into:${at}`;
      choose(value);
    }}
  >
    <option value="into:">→ Mixer</option>
    {#each into as g (g.name)}<option value="into:{g.name}">→ {g.name}</option>{/each}
    {#if withs.length}<optgroup label="A new group with">
        {#each withs as x (x.name)}<option value="with:{x.name}">{x.label}</option>{/each}
      </optgroup>{/if}
  </select>
{/if}

<style>
  .route {
    max-width: 100%;
    min-width: 0;
    font-size: 0.75rem;
    color: var(--soft);
  }
</style>
