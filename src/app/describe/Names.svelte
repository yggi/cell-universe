<script lang="ts">
  // What a device's page says of it by name (decision 213), a table a list, those asked for: its jacks and its channels on
  // its Manage page, its programs on Edit › Voices, its controls on Edit › Controls (decision 215); each row opened to be
  // changed, taken out with its cross. A channel its driver has stands among them, to be called otherwise.
  import { driverFor, driverOf, saidOf, saidRows, type DevicePage, type SaidEntry, type SaidKey, type SaidRow, type YamlValue } from '../../core';
  import { Section, Table, type TableColumn } from '@yggi/cell-ui/ui';
  import { devices } from '../devices.svelte';
  import Icon from '../Icon.svelte';
  import { route } from '../route.svelte';
  import { session } from '../session.svelte';
  import { askEntry, carried, dropEntry, freePorts, KEY_WORDS, setPort } from './describe.svelte';

  let { page, keys }: { page: DevicePage; keys: readonly SaidKey[] } = $props();
  const plain = $derived(!!driverOf(page.driver)?.generic);
  const said = $derived(saidOf(page.meta));
  const driversParts = $derived(driverOf(page.driver)?.remoteControl?.parts ?? []);
  const parts = $derived(driverFor(page)?.remoteControl?.parts ?? []);
  const label = (id: YamlValue | undefined) => parts.find((p) => p.id === id)?.label ?? String(id ?? '');

  /** A row of a table: an entry of the page's, or a channel of its driver's the page says nothing of. */
  interface Line {
    readonly id: string;
    readonly row?: SaidRow;
    readonly from?: SaidEntry;
    readonly cells: Readonly<Record<string, string>>;
    readonly unread?: boolean;
  }
  const col = (id: string, text: string, width?: string): TableColumn => ({ id, label: text, ...(width ? { width } : {}) });
  const END: TableColumn = { id: 'end', label: 'Take out', quiet: true, align: 'end', width: '3rem' };
  const COLUMNS: Readonly<Record<SaidKey, readonly TableColumn[]>> = {
    jacks: [col('name', 'Name', '30%'), col('carries', 'Carries', '30%'), col('more', 'And'), END],
    parts: [col('name', 'Name', '30%'), col('channel', 'Channel', '15%'), col('plays', 'Played by', '15%'), col('more', 'And'), END],
    programs: [col('name', 'Name', '30%'), col('on', 'On', '30%'), col('program', 'Program'), END],
    controls: [col('name', 'Name', '22%'), col('sent', 'Sent as', '14%'), col('on', 'On', '18%'), col('when', 'While program', '18%'), col('values', 'Values'), END],
  };
  const TITLES: Readonly<Record<SaidKey, string>> = { jacks: 'Jacks', parts: 'Channels', programs: 'Programs', controls: 'Controls' };
  const EMPTY: Readonly<Record<SaidKey, string>> = {
    jacks: 'None said here: where its cables go in and out.',
    parts: 'None named: it is played on one channel.',
    programs: 'None named: programs go by their numbers.',
    controls: 'None named here.',
  };
  const list = (v: YamlValue | undefined) => (Array.isArray(v) ? v.join(', ') : v === undefined ? '' : String(v));

  function cellsOf(key: SaidKey, row: SaidRow): Line['cells'] {
    const e = row.entry;
    const one = saidOf({ [key]: [e as { readonly [key: string]: YamlValue }] });
    if (key === 'jacks') {
      const thru = one.jacks[0]?.thru;
      return {
        name: list(e.label ?? e.id),
        carries: [e.in !== undefined && `${carried(e.in)} in`, e.out !== undefined && `${carried(e.out)} out`].filter(Boolean).join(' · '),
        more: [e.connector && String(e.connector), e.usb === true && 'USB', thru && `passes on ${driverFor(page)?.jacks?.find((j) => j.id === thru)?.label ?? thru}`, e.channels && `${String(e.channels)} channels`].filter(Boolean).join(' · '), // prettier-ignore
      };
    }
    if (key === 'parts') {
      const p = one.parts[0];
      const base = parts.find((x) => x.id === p?.id);
      return {
        name: list(e.name ?? e.id),
        channel: list(e.channel ?? base?.channel),
        plays: p?.plays ?? '',
        more: [p?.out && `heard on ${driverFor(page)?.jacks?.find((j) => j.id === p.out)?.label ?? p.out}`, p?.notes.length && `${p.notes.length} notes named`]
          .filter(Boolean)
          .join(' · '),
      };
    }
    if (key === 'programs') return { name: list(e.name), on: label(e.part), program: `${list(e.program)}${e.bank === undefined ? '' : ` of bank ${list(e.bank)}`}` };
    const c = one.controls[0];
    const w = c?.when;
    const called = w && said.programs.find((x) => x.part === c.part && x.program === w.program && x.bank === w.bank)?.name;
    return {
      name: list(e.name),
      sent: e.nrpn === undefined ? `CC ${list(e.cc)}` : `NRPN ${list(e.nrpn)}`,
      on: label(e.part),
      when: w ? `${called ? `${called} ` : ''}${w.program}` : 'any',
      values: c?.values.length
        ? c.values.map((v) => v.name).join(', ')
        : c?.reads
          ? `${c.reads.lo} to ${c.reads.hi}${c.reads.unit ? ` ${c.reads.unit}` : ''}`
          : `${c?.min ?? 0} to ${c?.max ?? 127}`,
    };
  }
  const linesOf = (key: SaidKey): Line[] => {
    const lines = saidRows(page.meta, key).map((row): Line => ({ id: String(row.at), row, cells: cellsOf(key, row), unread: !row.read }));
    // its driver's jacks stand there too, said by its driver and not changed here
    if (key === 'jacks')
      return [
        ...lines,
        ...(driverOf(page.driver)?.jacks ?? [])
          .filter((j) => !said.jacks.some((s) => s.id === j.id))
          .map((j): Line => {
            const ways = (way: 'in' | 'out') => {
              const all = [...new Set(j.modes.flatMap((m) => m.streams.filter((s) => s.direction === way).map((s) => s.signal)))];
              return all.length ? `${all.join(', ')} ${way}` : '';
            };
            return { id: `its:${j.id}`, cells: { name: j.label, carries: [ways('in'), ways('out')].filter(Boolean).join(' · '), more: `${j.connector} · its driver’s` } };
          }),
      ];
    if (key !== 'parts' || plain) return lines;
    return [
      ...lines,
      // (where its notes go to a port of their own, the channels there: the other parts are its controls' alone)
      ...driversParts
        .filter((p) => (!!p.port || !driversParts.some((x) => x.port)) && !said.parts.some((s) => s.id === p.id))
        .map((p): Line => ({ id: `its:${p.id}`, from: { id: p.id, name: p.label }, cells: { name: p.label, channel: String(p.channel), plays: '', more: 'its driver’s' } })),
    ];
  };
  /** Programs and controls are named on a channel: one is needed first. */
  const needs = (key: SaidKey) => (key === 'programs' || key === 'controls') && plain && !said.parts.length;
  const ports = $derived([...new Set([...(page.port ? [page.port] : []), ...freePorts()])]);
  const reach = $derived(devices.reach(page, 'to'));
