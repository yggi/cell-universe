// The actor's allowance as set (decision 067), and what it says of an impact: done, asked first, or refused.
import { isImpact, verdictOf, ALLOWANCES, type Actor, type Allowance, type Impact, type Verdict } from '../core';
import { allowanceKey } from './contrib/impacts';
import { settings } from './settings.svelte';

export function allowanceOf(actor: Actor): Allowance {
  const free = settings.get(allowanceKey(actor, 'free'));
  const asked = settings.get(allowanceKey(actor, 'asked'));
  return { free: isImpact(free) ? free : ALLOWANCES[actor].free, asked: isImpact(asked) ? asked : ALLOWANCES[actor].asked };
}

export const verdictFor = (actor: Actor, impact: Impact): Verdict => verdictOf(impact, allowanceOf(actor));
