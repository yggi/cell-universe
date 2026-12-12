// The Circuit Tracks' working memory as the app knows it (decision 045): what each synth plays, where it came from,
// and the way back. One place for the face, the patch editor and the synths' cards: a patch read from the device, loaded
// from the library, edited here or on the device (its knobs heard), kept as a page. Loading writes only the synth's
// working memory (Replace Current Patch, p. 13; decision 009), asks first once a visit (decision 022), keeps what it
// overwrites as a snapshot before (decision 004), and reads the synth back to check it took.
import {
  currentPatch,
  fieldValue,
  heldPatch,
  isCircuitPatch,
  freeTitle,
  isItem,
  liveMessages,
  messagesOf,
  loadCurrentPatch,
  patchFollower,
  patchOf,
  patchPageFiles,
  patchSysex,
  readNotice,
  readPatchSysex,
  soundMatch,
  SOUND_MATCH_LIMIT,
  synthValues,
  withField,
  type DevicePage,
  type ItemPage,
  type Parameter,
  type PatchField,
  type TrackId,
  CIRCUIT_TRACKS_DRIVER,
} from '../../../core';
import { sha256 } from '../../../web/codec';
import { fileOf } from '../../page-file';
import { chosen } from '../chosen.svelte';
import { devices } from '../../devices.svelte';
import { dialogs } from '../../dialogs.svelte';
import { channelsSet } from '../channels';
import { now, session } from '../../session.svelte';
import { keep } from '../../changes.svelte';
import { verdictFor } from '../../impacts.svelte';
import { notify } from '../../notify.svelte';
import { states } from '../../states.svelte';

export type Synth = 0 | 1;

/** What a synth plays, as last known here. */
export interface SynthMemory {
  /** Its patch's 340 bytes; null until read. */
  readonly body: Uint8Array | null;
  /** The patch as it was read, loaded or kept, before any edit: what the editor marks changes against. */
  readonly base?: Uint8Array;
  /** Where it came from, in words. */
  readonly from: string;
  /** The library's page it was loaded from or kept as. */
  readonly item?: string;
  /** Changed since it was read, loaded or kept: by the editor here, or by a knob on the device. */
  readonly edited: boolean;
  /** What it played before the last load here, kept as a snapshot first: what Revert loads. */
  readonly before?: Uint8Array;
}

export interface DeviceMemory {
  readonly synths: readonly [SynthMemory, SynthMemory];
  /** What is under way, in words. */
  readonly busy: string;
  /** What was last said: a problem, or what the device did. */
  readonly note: string;
}

const UNREAD: SynthMemory = { body: null, from: 'not read yet', edited: false };
const FRESH: DeviceMemory = { synths: [UNREAD, UNREAD], busy: '', note: '' };
const nameOf = (body: Uint8Array | null) => {
  const p = body && patchOf(body);
  return p && !('problem' in p) ? p.name : '';
};

/** The channels set for a device's remote control, as `RemoteControl.svelte` keeps them in this browser. */
export function channelsFor(page: DevicePage): Record<string, number> {
  return channelsSet(page);
}

class CircuitMemory {
  #all = $state<Readonly<Record<string, DeviceMemory>>>({});
  /** Loads said yes to this visit, by device. */
  #allowed = new Set<string>();
  #watching = new Map<string, { count: number; stop: () => void }>();
  #resend = new Map<string, ReturnType<typeof setTimeout>>();
  #reread = new Map<string, ReturnType<typeof setTimeout>>();
  /** Devices whose synths were read on their own this visit, as a patch's page opened on them: once each. */
  #looked = new Set<string>();

  of(page: DevicePage): DeviceMemory {
    return this.#all[page.name] ?? FRESH;
  }

