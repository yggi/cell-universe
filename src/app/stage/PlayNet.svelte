<script lang="ts">
  // A play drawn as a net (decision 207, step 4): the graph core says it in (`playGraphOf`), by the views a device's inside
  // is drawn by, with what a play has besides: each part in its colour, lit as it sounds and followed where it is pointed
  // at, a meter a strip; a "+" on a wire and between two in turn, a ✕ on what can go, a processor dragged to another place;
  // what is set at a place in one face under the graph (decision 200), its page linked there. Each is asked for by its
  // place, so nothing is laid out anew but what is wired otherwise. Given nothing to do, it is only read, and then
  // as a grid too (what this computer plays).
  import { netOf } from '../../core/graph';
  import { OUTPUT, placeIn, playDrop, playPassages, playPath, playWires, type ChainPlace, type NodeAt, type WirePassage, type PlayGraph, type PlaySpot } from '../../core';
  import { keyWord } from '../../core/perform/inside';
  import type { Snippet } from 'svelte';
  import { Knob } from '@yggi/cell-ui/ui';
  import { Pick } from '../../ui/pick';
  import GraphView from '../graph/GraphView.svelte';
  import NetGraph from '../graph/NetGraph.svelte';
  import type { NetView, Told } from '../graph/view';
  import Icon from '../Icon.svelte';
  import { listPick, type ListPick } from '../pick.svelte';
  import { steady } from '../steady';
  import { busyOf, seamOf } from './seams.svelte';

  let {
    play,
    label,
    hrefOf,
    grid = false,
    strips,
    chosen,
    onselect,
    passes,
    levels,
    offers,
    oninsert,
    onremove,
    onopen,
    isOpen,
    face,
    glance,
    onmove,
    canMove,
    onturn,
  }: {
    play: PlayGraph;
    label: string;
    /** A page's address, where it has one. */
    hrefOf: (page: string) => string | undefined;
    /** Whether it may be read as a grid too. */
    grid?: boolean;
    /** The places that show what they hold, by a node's id or `node/row`. */
    strips?: ReadonlySet<string> | undefined;
    /** The part chosen, by id: its rows lit. */
    chosen?: string | undefined;
    onselect?: ((part: string) => void) | undefined;
    /** What passes on a wire now: whether anything does, and the keys a processor gives out there; undefined where it isn't read. */
    passes?: ((x: WirePassage) => { readonly lit: boolean; readonly keys?: readonly number[] | undefined } | undefined) | undefined;
    /** Each part's level as it plays, a share of its meter, by id; none, no meters. */
    levels?: Readonly<Record<string, number>> | undefined;
    /** What a "+" offers at a place of a chain; none, no "+" (decision 189 step 3). */
    offers?: ((at: ChainPlace) => readonly { readonly value: string; readonly title: string }[]) | undefined;
    oninsert?: ((at: ChainPlace, name: string) => void) | undefined;
    onremove?: ((n: PlaySpot) => void) | undefined;
    /** A place's face opened or shut; none, nothing is set here. */
    onopen?: ((n: PlaySpot) => void) | undefined;
    isOpen?: ((n: PlaySpot) => boolean) | undefined;
    face?: Snippet<[PlaySpot]> | undefined;
    /** A small view of what a place holds; nothing is set on it. */
    glance?: Snippet<[PlaySpot]> | undefined;
    /** A processor dragged to another place in its chain, or onto another part's chain of its kind (decision 189 step 4). */
    onmove?: ((n: PlaySpot, to: ChainPlace) => void) | undefined;
    canMove?: ((n: PlaySpot) => boolean) | undefined;
    /** A part's knob on one of the play's own turned. */
    onturn?: ((part: string, to: number) => void) | undefined;
  } = $props();

  const same = steady<ReturnType<typeof netOf>>();
  const net = $derived(same(netOf(play.graph, { ranks: play.ranks, ...(strips ? { strips } : {}) })));
  const wires = $derived(playWires(play, net));
  const passages = $derived(playPassages(play, net, wires));
  const spot = (id: string): PlaySpot | undefined => play.places[id] && { ...play.places[id], id };
  const idOf = (at: NodeAt) => (at.row === undefined ? at.node : `${at.node}/${at.row}`);

  /** The part pointed at, followed from its source to its strip. */
  let followed = $state<string>();
  const path = $derived(followed === undefined ? undefined : playPath(play, net, wires, followed));
  const busy = $derived(busyOf(Object.values(play.places).flatMap((p) => (p.device && p.page ? [p.page] : []))));

  const openId = $derived(isOpen && Object.keys(play.places).find((id) => play.places[id]!.kind && isOpen({ ...play.places[id]!, id })));
  const opened = $derived(openId === undefined ? undefined : spot(openId));

  // what may go on a wire, picked in the window (decision 191 step 4): kept here, as a wire drawn anew would take it along
  let adding = $state(false);
  let addAt = $state.raw<ChainPlace>();
  let addPick = $state.raw<ListPick>();
  /** What puts a processor at a place, where one may be. */
  function adder(at: ChainPlace | undefined): (() => void) | undefined {
    const offered = at && offers?.(at);
    if (!at || !offered?.length) return undefined;
    const kind = at.chain === 'every' || at.chain === 'events' ? 'events' : 'audio';
    return () => {
      addAt = at;
      addPick = listPick(
        'wire',
        at.part === undefined ? (at.chain === 'main' ? 'The main chain, here' : 'Every part, here') : 'This part, here',
        offered.map((o) => ({ value: o.value, title: o.title, kind })),
      );
      adding = true;
    };
  }
  /** Keys as a wire says them: four at most. */
  const keysWords = (keys: readonly number[]) => keys.slice(0, 4).map(keyWord).join(' ') + (keys.length > 4 ? ' …' : '');
  const HERE = { word: 'this page', words: 'The page this stage stands on: kept on it till it is saved as a play' };
  const view: NetView = {
    cell: (r, column) => play.values[r.cells[column] ?? ''],
    heard: () => true,
    get own() {
      return onturn ? knob : undefined;
    },
    get strip() {
      return glance ? holds : undefined;
    },
    get chosen() {
      const [node, row] = openId?.split('/') ?? [];
      return node === undefined ? undefined : { node, ...(row === undefined ? {} : { row }) };
    },
    get choose() {
      if (!onopen) return undefined;
      return (at: NodeAt) => {
        const s = spot(idOf(at));
        // (a part's line chooses the part; what is a thing of its own opens; a line of neither, its node)
        if (s?.kind) onopen(s);
        else if (s?.part !== undefined) onselect?.(s.part);
        else {
          const whole = spot(at.node);
          if (whole?.kind) onopen(whole);
        }
      };
    },
    plugged: () => {
      if (!play.output) return undefined;
      const { title, page } = play.output;
      const to = page === undefined ? undefined : seamOf({ kind: 'output', page });
      return [{ title, ...(to ? { href: to.href } : {}) }];
    },
    about: (at): Told | undefined => {
      const s = spot(idOf(at));
      // (its jack is told of only where something is set there)
      if (!s) return at.row === undefined && path && !path.nodes.has(at.node) ? { faded: true } : undefined;
      if (at.node === OUTPUT && !onopen) return undefined;
      const seam = s.device && s.page !== undefined && seamOf({ kind: 'device', page: s.page });
      const before = s.at && s.at.index > 0 ? adder(s.at) : undefined;
      return {
        word: s.word,
        colour: s.colour,
        part: s.part,
        verdict: s.verdict,
        says: s.says,
        href: s.page === undefined ? undefined : hrefOf(s.page),
        faded: at.row === undefined && !!path && !path.nodes.has(at.node),
        chosen: !s.kind && s.part !== undefined && s.part === chosen,
        ...(seam ? { seam: { ...seam, word: 'setup' } } : {}),
        ...(s.subject && onopen ? { fixed: HERE } : {}),
        ...(onremove && !s.subject && (s.at || s.voice !== undefined) ? { remove: () => onremove(s) } : {}),
        ...(before ? { before } : {}),
      };
    },
    wire: (w) => {
      const { part, colour, at } = wires.get(w.id) ?? {};
      const to = play.places[w.to];
      const add = adder(at);
      const passage = passages.get(w.id);
      const now = passage && passes?.(passage);
      // (the keys said on the wires of the part pointed at alone)
      const keys = part !== undefined && part === followed ? now?.keys : undefined;
      return {
        part,
        colour: colour ?? 'var(--soft)',
        // (what passes on it, where that is read; else a wire into a device lit while the app sees MIDI pass to it)
        lit: now?.lit ?? (!!to?.device && busy.has(to.page!)),
        ...(keys?.length ? { words: keysWords(keys), from: 'start' as const } : {}),
        faded: !!path && !path.wires.has(w.id),
        ...(add ? { add, at: `${at!.chain}:${at!.part ?? ''}:${at!.index}` } : {}),
      };
    },
    follow: (part) => (followed = part),
    meter: ({ node, row }) => {
      const part = levels && placeIn(play, node, row)?.part;
      return part === undefined ? undefined : (levels![part] ?? 0);
    },
    get drag() {
      if (!onmove) return undefined;
      return {
        can: (id: string) => {
          const s = spot(id);
          return !!s?.at && !!canMove?.(s);
        },
        drop: (id: string, y: number) => {
          const s = spot(id);
          const to = playDrop(play, net, id, y);
          if (s && to) onmove(s, to);
        },
      };
    },
  };
  const href = $derived(opened?.page === undefined ? undefined : hrefOf(opened.page));
