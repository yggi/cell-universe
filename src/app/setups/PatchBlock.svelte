<script lang="ts">
  // A setup's patch (decisions 095 and 106), drawn by webmidi's `PatchMatrix`: the clock row first (this computer's
  // followers), then this computer's keys, then each device whose MIDI comes in, across the devices this computer sends
  // MIDI to, each crossing a channel, as played, or several. Devices plugged in that the setup doesn't name are offered
  // over it, and a column's × takes its device out of the setup; a device's head opens its profile (drum map, bend, MPE,
  // latency), kept on its page. Its changes go to the setup's page in one edit with an Undo, or, on the current setup, to
  // the app's own patch and clock. A test note is sent as any played note is, within the person's allowance.
  import type { SetupBook } from '@yggi/webmidi/core';
  import { PatchMatrix } from '@yggi/webmidi/ui';
  import { bookOf, chainWords, COMPUTER, isHost, hostLeads, KEYS_ROW, PATCH_CONTEXT, patchFromBook, patchRow, type PatchEnd, type SetupClock, type SetupPage } from '../../core';
  import { chains, endKind, isCellsEnd, titleOf } from '../chains.svelte';
  import { hands } from '../hands.svelte';
  import { clocks } from '../clock.svelte';
  import { devices } from '../devices.svelte';
  import { keepMidi, patchbay, patchEnds, patchOffered } from '../patch.svelte';
  import { session } from '../session.svelte';
  import { setups, type SetupShape } from '../setups.svelte';

  let { setup, page }: { setup: SetupShape; page?: SetupPage | undefined } = $props();

  const ends = $derived.by(() => {
    void [devices.found, devices.pages()];
    return patchEnds(setup);
  });
  // only a page's devices can be added to or taken out of: the current setup is whatever is plugged in
  const offered = $derived.by(() => {
    void devices.found;
    return page ? patchOffered(setup) : [];
  });
  /** The clock row is this computer's followers: shown while it leads or nobody does; a device leading keeps its own. */
  const own = $derived(!setup.clock || isHost(setup.clock.leader));
  const clockRow = $derived(hostLeads(setup.clock) ? setup.clock.followers : []);
  // the pages of cells the patch crosses into (decision 133): each a column beside the devices, a processor a row too
  const cellsEnds = $derived.by(() => {
    void session.library;
    const crossed = setup.patch ?? [];
    const end = (name: string): PatchEnd => ({ page: name, title: session.library?.pages.get(name)?.title ?? name });
    const into = [...new Set(crossed.map((r) => r.to).filter(isCellsEnd))].map(end);
    const out = [...new Set(crossed.map((r) => r.from).filter((n) => endKind(n) === 'processor'))].map(end);
    return { into, out };
  });
  /** The chains into cells playing now (decision 133): this setup's, once the app runs on it. */
  const running = $derived(!page || JSON.stringify(page.patch ?? []) === JSON.stringify(patchbay.chosen) ? chains.running : []);
  const book = $derived(bookOf(setup.patch ?? [], clockRow, [...ends.outputs, ...cellsEnds.into], [...ends.inputs, ...cellsEnds.out]));
  const rows = $derived([
    { id: KEYS_ROW, label: 'Keys', sub: 'this computer', kind: 'voice' as const },
    ...cellsEnds.out.map((e) => ({ id: patchRow(e), label: e.title, sub: 'processor', kind: 'input' as const })),
  ]);
  const inputs = $derived(ends.inputs.flatMap((i) => (i.port ? [{ id: i.port, name: i.title }] : [])));
  const outputs = $derived([
    ...[...ends.outputs, ...offered].flatMap((o) => (o.port ? [{ id: o.port, name: o.title }] : [])),
    ...cellsEnds.into.map((e) => ({ id: `page:${e.page}`, name: e.title })),
  ]);

  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  function changed(next: SetupBook) {
    const known = [...ends.outputs, ...offered, ...cellsEnds.into];
    const read = patchFromBook(next, known, [...ends.inputs, ...cellsEnds.out]);
    // how MIDI is sent to each device, on its own page
    const pages = devices.pages();
    void keepMidi(
      known.flatMap((e) => {
        const p = pages.find((x) => x.name === e.page);
        return p && e.page in read.midi && !same(read.midi[e.page] ?? null, p.midi ?? null) ? [{ page: p, midi: read.midi[e.page] }] : [];
      }),
    );
    let clock: SetupClock | undefined;
    if (own && !same(read.clock, clockRow)) {
      const c = setup.clock;
      // followers that aren't columns here (no MIDI to them now) are kept as they were
      const others = (c?.followers ?? []).filter((f) => !known.some((o) => o.page === f));
      clock = { leader: COMPUTER, followers: [...others, ...read.clock], ...(c?.tempo !== undefined ? { tempo: c.tempo } : {}) };
    }
    const patch = same(read.patch, setup.patch ?? []) ? undefined : read.patch;
    if (page) {
      const was = ends.outputs.map((o) => o.page);
      // (a page of cells is no device of the setup's: its crossings are its place in it)
      const added = read.outputs.filter((n) => !page.devices.includes(n) && !isCellsEnd(n));
      const gone = was.filter((n) => !read.outputs.includes(n));
      const names = added.length || gone.length ? [...page.devices.filter((n) => !gone.includes(n)), ...added] : undefined;
      if (names || patch || clock) void setups.patchChanged(page, { ...(names ? { devices: names } : {}), ...(patch ? { patch } : {}), ...(clock ? { clock } : {}) });
    } else {
      if (patch) patchbay.choose(patch);
      if (clock) void clocks.choose(clock);
    }
  }
  const pageOf = (key: string) => devices.pages().find((p) => p.name === key);
  function test(key: string) {
    const p = pageOf(key);
    if (!p || !devices.play(p, [0x90, 60, 100])) return;
    setTimeout(() => devices.play(p, [0x80, 60, 0]), 300);
  }
  function panic(key: string) {
    const p = pageOf(key);
    if (p) for (let ch = 0; ch < 16; ch++) devices.play(p, [0xb0 | ch, 123, 0]);
  }
