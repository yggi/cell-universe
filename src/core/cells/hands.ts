/**
 * An instrument of cells played by hand (cell-universe#202 rung 3, cells' decision 129): the instrument alone as a piece
 * no line plays, loaded on cells' live shell, its keys pressed into it note for note. A pitched instrument is the voice
 * `v1Voice` at `loop=C4`, so a key is the semitones from C4 that cells takes (a MIDI key less 60); a kit is its members,
 * each a pad by the General MIDI note it answers to, pressed by its name. Pure.
 */
import { compileSource, fromLine, type CompileOptions } from '@yggi/cells';
import { withHeldNotes } from '@yggi/cells/edit';
import { gmDrumNote, kitNotes } from '@yggi/cells/midi';
import { knobCellOf, voiceLine } from './perform';

/** The voice a pitched instrument is pressed as: the first line's, as a performance names it, so its knobs' cells are a performance's. */
export const HANDS_LINE = voiceLine(0);
export const HANDS_VOICE = `${HANDS_LINE}Voice`;
/** A voice's level in the mix, as a performance's import writes it: keys pressed sound as loud as the voice auto-plays. */
const HANDS_LEVEL = 0.25;

/** An instrument to play by hand: its fragment's id, whether it is a kit (and its members), its knobs as turned. */
export interface HandsInstrument {
  readonly instrument: string;
  readonly drums: boolean;
  /** A kit's members by name (`bd`, `sd`); the kit's own where left out of a drum kit: `bd`, `sd`, `hh`. */
  readonly members?: readonly string[];
  readonly knobs?: Readonly<Record<string, number>>;
  /** The voices its head mixes, where it does (`mixedVoices`): a key presses each. */
  readonly voices?: readonly MixedVoice[];
  /** Of an instrument of several heads, the one its keys play, renamed the voice's (`&handsVoice=siren`, cells' decision 075). */
  readonly head?: string;
  /**
   * An arpeggiator its keys go through (#158, cells' decision 128): a fragment over `&held`, the keys held now, by its id
   * (`held_arp`); keys pressed note for note where left out. A kit's pads are struck as they are.
   */
  readonly through?: string;
  /**
   * A processor's piece its keys go through, in place of `through` (#272): one over the keys held (`&held`) or over a
   * score (`&in`), each read as the keys held, its voice the instrument's (`throughPiece`).
   */
  readonly piece?: string;
}

/** cells' arpeggiator over the keys held (its seed library's `held_arp`): up in the order struck, a sixteenth each. */
export const HELD_ARP = 'held_arp';

/** A voice an instrument's head mixes, by its cell in the hands' piece, and how far above the key it plays. */
export interface MixedVoice {
  readonly voice: string;
  readonly semitones: number;
}

export interface HandsPiece {
  readonly text: string;
  /** A kit's pads: each MIDI note to the member it strikes. */
  readonly pads?: ReadonlyMap<number, string>;
  /** Whether its keys go through an arpeggiator: each key struck or let go writes `&held` anew (`heldPiece`), none pressed. */
  readonly held?: boolean;
  /** The voices a key presses, where its head mixes several. */
  readonly voices?: readonly MixedVoice[];
}

const share = (v: number) => String(Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000);
const name = (m: string) => m.replace(/^&/, '');

/** The piece an instrument is played by hand in: its `from` line, nothing playing until a key is pressed. */
export function handsPiece(i: HandsInstrument): HandsPiece {
  if (i.drums) {
    const members = (i.members?.length ? i.members : ['bd', 'sd', 'hh']).map(name);
    const notes = kitNotes(members, gmDrumNote);
    const pads = new Map<number, string>();
    for (const m of members) {
      const n = notes.get(m);
      if (n !== undefined && !pads.has(n)) pads.set(n, m);
    }
    return { text: fromLine({ names: members.map((m) => `&${m}`), id: i.instrument }), pads };
  }
  const knobs = Object.entries(i.knobs ?? {}).filter(([, x]) => Number.isFinite(x));
  const voice = fromLine({
    names: [i.head ? `&${HANDS_VOICE}=${i.head}` : `&${HANDS_VOICE}`],
    head: ['loop=C4'],
    id: i.instrument,
    args: knobs.length ? knobs.map(([k, x]) => ({ name: k, value: share(x) })) : null,
  });
  if (i.piece) {
    const text = throughPiece(i.piece, voice);
    if (text) return { held: true, text };
  }
  // (a line resting on it, so the voice is a line's and takes its level in the mix, a performance's voice's; a voice no
  // line plays would play its own 0 round and round)
  // (through an arpeggiator, at the level of the loudest key held, `&heldLevel`, cells#1116; pressed, at each key's own)
  const line = i.through ? [`&held ~`, `&heldLevel map=amp 0`, `&${HANDS_LINE} from ${i.through} &held`] : [`&${HANDS_LINE} step=4n ~`];
  return {
    ...(i.through ? { held: true } : i.voices?.length ? { voices: i.voices } : {}),
    text: ['&bar meter("4/4") step=120bpm', ...line, voice, `&out map=sample [&${HANDS_LINE} * &${HANDS_VOICE}${i.through ? ' * &heldLevel' : ''} * ${HANDS_LEVEL}]`].join('\n'),
  };
}

