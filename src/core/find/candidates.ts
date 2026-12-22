// What can be picked (decision 191): every page, voice, processor, score or recording an add may put somewhere, said
// alike so one window finds them all. The app gathers them from its sources (the library, the targets its providers
// declare, this computer's inputs and outputs); this file only says what one is. Nothing here reads the library.
import type { LibraryPage } from '../format/library';
import { isSeed } from '../seed';

/** What a candidate is, by what it adds: a voice (a device's or an instrument of cells'), a processor of events or of audio, a score, a recording (or this computer's audio input), an input of notes (this computer's keys, a device that sends them), an output, a page to go to, or on Ctrl K an action to do, a view or a tag to go to. */
export type CandidateKind = 'voice' | 'events' | 'audio' | 'score' | 'recording' | 'input' | 'output' | 'page' | 'action' | 'view' | 'tag';

/** The kinds in the order their groups are shown, each with its words. */
export const CANDIDATE_KINDS: readonly { readonly kind: CandidateKind; readonly one: string; readonly many: string }[] = [
  { kind: 'voice', one: 'voice', many: 'voices' },
  { kind: 'events', one: 'event processor', many: 'event processors' },
  { kind: 'audio', one: 'audio processor', many: 'audio processors' },
  { kind: 'score', one: 'score', many: 'scores' },
  { kind: 'recording', one: 'recording', many: 'recordings' },
  { kind: 'input', one: 'input of notes', many: 'inputs of notes' },
  { kind: 'output', one: 'output', many: 'outputs' },
  { kind: 'page', one: 'page', many: 'pages' },
  { kind: 'action', one: 'action', many: 'actions' },
  { kind: 'view', one: 'view', many: 'views' },
  { kind: 'tag', one: 'tag', many: 'tags' },
];

/** Where a candidate comes from: the seed, the person's own pages, a device, this computer, or a repository of pieces. */
export type CandidateSource = 'seed' | 'mine' | 'device' | 'computer' | 'repository';

export interface Candidate {
  /** Its id within its kind: a page's name, a target's id. */
  readonly id: string;
  readonly kind: CandidateKind;
  /** What it stands on a chain as, where that is not its id: a group's page as its split (decision 193), which a chain holds once. */
  readonly as?: string;
  readonly title: string;
  /** What it belongs to: a device's title, `This computer`. */
  readonly group?: string;
  /** A line on what it is. */
  readonly about?: string;
  /** Its words to be found and hinted by: a page's tags, a voice's. */
  readonly tags: readonly string[];
  readonly source: CandidateSource;
  /** A voice that plays drums (true), pitches (false), or neither said. */
  readonly drums?: boolean;
  /** The page it is, where it is one: a query's fields read it. */
  readonly page?: LibraryPage;
  /** More fields a query may test (`parts`, `length`, `tempo`). */
  readonly facts?: Readonly<Record<string, unknown>>;
}

/** A candidate's key, unique over every kind: `voice:cells/bass`. */
export const candidateKey = (c: Pick<Candidate, 'kind' | 'id'>): string => `${c.kind}:${c.id}`;

/** Where a page comes from: a repository's under `repositories/`, the seed's by its `source`, else the person's own. */
export const sourceOfPage = (p: LibraryPage): CandidateSource => (p.name.startsWith('repositories/') ? 'repository' : isSeed(p) ? 'seed' : 'mine');

/** A page as a candidate of a kind, its title, tags and source its own. */
export const pageCandidate = (page: LibraryPage, kind: CandidateKind, extra: Partial<Candidate> = {}): Candidate => ({
  id: page.name,
  kind,
  title: page.title,
  tags: page.tags,
  source: sourceOfPage(page),
  page,
  ...extra,
});
