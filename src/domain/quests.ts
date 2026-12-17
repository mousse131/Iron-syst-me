import type { Workout, XpRules } from '../types';
import { addDays, parseISODate, toISODate, weekKey } from './dates';
import type { RecordEvent } from './records';

export interface Quest {
  id: string;
  label: string;
  detail: string;
  progress: number;
  target: number;
  done: boolean;
  xp: number | null;
}

const doneIn = (workouts: Workout[], from: string, to: string) =>
  workouts.filter((w) => w.status === 'done' && w.date >= from && w.date < to);

/**
 * Quêtes hebdomadaires : simples, jamais pénalisantes.
 * Seule la quête des séances rapporte de l'XP (bonus hebdomadaire du barème).
 */
export function weeklyQuests(workouts: Workout[], records: RecordEvent[], rules: XpRules, now = new Date()): Quest[] {
  const from = weekKey(now);
  const to = toISODate(addDays(parseISODate(from), 7));
  const thisWeek = doneIn(workouts, from, to);
  const prevFrom = toISODate(addDays(parseISODate(from), -7));
  const prevWeek = doneIn(workouts, prevFrom, from);
  const pending = workouts.filter((w) => w.status !== 'done' && w.date >= from && w.date < to);
  const recordsThisWeek = records.filter((r) => r.date >= from && r.date < to);
  const active = (n: number) => (n >= 2 ? 1 : 0);

  return [
    { id: 'sessions', label: `Réaliser ${rules.weeklyTarget} séances`, detail: 'Bonus hebdomadaire',
      progress: Math.min(thisWeek.length, rules.weeklyTarget), target: rules.weeklyTarget,
      done: thisWeek.length >= rules.weeklyTarget, xp: rules.weeklyGoalBonus },
    { id: 'regularity', label: 'Maintenir la régularité', detail: '2 semaines d\'affilée avec au moins 2 séances',
      progress: active(prevWeek.length) + active(thisWeek.length), target: 2,
      done: active(prevWeek.length) + active(thisWeek.length) >= 2, xp: null },
    { id: 'log', label: 'Enregistrer ses performances', detail: 'Toutes les séances de la semaine saisies',
      progress: thisWeek.length > 0 && pending.length === 0 ? 1 : 0, target: 1,
      done: thisWeek.length > 0 && pending.length === 0, xp: null },
    { id: 'record', label: 'Battre un record', detail: 'Charge, répétitions ou volume',
      progress: Math.min(1, recordsThisWeek.length), target: 1, done: recordsThisWeek.length > 0, xp: null },
  ];
}