</script>

<div class="names">
  {#each keys as key (key)}
    {@const lines = linesOf(key)}
    <Section title={TITLES[key]} count={lines.length} level={3}>
      {#snippet actions()}
        {#if key === 'controls'}<button type="button" class="ghost small" onclick={() => route.go('midi')}>Learn in the MIDI log</button>{/if}
        <button type="button" class="small" disabled={session.busy || needs(key)} title={needs(key) ? 'Name a channel first' : undefined} onclick={() => void askEntry(page, key)}>
          Add a {KEY_WORDS[key]}
        </button>
      {/snippet}
      <Table
        label={TITLES[key]}
        compact
        columns={COLUMNS[key]}
        rows={lines}
        key={(l) => l.id}
        empty={key === 'programs' && !plain ? 'None named here: they go by the device’s own names, or their numbers.' : EMPTY[key]}
        onselect={(id) => {
          const l = lines.find((x) => x.id === id);
          if (l && (l.row ?? l.from) && !session.busy) void askEntry(page, key, l.row, l.from);
        }}
      >
        {#snippet cell(l, c)}
          {#if c.id === 'end'}
            {#if l.row}<button
                type="button"
                class="ghost icon"
                aria-label="Take {l.cells.name} out"
                disabled={session.busy}
                onclick={(e) => {
                  e.stopPropagation();
                  void dropEntry(page, key, l.row!);
                }}
              >
                <Icon name="close" />
              </button>{/if}
          {:else if c.id === 'name'}<b>{l.cells.name}</b>{#if l.unread}<span class="warn"> can’t be read</span>{/if}
          {:else}<span class:soft={l.cells[c.id] === 'any'}>{l.cells[c.id]}</span>{/if}
        {/snippet}
      </Table>
    </Section>
  {/each}
  <!-- for one no driver knows, the port here it is on -->
  {#if plain && keys.includes('jacks')}
    <Section title="Port here" level={3}>
      <div class="port">
        <select aria-label="The MIDI port here it is on" value={page.port ?? ''} disabled={session.busy} onchange={(e) => void setPort(page, e.currentTarget.value || undefined)}>
          <option value="">none: it is reached through a cable, or not at all</option>
          {#each ports as p (p)}<option value={p}>{p}</option>{/each}
        </select>
        {#if reach}<span class="soft">Reached through {reach.at}.</span>{/if}
      </div>
    </Section>
  {/if}
</div>

<style>
  .names {
    display: flex;
    flex-direction: column;
    gap: 1.2rem;
    min-height: 0;
    overflow: auto;
  }
  .port {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    align-items: center;
  }
  .soft {
    color: var(--soft);
  }
  .warn {
    color: var(--warn);
    font-size: 0.8rem;
  }
</style>
