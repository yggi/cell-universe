// How far each actor may go on a device (decision 073): the person's and an agent's allowance, each the impacts done at
// once and those done once asked, kept in this browser, so an agent that writes the library's pages can't raise its own.
import { ALLOWANCES, IMPACT_WORDS, IMPACTS, type Actor, type Impact, type Setting } from '../../core';
import type { Provider } from './types';

const CHOICES = IMPACTS.map((e) => ({ id: e, label: IMPACT_WORDS[e].label }));
const WHO: Record<Actor, string> = { person: 'You', agent: 'An agent', limit: 'A setup’s limiter' };

export const allowanceKey = (actor: Actor, which: 'free' | 'asked') => `${actor}-${which}`;

const pair = (actor: Actor): Setting[] => [
  {
    key: allowanceKey(actor, 'free'),
    group: 'acting',
    label: `${WHO[actor]}: done at once, up to`,
    hint: actor === 'person' ? 'What the remote control, the mixer and the patch editor send without a question.' : 'What an agent sends or plays without the person being asked.',
    where: 'browser',
    shape: { type: 'choice', choices: CHOICES, default: ALLOWANCES[actor].free },
  },
  {
    key: allowanceKey(actor, 'asked'),
    group: 'acting',
    label: `${WHO[actor]}: done once asked, up to`,
    hint: 'Anything past this is refused; below the line above, this counts as that.',
    where: 'browser',
    shape: { type: 'choice', choices: CHOICES, default: ALLOWANCES[actor].asked },
  },
];

export const impactsProvider: Provider = {
  id: 'impacts',
  settings: [...pair('person'), ...pair('agent')],
  settingGroups: [
    {
      id: 'acting',
      label: 'Acting on devices',
      hint: `Kept in this browser. Each action is of one impact, least first: ${IMPACTS.map((e: Impact) => `${IMPACT_WORDS[e].label.toLowerCase()} (${IMPACT_WORDS[e].says})`).join('; ')}. A driver says the impact of what its vendor documents; a control you learned is experimental until you say otherwise on its device's page.`,
      order: 80,
    },
  ],
};
