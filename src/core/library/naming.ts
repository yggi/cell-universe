/**
 * Names and tags suggested for a page (decision 084): one engine for every place a page is named, a slice, a take, an
 * import, a bounce, a track of a multitrack. A name is made from what the page sounds like (a role and its note, from
 * its measured features), what it is part of (its source's title and its place there) and what it is called now (a file
 * name's words cleaned); tags from the same features (decision 033) and from the words of its name a vocabulary knows.
 * Each comes with its reason and is unique among the titles already taken; nothing here names or tags a page by itself.
 */
import { noteWord, suggestTags, type Features, type Suggestion } from '../audio/features';

/** What a sound is, in a word or two: a role (`kick`, `bass`, `pad`, `pluck`, `hit`) and its note, with the reason. */
export interface SoundWord {
  readonly word: string;
  readonly why: string;
}

/** The word a sound's features suggest; none when they say too little (a tone under noise, silence). */
export function soundWord(f: Features): SoundWord | undefined {
  const tags = suggestTags(f);
  const has = (t: string) => tags.some((s) => s.tag === t);
  const drum = ['kick', 'snare', 'hat'].find(has);
  if (drum) return { word: drum, why: tags.find((s) => s.tag === drum)!.why };
  if (f.pitchHz !== undefined) {
    const note = noteWord(f.pitchHz);
    const role = has('percussive') ? 'pluck' : f.lowShare >= 0.5 ? 'bass' : has('sustained') && f.seconds >= 2 ? 'pad' : undefined;
    const why = `${f.pitchHz.toFixed(1)} Hz${role ? `, ${tags.find((s) => s.tag === (role === 'pluck' ? 'percussive' : role === 'bass' ? 'low' : 'sustained'))?.why ?? role}` : ''}`;
    return { word: role ? `${role} ${note}` : note, why };
  }
  if (has('percussive')) return { word: 'hit', why: tags.find((s) => s.tag === 'percussive')!.why };
  if (has('noisy') && has('sustained')) return { word: 'noise', why: tags.find((s) => s.tag === 'noisy')!.why };
  return undefined;
}

/** A file's name as a title: its extension gone, `_` and `-` runs as spaces, a take's `01` kept. */
export const cleanTitle = (name: string): string =>
  name
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[_]+|(?<=\S)-(?=\S)|\s+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** `title`, or `title 2`, `title 3`… when it is taken (ignoring case). */
export function uniqueTitle(title: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((t) => t.toLowerCase()));
  if (!used.has(title.toLowerCase())) return title;
  for (let n = 2; ; n++) if (!used.has(`${title} ${n}`.toLowerCase())) return `${title} ${n}`;
}

/** The words of a name the tag vocabulary knows, each the tag it means. */
const WORDS: readonly [RegExp, string, string?][] = [
  [/^(kick|kik|bd|bassdrum)$/, 'kick', 'drum'],
  [/^(snare|snr|sd)$/, 'snare', 'drum'],
  [/^(hat|hats|hh|hihat|chh|ohh)$/, 'hat', 'drum'],
  [/^(clap|clp|cp)$/, 'clap', 'drum'],
  [/^(rim|rimshot|rs)$/, 'rim', 'drum'],
  [/^(tom|toms)$/, 'tom', 'drum'],
  [/^(crash|ride|cymbal|cym)$/, 'cymbal', 'drum'],
  [/^(perc|percussion|shaker|tamb|conga|bongo)$/, 'percussion', 'drum'],
  [/^(bass|sub|808)$/, 'bass'],
  [/^(pad|pads|drone)$/, 'pad'],
  [/^(lead|leads)$/, 'lead'],
  [/^(pluck|plucks)$/, 'pluck'],
  [/^(keys|piano|rhodes|organ|epiano)$/, 'keys'],
  [/^(vox|vocal|vocals|voice)$/, 'vocal'],
  [/^(fx|sfx|riser|sweep|impact)$/, 'effect'],
  [/^(loop|loops)$/, 'loop'],
  [/^(oneshot|one-shot)$/, 'one-shot'],
  [/^(guitar|gtr)$/, 'guitar'],
  [/^(drums|beat|break|breakbeat)$/, 'drums'],
];

