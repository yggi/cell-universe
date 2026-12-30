// The columns of tables of pages (decision 035): each a field a query can name (`recordings where length < 1`), its
// value for a page, and the kinds whose tables show it by default. A table is a query and these, never a list per view.
import { categoryName, isItem, isPerformancePage, isSnapshot } from '../../core';
import { setups } from '../setups.svelte';
import { folderOf, lengthOf, seconds } from '../kinds';
import type { Column, Provider } from './types';

const LOOSE = ['device', 'data', 'prose', 'mixed'] as const;
const CHANNELS: Record<number, string> = { 1: 'mono', 2: 'stereo' };
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export const COLUMN_LIST: readonly Column[] = [
  { id: 'kind', label: 'Kind', value: (p) => p.kind, as: 'kind', for: ['mixed'], order: 0 },
  { id: 'layout', label: 'Layout', value: (p) => (p.kind === 'bundle' ? (isSnapshot(p) ? 'snapshot' : p.layout) : undefined), for: ['bundle'], order: 5 },
  {
    id: 'held',
    label: 'Holds',
    value: (p) => (p.kind === 'bundle' ? (isSnapshot(p) ? p.placements.length : Object.values(p.slots).flat().filter(Boolean).length) : undefined),
    brief: (p) => (p.kind === 'bundle' ? `${isSnapshot(p) ? p.placements.length : Object.values(p.slots).flat().filter(Boolean).length} held` : undefined),
    num: true,
    for: ['bundle'],
    order: 6,
  },
  { id: 'taken', label: 'Taken', value: (p) => (isSnapshot(p) ? p.taken.slice(0, 16).replace('T', ' ') : undefined), num: true, yields: 3, for: ['bundle'], order: 7 },
  {
    id: 'members',
    label: 'Members',
    value: (p) => (p.kind === 'crate' ? p.members.length : undefined),
    brief: (p) => (p.kind === 'crate' ? plural(p.members.length, 'page') : undefined),
    num: true,
    for: ['crate'],
    order: 8,
  },
  { id: 'driver', label: 'Driver', value: (p) => (p.kind === 'device' ? p.driver : undefined), for: ['device'], order: 5 },
  {
    id: 'devices',
    label: 'Devices',
    value: (p) => (p.kind === 'setup' ? p.devices.length : undefined),
    brief: (p) => (p.kind === 'setup' ? plural(p.devices.length, 'device') : undefined),
    num: true,
    for: ['setup'],
    order: 5,
  },
  {
    id: 'routes',
    label: 'Cables',
    value: (p) => (p.kind === 'setup' ? setups.cables(p.routes) : undefined),
    brief: (p) => (p.kind === 'setup' ? setups.cablesSay(p.routes) : undefined),
    num: true,
    for: ['setup'],
    order: 6,
  },
  { id: 'adapter', label: 'Adapter', value: (p) => (p.kind === 'repository' ? p.adapter : undefined), for: ['repository'], order: 5 },
  { id: 'mode', label: 'Mode', value: (p) => (p.kind === 'repository' ? p.mode : undefined), for: ['repository'], order: 6 },
  { id: 'access', label: 'Access', value: (p) => (p.kind === 'repository' ? p.access : undefined), for: ['repository'], order: 7 },
  { id: 'address', label: 'Address', value: (p) => (p.kind === 'repository' ? p.address : undefined), yields: 2, for: ['repository'], order: 8 },
  {
    id: 'stream',
    label: 'Stream',
    value: (p) => (isItem(p) ? p.stream : undefined),
    // (a kept performance passes nothing on: it is how its score plays, #272)
    brief: (p) => (isItem(p) && p.stream && !isPerformancePage(p) ? `${p.stream} → ${p.stream}` : undefined),
    yields: 3,
    for: ['processor'],
    order: 9,
  },
  { id: 'length', label: 'Length', value: lengthOf, show: (p) => seconds(lengthOf(p)), num: true, for: ['recording', 'score'], order: 10 },
  { id: 'engine', label: 'Engine', value: (p) => (isItem(p) && !isPerformancePage(p) ? p.engine : undefined), for: ['instrument', 'processor'], order: 11 },
  {
    id: 'category',
    label: 'Category',
    value: (p) => (typeof p.meta.category === 'number' ? (categoryName(p.meta.category) ?? String(p.meta.category)) : undefined),
    yields: 3,
    for: ['instrument'],
    order: 12,
  },
  // a patch's genre as its engine numbers it: Components' names for them have no source here yet, so the number
  {
    id: 'genre',
    label: 'Genre',
    value: (p) => (typeof p.meta.genre === 'number' ? p.meta.genre : undefined),
    brief: (p) => (typeof p.meta.genre === 'number' && p.meta.genre ? `genre ${p.meta.genre}` : undefined),
    num: true,
    yields: 3,
    for: ['instrument'],
    order: 13,
  },
  {
    id: 'rate',
    label: 'Rate',
    value: (p) => (isItem(p) ? p.rate : undefined),
    brief: (p) => (isItem(p) && p.rate ? `${+(p.rate / 1000).toFixed(2)} kHz` : undefined),
    num: true,
    yields: 3,
    for: ['recording'],
    order: 20,
  },
  {
    id: 'ch',
    label: 'Ch',
    value: (p) => (isItem(p) ? p.channels : undefined),
    brief: (p) => (isItem(p) && p.channels ? (CHANNELS[p.channels] ?? `${p.channels} ch`) : undefined),
    num: true,
    yields: 3,
    for: ['recording'],
    order: 21,
  },
  {
    id: 'bits',
    label: 'Bits',
    value: (p) => (isItem(p) ? p.bits : undefined),
    brief: (p) => (isItem(p) && p.bits ? `${p.bits}-bit` : undefined),
    num: true,
    yields: 3,
    for: ['recording'],
    order: 22,
  },
  { id: 'format', label: 'Format', value: (p) => ('format' in p ? p.format : undefined), yields: 3, for: ['score', 'instrument', ...LOOSE], order: 30 },
  { id: 'folder', label: 'Folder', value: (p) => folderOf(p.name), yields: 2, for: ['recording', 'score', 'instrument', 'processor', ...LOOSE], order: 40 },
  { id: 'tags', label: 'Tags', value: (p) => p.tags, as: 'tags', for: ['recording', 'score', 'instrument', 'processor', 'bundle', 'crate', ...LOOSE], order: 50 },
  { id: 'added', label: 'Added', value: (p) => p.added?.slice(0, 10), num: true, yields: 3, for: ['crate'], order: 60 },
];

export const columns: Provider = { id: 'columns', columns: COLUMN_LIST };
