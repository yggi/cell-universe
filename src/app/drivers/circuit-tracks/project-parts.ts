// A Circuit Tracks project's patterns, scenes and song kept as scores (decision 225): each a MIDI file of its own, at the
// project's tempo, with the project as its source.
import { madeScorePages, patternLabel, patternLoop, projectName, readPatterns, readScenes, scenesMidi, songOf, writeMidi, type LibraryFile, type MidiToWrite } from '../../../core';
import { sha256 } from '../../../web/codec';
import { change } from '../../changes.svelte';
import { now, session } from '../../session.svelte';

/** A part of a project chosen: a pattern of a track, or a scene, each by its number from 0. */
export type Part = { readonly kind: 'pattern'; readonly track: number; readonly index: number } | { readonly kind: 'scene'; readonly index: number };

/** What is kept as scores: the parts chosen, every pattern with a note in it, or the song its scenes play in a row. */
export type Kept = readonly Part[] | 'patterns' | 'song';

/** Whether its song has more than one scene to play. */
export const hasSong = (ncs: Uint8Array): boolean => {
  const { first, last } = songOf(ncs);
  return (
    last > first &&
    readScenes(ncs)
      .slice(first, last + 1)
      .some((s) => s.used)
  );
};

/** Parts of a project saved as scores under `scores/`, `from` the page it came from and `title` the project's name. */
export function saveParts(ncs: Uint8Array, what: Kept, from: { readonly page: string; readonly title?: string }): Promise<boolean> {
  return change('Saving as a score…', async () => {
    const all = readPatterns(ncs);
    if ('problem' in all) throw new Error(all.problem);
    const scenes = readScenes(ncs);
    const project = projectName(ncs) || from.title || 'Project';
    const scores: { title: string; about: string; midi: MidiToWrite | { readonly problem: string } }[] = [];
    const add = (label: string, about: string, midi: (title: string) => MidiToWrite | { readonly problem: string }) => {
      const title = `${project} · ${label}`;
      scores.push({ title, about, midi: midi(title) });
    };
    if (what === 'song') {
      const { first, last } = songOf(ncs);
      add('Song', `Scenes ${first + 1} to ${last + 1}, one after another`, (t) => scenesMidi(ncs, scenes.slice(first, last + 1), t));
    } else {
      const parts: readonly Part[] = what === 'patterns' ? all.filter((p) => p.notes.length).map((p) => ({ kind: 'pattern', track: p.track, index: p.index })) : what;
      for (const part of parts) {
        if (part.kind === 'scene')
          add(`Scene ${part.index + 1}`, `Scene ${part.index + 1}, every track until its longest chain has played`, (t) => scenesMidi(ncs, [scenes[part.index]!], t));
        else {
          const p = all[part.track * 8 + part.index]!;
          add(patternLabel(p), `${patternLabel(p)}, one loop of its steps`, (t) => patternLoop(ncs, p, t));
        }
      }
    }
    const taken = new Set<string>();
    const files: LibraryFile[] = [];
    for (const s of scores) {
      if ('problem' in s.midi) throw new Error(s.midi.problem);
      if (!s.midi.notes.length) throw new Error(`${s.title} has no notes`);
      const made = await madeScorePages({
        dir: 'scores',
        title: s.title,
        bytes: writeMidi(s.midi),
        sha256,
        source: `[[${from.page}]]`,
        about: `${s.about}, of the Circuit Tracks project ${project} from [[${from.page}]], on the tracks' default channels.`,
        taken: (n) => taken.has(n) || session.taken(n),
        added: now(),
        tags: ['circuit-tracks'],
      });
      if ('problem' in made) throw new Error(made.problem);
      taken.add(made.name);
      files.push(...made.files);
    }
    return { say: scores.length === 1 ? `Saved ${scores[0]!.title} as a score.` : `Saved ${scores.length} patterns of ${project} as scores.`, write: files };
  });
}
