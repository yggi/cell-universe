<script lang="ts">
  // A device's outside (decision 214, after 177 and 207): the device in its setup, its jacks and what each is joined to,
  // as a net, the setup's own with this device's cables alone, or as a grid, a line a jack, where a cable is put on it
  // or taken off. The setup is the loaded one where it holds the device, else what is plugged in now; a cable is
  // always the loaded one's, written to it with an Undo.
  import { isHost, SIGNAL_NAMES, SIGNALS, stateOf, type Anchor, type DevicePage, type Node, type Wire, type WireState } from '../../core';
  import { Expand, Segmented } from '@yggi/cell-ui/ui';
  import { clocks } from '../clock.svelte';
  import { devices } from '../devices.svelte';
  import { endOf, isHostDevice } from '../host-page';
  import Icon from '../Icon.svelte';
  import { keepText, keptText } from '../kept';
  import { hrefOf, pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import SetupGraph from '../setups/SetupGraph.svelte';
  import { setups } from '../setups.svelte';
  import NoSetup from './NoSetup.svelte';
  import { cableOf, joinable, otherEnd, outsideOf } from './outside';

  let { page }: { page: DevicePage } = $props();

  const VIEWS = [
    { value: 'net', label: 'Net', title: 'The device and what its cables lead to' },
    { value: 'grid', label: 'Grid', title: 'A line a jack: what is on it, a cable put on or taken off' },
  ] as const;
  type As = (typeof VIEWS)[number]['value'];
  const key = $derived(`device-outside.${page.name}`);
  let looked = $state<Record<string, As>>({});
  const as = $derived<As>(looked[key] ?? (keptText(key) === 'grid' ? 'grid' : 'net'));
  function look(v: As) {
    looked[key] = v;
    keepText(key, v === 'net' ? undefined : v);
  }

  let large = $state(false);
  const id = $derived(endOf(page));
  const loaded = $derived((void session.library, setups.loadedPage()));
  // (one with no port here says by which cable it is reached, decision 213)
  const reach = $derived(isHostDevice(page) ? undefined : devices.reach(page, 'to'));
  const around = $derived.by(() => {
    void [session.library, devices.found, devices.audio];
    return setups.around(id);
  });
  // (a device in no setup and not plugged in stands alone with its jacks)
  const whole = $derived.by(() => {
    void [devices.found, devices.audio];
    const s = around.setup;
    return setups.graph(isHost(id) || s.devices.includes(id) ? s : { ...s, devices: [...s.devices, id] });
  });
  const outside = $derived(outsideOf(whole.nodes, whole.wires, id));
  const me = $derived(outside.nodes.find((n) => n.id === id));
  const plugged = $derived.by(() => {
    void [devices.found, devices.audio];
    return setups.plugged();
  });
  const online = (n: string) => isHost(n) || plugged.midi(n) || plugged.audioIn(n) || plugged.audioOut(n);
  const wireState = (w: Wire): WireState => stateOf(w, plugged, setups.checks[w.key]);
  const clock = $derived(setups.clock(around.setup, whole));
  const said = (s: string) => (SIGNAL_NAMES as Readonly<Record<string, string>>)[s] ?? s;
  const title = (n: string) => (isHost(n) ? 'This computer' : setups.title(n));

  // the grid: a line a jack and a way, its USB cable's one line
  type Line = { key: string; label: string; way: string; signal: string; anchor?: Anchor; wires: readonly Wire[] };
  const lines = $derived.by((): Line[] => {
    const wires = outside.wires;
    const usb = wires.filter((w) => w.via === 'usb');
    const jacks = (me?.anchors ?? [])
      .filter((a) => !a.jack.usb)
      .map((a) => ({
        key: a.key,
        label: a.label,
        way: a.stream.direction,
        signal: said(a.stream.signal),
        // (what no setup's cable carries, a card or a network, is only said)
        ...((SIGNALS as readonly string[]).includes(a.stream.signal) ? { anchor: a } : {}),
        wires: wires.filter((w) => w.via === 'cable' && (a.stream.direction === 'out' ? w.from === id && w.out === a.key : w.to === id && w.in === a.key)),
      }));
    const told = new Set(jacks.flatMap((j) => j.wires.map((w) => w.key)));
    const loose = wires.filter((w) => w.via === 'cable' && !told.has(w.key));
    return [
      ...(usb.length ? [{ key: 'usb', label: 'USB', way: '', signal: 'USB', wires: usb }] : []),
      ...jacks,
      ...(loose.length ? [{ key: 'loose', label: 'By no jack known', way: '', signal: '', wires: loose }] : []),
    ];
  });
  /** What a line's wires lead to, each once: its USB cable's every signal in one. */
  const joined = (l: Line) => {
    const by = new Map<string, Wire[]>();
    for (const w of l.wires) by.set(l.key === 'usb' ? otherEnd(w, id) : w.key, [...(by.get(l.key === 'usb' ? otherEnd(w, id) : w.key) ?? []), w]);
    return [...by].map(([k, ws]) => {
      const w = ws[0]!;
      const other = otherEnd(w, id);
      const there = outside.nodes.find((n) => n.id === (w.from === id ? w.to : w.from));
      const at = there?.anchors.find((a) => a.key === (w.from === id ? w.in : w.out));
      const own = w.route && loaded?.routes.find((r) => same(r, w.route!));
      const p = session.library?.pages.get(other);
      return {
        key: k,
        other: title(other),
        href: isHost(other) ? hrefOf('devices', 'computer') : p && pageHref(p),
        words: l.key === 'usb' ? [...new Set(ws.map((x) => SIGNAL_NAMES[x.signal]))].join(', ') : (at?.label ?? ''),
        state: wireState(w),
        route: own,
      };
    });
  };
  const same = (a: object, b: object) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

  // where a cable may lead: every device the library keeps and this computer's interfaces, those of the setup first
  const everywhere = $derived.by((): readonly Node[] => {
    void [session.library, devices.found, devices.audio];
    if (!loaded) return [];
    const here = setups.folded(loaded).setup;
    return setups.graph({ ...here, devices: [...new Set([...here.devices, ...devices.pages().map((d) => d.name)])].filter((n) => !isHost(n)) }).nodes;
  });
  function put(at: Anchor, to: string) {
    const [node, anchor] = JSON.parse(to) as [string, string];
    const there = everywhere.find((n) => n.id === node);
    const end = there?.anchors.find((a) => a.key === anchor);
    const mine = everywhere.find((n) => n.id === id);
    if (loaded && there && end && mine) void setups.addRoute(loaded, cableOf({ node: mine, anchor: at }, { node: there, anchor: end }));
  }
</script>

<div class="over">
  <Segmented small label="How its cables are drawn" options={VIEWS} value={as} onchange={look} />
  <p class="soft small">
    {#if around.page}In <a href={pageHref(around.page)}>{around.page.title}</a>, the setup the app runs on.
    {:else if loaded}Plugged in now: not in <a href={pageHref(loaded)}>{loaded.title}</a> yet.
    {:else}Plugged in now.{/if}
    {#if reach}Reached through {reach.at}.{/if}
  </p>
</div>
{#snippet drawn()}
  {#if as === 'net'}
    <SetupGraph
      nodes={outside.nodes}
      wires={outside.wires}
      stateOf={wireState}
      {online}
      {title}
      checking={setups.checking}
      selected={null}
      onselect={() => {}}
      clocked={clock.carries}
      ticking={!!clocks.run || !!clocks.leading()?.running}
      subject={id}
    />
  {:else}
    <div class="grid">
      <table aria-label="Its jacks">
        <thead><tr><th>Jack</th><th>Carries</th><th>Joined to</th><th></th></tr></thead>
        <tbody>
          {#each lines as l (l.key)}
            <tr data-jack={l.key}>
              <th scope="row">{l.label}</th>
              <td class="soft">{l.signal}{l.way ? ` ${l.way}` : ''}</td>
              <td>
                {#each joined(l) as j (j.key)}
                  <span class="end" data-state={j.state}>
                    {#if j.href}<a href={j.href}>{j.other}</a>{:else}{j.other}{/if}{#if j.words}<span class="soft">&nbsp;· {j.words}</span>{/if}
                    {#if j.route}{@const r = j.route}<button
                        type="button"
                        class="ghost icon"
                        aria-label="Take the cable to {j.other} off {l.label}"
                        title="Take the cable off"
                        disabled={session.busy}
                        onclick={() => loaded && void setups.removeRoute(loaded, r)}
                      >
                        <Icon name="close" size="0.8em" />
                      </button>{/if}
                  </span>
                {:else}<span class="soft">nothing</span>{/each}
              </td>
              <td class="put">
                {#if l.anchor && loaded}
                  {@const at = l.anchor}
                  {@const to = joinable(everywhere, id, at)}
                  {#if to.length}
                    <select
                      class="ghost small"
                      aria-label="Put a cable on {l.label}, {l.way}"
                      value=""
                      disabled={session.busy}
                      onchange={(e) => {
                        const v = e.currentTarget.value;
                        e.currentTarget.value = '';
                        if (v) put(at, v);
                      }}
                    >
                      <option value="">+ cable</option>
                      {#each to as x (x.node.id)}
                        <optgroup label={title(x.node.id)}>
                          {#each x.anchors as a (a.key)}<option value={JSON.stringify([x.node.id, a.key])}>{a.label}</option>{/each}
                        </optgroup>
                      {/each}
                    </select>
                  {/if}
                {/if}
              </td>
            </tr>
          {:else}
            <tr><td colspan="4" class="soft">No jacks are known of it: name them on its Edit › Names.</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
{/snippet}
<Expand bind:open={large} label="{page.title} in the setup" live peek={drawn} large={drawn} />
{#if !loaded}<NoSetup unknown="what its jacks are joined to" />{/if}

<style>
  .over {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 1rem;
  }
  .over p {
    margin: 0;
  }
  .grid {
    overflow-x: auto;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--panel);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.85rem;
  }
  th,
  td {
    padding: 0.4rem 0.75rem;
    text-align: left;
    font-weight: 400;
    vertical-align: middle;
  }
  thead th {
    color: var(--soft);
    font-size: 0.75rem;
  }
  tbody tr {
    border-top: 1px solid var(--line);
  }
  tbody th {
    font-weight: 600;
    white-space: nowrap;
  }
  .end {
    display: inline-flex;
    align-items: center;
    margin-right: 0.8rem;
    white-space: nowrap;
  }
  .end[data-state='absent'] {
    color: var(--soft);
  }
  .end[data-state='failed'] {
    color: var(--warn);
  }
  .put {
    text-align: right;
  }
  .put select {
    max-width: 8rem;
  }
</style>
