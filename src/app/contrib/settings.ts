// The app's settings and its Settings view (decision 050): what a picture looks like, which run on Record, the sample
// editor's picture, the tuner's reference, a score's colours, kept with the library; light or dark and the audio output,
// kept in this browser by their own stores. A driver may declare a group and settings of its own the same way.
import { SETTINGS_PAGE, SOUNDCHECK_DEFAULTS as SC, SOUNDCHECK_KEYS as SK, type Setting } from '../../core';
import { route } from '../route.svelte';
import BrowserSettings from '../settings/BrowserSettings.svelte';
import SettingsView from '../settings/SettingsView.svelte';
import { action, type Provider } from './types';

const LOOKS = [
  { id: 'auto', label: 'As the theme' },
  { id: 'flat', label: 'Flat' },
  { id: 'amber', label: 'Amber' },
  { id: 'phosphor', label: 'Phosphor' },
  { id: 'p7', label: 'P7, two phosphors' },
  { id: 'ink', label: 'Ink' },
];
const on = (key: string, group: string, label: string, hint?: string): Setting => ({ key, group, label, hint, where: 'browser', shape: { type: 'switch', default: true } });

export const SETTINGS: readonly Setting[] = [
  {
    key: 'look',
    group: 'pictures',
    label: 'Still pictures',
    hint: 'A waveform, a spectrogram, a roll: as the theme is flat on dark, ink on light.',
    where: 'library',
    shape: { type: 'choice', choices: LOOKS, default: 'auto' },
  },
  {
    key: 'live-look',
    group: 'pictures',
    label: 'Live pictures',
    hint: 'A scope, a spectrum: as the theme is amber on dark, ink on light.',
    where: 'library',
    shape: { type: 'choice', choices: LOOKS, default: 'auto' },
  },
  {
    key: 'pitch-colour',
    group: 'pictures',
    label: 'Colour by pitch',
    hint: 'A spectrogram, a waterfall and a roll coloured by the note, the family’s colours; off, by level alone.',
    where: 'library',
    shape: { type: 'switch', default: true },
  },
  on('record-scope', 'record', 'The scope', 'Each picture costs this machine a little; a phone may run fewer.'),
  on('record-spectrum', 'record', 'The spectrum'),
  on('record-waterfall', 'record', 'The waterfall'),
  on('record-tuner', 'record', 'The tuner'),
  {
    key: 'editor-picture',
    group: 'editor',
    label: 'Under the waveform',
    hint: 'What a recording’s page opens with; each page can switch.',
    where: 'library',
    shape: {
      type: 'choice',
      choices: [
        { id: 'spectrogram', label: 'Spectrogram' },
        { id: 'scalogram', label: 'Scalogram' },
        { id: 'spectrum', label: 'Spectrum' },
        { id: 'harmonograph', label: 'Harmonograph' },
        { id: 'none', label: 'Nothing' },
      ],
      default: 'spectrogram',
    },
  },
  on('editor-overwrite-warning', 'editor', 'Ask before overwriting a file', 'A recording’s file overwritten by its edit asks once more first; Undo brings it back either way.'),
  {
    key: 'a4',
    group: 'tuner',
    label: 'A4',
    hint: 'The reference the tuner reads notes against.',
    where: 'library',
    shape: { type: 'number', min: 415, max: 466, step: 1, unit: 'Hz', default: 440 },
  },
  { key: 'in-tune', group: 'tuner', label: 'In tune within', where: 'library', shape: { type: 'number', min: 1, max: 10, step: 1, unit: 'cents', default: 3 } },
  // a soundcheck's targets (decision 097)
  {
    key: SK.peakLow,
    group: 'soundcheck',
    label: 'Peaks at least',
    hint: 'The loudest note of a track under this is quiet: turn it up.',
    where: 'library',
    shape: { type: 'number', min: -40, max: -1, step: 1, unit: 'dBFS', default: SC.peakLow },
  },
  {
    key: SK.peakHigh,
    group: 'soundcheck',
    label: 'Peaks at most',
    hint: 'Over this is hot: turn it down before it clips.',
    where: 'library',
    shape: { type: 'number', min: -30, max: 0, step: 1, unit: 'dBFS', default: SC.peakHigh },
  },
  { key: SK.cents, group: 'soundcheck', label: 'In tune within', where: 'library', shape: { type: 'number', min: 1, max: 50, step: 1, unit: 'cents', default: SC.cents } },
  {
    key: SK.floor,
    group: 'soundcheck',
    label: 'Silence at most',
    hint: 'The noise floor between notes; louder is a noisy channel.',
    where: 'library',
    shape: { type: 'number', min: -120, max: -20, step: 1, unit: 'dBFS', default: SC.floor },
  },
  {
    key: SK.hum,
    group: 'soundcheck',
    label: 'Hum over the silence at most',
    hint: '50 or 60 Hz and its harmonics standing out of the silence: a ground loop, most likely.',
    where: 'library',
    shape: { type: 'number', min: 3, max: 40, step: 1, unit: 'dB', default: SC.hum },
  },
];

export const settingsProvider: Provider = {
  id: 'settings',
  settings: SETTINGS,
  settingGroups: [
    { id: 'pictures', label: 'Pictures', order: 10 },
    { id: 'record', label: 'Record’s pictures', hint: 'Kept in this browser: what this machine can draw.', order: 20 },
    { id: 'editor', label: 'Sample editor', order: 30 },
    { id: 'tuner', label: 'Tuner', order: 40 },
    { id: 'soundcheck', label: 'Soundcheck', hint: 'What a voice played through a setup is held to.', order: 45 },
    { id: 'browser', label: 'This browser', hint: 'Kept here, not in the library: another device has its own.', order: 90, component: BrowserSettings },
  ],
  actions: [
    action({ id: 'settings', on: 'library', label: 'Settings…', icon: 'settings', idle: true, rank: 'more', run: () => route.go('settings') }),
    action({
      id: 'settings-open',
      on: 'page',
      label: 'Open in Settings',
      icon: 'settings',
      hint: 'The settings this page keeps, each with its control',
      when: (s) => s.page.name === SETTINGS_PAGE,
      idle: true,
      rank: 'primary',
      run: () => route.go('settings'),
    }),
  ],
  screens: [{ view: 'settings', component: SettingsView, owns: true, early: true }],
};
