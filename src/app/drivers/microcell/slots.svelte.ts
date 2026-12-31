// The pieces of cells a microcell device keeps in its slots (decision 192): its slots read, an instrument's page cored,
// encoded and sent to one, chosen as its program, erased, and what plays now with the knobs it brought. A piece its
// firmware doesn't read is refused before anything is sent; what a slot held is read back and kept in the library before
// it is overwritten or erased (decision 004), and each change has its Undo. Asked first, as its impact says (decision 073).
// Its whole plays are kept, sent and erased the same way, in slots of their own (decision 206).
import {
  chooseProgram,
  erasePiece,
  encodePlay,
  heldPiece,
  messagesFor,
  pieceName,
  piecePlaying,
  pieceProblem,
  pieceReady,
  pieceRoom,
  pieceSlots,
  driverFor,
  playNumber,
  playSlots,
  readPieceBack,
  sendPiece,
  slotFor,
  slotWords,
  toWire,
  type DevicePage,
  type Impact,
  type ItemPage,
  type ManifestCells,
  type PiecePlaying,
  type PieceRoom,
  type PieceSlot,
  type WholePlay,
} from '../../../core';
import type { Link } from '../../../core/devices/sdk';
import { encodeOf } from '../../../web/cells/client';
import { cells } from '../../cells.svelte';
import { changes, undoAction } from '../../changes.svelte';
import { devices } from '../../devices.svelte';
import { dialogs } from '../../dialogs.svelte';
import { verdictFor } from '../../impacts.svelte';
import { notify } from '../../notify.svelte';
import { session } from '../../session.svelte';
import { states } from '../../states.svelte';
import { channelsSet } from '../channels';
import { manifestOf } from './program.svelte';

/** What a device's page says it takes, where its firmware takes pieces of cells. */
export const takesOf = (page: { readonly kind: string; readonly driver?: string }): ManifestCells | undefined =>
  page.kind === 'device' && page.driver ? manifestOf({ driver: page.driver })?.cells : undefined;

/** The devices plugged in that take an instrument of cells. */
export const takers = (): DevicePage[] => devices.pages().filter((p) => takesOf(p)?.plays.includes('instrument') && devices.foundFor(p));

/** The devices plugged in that keep whole plays (decision 206). */
export const playTakers = (): DevicePage[] => devices.pages().filter((p) => takesOf(p)?.wholes && devices.foundFor(p));

/** The control that starts and stops a device's clock, which a whole play goes by. */
const PLAYS = 'clock.play';

export interface SlotsState {
  readonly slots?: readonly PieceSlot[];
  /** Its whole plays, where it keeps any (decision 206). */
  readonly plays?: readonly PieceSlot[];
  readonly room?: PieceRoom;
  readonly playing?: PiecePlaying;
  /** When that was asked (an ISO time). */
  readonly asked?: string;
  readonly busy?: string;
  /** Why it could not be read. */
  readonly problem?: string;
}

class Slots {
  #all = $state.raw<Readonly<Record<string, SlotsState>>>({});

