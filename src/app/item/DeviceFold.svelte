<script lang="ts">
  // A device on the devices view (decision 158): one line that opens into its card in place (the ui layer's `Fold`). Its
  // line says what it is, what it is doing now (what providers declare it says at a glance, briefly), how it stands and
  // one thing to do; its card that glance cell by cell, its tools as rows by tier (decision 156) and a line of where it
  // speaks and what it runs. A device found and not kept says what adding it means, and can be said not to be the
  // person's; one kept and not here says when it was last seen and which setup misses it. Its own page draws `DeviceCard`.
  import { rolesOf, ROLE_WORDS, type AudioFound, type DevicePage, type Found } from '../../core';
  import { actionsHere, glanceOf, DO_GROUPS, type Subject } from '../contrib';
  import { devices } from '../devices.svelte';
  import { deviceProbe } from '../device-probe.svelte';
  import { askFirmware } from '../pages.svelte';
  import { hrefOf } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import Icon from '../Icon.svelte';
  import { ICONS } from '../icons';
  import Act from '../../ui/Act.svelte';
  import Fold from '../../ui/Fold.svelte';
  import Pill from '../../ui/Pill.svelte';
  import Popover from '../../ui/Popover.svelte';
  import { deviceAtAGlance } from './device';
  import DeviceIcon from './DeviceIcon.svelte';
  import { toolLinks } from './device-tools';

  let {
    page,
    found,
    open = $bindable(false),
  }: {
    page?: DevicePage | undefined;
    found?: { midi?: Found; audio?: AudioFound } | undefined;
    open?: boolean;
  } = $props();

  const d = $derived(deviceAtAGlance(page, found));
  const subject = $derived<Subject | undefined>(page ? { type: 'page', page } : undefined);
  const presence = $derived(!page ? 'new' : d.online ? 'known' : 'offline');
  const unknown = $derived(!!d.driver?.generic);
  const roles = $derived(page ? deviceProbe.roles(page) : rolesOf(d.driver));
  // what it is, by its driver's words, and the first of its roles
  const sub = $derived(
    [
      d.what,
      unknown || d.driver?.fallback
        ? ''
        : roles
            .slice(0, 3)
            .map((r) => ROLE_WORDS[r.role].label.toLowerCase())
            .join(', ') + (roles.length > 3 ? ` +${roles.length - 3}` : ''),
    ]
      .filter(Boolean)
      .join(' · '),
  );
  const ROLE: Readonly<Record<string, string>> = { speaks: 'speaks', jacks: 'jacks', editor: 'editor', more: 'also', other: 'other' };
  const cells = $derived(subject ? glanceOf(subject) : []);
  const tools = $derived(page ? toolLinks(page) : []);
  const tierOf = (g: string) => DO_GROUPS.find((x) => x.id === g)?.label.toLowerCase() ?? g;
  const problems = $derived(page ? (devices.live[page.name]?.state.problems ?? []) : []);
  const loaded = $derived(setups.loadedPage());
  const seen = $derived(page ? devices.seen(page) : undefined);
  const when = (iso: string) => {
    const t = new Date(iso);
    const today = new Date().toDateString() === t.toDateString();
    return today ? `today ${t.toTimeString().slice(0, 5)}` : t.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ` ${t.toTimeString().slice(0, 5)}`;
  };
  const missed = $derived(!!page && presence === 'offline' && setups.expected().has(page.name));
  const ports = $derived(found ? 1 + (found.midi?.others?.length ?? 0) + (found.audio && found.midi ? 1 : 0) : 0);
  const line = $derived.by(() => {
    if (presence === 'new') return `${ports} port${ports === 1 ? '' : 's'}`;
    if (presence === 'offline') return seen ? `seen ${when(seen)}` : 'never seen here';
    // read today: by its time alone
    const read = d.read?.replace(new Date().toISOString().slice(0, 10) + ' ', '');
    return [...cells.filter((c) => c.brief).map((c) => c.value), read].filter(Boolean).join(' · ');
  });
  // its one action on the line: the first its providers rank primary (Read); the rest in ⋯
  const actions = $derived(subject ? actionsHere(subject) : []);
  const first = $derived(actions.find((a) => a.rank === 'primary'));
  const rest = $derived(actions.filter((a) => a !== first));
  let menu = $state(false);
  const run = (a: (typeof actions)[number]) => {
    menu = false;
    void (a.run as (s: Subject) => unknown)(subject!);
  };

  async function add(probe = false): Promise<void> {
    if (!found || !(await devices.add(found))) return;
    const kept = found.midi ? devices.pageFor(found.midi) : found.audio ? devices.pageForAudio(found.audio) : undefined;
    const href = probe && kept ? toolLinks(kept).find((t) => t.id === 'probe')?.href : undefined;
    if (href) location.hash = href.slice(1);
  }
</script>

