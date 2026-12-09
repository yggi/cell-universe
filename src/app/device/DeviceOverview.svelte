<script lang="ts">
  // A device's own page below its card (decision 130): a card for each of its roles (decision 102), why it is held (its
  // driver's fact, the person's word, the probe's finding) and two quick actions, each marked by when it is safe (091's
  // groups): what its providers declare for the role first, the safest and the most its own first, then where the app does
  // it elsewhere (its clock in the setups, what this computer hears in Checks). Then a line of its last change and its
  // parts counted, each a link, in place of decision 091's tiles.
  import { changeWords, documentOf, driverOf, historyOf, ROLE_WORDS, snapshotsOf, type DevicePage, type Role } from '../../core';
  import { activitiesHere, DO_GROUPS, partOfActivity, type Activity } from '../contrib';
  import { deviceProbe } from '../device-probe.svelte';
  import { devices } from '../devices.svelte';
  import Icon from '../Icon.svelte';
  import type { IconName } from '../icons';
  import { groupsOf } from '../relations.svelte';
  import { hrefOf, partHref } from '../route.svelte';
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
  const ELSEWHERE: Partial<Record<Role, readonly { label: string; icon: IconName; href: string; group: 'control' | 'edit' | 'manage' }[]>> = {
    sequencer: [{ label: 'Its clock in a setup', icon: 'clock', href: hrefOf('setups'), group: 'control' }],
    interface: [{ label: 'What this computer hears', icon: 'speaker', href: hrefOf('checks'), group: 'manage' }],
    recorder: [{ label: 'Import from its card', icon: 'import', href: hrefOf('import'), group: 'edit' }],
    mixer: [{ label: 'Its routing in a setup', icon: 'plug', href: hrefOf('setups'), group: 'control' }],
    effect: [{ label: 'Probe it', icon: 'check', href: hrefOf('probe'), group: 'manage' }],
    control: [{ label: 'MIDI log', icon: 'log', href: hrefOf('midi'), group: 'manage' }],
  };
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
    const more: Quick[] = (ELSEWHERE[role] ?? []).map((e) => ({ id: e.href, ...e }));
    return [...own, ...more.filter((m) => !own.some((o) => o.label === m.label))].slice(0, 2);
  }
  const run = (a: Activity) => (a.action!.run as (s: typeof subject) => unknown)(subject);
  const label = (g: string) => DO_GROUPS.find((d) => d.id === g)?.label ?? g;
  const FROM = { driver: 'driver', said: 'you said so', probed: 'probed' } as const;
</script>

{#if roles.length}
  <section class="roles" aria-label="Its roles">
    {#each roles as r (r.role)}
      <article class="role">
        <header>
          <h2>{ROLE_WORDS[r.role].label}</h2>
          <span class="from" class:said={r.from !== 'driver'} title={r.why}>{r.from === 'driver' ? r.why : FROM[r.from]}</span>
        </header>
        <p class="says">{ROLE_WORDS[r.role].says}</p>
        <div class="quick">
          {#each quick(r.role) as q (q.id)}
            {#if q.activity?.action}
              <button type="button" class="act" title={q.activity.brief} onclick={() => run(q.activity!)} disabled={session.busy && !q.activity.action.idle}>
                {#if q.icon}<Icon name={q.icon} size="0.95em" />{/if}<span class="t">{q.label}</span><span class="g">{label(q.group)}</span>
              </button>
            {:else}
              <a class="act" href={q.activity ? partHref(page, `${partOfActivity(q.activity)}/${q.activity.id}`) : q.href}>
                {#if q.icon}<Icon name={q.icon} size="0.95em" />{/if}<span class="t">{q.label}</span><span class="g">{label(q.group)}</span>
              </a>
            {/if}
          {:else}
            <p class="soft none">Nothing here does it yet.</p>
          {/each}
        </div>
      </article>
    {/each}
  </section>
{/if}

<p class="line soft">
  {#if last}
    <span>{changeWords(last.changes[0]!, driver?.parameters ?? [])}{last.changes.length > 1 ? `, and ${last.changes.length - 1} more` : ''} · changed {when(last.from)}</span>
  {:else}<span>{spans.length ? `unchanged since ${when(spans.at(-1)!.from)}` : 'no history yet'}</span>{/if}
  <a href={partHref(page, 'on')}>On it {holding?.placements.length ?? 0}</a>
  <a href={partHref(page, 'for')}>For it {forIt.length - kept}</a>
  {#if docs.length}<span>{kept} of {docs.length} documents kept</span>{/if}
</p>

<style>
  .roles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
    gap: 0.7rem;
  }
  .role {
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 0.7rem 0.8rem;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    min-width: 0;
  }
  header {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    min-width: 0;
  }
  h2 {
    margin: 0;
    font-size: 0.95rem;
  }
  .from {
    margin-left: auto;
    font: 0.68rem var(--mono);
    color: var(--faint);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .from.said {
    color: var(--look);
  }
  p {
    margin: 0;
  }
  .says {
    font-size: 0.8rem;
    color: var(--soft);
  }
  .quick {
    display: grid;
    gap: 0.4rem;
    margin-top: auto;
  }
  .act {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    min-height: 36px;
    padding: 0 0.6rem;
    border: 1px solid var(--line-strong);
    border-radius: 4px;
    color: var(--text);
    text-decoration: none;
    background: none;
    font-size: 0.85rem;
    min-width: 0;
  }
  a.act:hover {
    border-color: var(--accent);
  }
  .t {
    flex: 1;
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .g {
    font: 0.6rem var(--mono);
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--faint);
  }
  .none {
    font-size: 0.8rem;
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 1rem;
    font-size: 0.82rem;
  }
  .line a {
    color: var(--soft);
  }
</style>
