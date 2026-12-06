// What the app is made of (decision 034): subjects, and what providers offer for them. A subject is what the person is
// at (the library, a view, a page, a tag); a provider declares the actions it offers and the sections it shows for a
// kind of subject, and when; the shell asks for all of them where they go (the view's head, the context, the palette)
// and places each where its rank says. Nothing in the shell names a provider.
import type { Component } from 'svelte';
import type { LibraryPage } from '../../core';
import type { View } from '../route.svelte';
import type { PageKind } from '../kinds';

export type Subject =
  | { readonly type: 'library' }
  | { readonly type: 'view'; readonly view: View }
  | { readonly type: 'page'; readonly page: LibraryPage }
  | { readonly type: 'tag'; readonly tag: string }
  /** Ticked pages, and the page they were ticked in when it holds them (a crate). */
  | { readonly type: 'pages'; readonly pages: readonly LibraryPage[]; readonly in?: LibraryPage };
export type SubjectType = Subject['type'];
export type SubjectOf<T extends SubjectType> = Extract<Subject, { type: T }>;

/** Where an action stands in a bar: `primary` filled and first, `shown` beside it, `more` behind the ⋯ menu. */
export type Rank = 'primary' | 'shown' | 'more';

export interface Action<T extends SubjectType = SubjectType> {
  readonly id: string;
  readonly label: string;
  /** A sign before the label: ⇣, ●, ▦, +. */
  readonly glyph?: string;
  readonly hint?: string;
  readonly on: T;
  /** Whether it is offered for this subject; absent: always. */
  readonly when?: (s: SubjectOf<T>) => boolean;
  /** Offered in these views' heads too; a library action is in the palette everywhere. */
  readonly views?: readonly View[];
  readonly rank?: Rank;
  readonly danger?: boolean;
  /** Left enabled while the library is busy (it changes nothing in it). */
  readonly idle?: boolean;
  /** A key that runs it, where the subject is (`F2`). */
  readonly key?: string;
  readonly run: (s: SubjectOf<T>) => unknown;
}

/** A block of the context pane for a kind of subject: a component given the subject, or a few lines of text. */
export interface Section<T extends SubjectType = SubjectType> {
  readonly id: string;
  readonly title: string | ((s: SubjectOf<T>) => string);
  readonly on: T;
  readonly when?: (s: SubjectOf<T>) => boolean;
  readonly views?: readonly View[];
  /** Lower first. */
  readonly order?: number;
  readonly component?: Component<{ subject: SubjectOf<T> }>;
  readonly text?: readonly string[];
}

/** An action or a section for one kind of subject or another. */
export type AnyAction = { [T in SubjectType]: Action<T> }[SubjectType];
export type AnySection = { [T in SubjectType]: Section<T> }[SubjectType];

/** What one provider offers. */
export interface Provider {
  readonly id: string;
  readonly actions?: readonly AnyAction[];
  readonly sections?: readonly AnySection[];
  readonly columns?: readonly Column[];
}

/** Typed declarations: an action or a section for one kind of subject, its subject typed by `on`. */
export const action = <T extends SubjectType>(a: Action<T>): AnyAction => a as unknown as AnyAction;
export const section = <T extends SubjectType>(s: Section<T>): AnySection => s as unknown as AnySection;

/** A column of a table of pages, and a field a query can name (decision 035): its value for a page, how it is shown. */
export interface Column {
  readonly id: string;
  readonly label: string;
  readonly value: (p: LibraryPage) => string | number | readonly string[] | undefined;
  readonly show?: (p: LibraryPage) => string;
  readonly num?: boolean;
  /** Shown by default in the table of these kinds; `mixed` in a table of more than one. */
  readonly for?: readonly (PageKind | 'mixed')[];
  /** Left to right, lower first. */
  readonly order?: number;
  /** Drawn as more than text: a page's tags as links, its kind as its badge. */
  readonly as?: 'tags' | 'kind';
}