{#snippet picture()}<DeviceIcon driver={d.driver} {page} found={d.midi} online={d.online} reading={d.reading} height={26} />{/snippet}
{#snippet facts()}{line}{/snippet}
{#snippet status()}
  {#if problems.length}<Pill tone="warn" title={problems.join('; ')}>problem</Pill>
  {:else if presence === 'new'}<Pill tone={unknown ? 'look' : 'normal'}>{unknown ? 'unknown' : 'new'}</Pill>
  {:else if missed}<Pill tone="look">{loaded?.title ?? 'the setup'} misses it</Pill>
  {:else if page && loaded?.devices.includes(page.name)}<Pill tone="normal">in {loaded.title}</Pill>
  {/if}
{/snippet}
{#snippet action()}
  {#if presence === 'new'}
    <button class="primary small" aria-label="Add to the library" title="Add to the library" disabled={session.busy || !session.library} onclick={() => add()}>Add</button>
  {:else}
    {#if page}<a class="go" href={hrefOf('devices', page.name)} title="Open its page" aria-label="Open {d.title}'s page"><Icon name="link" size="0.95em" /></a>{/if}
    {#if first}<button class="small" class:primary={presence === 'known'} disabled={session.busy && !first.idle} onclick={() => run(first)}>{first.label}</button>{/if}
    {#if rest.length}
      <Popover label="More for {d.title}" class="ghost icon small" width="16rem" bind:open={menu}>
        {#snippet button()}<Icon name="more" />{/snippet}
        <div class="menu" role="menu">
          {#each rest as a (a.id)}<button role="menuitem" class="ghost" class:danger={a.danger} disabled={session.busy && !a.idle} onclick={() => run(a)}>
              {#if a.icon}<Icon name={a.icon} size="0.9em" />{/if}{a.label}
            </button>{/each}
        </div>
      </Popover>
    {/if}
  {/if}
{/snippet}

<Fold title={d.title} {sub} bind:open fresh={presence === 'new'} dim={presence === 'offline'} {picture} {facts} {status} {action}>
  {#if presence === 'new'}
    <p class="soft">
      {#if unknown}No driver knows it by its ports' names: added, it is {d.what}, and a probe asks who it is and what it does.
      {:else}Its driver knows it: <b>{d.what}</b>. Adding it keeps a page for it; nothing is sent to it.{/if}
    </p>
    {#if d.ports.length}<div class="ports">
        {#each d.ports as p (p.role + p.label)}<span class="chip cell-ui-chip" class:main={p.role === 'speaks'} title="{p.about} · {p.ways}">
            <span class="ways">{ROLE[p.role] ?? p.role}</span>
            {p.label} <span class="ways">{p.ways}</span>
          </span>{/each}
      </div>{/if}
    <div class="tools">
      {#if unknown && found?.midi}<Act label="Add and probe it" glyph={ICONS.check} tag="manage" disabled={session.busy || !session.library} onclick={() => add(true)} />{/if}
      <Act label="Not mine: don’t offer it again" glyph="close" onclick={() => found && devices.ignore(found)} />
    </div>
  {:else}
    {#if presence === 'offline'}
      <p class="soft">
        {seen ? `Last seen ${when(seen)}.` : 'Never seen on this computer.'}
        {#if missed}{loaded?.title ?? 'The setup'} expects it: its checks warn while it is away.{/if}
      </p>
    {/if}
    {#if cells.length}<div class="glance">
        {#each cells as c (c.label)}<div class="cell" class:look={c.tone === 'look'} class:warn={c.tone === 'warn'}>
            <p class="k">{c.label}</p>
            <p class="v" title={c.value}>
              {#if c.href}<a href={c.href}>{c.value}</a>{:else}{c.value}{/if}
            </p>
            {#if c.says}<p class="s">{c.says}</p>{/if}
          </div>{/each}
      </div>{/if}
    {#if tools.length}<nav class="tools" aria-label="Its tools">
        {#each tools as t (t.id)}<Act label={t.label} glyph={t.icon ? ICONS[t.icon] : undefined} tag={tierOf(t.group)} href={t.href} />{/each}
      </nav>{/if}
    <p class="foot">
      {#if d.ports[0]}<span class="mono">{d.ports[0].label}</span> {d.ports[0].ways}{:else}{d.where}{/if}
      {#if d.firmware}· firmware <span class="mono">{d.runs?.release ?? d.firmware}</span>
        {d.runs?.how ?? 'assumed'}{#if page && d.releases.length}<button class="ghost small" onclick={() => askFirmware(page, d.releases)}>Say…</button>{/if}{/if}
      {#if d.can.all}· <span title={d.can.list}>{d.can.done} of {d.can.all} features</span>{/if}
    </p>
    {#if problems.length}<p class="warn">{problems.join('; ')}</p>{/if}
  {/if}
</Fold>

<style>
  .soft {
    color: var(--soft);
    margin: 0;
  }
  .warn {
    color: var(--warn);
    margin: 0;
  }
  .ports {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .chip {
    font-family: var(--mono);
    font-size: 0.75rem;
  }
  .chip.main {
    border-color: var(--accent);
  }
  .ways {
    color: var(--faint);
  }
  .glance {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
    border: 1px solid var(--line);
  }
  .cell {
    padding: 0.55rem 0.75rem;
    border-right: 1px solid var(--line);
    min-width: 0;
  }
  .cell:last-child {
    border-right: 0;
  }
  .cell p {
    margin: 0;
  }
  .k {
    font-family: var(--mono);
    font-size: 0.66rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--faint);
  }
  .v {
    font-weight: 600;
    margin-top: 0.2rem !important;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .v a {
    color: var(--text);
  }
  .s {
    font-size: 0.75rem;
    color: var(--soft);
  }
  .look .s {
    color: var(--look);
  }
  .warn .s {
    color: var(--warn);
  }
  .tools {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
    gap: 0 1rem;
  }
  .foot {
    margin: 0;
    font-size: 0.78rem;
    color: var(--soft);
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    align-items: center;
  }
  .mono {
    font-family: var(--mono);
    font-size: 0.75rem;
  }
  .go {
    display: inline-grid;
    place-items: center;
    width: 1.8rem;
    height: 1.8rem;
    color: var(--soft);
  }
  .go:hover {
    color: var(--text);
  }
  .menu {
    display: grid;
  }
  .menu button {
    justify-content: flex-start;
    gap: 0.5rem;
  }
  .danger {
    color: var(--warn);
  }
</style>