  of(page: { readonly name: string }): SlotsState {
    return this.#all[page.name] ?? {};
  }
  #set(name: string, s: SlotsState): void {
    this.#all = { ...this.#all, [name]: { ...this.#all[name], ...s, ...(s.playing ? { asked: new Date().toISOString() } : {}) } };
  }

  /** Over an open link: its slots, its room and what plays, kept as read. */
  async #look(page: DevicePage, link: Link): Promise<void> {
    const { name } = page;
    const said = <T>(x: T | string): T => {
      if (typeof x === 'string') throw new Error(x);
      return x;
    };
    const room = said(await pieceRoom(link));
    const slots = said(await pieceSlots(link));
    const kept = playSlots(takesOf(page)!);
    const plays = kept && said(await pieceSlots(link, 1000, kept.first)).filter((s) => s.slot <= kept.last);
    this.#set(name, { room, slots, ...(plays ? { plays } : {}), playing: said(await piecePlaying(link)), problem: '' });
  }

  /** What it holds and plays, read. */
  async read(page: DevicePage): Promise<void> {
    if (this.of(page).busy) return;
    this.#set(page.name, { busy: 'Reading…' });
    try {
      const got = await devices.withLink(page, async (link) => ({ done: await this.#look(page, link) }));
      if (typeof got === 'string') throw new Error(got);
    } catch (e) {
      this.#set(page.name, { problem: e instanceof Error ? e.message : String(e) });
    } finally {
      this.#set(page.name, { busy: '' });
    }
  }

  /**
   * What its first channel plays, as the value of the parameter that chooses it: as last asked, since a program change
   * chooses it and no control tells; nothing where that control was turned since, or a whole play is chosen.
   */
  first(page: DevicePage): { readonly parameter: string; readonly value: number } | undefined {
    const { playing, asked } = this.of(page);
    const id = manifestOf(page)?.stage?.parts.find((p) => p.channel === 1)?.program;
    const p = id === undefined ? undefined : driverFor(page)?.parameters?.find((x) => x.id === id);
    if (!playing || !asked || !p?.programs || p.domain.kind !== 'range' || playing.program > p.programs.last) return undefined;
    const turned = states.of(page).values[p.id];
    if (turned && (turned.how === 'sent' || turned.how === 'heard') && turned.at > asked) return undefined;
    return { parameter: p.id, value: Math.round((playing.program / p.programs.last) * p.domain.hi) };
  }

  /** What its first channel plays, as something else asked it. */
  heard(page: DevicePage, playing: PiecePlaying): void {
    if (!this.of(page).busy) this.#set(page.name, { playing });
  }

  /** What plays now, read again: a program was chosen on the unit itself. */
  async refresh(page: DevicePage): Promise<void> {
    if (this.of(page).busy) return;
    const got = await devices.withLink(page, (link) => piecePlaying(link));
    // (work begun meanwhile says what plays itself)
    if (typeof got !== 'string' && !this.of(page).busy) this.#set(page.name, { playing: got });
  }

  /** Work on a device as a task, over one link: its page may be another object once the library was written. */
  #task(page: DevicePage, doing: string, run: (link: Link) => Promise<string>): Promise<boolean> {
    if (this.of(page).busy) {
      notify(`${page.title} is busy: try again in a moment.`, 'warn');
      return Promise.resolve(false);
    }
    this.#set(page.name, { busy: doing });
    return session
      .task(doing, async () => {
        const said = await devices.withLink(page, async (link) => ({ said: await run(link) }));
        if (typeof said === 'string') throw new Error(said);
        session.said = said.said;
      })
      .finally(() => this.#set(page.name, { busy: '' }));
  }

  /** Whether the person lets it, asked where their settings say so. */
  async #allowed(impact: Impact, ask: { title: string; body: string; confirm: string }): Promise<boolean> {
    const verdict = verdictFor('person', impact);
    if (verdict === 'never') notify('Not sent: writing to a device is past what Settings → Acting on devices allows you here.', 'warn');
    return verdict === 'do' || (verdict === 'ask' && (await dialogs.ask({ ...ask, danger: impact === 'destructive' })));
  }

  /** What a slot holds read back and kept in the library; its bytecode, for an Undo. */
  async #keep(page: DevicePage, link: Link, slot: PieceSlot): Promise<Uint8Array> {
    const code = await readPieceBack(link, slot);
    if (typeof code === 'string') throw new Error(`Nothing was changed: what ${slotWords(takesOf(page)!, slot.slot)} holds, “${slot.name}”, could not be kept (${code}).`);
    const held = heldPiece(slot, code, playNumber(takesOf(page)!, slot.slot));
    await devices.keep(page, { facts: [], held: [held], placements: [{ slot: held.slot, name: held.name }], problems: [] }, undefined, { part: true });
    return code;
  }

  /** A change to a slot in the history, undone by writing back what it held, or emptying it. */
  #undoable(page: DevicePage, what: string, slot: number, was: { readonly name: string; readonly code: Uint8Array } | null): void {
    const { name, title } = page;
    const change = changes.device(what, async () => {
      const now = devices.pages().find((p) => p.name === name);
      const why = now
        ? await devices.withLink(now, async (link) => ({ why: was ? await sendPiece(link, slot, was) : await erasePiece(link, slot) }))
        : `${title} is no longer here`;
      const problem = typeof why === 'string' ? why : why.why;
      if (problem) throw new Error(`Not undone: ${problem}.`);
      if (now) await this.read(now);
    });
    session.offer = undoAction(() => change.id);
  }

  /** An instrument's page sent to a slot (the one that holds its name, else the first empty, where none is chosen) and played. */
  async send(page: DevicePage, item: ItemPage, to?: number): Promise<boolean> {
    const takes = takesOf(page);
    if (!takes) return false;
    let piece;
    try {
      await cells.refresh();
      piece = await encodeOf(item.name, await cells.textOf(item), item.title);
    } catch (e) {
      notify(`${item.title} can’t be sent: ${e instanceof Error ? e.message : String(e)}.`, 'error');
      return false;
    }
    const problem = pieceProblem(piece, takes);
    if (problem) {
      notify(`${item.title} can’t be sent to ${page.title}: ${problem}.`, 'error');
      return false;
    }
    return this.#put(page, item.title, piece.code, takes, to);
  }

  /** A whole play sent to one of a device's slots for them (decision 206) and played; `left` says what of it is not in it. */
  async sendPlay(page: DevicePage, title: string, play: WholePlay, left: readonly string[] = []): Promise<boolean> {
    const kept = playSlots(takesOf(page) ?? {});
    return kept ? this.#put(page, title, encodePlay(play), kept, undefined, left) : false;
  }

  /** Bytes put in a slot of `range` (`to`, else the one that holds the title, else the first empty one), asked first, what it held kept, then played. */
  async #put(
    page: DevicePage,
    title: string,
    code: Uint8Array,
    range: { readonly first: number; readonly last: number },
    to?: number,
    left: readonly string[] = [],
  ): Promise<boolean> {
    const takes = takesOf(page)!;
    await this.read(page);
    const { room, problem: unread, ...now } = this.of(page);
    const slots = playNumber(takes, range.first) === undefined ? now.slots : now.plays;
    if (!slots || !room || unread) {
      notify(`Not sent: ${unread || 'its slots could not be read'}.`, 'error');
      return false;
    }
    if (code.length > room.largest) {
      notify(`${title} can’t be sent to ${page.title}: it is ${(code.length / 1024).toFixed(1)} KB, and a slot holds ${Math.round(room.largest / 1024)}.`, 'error');
      return false;
    }
    const slot = to ?? slotFor(title, slots, range);
    if (slot === null) {
      notify(`Not sent: every slot of ${page.title} is taken. Erase one, or replace one, on its Edit › Voices.`, 'warn');
      return false;
    }
    const there = slots.find((s) => s.slot === slot);
    const place = slotWords(takes, slot);
    const yes = await this.#allowed(there ? 'destructive' : 'persistent', {
      title: `Send “${title}” to ${page.title}?`,
      body: `It is kept there as ${place}${there ? `, in place of “${there.name}”, which is read back and kept in the library first` : ', an empty slot'}, and plays without this app from then on.${left.length ? ` Not in it: ${left.join(', ')}.` : ''}`,
      confirm: there ? 'Replace' : 'Send',
    });
    if (!yes) return false;
    const name = pieceName(title);
    return this.#task(page, `Sending ${title}…`, async (link) => {
      const was = there ? { name: there.name, code: await this.#keep(page, link, there) } : null;
      const why = await sendPiece(link, slot, { name, code }, (sent, total) => this.#set(page.name, { busy: `Sending ${Math.round((sent / total) * 100)} %` }));
      if (why) throw new Error(`${page.title} didn’t take ${title}: ${why}. Its slot is as it was.`);
      this.#undoable(page, `${title} sent to ${page.title}, ${place}`, slot, was);
      return this.#play(page, link, slot, `${title} is ${place} of ${page.title}`);
    });
  }

  /** A program chosen over an open link, and waited for; what happened, in words, `kept` first where it was just sent. */
  async #play(page: DevicePage, link: Link, program: number, kept = ''): Promise<string> {
    const takes = takesOf(page)!;
    const play = playNumber(takes, program);
    if (play === undefined) for (const m of chooseProgram(takes.bank, program)) link.send(Uint8Array.from(m));
    else this.#control(page, link, takes.wholes!.control, play);
    this.#set(page.name, { busy: 'It is building the sound…' });
    const now = await pieceReady(link, program);
    if (play !== undefined && typeof now !== 'string' && now.state === 'ready') this.#control(page, link, PLAYS, 1);
    await this.#look(page, link);
    if (typeof now === 'string') return kept ? `${kept}; ${now}.` : `Not playing yet: ${now}.`;
    if (now.state === 'refused') return `${kept ? `${kept}, but it` : `${page.title}`} can’t play it: ${now.why}.`;
    return `${kept ? `${kept}, and` : play === undefined ? now.name : (this.of(page).plays?.find((s) => s.slot === program)?.name ?? 'It')} plays now.`;
  }

  /** One of its controls set over an open link. */
  #control(page: DevicePage, link: Link, id: string, value: number): void {
    const parameter = driverFor(page)?.parameters?.find((x) => x.id === id);
    const control = manifestOf(page)?.controls.find((x) => x.id === id);
    if (!parameter || !control) throw new Error(`${page.title} has no control ${id}`);
    const to = toWire(control, value);
    for (const m of messagesFor([{ parameter, to }], channelsSet(page))) link.send(Uint8Array.from(m));
  }

  /** The number of the whole play chosen on it, 0 for none; undefined where it is not known. */
  chosenPlay(page: DevicePage): number | undefined {
    const { playing } = this.of(page);
    return playing && (playNumber(takesOf(page)!, playing.program) ?? 0);
  }
  /** Its whole play stopped; `leave`, none chosen any more, its channels on their own instruments again. */
  stop(page: DevicePage, leave = false): Promise<boolean> {
    if (verdictFor('person', 'parameter') === 'never') {
      notify('Not stopped: setting a parameter is past what Settings → Acting on devices allows you here.', 'warn');
      return Promise.resolve(false);
    }
    return this.#task(page, 'Stopping…', async (link) => {
      this.#control(page, link, PLAYS, 0);
      if (leave) {
        this.#control(page, link, takesOf(page)!.wholes!.control, 0);
        await link.pause(300);
      }
      await this.#look(page, link);
      return leave ? `${page.title}’s channels have their own instruments again.` : `${page.title} is stopped.`;
    });
  }

  /** A program of its instruments chosen: a slot's, or one of its firmware's own. */
  choose(page: DevicePage, program: number): Promise<boolean> {
    if (verdictFor('person', 'parameter') === 'never') {
      notify('Not chosen: setting a parameter is past what Settings → Acting on devices allows you here.', 'warn');
      return Promise.resolve(false);
    }
    return this.#task(page, 'Choosing…', (link) => this.#play(page, link, program));
  }

  /** A slot emptied, what it held kept first. */
  async erase(page: DevicePage, slot: PieceSlot): Promise<boolean> {
    const yes = await this.#allowed('destructive', {
      title: `Erase “${slot.name}” from ${page.title}?`,
      body: `What ${slotWords(takesOf(page)!, slot.slot)} holds is erased; it is read back and kept in the library first.`,
      confirm: 'Erase',
    });
    if (!yes) return false;
    return this.#task(page, `Erasing ${slot.name}…`, async (link) => {
      const code = await this.#keep(page, link, slot);
      const why = await erasePiece(link, slot.slot);
      if (why) throw new Error(`Not erased: ${why}.`);
      this.#undoable(page, `${slot.name} erased from ${page.title}`, slot.slot, { name: slot.name, code });
      await this.#look(page, link);
      return `${slot.name} is erased from ${page.title}.`;
    });
  }
}

export const slots = new Slots();

/** Of the devices that take it, the one to send a page to: asked where there are several. */
export async function whichDevice(item: { readonly title: string }, there: readonly DevicePage[]): Promise<DevicePage | undefined> {
  const name =
    there.length > 1
      ? await dialogs.choose({ title: `Send ${item.title} to which device?`, choices: there.map((p) => ({ id: p.name, label: p.title })), confirm: 'Next' })
      : there[0]?.name;
  return there.find((p) => p.name === name);
}

/** An instrument's page sent to the device that takes it. */
export async function sendToDevice(item: ItemPage): Promise<boolean> {
  const page = await whichDevice(item, takers());
  return page ? slots.send(page, item) : false;
}