const C4_HZ = 261.6256;

/**
 * The voices an instrument's head mixes (`&keys [&body * .5, &shine * .2]`), read off what cells plays for a line on it;
 * none where its head is its one voice. cells presses a voice, not a mix of them (its decision 129's follow-up), and a key
 * is absolute there, so each is pressed as far above the key as it is tuned.
 */
export function mixedVoices(instrument: string, options: CompileOptions = {}): readonly MixedVoice[] {
  const r = compileSource(handsPiece({ instrument, drums: false }).text, undefined, options);
  const played = [...new Set(r.outputs.map((o) => o.voice))].filter((v) => v !== HANDS_VOICE);
  return played.map((voice) => ({ voice, semitones: Math.round(12000 * Math.log2((r.cells.get(voice)?.freq ?? C4_HZ) / C4_HZ)) / 1000 }));
}

const VOICE_LINE = /^&(\w+) s=\w+ loop=C4\b/;

/**
 * A processor's piece played by hand (#272, one contract over `&held`): its stand-in score (`&in`, `&inLevel`) or keys
 * (`&held`, `&heldLevel`) the keys held, its clock kept round and round, its voice (`&lead s=saw loop=C4`) the
 * instrument's `voice` line, named as the hands' voice so its knobs turn as they do; a step begun again at each chord
 * (`%&in`) runs on. Null where it has no such voice.
 */
export function throughPiece(piece: string, voice: string): string | null {
  const lines = piece.replace(/\s+$/, '').split('\n');
  // (a processor over a score's notes, the Transpose, moves notes the keys don't hold: not played by hand)
  if (lines.some((l) => /^&inNotes\b/.test(l))) return null;
  const own = lines.map((l) => VOICE_LINE.exec(l)?.[1]).find(Boolean);
  if (!own) return null;
  const named = new RegExp(`&${own}\\b`, 'g');
  const out = lines.map((l) => {
    if (/^&bar\b/.test(l)) return l.replace(/ laps=\d+/, '');
    if (/^&(in|held)(?=[\s=]|$)/.test(l)) return '&held ~';
    if (/^&(inLevel|heldLevel)(?=[\s=]|$)/.test(l)) return '&heldLevel map=amp 0';
    if (VOICE_LINE.exec(l)?.[1] === own) return voice;
    // (a step begun again at each chord struck, `%&in`, has no chord struck to count from on the keys: its steps run on)
    return l
      .replace(/%&(in|held)\b/g, '')
      .replace(/&inLevel\b/g, '&heldLevel')
      .replace(/&in\b/g, '&held')
      .replace(named, `&${HANDS_VOICE}`);
  });
  if (!out.some((l) => /^&bar\b/.test(l))) out.unshift('&bar meter("4/4") step=120bpm');
  if (!out.some((l) => /^&held(?=[\s=]|$)/.test(l))) out.splice(1, 0, '&held ~');
  if (!out.some((l) => /^&heldLevel(?=[\s=]|$)/.test(l))) out.splice(2, 0, '&heldLevel map=amp 0');
  return out.join('\n');
}

/** A key struck, as cells presses it: the voice, its key from C4 (none for a pad: the member's own), its velocity 0 to 1; each voice a head mixes; none for a pad no member answers. */
export function handsPress(piece: HandsPiece, note: number, velocity = 100): readonly { readonly voice: string; readonly key?: number; readonly velocity: number }[] {
  const v = Math.max(0, Math.min(1, velocity / 127));
  if (piece.pads) {
    const member = piece.pads.get(note);
    return member ? [{ voice: member, velocity: v }] : [];
  }
  return (piece.voices ?? [{ voice: HANDS_VOICE, semitones: 0 }]).map((m) => ({ voice: m.voice, key: note - 60 + m.semitones, velocity: v }));
}

/** The cell a knob of the instrument is turned by on the hands piece. */
export const handsKnobCell = (knob: string): string => knobCellOf(HANDS_LINE, knob);

/** The piece with the keys held now (MIDI keys, in the order struck) as its `&held`, and their velocities (MIDI, 1 to 127) as its `&heldLevel`, loaded at each key struck or let go. */
export const heldPiece = (piece: HandsPiece, keys: readonly number[], velocities: readonly number[] = keys.map(() => 100)): string => withHeldNotes(piece.text, keys, velocities);
