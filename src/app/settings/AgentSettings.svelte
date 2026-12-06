<script lang="ts">
  // The link to an agent's bridge (decision 057): its port and code, kept in this browser, where it stands, and how a
  // person starts the bridge from their agent.
  import { BRIDGE_PORT } from '../../core';
  import { agent } from '../agent.svelte';

  let port = $state(agent.port);
  let code = $state(agent.code);

  const SAYS = {
    off: 'Not linked.',
    waiting: 'Waiting for the bridge: the agent starts it, so it runs while the agent does.',
    linked: 'Linked: the agent can use this tab’s tools.',
    refused: 'The bridge refused this code, or stopped. The agent’s cell_universe_status says the code it wants.',
    replaced: 'Another tab took the link.',
  } as const;
  const valid = $derived(Number.isInteger(port) && port > 0 && port < 65536 && code.trim().length >= 8);
</script>

<div class="row">
  <span class="label">Link to an agent</span>
  <div class="how">
    <label>Port <input type="number" min="1" max="65535" bind:value={port} style="width: 6.5rem" /></label>
    <label>Code <input type="text" bind:value={code} placeholder="abcd-2345" autocomplete="off" spellcheck="false" style="width: 9rem" /></label>
    {#if agent.on}
      <button class="ghost" onclick={() => agent.stop()}>Unlink</button>
      <button class="ghost" disabled={!valid} onclick={() => agent.start(port, code)}>Link again</button>
    {:else}
      <button disabled={!valid} onclick={() => agent.start(port, code)}>Link</button>
    {/if}
  </div>
</div>
<p class="soft" aria-live="polite">
  {SAYS[agent.state]}
  {#if agent.state === 'linked' && agent.calls}It has answered {agent.calls} call{agent.calls === 1 ? '' : 's'}, the last {agent.last}.{/if}
</p>
<p class="soft">
  The agent starts the bridge from a clone of cell-universe: in Claude Code, <code>claude mcp add cell-universe -- node /path/to/cell-universe/tools/mcp/bridge.mjs</code>; in
  Claude Desktop, the same command under <code>mcpServers</code>. Its port is {BRIDGE_PORT}, and its code is kept in <code>~/.config/cell-universe/bridge.json</code>. Chrome may
  ask whether this page may reach apps on this device: allow it. The agent reads the library and the devices; whatever it changes is asked or undone here, as your own actions are.
</p>

<style>
  .row {
    display: grid;
    grid-template-columns: minmax(12rem, 1fr) minmax(14rem, 1.2fr);
    gap: 0.5rem 1rem;
    align-items: center;
    padding: 0.6rem 0;
    border-top: 1px solid var(--line);
  }
  .label {
    font-weight: 600;
  }
  .how {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
  }
  label {
    display: inline-flex;
    gap: 0.35rem;
    align-items: center;
  }
  @media (max-width: 640px) {
    .row {
      grid-template-columns: 1fr;
    }
  }
</style>
