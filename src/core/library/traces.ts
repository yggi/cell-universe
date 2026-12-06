/**
 * Traces brought into the library (decision 027): a recording of the wire kept as it is, `kind: data` and
 * `format: midi-trace` beside a page that records what it holds, so a fact about a device can link the trace it came from.
 */
import { slug, type LibraryFile, type Sha256, pageHash, freeName } from '../format/names';
import { linkTo, attachmentPath } from '../format/library';
import { writePage } from '../format/page';
import type { YamlValue } from '../format/yaml';
import { summarize, writeTrace, type Trace } from '../midi/trace';

export const TRACE_FORMAT = 'midi-trace';
export const TRACE_EXTENSION = '.midi-trace.json';

export async function tracePages(
  trace: Trace,
  options: {
    readonly title: string;
    readonly dir: string;
    readonly sha256: Sha256;
    readonly taken: (name: string) => boolean;
    readonly added?: string;
    readonly tags?: readonly string[];
    /** The device page it was recorded from, if one. */
    readonly device?: string;
    /** The file's own text, when it came as a file: kept as it is, never rewritten. */
    readonly text?: string;
  },
): Promise<{ readonly files: readonly LibraryFile[]; readonly hash: string; readonly name: string }> {
  const data = new TextEncoder().encode(options.text ?? writeTrace(trace));
  const hash = await pageHash(options.sha256, data);
  const name = freeName(`${options.dir}/${slug(options.title, 'trace')}`, options.taken);
  const file = `${name.split('/').pop()}${TRACE_EXTENSION}`;
  const s = summarize(trace);
  const frontmatter: { [key: string]: YamlValue } = {
    kind: 'data',
    title: options.title.trim(),
    tags: [...(options.tags ?? [])],
    ...(options.added ? { added: options.added } : {}),
    ...(options.device ? { source: linkTo(options.device) } : trace.origin ? { source: trace.origin } : {}),
    format: TRACE_FORMAT,
    attachment: file,
    hash,
    schema: trace.schema,
    ...(trace.capturedAt ? { captured: trace.capturedAt } : {}),
    recorder: trace.app,
    messages: s.count,
  };
  const makers = [...s.makers].map(([m, n]) => `${n} from ${m}`).join(', ');
  const body = `A trace of ${s.count} messages over ${(s.span / 1000).toFixed(1)} s: ${s.tx} sent, ${s.rx} received${makers ? `; SysEx ${makers}` : ''}.${trace.note ? `\n\n${trace.note}` : ''}\n`;
  return {
    hash,
    name,
    files: [
      { path: attachmentPath(name, file), data },
      { path: `${name}.md`, data: writePage({ frontmatter, body }) },
    ],
  };
}
