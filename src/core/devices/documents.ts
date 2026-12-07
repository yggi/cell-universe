/**
 * A device's documents as its driver declares them (cell-universe#81, decision 087): the maker's manuals and references a
 * driver's facts come from, each where the maker serves it, its version and when it was seen there. Kept in the library
 * as a `data` page with the file beside it, only on the person's click: fetched by the browser where the maker's site
 * allows it, else downloaded by the person and taken in. A kept document is for each device of its driver.
 */
import { attachmentPath } from '../format/library';
import { pageHash, slug, type LibraryFile, type Sha256 } from '../format/names';
import { writePage } from '../format/page';

export interface DeviceDocument {
  /** Its id among its driver's, the kept page's name. */
  readonly id: string;
  readonly title: string;
  readonly kind: 'manual' | 'midi' | 'reference' | 'guide';
  /** Where the maker serves it. */
  readonly url: string;
  /** The page it is listed on, where its url changes with each release. */
  readonly listed?: string;
  /** The file's type, by which it is kept. */
  readonly format: 'pdf' | 'txt' | 'html';
  /** Its version or edition as it names itself. */
  readonly version?: string;
  readonly language: string;
  /** Where in it the MIDI is, where it is a part. */
  readonly midi?: string;
  /** Whether the maker's server lets a page at another address fetch it (CORS), as seen; else it is downloaded by hand. */
  readonly fetchable?: boolean;
  readonly seen: string;
}

/** Where a driver's document is kept in the library: `documents/<driver>/<id>`. */
export const documentPage = (driver: string, doc: Pick<DeviceDocument, 'id'>): string => `documents/${driver}/${slug(doc.id, 'document')}`;

/** The file kept beside it. */
export const documentFile = (doc: Pick<DeviceDocument, 'id' | 'format'>): string => `${slug(doc.id, 'document')}.${doc.format}`;

/** A driver's document kept: the file as the maker serves it, and a `data` page saying what it is, whence and for what driver. */
export async function documentFiles(
  driver: string,
  doc: DeviceDocument,
  bytes: Uint8Array,
  options: { readonly sha256: Sha256; readonly added: string; readonly from?: string },
): Promise<{ readonly files: readonly LibraryFile[]; readonly name: string }> {
  const name = documentPage(driver, doc);
  const file = documentFile(doc);
  const hash = await pageHash(options.sha256, bytes);
  const body = `${doc.title}${doc.version ? `, ${doc.version}` : ''}, as ${options.from ?? `served at ${doc.url}`} on ${options.added.slice(0, 10)}.${doc.midi ? ` Its MIDI: ${doc.midi}.` : ''}\n`;
  return {
    name,
    files: [
      { path: attachmentPath(name, file), data: bytes },
      {
        path: `${name}.md`,
        data: writePage({
          frontmatter: {
            kind: 'data',
            title: doc.title,
            tags: ['document'],
            added: options.added,
            source: doc.url,
            format: doc.format,
            attachment: file,
            hash,
            driver,
            document: doc.id,
            ...(doc.version ? { version: doc.version } : {}),
          },
          body,
        }),
      },
    ],
  };
}

/** Whether a page is a driver's document kept, and whose. */
export const documentOf = (page: { readonly kind: string; readonly meta?: Readonly<Record<string, unknown>> }): { driver: string; id: string } | undefined =>
  page.kind === 'data' && typeof page.meta?.driver === 'string' && typeof page.meta?.document === 'string' ? { driver: page.meta.driver, id: page.meta.document } : undefined;
