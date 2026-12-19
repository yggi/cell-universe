<script lang="ts">
  // What hangs under a node of a setup's graph and moves with it (cell-universe#282): the settings the setup gives its
  // device (its loads in order, its jacks' modes, the controls bound, decisions 055, 074 and 129), what each of its parts
  // holds now (074, 153), and under the computer its chains, a line each (184), else its patch's crossings, each with its channel (095, 106). Past
  // `SETTINGS_SHOWN` lines the rest fold into a link to where they are all listed.
  import type { Node, NodeProps } from '@xyflow/svelte';

  type Line = { readonly kind: string; readonly words: string; readonly edited?: boolean };
  type Data = { lines: readonly Line[]; more: number; href?: string | undefined; title: string; width?: number | undefined };
  let { data }: NodeProps<Node<Data, 'settings'>> = $props();
</script>

<div class="settings" aria-label={data.title} style:width="{data.width ?? 250}px">
  {#each data.lines as l, i (i)}
    <span class="line {l.kind}" title={l.words}>
      {l.words}{#if l.edited}<em> edited</em>{/if}
    </span>
  {/each}
  {#if data.more}{#if data.href}<a class="more nodrag" href={data.href}>{data.more} more…</a>{:else}<span class="more">{data.more} more</span>{/if}{/if}
</div>

<style>
  .settings {
    position: relative;
    box-sizing: border-box;
    padding: 4px 8px;
    border: 1px dashed var(--line-strong);
    border-radius: 6px;
    background: color-mix(in srgb, var(--panel) 85%, transparent);
    display: flex;
    flex-direction: column;
    font-size: 10.5px;
    line-height: 16px;
    color: var(--soft);
  }
  /* the stem that ties it to its device above */
  .settings::before {
    content: '';
    position: absolute;
    top: -9px;
    left: 24px;
    height: 8px;
    border-left: 1px dashed var(--line-strong);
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
