<script lang="ts">
  // A device's own page below its head (decisions 130, 214 and 215): its outside, the device in the setup with its jacks and
  // what each is joined to (`Outside`), then what it has: a table, a feature a row as its inside has them (and a role its
  // inside shows nowhere), Play, Edit and Manage along its head. A cell links to what is there for that feature: its places
  // on Play, the sections of Edit, its channels and what else Manage holds of it. What is for no feature of it is the device's
  // own, the last row. What asks for attention about a role lights its rows as the home's tiles are lit (decision 175), the
  // latest said in a line over the table.
  import { channelsOf, deviceGraph, driverFor, deviceFeatures, RECORDS_INTO_LIBRARY, ROLE_WORDS, voicesOf, type DeviceFeature, type DevicePage, type Role } from '../../core';
  import { activitiesHere, addressOf, DO_GROUPS, type Activity, type DoGroup } from '../contrib';
  import { deviceProbe } from '../device-probe.svelte';
  import { Matrix, type MatrixAxis } from '@yggi/cell-ui/ui';
  import { attention } from '../attention/attention.svelte';
  import { clocks } from '../clock.svelte';
  import { fresh } from '../attention/moments';
  import { channelsSet } from '../drivers/channels';
  import { journalWhen } from '../journal/journal.svelte';
  import Icon from '../Icon.svelte';
  import Outside from './Outside.svelte';
  import type { IconName } from '../icons';
  import { hrefOf, tierHref } from '../route.svelte';
  import { session } from '../session.svelte';

  let { page }: { page: DevicePage } = $props();
  const subject = $derived({ type: 'page' as const, page });
  const driver = $derived(driverFor(page));
  const roles = $derived(deviceProbe.roles(page));
  const activities = $derived(activitiesHere(subject));
  const channels = $derived(driver?.remoteControl ? channelsOf(driver.remoteControl, channelsSet(page)) : {});
  const features = $derived(
    deviceFeatures(
      driver && deviceGraph(driver),
      roles.map((r) => r.role),
      voicesOf(driver?.remoteControl, channelsSet(page)),
      (r) => ROLE_WORDS[r].label,
    ),
  );

  /** Where the app does a role's work past this page (decision 130). */
  const ELSEWHERE = $derived<Partial<Record<Role, readonly Quick[]>>>({
    interface: [{ id: 'checks', label: 'What this computer hears', icon: 'speaker', href: hrefOf('checks'), group: 'manage' }],
    // a recorder onto a card is read in by Import; one into the library keeps its takes there already (decision 167)
    ...(driver?.recorder?.onto === RECORDS_INTO_LIBRARY
      ? {}
      : { recorder: [{ id: 'import', label: 'Import from its card', icon: 'import' as const, href: hrefOf('import'), group: 'edit' as const }] }),
  });
  interface Quick {
    readonly id: string;
    readonly label: string;
    readonly icon?: IconName;
    readonly group: DoGroup;
    readonly href?: string;
    readonly says?: string;
    readonly activity?: Activity;
  }
  const quick = (a: Activity): Quick => ({
    id: a.id,
    label: a.label,
    ...(a.icon ? { icon: a.icon } : {}),
    group: a.group,
    ...(a.brief ? { says: a.brief } : {}),
    ...(a.action ? { activity: a } : { href: tierHref(page, addressOf(subject, a)) }),
  });
  /** A list in words, its first three and how many more. */
  const some = (all: readonly string[]) => (all.length > 3 ? `${all.slice(0, 2).join(', ')} and ${all.length - 2} more` : all.join(', '));
  /** What is there for a feature in a tier: its places on Play, then what is done for its roles, the most its own first. */
  function there(f: DeviceFeature, tier: string): Quick[] {
    const own: Quick[] = activities
      .filter((a) => a.group === tier && a.roles.some((r) => f.roles.includes(r)) && !(f.node && a.id === 'play'))
      .map((a, i) => ({ a, i }))
      .sort((x, y) => Number(y.a.id === 'play') - Number(x.a.id === 'play') || x.a.roles.length - y.a.roles.length || x.i - y.i)
      .map(({ a }) => quick(a));
    const more = f.roles.flatMap((r) => ELSEWHERE[r] ?? []).filter((e) => e.group === tier);
    const at = f.parts.map((p) => channels[p]).filter((c): c is number => c !== undefined);
    return [
      ...(tier === 'control' && f.node
        ? [{ id: 'place', label: some(f.places) || 'Play', icon: 'play' as const, group: 'control' as const, href: tierHref(page, `control/play/${f.node}`) }]
        : []),
      ...(tier === 'manage' && at.length
        ? [
            {
              id: 'channels',
              label: `${at.length > 1 ? 'Channels' : 'Channel'} ${some(at.map(String))}`,
              icon: 'midi' as const,
              group: 'manage' as const,
              href: tierHref(page, 'manage'),
            },
          ]
        : []),
      ...own,
      ...more,
    ];
  }
  /** What is for no feature: the device's own. */
  const loose = $derived(activities.filter((a) => !a.roles.some((r) => features.some((f) => f.roles.includes(r))) && !(a.id === 'play' && features.some((f) => f.node))));
  const WHOLE = 'device';
  const cells = $derived(new Map(features.map((f) => [f.id, Object.fromEntries(DO_GROUPS.map((g) => [g.id, there(f, g.id)]))])));
  const at = (row: string, tier: string): readonly Quick[] => (row === WHOLE ? loose.filter((a) => a.group === tier).map(quick) : (cells.get(row)?.[tier] ?? []));

  const FROM = { driver: undefined, said: 'you said so', probed: 'probed' } as const;
  /** The features down the table's side, each lit by what asks for attention about a role of it. */
  const rows = $derived<MatrixAxis[]>([
    ...features.map((f): MatrixAxis => {
      const now = f.roles.map((r) => attention.freshFor({ subject: page.name, role: r })).find(Boolean);
      const lasting = f.roles.map((r) => attention.lasting(page.name, r)).find(Boolean);
      const held = roles.filter((r) => f.roles.includes(r.role));
      return {
        id: f.id,
        label: f.label,
        note: [f.node ? f.is : held[0]?.why, f.places.length ? `${f.places.length} places` : undefined, ...held.map((r) => FROM[r.from])].filter(Boolean).join(' · '),
        says: held.map((r) => `${ROLE_WORDS[r.role].says} (${r.why})`).join('; ') || undefined,
        lit: now ? 'moment' : lasting ? (lasting.tone as 'look' | 'warn') : undefined,
        why: now?.says ?? lasting?.says,
      };
    }),
    { id: WHOLE, label: 'The device', note: 'all of it' },
  ]);
  const columns: MatrixAxis[] = DO_GROUPS.map((g) => ({ id: g.id, label: g.label, says: `${g.hint}: ${g.when}` }));
  /** The latest moment about it, said over the table; a line always there, so nothing moves. */
  const latest = $derived(attention.under(page.name)[0]);
  // the clocks devices send are heard while its page is open, so its starts and stops are moments (as on the home)
  $effect(() => clocks.watch());
  const run = (a: Activity) => (a.action!.run as (s: typeof subject) => unknown)(subject);
