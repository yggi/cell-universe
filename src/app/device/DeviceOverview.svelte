<script lang="ts">
  // A device's own page below its head (decisions 130 and 214): its outside, the device in the setup with its jacks and
  // what each is joined to (`Outside`), then its uses. Its inside is its Play page's, its facts its Manage page's. Its
  // uses a table: Play, Edit and Manage down its side (091's groups), its roles along its head
  // (decision 102), each with why it is held (its driver's fact, the person's word, the probe's finding), and where they
  // cross what its providers declare for the role, the safest and the most its own first, then where the app does it
  // elsewhere (its clock in the setups, what this computer hears in Checks). What asks for attention about it lights its
  // plate and a role's column as the home's tiles are lit (decision 175), the latest said in a line over the table.
  import { RECORDS_INTO_LIBRARY, driverFor, ROLE_WORDS, type DevicePage, type Role } from '../../core';
  import { activitiesHere, DO_GROUPS, tierOfActivity, type Activity } from '../contrib';
  import { deviceProbe } from '../device-probe.svelte';
  import { Matrix, type MatrixAxis } from '@yggi/cell-ui/ui';
  import { attention } from '../attention/attention.svelte';
  import { clocks } from '../clock.svelte';
  import { fresh } from '../attention/moments';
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

  /** Where the app does a role's work past this page (decision 130), each a quick action where its providers declare too few. */
  const ELSEWHERE = $derived<Partial<Record<Role, readonly { label: string; icon: IconName; href: string; group: 'control' | 'edit' | 'manage'; first?: true }[]>>>({
    // its templates where its driver keeps them (a Circuit Tracks' MIDI templates): Edit › MIDI's section, first
    ...(driver?.templates
      ? { control: [{ label: driver.templates.label, icon: 'midi' as const, href: tierHref(page, 'edit/midi/templates'), group: 'edit' as const, first: true as const }] }
      : {}),
    interface: [{ label: 'What this computer hears', icon: 'speaker', href: hrefOf('checks'), group: 'manage' }],
    // a recorder onto a card is read in by Import; one into the library keeps its takes there already (decision 167)
    ...(driver?.recorder?.onto === RECORDS_INTO_LIBRARY
      ? {}
      : { recorder: [{ label: 'Import from its card', icon: 'import' as const, href: hrefOf('import'), group: 'edit' as const }] }),
    effect: [{ label: 'Probe it', icon: 'check', href: tierHref(page, 'manage/probe'), group: 'manage' }],
  });
  type Quick = { id: string; label: string; icon?: IconName; group: string; activity?: Activity; href?: string };
  /** What is done for a role in a group, its Play page, then the most its own first: a cell of the table. */
  function uses(role: Role, group: string): Quick[] {
    const own: Quick[] = activities
      .filter((a) => a.roles.includes(role) && a.group === group)
      .map((a, i) => ({ a, i }))
      .sort((x, y) => Number(y.a.id === 'play') - Number(x.a.id === 'play') || x.a.roles.length - y.a.roles.length || x.i - y.i)
      .map(({ a }) => ({ id: a.id, label: a.label, ...(a.icon ? { icon: a.icon } : {}), group: a.group, activity: a }));
    const more = (ELSEWHERE[role] ?? [])
      .filter((e) => e.group === group)
      .map((e) => ({ id: e.href, ...e }))
      .filter((m) => !own.some((o) => o.label === m.label));
    return [...more.filter((m) => m.first), ...own, ...more.filter((m) => !m.first)];
  }
  /** The roles along the table's head, each lit by what asks for attention about it. */
  const columns = $derived<MatrixAxis[]>(
    roles.map((r) => {
      const now = attention.freshFor({ subject: page.name, role: r.role });
      const lasting = attention.lasting(page.name, r.role);
      return {
        id: r.role,
        label: ROLE_WORDS[r.role].label,
        note: r.from === 'driver' ? r.why : FROM[r.from],
        noted: r.from !== 'driver',
        says: `${ROLE_WORDS[r.role].says}${r.from === 'driver' ? '' : ` (${r.why})`}`,
        lit: now ? 'moment' : lasting ? (lasting.tone as 'look' | 'warn') : undefined,
        why: now?.says ?? lasting?.says,
      };
    }),
  );
  const groups: MatrixAxis[] = DO_GROUPS.map((g) => ({ id: g.id, label: g.label, says: `${g.hint}: ${g.when}` }));
  /** The latest moment about it, said over the table; a line always there, so nothing moves. */
  const latest = $derived(attention.under(page.name)[0]);
  // the clocks devices send are heard while its page is open, so its starts and stops are moments (as on the home)
  $effect(() => clocks.watch());
  const run = (a: Activity) => (a.action!.run as (s: typeof subject) => unknown)(subject);
  const FROM = { driver: 'driver', said: 'you said so', probed: 'probed' } as const;
</script>

<section class="part" aria-label="Its graph">
  <h2 class="label">Outside <span class="soft">its jacks and what is on them</span></h2>
  <Outside {page} />
</section>
<section class="part" aria-label="Its uses">
  <h2 class="label">Its uses</h2>
  <p class="moment" class:fresh={!!latest && fresh(latest, attention.clock)} aria-live="polite">
    {#if latest}<Icon name="bell" size="0.9em" /><time class="num">{journalWhen(latest.at)}</time>{latest.says}{:else}<span class="soft">
        Nothing has happened to it yet.
      </span>{/if}
  </p>
  {#if roles.length}
    <Matrix label="What is done with it, by role" rows={groups} {columns}>
      {#snippet cell(g: MatrixAxis, c: MatrixAxis)}
        {@const here = uses(c.id as Role, g.id)}
        <div class="uses">
          {#each here.slice(0, 4) as q (q.id)}
            {#if q.activity?.action}
              <button type="button" class="use" title={q.activity.brief ?? q.label} onclick={() => run(q.activity!)} disabled={session.busy && !q.activity.action.idle}>
                {#if q.icon}<Icon name={q.icon} size="0.9em" />{/if}<span>{q.label}</span>
              </button>
            {:else}
              <a class="use" title={q.activity?.brief ?? q.label} href={q.activity ? tierHref(page, `${tierOfActivity(q.activity)}/${q.activity.id}`) : q.href}>
                {#if q.icon}<Icon name={q.icon} size="0.9em" />{/if}<span>{q.label}</span>
              </a>
            {/if}
          {:else}
            <span class="none" aria-label="Nothing">–</span>
          {/each}
          {#if here.length > 4}<a class="more" href={tierHref(page, g.id)}>{here.length - 4} more</a>{/if}
        </div>
      {/snippet}
    </Matrix>
  {:else}
    <p class="soft none">No role is known for it yet: say its roles, or probe it.</p>
  {/if}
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
  .uses {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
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
