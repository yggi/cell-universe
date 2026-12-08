<script lang="ts">
  // What a tap on a rail makes along a span (cell-universe decisions 104 and 110): its first `near` acting on its start,
  // its last on its end, the middle between: on the level rail a fade in, a gain and a fade out, on the time rail a trim,
  // a chop and a trim. Each zone's word in its middle and a faint line where it turns; one word where the span is narrow.
  let {
    x0,
    x1,
    words,
    near = 0.25,
    one,
  }: {
    /** The span on the rail, px. */
    x0: number;
    x1: number;
    /** What a tap makes near its start, between, and near its end. */
    words: readonly [string, string, string];
    /** The share of the span either end acts on that end. */
    near?: number;
    /** Said alone where the three would not fit. */
    one?: string;
  } = $props();
</script>

{#if x1 - x0 > 200}
  <span class="hints" aria-hidden="true" style:left="{x0}px" style:width="{x1 - x0}px">
    <i style:left="{(near / 2) * 100}%">{words[0]}</i>
    <b style:left="{near * 100}%"></b>
    <i style:left="50%">{words[1]}</i>
    <b style:left="{(1 - near) * 100}%"></b>
    <i style:left="{(1 - near / 2) * 100}%">{words[2]}</i>
  </span>
{:else if x1 - x0 > 100 && one}
  <span class="hints" aria-hidden="true" style:left="{x0}px" style:width="{x1 - x0}px"><i style:left="50%">{one}</i></span>
{/if}

<style>
  .hints {
    position: absolute;
    top: 0;
    bottom: 0;
    pointer-events: none;
    font: 500 10px/1 var(--cell-ui-sans);
    color: var(--cell-ui-faint);
  }
  i {
    position: absolute;
    top: 50%;
    transform: translate(-50%, -50%);
    font-style: normal;
    white-space: nowrap;
  }
  b {
    position: absolute;
    top: 25%;
    bottom: 25%;
    border-left: 1px dashed var(--cell-ui-line);
  }
</style>
