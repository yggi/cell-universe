<script lang="ts">
  // A device's own page below its card (decision 130): a card for each of its roles (decision 102), why it is held (its
  // driver's fact, the person's word, the probe's finding) and two quick actions, each marked by when it is safe (091's
  // groups): what its providers declare for the role first, the safest and the most its own first, then where the app does
  // it elsewhere (its clock in the setups, what this computer hears in Checks). Then a line of its last change and its
  // parts counted, each a link, in place of decision 091's tiles.
  import { changeWords, documentOf, RECORDS_INTO_LIBRARY, driverOf, engineOf, historyOf, ROLE_WORDS, snapshotsOf, type DevicePage, type Role } from '../../core';
  import { activitiesHere, DO_GROUPS, tierOfActivity, type Activity } from '../contrib';
  import { deviceProbe } from '../device-probe.svelte';
  import { devices } from '../devices.svelte';
  import Act from '../../ui/Act.svelte';
  import Card from '../../ui/Card.svelte';
  import Facts, { type Fact } from '../../ui/Facts.svelte';
  import SayRoles from './SayRoles.svelte';
  import { isHostDevice, isKept } from '../host-page';
  import { ICONS, type IconName } from '../icons';
  import { groupsOf } from '../relations.svelte';
  import { hrefOf, tierHref } from '../route.svelte';
  import { session } from '../session.svelte';

  let { page }: { page: DevicePage } = $props();
  const subject = $derived({ type: 'page' as const, page });
  const driver = $derived(driverOf(page.driver));
  const roles = $derived(deviceProbe.roles(page));
  const activities = $derived(activitiesHere(subject));
  const holding = $derived(devices.holdingOf(page));
  const spans = $derived(historyOf(snapshotsOf(page.name, session.pages)));
  const last = $derived(spans.find((s) => s.changes.length));
  const forIt = $derived(groupsOf(page).find((g) => g.key === 'for' && g.dir === 'in')?.pages ?? []);
  const docs = $derived(driver?.documents ?? []);
  const kept = $derived(forIt.filter((p) => documentOf(p)).length);
  const when = (t: string) => t.slice(0, 16).replace('T', ' ');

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
  const rank = (g: string) => DO_GROUPS.findIndex((x) => x.id === g);
  type Quick = { id: string; label: string; icon?: IconName; group: string; activity?: Activity; href?: string };
  function quick(role: Role): Quick[] {
    const own: Quick[] = activities
      .filter((a) => a.roles.includes(role))
      // the safest and the most its own first: Control's before Edit's, a thing of this role alone before the face of all
      .map((a, i) => ({ a, i, score: rank(a.group) + a.roles.length }))
      .sort((x, y) => x.score - y.score || x.i - y.i)
      .map(({ a }) => a)
      .map((a) => ({ id: a.id, label: a.label, ...(a.icon ? { icon: a.icon } : {}), group: a.group, activity: a }));
    const more = (ELSEWHERE[role] ?? []).map((e) => ({ id: e.href, ...e })).filter((m) => !own.some((o) => o.label === m.label));
    return [...more.filter((m) => m.first), ...own, ...more.filter((m) => !m.first)].slice(0, 2);
  }
  const run = (a: Activity) => (a.action!.run as (s: typeof subject) => unknown)(subject);
  const label = (g: string) => DO_GROUPS.find((d) => d.id === g)?.label ?? g;
  const FROM = { driver: 'driver', said: 'you said so', probed: 'probed' } as const;
  /** Its stats under the cards: its last change, its parts counted (each a link), its documents kept. */
  const stats = $derived<Fact[]>(isHostDevice(page) ? hostStats() : pageStats());
  /** This computer's: its engines and its setups, since nothing is kept on it or for it as a device's page is (decision 150). */
  function hostStats(): Fact[] {
    const engines = (driver?.engines ?? []).map((e) => engineOf(e)?.label ?? e);
    return [
      { text: `${engines.length} ${engines.length === 1 ? 'engine' : 'engines'}: ${engines.join(', ')}`, href: tierHref(page, 'manage/driver') },
      { text: `${session.pages.filter((p) => p.kind === 'setup').length} setups`, href: tierHref(page, 'edit/general') },
    ];
  }
  function pageStats(): Fact[] {
    return [
      {
        text: last
          ? `${changeWords(last.changes[0]!, driver?.parameters ?? [])}${last.changes.length > 1 ? `, and ${last.changes.length - 1} more` : ''} · changed ${when(last.from)}`
          : spans.length
            ? `unchanged since ${when(spans.at(-1)!.from)}`
            : 'no history yet',
      },
      { text: `On it ${holding?.placements.length ?? 0}`, href: tierHref(page, 'edit/general') },
      { text: `For it ${forIt.length - kept}`, href: tierHref(page, 'edit/general') },
      ...(docs.length ? [{ text: `${kept} of ${docs.length} documents kept` }] : []),
    ];
  }
</script>

{#if roles.length}
  <section class="roles" aria-label="Its roles">
    {#each roles as r (r.role)}
      <Card title={ROLE_WORDS[r.role].label} note={r.from === 'driver' ? r.why : FROM[r.from]} noted={r.from !== 'driver'} noteTitle={r.why} says={ROLE_WORDS[r.role].says}>
        {#each quick(r.role) as q (q.id)}
          {#if q.activity?.action}
            <Act
              label={q.label}
              glyph={q.icon && ICONS[q.icon]}
              tag={label(q.group)}
              title={q.activity.brief}
              onclick={() => run(q.activity!)}
              disabled={session.busy && !q.activity.action.idle}
            />
          {:else}
            <Act
              label={q.label}
              glyph={q.icon && ICONS[q.icon]}
              tag={label(q.group)}
              href={q.activity ? tierHref(page, `${tierOfActivity(q.activity)}/${q.activity.id}`) : q.href}
            />
          {/if}
        {:else}
          <p class="soft none">Nothing here does it yet.</p>
        {/each}
      </Card>
    {/each}
  </section>
{/if}

<div class="line soft">
  <Facts facts={stats} />{#if isKept(page)}<SayRoles {page} />{/if}
</div>

<style>
  .roles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
    gap: 0.7rem;
  }
  .none {
    margin: 0;
    font-size: 0.8rem;
  }
  .line {
    margin: 0;
    font-size: 0.82rem;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    align-items: center;
    justify-content: space-between;
  }
</style>
