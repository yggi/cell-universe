<script lang="ts">
  // What a node of a setup says at its foot (cell-universe#282): the settings the setup gives its device (its loads in
  // order, its jacks' modes, the controls bound, decisions 055, 074 and 129), what each of its parts holds now (074, 153),
  // and at the computer's its chains, a line each (184), else its patch's crossings, each with its channel (095, 106).
  // Past `SETTINGS_SHOWN` lines the rest fold into a link to where they are all listed.
  type Line = { readonly kind: string; readonly words: string; readonly edited?: boolean };
  let { lines, more, href, title }: { lines: readonly Line[]; more: number; href?: string | undefined; title: string } = $props();
</script>

<div class="settings" aria-label={title}>
  {#each lines as l, i (i)}
    <span class="line {l.kind}" title={l.words}>
      {l.words}{#if l.edited}<em> edited</em>{/if}
    </span>
  {/each}
  {#if more}{#if href}<a class="more nodrag" {href}>{more} more…</a>{:else}<span class="more">{more} more</span>{/if}{/if}
</div>

<style>
  .settings {
    padding: 4px 12px;
    display: flex;
    flex-direction: column;
    font-size: 10.5px;
    line-height: 16px;
    color: var(--soft);
  }
  .line {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .line::before {
    display: inline-block;
    width: 1.1em;
    font-family: var(--mono);
    color: var(--faint);
  }
  .line.load::before {
    content: '↻';
  }
  .line.mode::before {
    content: '⇋';
  }
  .line.control::before {
    content: '◎';
  }
  .line.holds::before {
    content: '●';
  }
  .line.patch::before {
    content: '→';
  }
  .line.chain::before {
    content: '⛓';
  }
  .line.warned {
    color: var(--warn);
  }
  .line.holds {
    color: var(--text);
  }
  em {
    color: var(--warn);
    font-style: normal;
  }
  .more {
    font-size: 10px;
  }
</style>
