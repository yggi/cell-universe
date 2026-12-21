<script lang="ts">
  // A choice from a list that changes, as a select would be, picked in the window (decision 191 step 4):
  // what is chosen said on a button, the list found, faceted and grouped in Pick.
  import { PickButton } from '../ui/pick';
  import { listPick, type ListChoice } from './pick.svelte';

  let {
    choices,
    value,
    label,
    none = 'Choose',
    onchoose,
    disabled = false,
    title,
    class: cls = 'ghost small',
    scope = 'list',
  }: {
    /** What may be chosen; a value of '' is the choice of none. */
    choices: readonly ListChoice[];
    /** What is chosen, its value. */
    value: string | undefined;
    /** Its accessible name, the window's too. */
    label: string;
    /** What it says while nothing listed is chosen. */
    none?: string | undefined;
    onchoose: (value: string) => void;
    disabled?: boolean | undefined;
    title?: string | undefined;
    class?: string | undefined;
    /** The id the window's scope is known by. */
    scope?: string | undefined;
  } = $props();

  const pick = $derived(listPick(scope, label, choices));
</script>

<PickButton chosen={pick.titleOf(value, none)} {label} {title} {disabled} class={cls} scope={pick.scope} search={pick.search} onpick={(r) => onchoose(pick.valueOf(r))} />