</script>

<section class="part" aria-label="Its graph">
  <h2 class="label">Outside <span class="soft">its jacks and what is on them</span></h2>
  <Outside {page} />
</section>
<section class="part" aria-label="What it has">
  <h2 class="label">What it has <span class="soft">a feature a row, by when each is safe</span></h2>
  <p class="moment" class:fresh={!!latest && fresh(latest, attention.clock)} aria-live="polite">
    {#if latest}<Icon name="bell" size="0.9em" /><time class="num">{journalWhen(latest.at)}</time>{latest.says}{:else}<span class="soft">
        Nothing has happened to it yet.
      </span>{/if}
  </p>
  <Matrix label="What it has, by feature" {rows} {columns}>
    {#snippet cell(f: MatrixAxis, g: MatrixAxis)}
      {@const here = at(f.id, g.id)}
      <div class="uses">
        {#each here.slice(0, 6) as q (q.id)}
          {#if q.activity}
            <button type="button" class="use" title={q.says ?? q.label} onclick={() => run(q.activity!)} disabled={session.busy && !q.activity.action?.idle}>
              {#if q.icon}<Icon name={q.icon} size="0.9em" />{/if}<span>{q.label}</span>
            </button>
          {:else}
            <a class="use" title={q.says ?? q.label} href={q.href}>
              {#if q.icon}<Icon name={q.icon} size="0.9em" />{/if}<span>{q.label}</span>
            </a>
          {/if}
        {:else}
          <span class="none" aria-label="Nothing">–</span>
        {/each}
        {#if here.length > 6}<a class="more" href={tierHref(page, g.id)}>{here.length - 6} more</a>{/if}
      </div>
    {/snippet}
  </Matrix>
  {#if !features.length}<p class="soft none">No role is known for it yet: say its roles, or probe it.</p>{/if}
</section>

<style>
  .part {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    min-width: 0;
  }
  .part h2 {
    margin: 0;
  }
  .part h2 .soft {
    margin-left: 0.4rem;
    text-transform: none;
    letter-spacing: 0;
    font-weight: 400;
  }
  /* the features' names whole, over two lines where they need them: the kit's head is as wide as a word */
  .part :global(.cell-ui-matrix .corner) {
    width: clamp(6.5rem, 24%, 12rem);
  }
  .part :global(.cell-ui-matrix tbody .name),
  .part :global(.cell-ui-matrix tbody .note) {
    white-space: normal;
  }
  .uses {
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 0.5rem;
    min-width: 0;
  }
  .use {
    display: flex;
    align-items: flex-start;
    gap: 0.4rem;
    min-height: 0;
    margin: 0;
    padding: 0.2rem 0.25rem;
    border: 0;
    border-radius: var(--radius);
    background: none;
    color: var(--text);
    font: inherit;
    font-size: 0.8rem;
    line-height: 1.25;
    text-align: left;
    text-decoration: none;
  }
  .use :global(svg) {
    flex: none;
    margin-top: 0.15em;
    color: var(--soft);
  }
  .use:hover:not(:disabled) {
    background: var(--hover);
  }
  .use:disabled {
    color: var(--faint);
  }
  .none {
    margin: 0;
    color: var(--faint);
    font-size: 0.8rem;
  }
  .more {
    font-size: 0.75rem;
  }
  .moment {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    height: 1.3rem;
    margin: 0;
    overflow: hidden;
    color: var(--soft);
    font-size: 0.78rem;
    white-space: nowrap;
  }
  .moment.fresh {
    color: var(--text);
  }
  .moment time {
    flex: none;
    font-size: 0.7rem;
  }
</style>