</script>

{#snippet holds(at: NodeAt)}
  {@const s = spot(idOf(at))}
  {#if s}{@render glance?.(s)}{/if}
{/snippet}
{#snippet knob(at: NodeAt)}
  <!-- (one of the play's own in turn with another has its lines on the last of them: the knob is whichever's sets it) -->
  {@const s = Object.keys(play.places)
    .filter((id) => id.startsWith('every-') && id.endsWith(`/${at.row}`))
    .map((id) => play.places[id]!)
    .find((p) => p.knob)}
  {#if s?.knob && s.part !== undefined}
    {@const k = s.knob}
    {@const part = s.part}
    <span class="turn nodrag nopan">
      <span>{k.words}</span>
      <Knob
        value={(k.value - k.lo) / (k.hi - k.lo)}
        centre={0.5}
        stops={k.hi - k.lo + 1}
        rest={(k.rest - k.lo) / (k.hi - k.lo)}
        label="{k.of} on {play.places.arrange?.parts?.find((x) => x.part === part)?.label ?? 'the score'}"
        readout={k.words}
        tint={s.colour}
        onmove={(x) => onturn?.(part, Math.round(k.lo + x * (k.hi - k.lo)))}
      />
    </span>
  {/if}
{/snippet}

{#if grid}<GraphView {net} {view} {label} />{:else}<NetGraph {net} {view} {label} least={0.6} />{/if}
{#if adding && addPick}
  <Pick bind:open={adding} scope={addPick.scope} search={addPick.search} label="Put a processor here" onpick={(r) => addAt && addPick && oninsert?.(addAt, addPick.valueOf(r))} />
{/if}
{#if opened && face}
  <section class="node-face" aria-label="{opened.title}’s face" data-node-face={opened.id} style:--c={opened.colour ?? 'var(--line-strong)'}>
    <header>
      <h3>{opened.title}</h3>
      {#if opened.sub}<span class="sub">{opened.sub}</span>{/if}
      {#if href}<a {href}>its page</a>{/if}
      <button type="button" class="ghost icon" aria-label="Close {opened.title}’s face" onclick={() => onopen?.(opened)}><Icon name="close" /></button>
    </header>
    {@render face(opened)}
  </section>
{/if}

<style>
  .node-face {
    margin-top: 0.75rem;
    padding: 0.7rem 1rem 1rem;
    border: 1px solid var(--line);
    border-left: 3px solid var(--c);
    border-radius: 8px;
    background: var(--panel);
    min-width: 0;
    overflow-x: auto;
  }
  header {
    display: flex;
    align-items: baseline;
    gap: 0.6rem;
    margin-bottom: 0.7rem;
  }
  h3 {
    margin: 0;
    font-size: 0.95rem;
  }
  .sub {
    font: 11px var(--mono);
    color: var(--soft);
  }
  header a {
    font-size: 0.85rem;
  }
  header button {
    margin-left: auto;
  }
  .turn {
    --cell-ui-unit: 24px;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    font: 10px var(--mono);
    color: var(--soft);
  }
  .turn :global(.tick:not(.centre)) {
    display: none;
  }
</style>
