<script lang="ts">
  // What this computer plays of a Circuit patch (decision 226): how many of its parameters as the patch has them, and by
  // reason, what is left out and what is approximated, as its editor stands; its text of cells folded below.
  import { byReason, circuitCells, PATCH_EDITOR, PATCH_FIELDS, type Unheld } from '../../../core';

  let { body }: { body: Uint8Array } = $props();

  const made = $derived(circuitCells(body));
  /** A parameter by its group and its name, as the editor below says them: `Oscillator 1 Density`. */
  const NAMES = new Map(
    PATCH_EDITOR.flatMap((p) => p.groups.flatMap((g) => g.fields.map((f) => [f.id, `${p.id === 'matrix' ? `Mod ${g.label}` : g.label} ${f.label.toLowerCase()}`] as const))),
  );
  /** A mod slot's four fields, or a macro's assignments, as the one thing they are. */
  const named = (fields: readonly string[]) => [
    ...new Set(
      fields.map((f) => {
        const [group = '', ...rest] = f.split('.');
        if (group.startsWith('macro')) return `Macro ${group.slice(5)}`;
        return group.startsWith('mod') && fields.includes(`${group}.destination`) ? `Mod ${group.slice(3)}` : (NAMES.get(f) ?? rest.join('.'));
      }),
    ),
  ];
  const sets = $derived<readonly (readonly [string, readonly Unheld[]])[]>([
    ['Left out', made.dropped],
    ['Approximated', made.approximated],
  ]);
</script>

<details class="rendition">
  <summary>
    Played on this computer as an approximation:
    {made.dropped.length ? `${made.dropped.length} of its ${PATCH_FIELDS.length} parameters left out` : 'none of its parameters left out'}, {made.approximated.length} approximated
  </summary>
  {#each sets as [title, list] (title)}
    {#if list.length}
      <h4>{title}</h4>
      <ul>
        {#each byReason(list) as r (r.why)}<li><b>{named(r.fields).join(', ')}</b>: {r.why}</li>{/each}
      </ul>
    {/if}
  {/each}
  <p class="soft">Its curves come from documents and a guess, not from a Circuit; nothing here has been compared with one.</p>
  <details>
    <summary class="soft">Its text of cells</summary>
    <pre>{made.text}</pre>
  </details>
</details>

<style>
  .rendition {
    font-size: 0.85rem;
  }
  summary {
    cursor: pointer;
  }
  h4 {
    margin: 0.6rem 0 0.2rem;
    font-size: inherit;
  }
  ul {
    margin: 0;
    padding-left: 1.1rem;
  }
  p {
    margin: 0.6rem 0;
  }
  .soft {
    color: var(--soft);
  }
  pre {
    max-height: 20rem;
    overflow: auto;
    font-family: var(--mono);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
