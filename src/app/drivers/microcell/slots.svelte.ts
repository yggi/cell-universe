// The pieces of cells a microcell device keeps in its slots (decision 192): its slots read, an instrument's page cored,
// encoded and sent to one, chosen as its program, erased, and what plays now with the knobs it brought. A piece its
// firmware doesn't read is refused before anything is sent; what a slot held is read back and kept in the library before
// it is overwritten or erased (decision 004), and each change has its Undo. Asked first, as its impact says (decision 073).
import {
  chooseProgram,
  erasePiece,
  heldPiece,
  pieceName,
  piecePlaying,
  pieceProblem,
  pieceReady,
  pieceRoom,
  pieceSlots,
  readPieceBack,
  sendPiece,
  slotFor,
  type DevicePage,
  type Impact,
  type ItemPage,
  type ManifestCells,
  type PieceKnob,
  type PiecePlaying,
  type PieceRoom,
  type PieceSlot,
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
import { channelsSet } from '../channels';
import { manifestOf } from './program.svelte';

/** What a device's page says it takes, where its firmware takes pieces of cells. */
export const takesOf = (page: { readonly kind: string; readonly driver?: string }): ManifestCells | undefined =>
  page.kind === 'device' && page.driver ? manifestOf({ driver: page.driver })?.cells : undefined;

/** The devices plugged in that take an instrument of cells. */
export const takers = (): DevicePage[] => devices.pages().filter((p) => takesOf(p)?.plays.includes('instrument') && devices.foundFor(p));

export interface SlotsState {
  readonly slots?: readonly PieceSlot[];
  readonly room?: PieceRoom;
  readonly playing?: PiecePlaying;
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
    this.#all = { ...this.#all, [name]: { ...this.#all[name], ...s } };
  }

  /** Over an open link: its slots, its room and what plays, kept as read. */
  async #look(name: string, link: Link): Promise<readonly PieceSlot[]> {
    const said = <T>(x: T | string): T => {
      if (typeof x === 'string') throw new Error(x);
      return x;
    };
    const room = said(await pieceRoom(link));
    const slots = said(await pieceSlots(link));
    this.#set(name, { room, slots, playing: said(await piecePlaying(link)), problem: '' });
    return slots;
  }

  /** What it holds and plays, read. */
  async read(page: DevicePage): Promise<void> {
    if (this.of(page).busy) return;
    this.#set(page.name, { busy: 'Reading…' });
    try {
      const got = await devices.withLink(page, (link) => this.#look(page.name, link));
      if (typeof got === 'string') throw new Error(got);
    } catch (e) {
      this.#set(page.name, { problem: e instanceof Error ? e.message : String(e) });
    } finally {
      this.#set(page.name, { busy: '' });
    }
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
    if (typeof code === 'string') throw new Error(`Nothing was changed: what program ${slot.slot} holds, “${slot.name}”, could not be kept (${code}).`);
    const held = heldPiece(slot, code);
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
    await this.read(page);
    const { slots, problem: unread } = this.of(page);
    if (!slots || unread) {
      notify(`Not sent: ${unread || 'its slots could not be read'}.`, 'error');
      return false;
    }
    const slot = to ?? slotFor(item.title, slots, takes);
    if (slot === null) {
      notify(`Not sent: every slot of ${page.title} is taken. Erase one, or choose one to replace, on its Instruments page.`, 'warn');
      return false;
    }
    const there = slots.find((s) => s.slot === slot);
    const yes = await this.#allowed(there ? 'destructive' : 'persistent', {
      title: `Send “${item.title}” to ${page.title}?`,
      body: `It is kept there as program ${slot}${there ? `, in place of “${there.name}”, which is read back and kept in the library first` : ', an empty slot'}, and plays without this app from then on.`,
      confirm: there ? 'Replace' : 'Send',
    });
    if (!yes) return false;
    const name = pieceName(item.title);
    return this.#task(page, `Sending ${item.title}…`, async (link) => {
      const was = there ? { name: there.name, code: await this.#keep(page, link, there) } : null;
      const why = await sendPiece(link, slot, { name, code: piece.code }, (sent, total) => this.#set(page.name, { busy: `Sending ${Math.round((sent / total) * 100)} %` }));
      if (why) throw new Error(`${page.title} didn’t take ${item.title}: ${why}. Its slot is as it was.`);
      this.#undoable(page, `${item.title} sent to ${page.title}, program ${slot}`, slot, was);
      return this.#play(page, link, slot, `${item.title} is program ${slot} of ${page.title}`);
    });
  }

  /** A program chosen over an open link, and waited for; what happened, in words, `kept` first where it was just sent. */
  async #play(page: DevicePage, link: Link, program: number, kept = ''): Promise<string> {
    for (const m of chooseProgram(takesOf(page)!.bank, program)) link.send(Uint8Array.from(m));
    this.#set(page.name, { busy: 'It is building the sound…' });
    const now = await pieceReady(link, program);
    await this.#look(page.name, link);
    if (typeof now === 'string') return kept ? `${kept}; ${now}.` : `Not playing yet: ${now}.`;
    if (now.state === 'refused') return `${kept ? `${kept}, but it` : `${page.title}`} can’t play it: ${now.why}.`;
    return `${kept ? `${kept}, and` : now.name} plays now.`;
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
      body: `Program ${slot.slot} is emptied; what it holds is read back and kept in the library first.`,
      confirm: 'Erase',
    });
    if (!yes) return false;
    return this.#task(page, `Erasing ${slot.name}…`, async (link) => {
      const code = await this.#keep(page, link, slot);
      const why = await erasePiece(link, slot.slot);
      if (why) throw new Error(`Not erased: ${why}.`);
      this.#undoable(page, `${slot.name} erased from ${page.title}`, slot.slot, { name: slot.name, code });
      await this.#look(page.name, link);
      return `${slot.name} is erased from ${page.title}.`;
    });
  }

  /** A knob of what plays turned, 0 to 1, by its NRPN on the configuration port. */
  turn(page: DevicePage, knob: PieceKnob, share: number): boolean {
    const m = manifestOf(page);
    const takes = takesOf(page);
    const engine = m?.engines.find((e) => e.bank === takes?.bank);
    const status = 0xb0 | ((channelsSet(page)[engine?.id ?? ''] ?? 1) - 1);
    const value = Math.round(Math.max(0, Math.min(1, share)) * 16383);
    const sent = [
      [status, 99, knob.nrpn >> 7],
      [status, 98, knob.nrpn & 0x7f],
      [status, 6, value >> 7],
      [status, 38, value & 0x7f],
    ].every((data) => devices.play(page, data));
    const { playing } = this.of(page);
    if (sent && playing) this.#set(page.name, { playing: { ...playing, knobs: playing.knobs.map((k) => (k.nrpn === knob.nrpn ? { ...k, value } : k)) } });
    return sent;
  }
}

export const slots = new Slots();

/** An instrument's page sent to the device that takes it; which, asked where several do. */
export async function sendToDevice(item: ItemPage): Promise<boolean> {
  const there = takers();
  const name =
    there.length > 1
      ? await dialogs.choose({ title: `Send ${item.title} to which device?`, choices: there.map((p) => ({ id: p.name, label: p.title })), confirm: 'Next' })
      : there[0]?.name;
  const page = there.find((p) => p.name === name);
  return page ? slots.send(page, item) : false;
}
