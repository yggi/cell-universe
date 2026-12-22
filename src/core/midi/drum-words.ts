/** What a General MIDI drum key plays, in a word or two: the names cells' kits know spelled out, any other key by its number. Pure. */
import { gmDrumNote } from '@yggi/cells/midi';

const WORDS: Readonly<Record<string, string>> = {
  acousticbassdrum: 'low kick',
  bd: 'kick',
  rim: 'rim',
  sd: 'snare',
  cp: 'clap',
  electricsnare: 'snare 2',
  lt: 'low tom',
  hh: 'closed hat',
  highfloortom: 'floor tom',
  ph: 'pedal hat',
  mt: 'mid tom',
  oh: 'open hat',
  lowmidtom: 'mid tom 2',
  ht: 'high tom',
  cr: 'crash',
  hightom: 'high tom 2',
  rd: 'ride',
  tb: 'tambourine',
  cb: 'cowbell',
  sh: 'maracas',
};

const BY_KEY: ReadonlyMap<number, string> = new Map(Object.entries(WORDS).flatMap(([name, words]) => (gmDrumNote(name) === null ? [] : [[gmDrumNote(name)!, words] as const])));

export const drumWords = (key: number): string => BY_KEY.get(key) ?? `key ${key}`;