  #set(page: DevicePage, change: (m: DeviceMemory) => Partial<DeviceMemory>): void {
    const m = this.of(page);
    this.#all = { ...this.#all, [page.name]: { ...m, ...change(m) } };
  }

  #synth(page: DevicePage, synth: Synth, change: (s: SynthMemory) => SynthMemory): void {
    this.#set(page, (m) => {
      const synths = [...m.synths] as [SynthMemory, SynthMemory];
      synths[synth] = change(synths[synth]);
      return { synths };
    });
  }

  /** The track chosen on the face, on the device or here (decision 047): the face's choice, Synth 1 until one is made. */
  track(page: DevicePage): TrackId {
    return chosen.of(page, 'synth1') as TrackId;
  }

  choose(page: DevicePage, track: TrackId): void {
    chosen.set(page, track);
  }

  /** Each patch page's patch by its file's hash, as read from the library once: what a synth's patch is compared with by sound. */
  #bodies = new Map<string, Uint8Array | null>();

  /**
   * The library's page of a synth's patch (cell-universe#220): the page whose file is its exact bytes, else the first patch
   * page that sounds the same, its name aside (`sameSound`), of at most `SOUND_MATCH_LIMIT` pages; past that none, and
   * the note says why. A page's file in a remote space isn't fetched for it.
   */
  async #itemFor(body: Uint8Array): Promise<{ readonly item?: string; readonly note?: string }> {
    // a page's file is its patch for synth 1, as a new patch is kept, or for the synth it was read from, as a synth is kept
    const hashes = await Promise.all(([0, 1] as const).map(async (n) => `sha256:${await sha256(patchSysex(body, n))}`));
    const exact = session.pages.find((p) => isItem(p) && !!p.hash && hashes.includes(p.hash));
    if (exact) return { item: exact.name };
    const pages = session.pages.filter((p): p is ItemPage => isItem(p) && isCircuitPatch(p));
    const bodyOf = async (p: ItemPage): Promise<Uint8Array | null> => {
      const key = p.hash ?? p.name;
      if (!this.#bodies.has(key)) {
        const read = await fileOf(p, false).then(readPatchSysex, () => null);
        this.#bodies.set(key, read && !('problem' in read) ? read.body : null);
      }
      return this.#bodies.get(key) ?? null;
    };
    if (pages.length > SOUND_MATCH_LIMIT) return { note: `${pages.length} patch pages: past ${SOUND_MATCH_LIMIT}, which page a synth plays isn’t looked for by its sound` };
    const candidates = (await Promise.all(pages.map(async (p) => ({ name: p.name, body: await bodyOf(p) })))).filter((c): c is { name: string; body: Uint8Array } => !!c.body);
    const { match } = soundMatch(body, candidates);
    return match ? { item: match.name } : {};
  }

  /** A synth's page looked for once its patch is known, and taken where the synth still plays that patch. */
  async #match(page: DevicePage, synth: Synth, body: Uint8Array): Promise<string | undefined> {
    const { item, note } = await this.#itemFor(body);
    if (this.of(page).synths[synth].body !== body) return note;
    this.#synth(page, synth, (s) => {
      const { item: _, ...rest } = s;
      return item ? { ...rest, item } : rest;
    });
    return note;
  }

  /** Both synths' current patches, or one's, read by the dump request (p. 14): no snapshot, only a look (Read saves one). */
  async read(page: DevicePage, only?: Synth): Promise<void> {
    this.#set(page, () => ({ busy: 'Reading…', note: '' }));
    const problems: string[] = [];
    for (const synth of only === undefined ? ([0, 1] as const) : [only]) {
      const got = await devices.withLink(page, async (link) => {
        if (synth && only === undefined) await link.pause(20);
        return currentPatch(link, synth);
      });
      if (typeof got === 'string') {
        problems.push(got);
        break;
      }
      const patch = got ? readPatchSysex(got) : { problem: 'no patch came back within a second' };
      if ('problem' in patch) {
        problems.push(`synth ${synth + 1}: ${patch.problem}`);
        continue;
      }
      states.know(page, synthValues(`synth${synth + 1}`, patch.body), 'read');
      this.#synth(page, synth, (s) => ({
        body: patch.body,
        base: patch.body,
        from: `read at ${new Date().toLocaleTimeString()}`,
        edited: false,
        ...(s.before ? { before: s.before } : {}),
      }));
      const note = await this.#match(page, synth, patch.body);
      if (note && !problems.includes(note)) problems.push(note);
    }
    this.#set(page, () => ({ busy: '', note: problems.join('; ') }));
  }

  /**
   * Both synths read on their own, without asking, where either isn't known yet (a read, decision 013): once a visit
   * for each device, so a patch's page knows at once which synth plays what, and a load needs no read of its own first.
   */
  /** The time of each device's read last taken, by its page. */
  #taken = new Map<string, string>();

  look(page: DevicePage): void {
    const m = this.of(page);
    if (this.#looked.has(page.name) || m.busy || m.synths.every((s) => s.body)) return;
    this.#looked.add(page.name);
    void this.read(page);
  }

  /** What a read of the device (its Read action) found, taken in. */
  take(page: DevicePage, held: readonly { readonly slot: string; readonly bytes: Uint8Array }[], at: string): void {
    // a read is taken once: its view drawn again later (another tab) must not undo a load made since
    if (this.#taken.get(page.name) === at) return;
    this.#taken.set(page.name, at);
    for (const synth of [0, 1] as const) {
      const h = held.find((x) => x.slot === `synth-${synth + 1}`);
      const patch = h && readPatchSysex(h.bytes);
      if (!patch || 'problem' in patch) continue;
      const known = this.of(page).synths[synth];
      if (known.body && !known.edited && patch.body.every((b, i) => b === known.body![i])) continue;
      states.know(page, synthValues(`synth${synth + 1}`, patch.body), 'read');
      this.#synth(page, synth, (s) => ({
        body: patch.body,
        base: patch.body,
        from: `read at ${new Date(at).toLocaleTimeString()}`,
        edited: false,
        ...(s.before ? { before: s.before } : {}),
      }));
      void this.#match(page, synth, patch.body).then((note) => note && this.#set(page, () => ({ note })));
    }
  }

  /**
   * A patch loaded into a synth's working memory: a parameter set (decision 073), its values replacing the synth's, judged
   * by the person's allowance (done at once by default, else asked once a visit, or refused); what the synth plays read
   * first, before any question, so a device that doesn't answer is said at once and nothing waits on it; kept as a
   * snapshot before (decision 004), sent, and read back to check. Returns whether it went through.
   */
  async load(
    page: DevicePage,
    synth: Synth,
    body: Uint8Array,
    from?: ItemPage | { readonly name: string; readonly title: string },
    revert = false,
    /** The person already said yes for this load, as a setup's one question (cell-universe#93). */
    asked = false,
  ): Promise<boolean> {
    const name = nameOf(body) || from?.title || 'this patch';
    const verdict = verdictFor('person', 'parameter');
    if (verdict === 'never') {
      notify('Not loaded: setting a parameter is past what Settings → Acting on devices allows you here.', 'warn');
      return false;
    }
    // what the synth plays, read first and without asking (a read): what is kept before it is overwritten (decision
    // 004), and the device heard answering before anything is asked or sent; a silent one is said at once
    this.#set(page, () => ({ busy: `Reading Synth ${synth + 1}…`, note: '' }));
    const read = await devices.withLink(page, (link) => currentPatch(link, synth));
    const was = typeof read === 'string' || !read ? undefined : readPatchSysex(read);
    if (!was || 'problem' in was) {
      const why =
        typeof read === 'string'
          ? read
          : !read
            ? `Synth ${synth + 1} said nothing in a second when asked what it plays`
            : `Synth ${synth + 1}’s patch could not be read (${(was as { problem: string }).problem})`;
      this.#set(page, () => ({ busy: '', note: `${why}: nothing was sent.` }));
      notify(`Not loaded: ${why}, so nothing was sent.`, 'error');
      return false;
    }
    this.#synth(page, synth, (s) => (s.body ? s : { ...s, body: was.body, base: was.body, from: `read at ${new Date().toLocaleTimeString()}` }));
    if (verdict === 'ask' && !asked && !this.#allowed.has(page.name)) {
      this.#set(page, () => ({ busy: '' }));
      const yes = await dialogs.ask({
        title: `Load “${name}” into Synth ${synth + 1}?`,
        body: `It replaces what Synth ${synth + 1} plays, “${was.name}”, in its working memory only: nothing is written to the flash of ${page.title}, and it is gone on a restart unless saved there. What it plays now is kept in the library first, so Revert brings it back. Not asked again this visit.`,
        confirm: 'Load',
      });
      if (!yes) return false;
      this.#allowed.add(page.name);
    }
    this.#set(page, () => ({ busy: revert ? 'Reverting…' : `Loading into Synth ${synth + 1}…`, note: '' }));
    let kept = '';
    const ok = await session.task(`${revert ? 'Reverting' : `Loading “${name}” into`} Synth ${synth + 1}…`, async () => {
      // kept and sent over one link: the snapshot's write reloads the library, its page then another object
      const got = await devices.withLink(page, async (link) => {
        const snap = await devices.keep(
          page,
          {
            facts: [],
            held: [heldPatch(synth, read as Uint8Array, was.name, was.category, was.genre)],
            placements: [{ slot: `synth-${synth + 1}`, name: was.name }],
            problems: [],
          },
          undefined,
          { part: true },
        );
        kept = snap.name;
        await link.pause(20);
        return { was: was.body, loaded: await loadCurrentPatch(link, synth, body) };
      });
      if (typeof got === 'string') throw new Error(got);
      if (!got.loaded.ok) throw new Error(got.loaded.problem);
      // the whole patch went by SysEx: each field a message reaches is now known as sent (decision 074)
      states.know(page, synthValues(`synth${synth + 1}`, body), 'sent');
      this.#synth(page, synth, () => ({
        body: body.slice(),
        base: body.slice(),
        from: revert ? 'reverted' : from ? `loaded from ${from.title}` : 'loaded',
        edited: false,
        ...(from && !revert ? { item: from.name } : {}),
        ...(revert ? {} : { before: got.was }),
      }));
      session.said = `${revert ? 'Reverted' : `Loaded “${name}” into`} Synth ${synth + 1}; what it played is kept in ${kept}.`;
    });
    this.#set(page, () => ({ busy: '' }));
    return ok;
  }

  /** The patch a synth played before the last load here, loaded again. */
  revert(page: DevicePage, synth: Synth, asked = false): Promise<boolean> {
    const before = this.of(page).synths[synth].before;
    return before ? this.load(page, synth, before, undefined, true, asked) : Promise.resolve(false);
  }

  /**
   * A field changed on a synth: in what the app knows it plays, and on the device, by its CC or NRPN; a field with none
   * (the mod matrix's slots 13–20) by the whole patch, sent a fifth of a second after the last change.
   */
  set(page: DevicePage, synth: Synth, field: PatchField, value: number): void {
    const known = this.of(page).synths[synth].body;
    if (!known) return;
    const body = withField(known, field, value);
    this.#synth(page, synth, (s) => ({ ...s, body, edited: true }));
    const channel = channelsFor(page)[synth ? 'synth2' : 'synth1']!;
    const messages = liveMessages(field, fieldValue(body, field), channel);
    if (messages.length) return void messages.forEach((m) => devices.play(page, m));
    const key = `${page.name}:${synth}`;
    clearTimeout(this.#resend.get(key));
    this.#resend.set(
      key,
      setTimeout(() => {
        const now = this.of(page).synths[synth].body;
        if (now) void devices.withLink(page, async (link) => link.send(patchSysex(now, synth)));
      }, 200),
    );
  }

  /** A parameter with no byte in the patch (an LFO's flag) sent to a synth as it plays. */
  sendLive(page: DevicePage, synth: Synth, parameter: Parameter, value: number): void {
    const channel = channelsFor(page)[synth ? 'synth2' : 'synth1']!;
    messagesOf(parameter, value, channel).forEach((m) => devices.play(page, m));
    this.#synth(page, synth, (s) => ({ ...s, edited: true }));
  }

  /** A synth's patch as it stands kept as an instrument page: a new page beside what it was loaded from. */
  async keep(page: DevicePage, synth: Synth): Promise<void> {
    const body = this.of(page).synths[synth].body;
    if (!body) return;
    const name = nameOf(body) || `Synth ${synth + 1}`;
    const title = await dialogs.text({
      title: `Keep Synth ${synth + 1}’s patch`,
      body: 'As an instrument page in the library, as it plays now.',
      label: 'Title',
      value: name,
      confirm: 'Keep',
    });
    if (title === null) return;
    await session.task(`Keeping ${title}…`, async () => {
      const at = now();
      const pages = [...(session.library?.pages.values() ?? [])];
      // a title no patch page has, so the patches' list names each once
      const free = freeTitle(title, 'instruments/circuit-tracks/', pages);
      const made = await patchPageFiles(body, {
        title: free,
        source: page.name,
        taken: at,
        sha256,
        tags: page.tags,
        says: `Kept from [[${page.name}]]'s synth ${synth + 1} at ${at}.`,
      });
      // the same patch, kept before: its page is named by its bytes' hash, so it is that page, never written over
      const same = pages.find((p) => isItem(p) && p.hash === made.hash);
      if (same) {
        this.#synth(page, synth, (s) => ({ ...s, base: body, item: same.name, edited: false, from: `kept as ${same.title}` }));
        session.said = `Synth ${synth + 1}’s patch is kept already, as ${same.title}: nothing was written.`;
        return;
      }
      await keep({ say: `Kept Synth ${synth + 1}’s patch as ${made.name}.`, creates: [`${made.name}.md`], write: made.files });
      this.#synth(page, synth, (s) => ({ ...s, base: body, item: made.name, edited: false, from: `kept as ${free}` }));
    });
  }

  /** What the device sends, taken in: a track chosen on it, a knob turned on a synth, a patch or project loaded there. */
  heard(page: DevicePage, data: Uint8Array, follow: Map<number, ReturnType<typeof patchFollower>>): void {
    const notice = readNotice(data);
    if (notice?.kind === 'track') return this.choose(page, notice.track);
    if (notice?.kind === 'projects')
      return void this.#set(page, () => ({ note: `${page.title} opened its projects or packs: choosing one there replaces what both synths play.` }));
    const kind = (data[0] ?? 0) & 0xf0;
    const channel = ((data[0] ?? 0) & 0x0f) + 1;
    const ch = channelsFor(page);
    const synth: Synth | undefined = channel === ch.synth1 ? 0 : channel === ch.synth2 ? 1 : undefined;
    if (kind === 0xc0 && (synth !== undefined || channel === 16)) return this.#rereadSoon(page, synth);
    if (kind !== 0xb0 || synth === undefined) return;
    if (!follow.has(channel)) follow.set(channel, patchFollower());
    const got = follow.get(channel)!(data);
    const known = this.of(page).synths[synth].body;
    if (got && known && fieldValue(known, got.field) !== got.value) this.#synth(page, synth, (s) => ({ ...s, body: withField(known, got.field, got.value), edited: true }));
  }

  /** A program change heard: the device loaded a patch or a project; read once it has settled (as NC Editor does). */
  #rereadSoon(page: DevicePage, synth?: Synth): void {
    clearTimeout(this.#reread.get(page.name));
    this.#reread.set(
      page.name,
      setTimeout(() => void this.read(page, synth), 300),
    );
  }

  /** Follow what the device sends while something shows it; a function that stops. Counted, so many can watch one device. */
  watch(page: DevicePage): () => void {
    const w = this.#watching.get(page.name);
    if (w) w.count++;
    else {
      const follow = new Map<number, ReturnType<typeof patchFollower>>();
      this.#watching.set(page.name, { count: 1, stop: devices.listen(page, (d) => this.heard(page, d, follow)) });
    }
    return () => {
      const v = this.#watching.get(page.name);
      if (!v || --v.count > 0) return;
      v.stop();
      this.#watching.delete(page.name);
    };
  }
}

export const memory = new CircuitMemory();

/** The Circuit Tracks' device pages that are plugged in: where a patch can be loaded. */
export const onlineCircuits = (): DevicePage[] => devices.pages().filter((p) => p.driver === CIRCUIT_TRACKS_DRIVER.id && !!devices.foundFor(p));

/**
 * A patch page's edits, by page, while it is open and after: what its editor shows and what Load sends, until saved as a
 * page of its own or reset. Kept for this visit only.
 */
class Drafts {
  #all = $state<Readonly<Record<string, Uint8Array>>>({});
  of(name: string): Uint8Array | undefined {
    return this.#all[name];
  }
  set(name: string, body: Uint8Array | undefined): void {
    const { [name]: _, ...rest } = this.#all;
    this.#all = body ? { ...rest, [name]: body } : rest;
  }
}
export const drafts = new Drafts();
