<script lang="ts">
  // A node of a setup's graph (decision 049): a device, or the computer, plugged in or not; its handles take a route
  // drawn out of it (the right) into another (the left), when the setup is a page to add it to.
  import { Handle, Position, type Node, type NodeProps } from '@xyflow/svelte';

  type Data = { title: string; sub: string; online: boolean; href?: string };
  let { data, isConnectable }: NodeProps<Node<Data, 'device'>> = $props();
</script>

<div class="node" class:on={data.online}>
  <Handle type="target" position={Position.Left} {isConnectable} title="Into {data.title}" />
  <span class="led" title={data.online ? 'plugged in' : 'not plugged in'}></span>
  <span class="text">
    {#if data.href}<a class="title nodrag" href={data.href}>{data.title}</a>{:else}<span class="title">{data.title}</span>{/if}
    {#if data.sub}<span class="sub">{data.sub}</span>{/if}
  </span>
  <Handle type="source" position={Position.Right} {isConnectable} title="Out of {data.title}" />
</div>

<style>
  .node {
    display: flex;
    gap: 0.55rem;
    align-items: center;
    min-width: 10rem;
    max-width: 14rem;
    padding: 0.55rem 0.8rem;
    background: var(--panel);
    border: 1px solid var(--line-strong);
    border-radius: 8px;
    color: var(--text);
  }
  .node:not(.on) {
    border-style: dashed;
    color: var(--soft);
  }
  .led {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--faint);
  }
  .on .led {
    background: var(--ok);
    box-shadow: 0 0 6px var(--ok);
  }
  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .title {
    color: inherit;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sub {
    font-size: var(--fs-xs);
    color: var(--soft);
  }
</style>