/** The tags a page's title (or its file's name) suggests: its words a vocabulary knows, a tempo `bpm/120`. */
export function tagsOfTitle(title: string): Suggestion[] {
  const out: Suggestion[] = [];
  const say = (tag: string, why: string) => out.some((s) => s.tag === tag) || out.push({ tag, why });
  const low = title.toLowerCase();
  const bpm = /(?:^|[^0-9])(\d{2,3})\s?bpm\b/.exec(low) ?? /\bbpm\s?(\d{2,3})\b/.exec(low);
  if (bpm && +bpm[1]! >= 40 && +bpm[1]! <= 300) say(`bpm/${+bpm[1]!}`, `its name says ${+bpm[1]!} BPM`);
  for (const w of low.split(/[^a-z0-9-]+|(?<=[a-z])(?=[0-9])|(?<=[0-9])(?=[a-z])/)) {
    for (const [re, tag, also] of WORDS) {
      if (!re.test(w)) continue;
      say(tag, `its name says “${w}”`);
      if (also) say(also, `its name says “${w}”`);
    }
  }
  return out;
}

/** Where a page stands when it is named: all optional. */
export interface NameContext {
  /** What it is part of: a recording a slice is cut from, a project a track came in with. */
  readonly base?: string;
  /** Its place there, from 1. */
  readonly index?: number;
  /** What it is called now: a file's name, a take's time. */
  readonly title?: string;
  /** Titles in use, which a suggestion is made unique against. */
  readonly taken?: Iterable<string>;
}

/** A title suggested, and why. */
export interface NameSuggestion {
  readonly title: string;
  readonly why: string;
}

/**
 * Titles for a page, the likeliest first: its base, its place and its sound's word (`beat 2 snare`); its base and its
 * sound's (`take kick`); its sound's alone; its file's name cleaned; its base and its place. None equal to its title.
 */
export function suggestNames(f: Features | undefined, ctx: NameContext = {}): NameSuggestion[] {
  const out: NameSuggestion[] = [];
  const taken = [...(ctx.taken ?? [])];
  const say = (title: string, why: string) => {
    const t = title.replace(/\s+/g, ' ').trim();
    if (!t || t === ctx.title || out.some((s) => s.title.toLowerCase() === t.toLowerCase())) return;
    out.push({
      title: uniqueTitle(
        t,
        taken.filter((x) => x !== ctx.title),
      ),
      why,
    });
  };
  const sound = f && soundWord(f);
  const base = ctx.base?.trim();
  const place = ctx.index !== undefined ? ` ${ctx.index}` : '';
  if (sound && base) say(`${base}${place} ${sound.word}`, `its sound: ${sound.why}`);
  if (sound && !base && ctx.title && !/^\d|take|track|audio|untitled|recording/i.test(cleanTitle(ctx.title)) && !cleanTitle(ctx.title).toLowerCase().includes(sound.word))
    say(`${cleanTitle(ctx.title)} ${sound.word}`, `its name and its sound: ${sound.why}`);
  if (sound) say(sound.word, `its sound: ${sound.why}`);
  if (ctx.title && cleanTitle(ctx.title) !== ctx.title) say(cleanTitle(ctx.title), 'its file’s name, cleaned');
  if (base && place) say(`${base}${place}`, 'its place in what it is cut from');
  return out;
}

/** A page's names and tags together: its features' tags, then its title's, each once. */
export function suggestFor(f: Features | undefined, ctx: NameContext = {}): { readonly names: NameSuggestion[]; readonly tags: Suggestion[] } {
  const tags: Suggestion[] = [...(f ? suggestTags(f) : [])];
  for (const t of ctx.title ? tagsOfTitle(ctx.title) : []) if (!tags.some((s) => s.tag === t.tag)) tags.push(t);
  return { names: suggestNames(f, ctx), tags };
}
