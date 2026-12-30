<script lang="ts">
  // The wires of a row that go nowhere beside it (decision 207): each by where it goes or comes from, what is plugged in there after it.
  import type { GridEnd, Net } from '../../core/graph';
  import type { NetView } from './view';

  let { list, net, view }: { list: readonly GridEnd[]; net: Net; view: NetView } = $props();
  const plugged = (e: GridEnd) => {
    const jack = net.nodes.find((n) => n.jack && n.id === e.node);
    return (jack && view.plugged?.(jack)) || [];
  };
</script>

<span class="ends">
  {#each list as e (`${e.side} ${e.node} ${e.row}`)}
    <span class="end {e.kind}" class:unheard={!view.heard(e.when)} data-end="{e.side}:{e.node}/{e.row}">
      <span class="way" role="img" aria-label={e.side === 'in' ? 'from' : 'to'}>{e.side === 'in' ? '←' : '→'}</span>
      {e.label}{#each plugged(e) as p, i (i)}<span class="plugged">{i ? ', ' : ' '}{p.title}</span>{/each}
    </span>
  {/each}
</span>

<style>
  .ends {
    display: grid;
    gap: 3px;
    padding: 6px 0;
  }
  .end {
    font: 11px var(--mono);
    color: var(--soft);
  }
  .plugged {
    color: var(--faint);
  }
  .way {
    color: var(--c, var(--text));
  }
  .end:is(.notes, .channel) {
    --c: var(--k-static);
  }
  .end:is(.clock, .transport) {
    --c: var(--look);
  }
  .end:is(.midi, .controls, .data, .network) {
    --c: var(--k-transform);
  }
  .end.unheard {
    opacity: 0.45;
  }
</style>
