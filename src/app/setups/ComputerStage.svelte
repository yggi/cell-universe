<script lang="ts">
  // The computer's stage in a setup (decision 189, setups and stages step 3; on the setup the app runs on, every stage
  // playing now, decision 201): what it plays, drawn as a device's
  // inside is, a net or a grid (decision 207): each live part from its source through its event processors, its instrument or layers (a device's
  // voices gathered on its node), its audio processors and its strip, then the main chain into the outputs. A stage
  // leads to its page and is marked by its readiness: warned where its page is gone or its device away. It opens from
  // the computer's node, as a device's jacks do (decision 177), and replaces the rows the computer's inner graph drew.
  import { isHost, NOW, playGraphOf, stageNowOf, type SetupPage } from '../../core';
  import { netOf } from '../../core/graph';
  import { stagesNow } from '../stage-now.svelte';
  import { devices } from '../devices.svelte';
  import GraphView from '../graph/GraphView.svelte';
  import type { NetView } from '../graph/view';
  import { output } from '../output.svelte';
  import { hrefOf as urlOf, pageHref, tierHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import { busyOf, seamOf } from '../stage/graph/seams.svelte';
  import { steady } from '../steady';
  import { traffic } from '../traffic.svelte';

  let { page, heading = true }: { page?: SetupPage | undefined; heading?: boolean } = $props();

  const stage = $derived.by(() => {
    void [session.library, devices.found, devices.audio, setups.loaded];
    return setups.stage(page);
  });
  // (the setup the app runs on: what plays now joins it, its tree beside the live parts', decision 201)
  const current = $derived(!page || page.name === NOW || page.name === setups.loaded);
  const playing = $derived(current ? stagesNow.playing : undefined);
  // (heard on the output chosen in this browser, by its name)
  const now = $derived(stageNowOf(current && output.label ? { ...stage.input, output: output.label } : stage.input, playing));
  const play = $derived(playGraphOf(now.input));
  const same = steady<ReturnType<typeof netOf>>();
  const net = $derived(same(netOf(play.graph, { ranks: play.ranks })));
  // the wires into a device lit while the app sees MIDI pass to it, as the setup's are
  $effect(() => traffic.watch());
  const busy = $derived(busyOf(Object.values(play.places).flatMap((p) => (p.device && p.page ? [p.page] : []))));
  const hrefOf = (name: string) => {
    if (isHost(name)) return undefined;
    const p = session.library?.pages.get(name);
    return p ? pageHref(p) : undefined;
  };
  const placeAt = (node: string, row?: string) => play.places[row === undefined ? node : `${node}/${row}`];
  /** What a wire's end is of: its row's part, a step of a chain its own. */
  const partAt = (node: string, row: string) => placeAt(node, row)?.colour ?? placeAt(row)?.colour ?? placeAt(node)?.colour;
  const view: NetView = {
    cell: (r, column) => play.values[r.cells[column] ?? ''],
    chosen: undefined,
    heard: () => true,
    plugged: (n) => {
      if (!n.jack || !play.output) return undefined;
      const { title, page } = play.output;
      const to = page === undefined ? undefined : seamOf({ kind: 'output', page });
      return [{ title, ...(to ? { href: to.href } : {}) }];
    },
    about: ({ node, row }) => {
      const p = placeAt(node, row);
      if (!p?.page) return p;
      const seam = p.device && seamOf({ kind: 'device', page: p.page });
      return { ...p, href: hrefOf(p.page), ...(seam ? { seam: { ...seam, word: 'setup' } } : {}) };
    },
    wire: (w) => {
      const to = placeAt(w.to);
      return { colour: partAt(w.from, w.fromRow) ?? partAt(w.to, w.toRow) ?? 'var(--soft)', lit: !!to?.device && busy.has(to.page!) };
    },
  };
</script>

<section class="computer-stage" aria-label="This computer’s stage" data-computer-stage>
  {#if heading}<h3 class="label">What this computer plays</h3>{/if}
  {#if playing}<p class="soft small" data-stage-now={playing.key}>Playing now: {playing.title}, beside {stage.input.parts.length ? 'its live parts' : 'nothing live'}.</p>{/if}
  {#if now.input.parts.length}
    <GraphView {net} {view} label="What this computer plays" />
  {:else}
    <p class="soft small" data-computer-main>
      No live part goes through this computer in this setup{#if stage.input.main.length}; its main chain: {stage.input.main.map((m) => m.title).join(' → ')}{/if}.{#if !heading}
        <a href={page ? tierHref(page, 'cables/patch') : urlOf('setups', NOW, 'cables/patch')}>Add one on its Patch</a>.{/if}
    </p>
  {/if}
  {#if now.lines.length}
    <ul class="said" aria-label="What stands in the way">
      {#each now.lines as l (l.says)}<li class={l.verdict}>{l.says}.</li>{/each}
    </ul>
  {/if}
</section>

<style>
  .computer-stage {
    margin-bottom: 0.5rem;
  }
  .said {
    list-style: none;
    margin: 0.4rem 0 0;
    padding: 0;
    font-size: 0.85rem;
  }
  .said .warn {
    color: var(--warn);
  }
  .said .look {
    color: var(--look);
  }
</style>