</script>

<h3 class="label">Patch</h3>
{#if ends.outputs.length || offered.length || cellsEnds.into.length}
  <div class="patch" aria-label="The patch">
    <PatchMatrix {book} context={PATCH_CONTEXT} {rows} {inputs} {outputs} clock={own} onchange={changed} ontest={test} onpanic={panic} />
  </div>
  <p class="soft small">
    {#if !ends.inputs.length}This computer's keys (the MIDI tab) can be passed on; plug in a keyboard or a controller to pass its MIDI on too.
    {:else if page && JSON.stringify(page.patch ?? []) !== JSON.stringify(patchbay.chosen)}The app passes this on once it runs on this setup.
    {:else}What a device plays into this computer is passed on as the patch crosses it, notes and controls only.{/if}
  </p>
  {#if running.length}<p class="soft small" data-chains={running.length}>
      Through processors: {running.map((c) => chainWords(c, titleOf)).join('; ')}.
      {#if hands.page && running.some((c) => c.to === hands.page) && hands.waited !== null}<span data-chain-waited={hands.waited}>
          A note heard {Math.round(hands.waited * 1000)} ms after it was played.
        </span>{/if}
    </p>{/if}
  {#if chains.problem}<p class="warn small">{chains.problem}</p>{/if}
{:else}
  <p class="soft small">No device here takes MIDI from this computer.</p>
{/if}

<style>
  .patch {
    --wm-text: var(--text);
    --wm-muted: var(--soft);
    --wm-faint: var(--faint);
    --wm-off: var(--faint);
    --wm-line: var(--line);
    --wm-panel: var(--panel);
    --wm-panel-2: var(--raise);
    --wm-surface: var(--bg);
    --wm-accent: var(--accent);
    --wm-live: var(--ok);
    --wm-warn: var(--warn);
    --wm-font: var(--sans);
    --wm-font-num: var(--mono);
    --wm-font-label: var(--sans);
    --wm-radius: var(--radius);
    overflow-x: auto;
    margin-bottom: 0.4rem;
  }
</style>
