<script lang="ts">
  // A node of a setup's graph (decisions 051 and 053, cell-universe#80): a device, or the computer, plugged in or not,
  // with its jacks' streams as anchors, each in its signal's colour: a device's inputs on its left, its USB cable and
  // its outputs on its right; the computer's USB and its own audio interfaces all on its left, the side its devices
  // stand on. On a setup's page a route is drawn from an output to an input that carries the same. Its part in the
  // setup's clock is a badge under its head (decision 095), the leader's beating while the clock runs.
  import { Handle, Position, type Node, type NodeProps } from '@xyflow/svelte';
  import { HEAD, ROW, type ClockRole, type DevicePage, type Driver, type Found } from '../../core';
  import DeviceIcon from '../item/DeviceIcon.svelte';

  type Row = { key: string; label: string; signal: string; title: string; connectable: boolean; source: boolean };
  type Data = {
    title: string;
    sub: string;
    online: boolean;
    driver?: Driver | undefined;
    page?: DevicePage | undefined;
    found?: Found | undefined;
    href?: string | undefined;
    left: Row[];
    right: Row[];
    clock?: ClockRole | undefined;
    beat?: number | undefined;
  };
  let { data }: NodeProps<Node<Data, 'device'>> = $props();
  const height = $derived(HEAD + ROW * Math.max(data.left.length, data.right.length));
  const top = (i: number) => HEAD + ROW * i + ROW / 2;
</script>

<div class="node" class:on={data.online} style="height: {height}px">
  <div class="head">
    <DeviceIcon driver={data.driver} page={data.page} found={data.found} online={data.online} height={30} />
    <span class="text">
      {#if data.href}<a class="title nodrag" href={data.href}>{data.title}</a>{:else}<span class="title">{data.title}</span>{/if}
      {#if data.sub}<span class="sub">{data.sub}</span>{/if}
    </span>
    {#if data.clock}<span
        class="role {data.clock.role}"
        class:ticking={!!data.beat && data.clock.role !== 'waits'}
        style={data.beat ? `animation-duration: ${data.beat}ms` : undefined}
        title="Its part in the setup's clock"
      >
        {data.clock.words}
      </span>{/if}
  </div>
  {#each data.left as r, i (r.key)}
    <Handle
      type={r.source ? 'source' : 'target'}
      id={r.key}
      position={Position.Left}
      isConnectable={r.connectable}
      class="sig-{r.signal}"
      style="top: {top(i)}px"
      title={r.title}
    />
    <span class="row in" class:usb={r.signal === 'usb'} style="top: {top(i)}px" title={r.title}>{r.label}</span>
  {/each}
  {#each data.right as r, i (r.key)}
    <Handle
      type={r.source ? 'source' : 'target'}
      id={r.key}
      position={Position.Right}
      isConnectable={r.connectable}
      class="sig-{r.signal}"
      style="top: {top(i)}px"
      title={r.title}
    />
    <span class="row out" class:usb={r.signal === 'usb'} style="top: {top(i)}px" title={r.title}>{r.label}</span>
  {/each}
  <!-- where a wire with no jack of its own ends: hidden, never drawn from -->
  <Handle type="target" position={Position.Left} isConnectable={false} class="bare" style="top: {HEAD / 2}px" />
  <Handle type="source" position={Position.Right} isConnectable={false} class="bare" style="top: {HEAD / 2}px" />
</div>

<style>
  .role {
    position: absolute;
    top: -0.65rem;
    right: 0.5rem;
    font: var(--fs-xs) var(--mono);
    padding: 0 0.35rem;
    border-radius: var(--radius);
    border: 1px solid var(--line);
    background: var(--panel);
    color: var(--soft);
    white-space: nowrap;
  }
  .role.leads,
  .role.follows {
    color: var(--accent);
    border-color: var(--accent);
  }
  .role.waits {
    color: var(--warn);
    border-color: var(--warn);
  }
  .role.ticking {
    animation: beat 500ms ease-out infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .role.ticking {
      animation: none;
    }
  }
  @keyframes beat {
    from {
      background: var(--accent-soft);
    }
    to {
      background: var(--panel);
    }
  }
  .node {
    position: relative;
    width: 250px;
    background: var(--panel);
    border: 1px solid var(--line-strong);
    border-radius: 8px;
    color: var(--text);
  }
  .node:not(.on) {
    border-style: dashed;
    color: var(--soft);
  }
  .head {
    display: flex;
    gap: 0.55rem;
    align-items: center;
    height: 44px;
    padding: 0 0.8rem;
    border-bottom: 1px solid var(--line);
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
  .row {
    position: absolute;
    max-width: 118px;
    transform: translateY(-50%);
    font-size: 10.5px;
    line-height: 1;
    color: var(--soft);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .row.in {
    left: 10px;
  }
  .row.out {
    right: 10px;
    text-align: right;
  }
  .node :global(.svelte-flow__handle) {
    width: 9px;
    height: 9px;
    border: 2px solid var(--panel);
  }
  .node :global(.svelte-flow__handle.bare) {
    opacity: 0;
    pointer-events: none;
  }
  .node :global(.sig-audio) {
    background: var(--accent);
  }
  .node :global(.sig-midi) {
    background: var(--k-static);
  }
  .node :global(.sig-clock) {
    background: var(--k-transform);
  }
  .row.usb {
    font-family: var(--mono);
    color: var(--text);
  }
  .node :global(.sig-usb) {
    background: var(--text);
    border-radius: 2px;
  }
  .node :global(.sig-storage),
  .node :global(.sig-network) {
    background: var(--faint);
  }
</style>
