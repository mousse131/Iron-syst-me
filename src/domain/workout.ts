import type { DraftEntry, Exercise, ExerciseResult, PlannedItem, Program, ProgramDay, Workout } from '../types';
import { toISODate } from './dates';
import { lastPerformance } from './records';
import { inputValue, parseNum, fromUnit, type Unit } from './units';
import { isValidSet } from './volume';

export const uid = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export function createWorkout(program: Program, day: ProgramDay, exercisesById: Record<string, Exercise>, now = new Date()): Workout {
  const planned: PlannedItem[] = day.items.map((i) => ({
    itemId: i.id,
    exerciseId: i.exerciseId,
    exerciseName: exercisesById[i.exerciseId]?.name ?? 'Exercice inconnu',
    sets: i.sets, repMin: i.repMin, repMax: i.repMax, rest: i.rest, notes: i.notes,
  }));
  return {
    id: uid('w'),
    programId: program.id,
    dayId: day.id,
    dayLabel: day.label,
    dayName: day.name,
    date: toISODate(now),
    startedAt: now.toISOString(),
    reviewAt: null,
    endedAt: null,
    status: 'active',
    planned,
    checked: [],
    draft: [],
    results: [],
    editedAt: null,
  };
}

export function phaseAProgress(w: Workout) {
  const total = w.planned.length;
  const done = w.planned.filter((p) => w.checked.includes(p.itemId)).length;
  return { done, total, remaining: total - done, pct: total ? done / total : 0 };
}

/**
 * Brouillon de fin de séance. Les valeurs proviennent de la dernière performance :
 * ce ne sont QUE des suggestions, `confirmed` vaut false tant que l'utilisateur ne valide pas.
 */
export function buildDraft(w: Workout, history: Workout[], unit: Unit): DraftEntry[] {
  return w.planned.map((p) => {
    const last = lastPerformance(history, p.exerciseId, w.id);
    const n = Math.max(1, p.sets);
    const sets = Array.from({ length: n }, (_, i) => {
      const ref = last?.sets[Math.min(i, last.sets.length - 1)];
      return ref ? { weight: inputValue(ref.weight, unit), reps: String(ref.reps) } : { weight: '', reps: '' };
    });
    return {
      itemId: p.itemId,
      status: w.checked.includes(p.itemId) ? 'done' : 'skipped',
      sets,
      confirmed: false,
      comment: '',
    };
  });
}

/** Convertit le brouillon en résultats. Seuls les exercices CONFIRMÉS et non « non réalisés » sont retenus. */
export function draftToResults(w: Workout, unit: Unit): ExerciseResult[] {
  const out: ExerciseResult[] = [];
  for (const d of w.draft) {
    if (!d.confirmed || d.status === 'skipped') continue;
    const p = w.planned.find((x) => x.itemId === d.itemId);
    if (!p) continue;
    const sets = d.sets
      .map((s) => {
        const wt = parseNum(s.weight);
        const reps = parseNum(s.reps);
        return { weight: wt == null ? 0 : Math.max(0, fromUnit(wt, unit)), reps: reps == null ? 0 : Math.round(reps) };
      })
      .map((s) => ({ weight: Math.round(s.weight * 1000) / 1000, reps: s.reps }))
      .filter(isValidSet);
    if (!sets.length) continue;
    out.push({ itemId: p.itemId, exerciseId: p.exerciseId, exerciseName: p.exerciseName, status: d.status, sets, comment: d.comment.trim() });
  }
  return out;
}

/** Problèmes à signaler avant la confirmation finale. */
export function draftWarnings(w: Workout): string[] {
  const warn: string[] = [];
  for (const d of w.draft) {
    const p = w.planned.find((x) => x.itemId === d.itemId);
    if (!p || d.status === 'skipped') continue;
    if (!d.confirmed) { warn.push(`${p.exerciseName} : valeurs non confirmées, l'exercice ne sera pas enregistré.`); continue; }
    const empty = d.sets.filter((s) => !(Number(parseNum(s.reps)) > 0)).length;
    if (empty) warn.push(`${p.exerciseName} : ${empty} série(s) sans répétition ignorée(s).`);
  }
  return warn;
}

/**
 * Part du travail prévu réellement validé (0–1). Les séries au-delà du prévu ne comptent pas :
 * une séance plus longue ne rapporte pas davantage.
 */
export function completionRatio(planned: PlannedItem[], results: ExerciseResult[]): number {
  const totalPlanned = planned.reduce((a, p) => a + Math.max(0, p.sets), 0);
  if (!totalPlanned) return 0;
  let done = 0;
  for (const p of planned) {
    const r = results.find((x) => x.itemId === p.itemId);
    if (!r || r.status === 'skipped') continue;
    done += Math.min(p.sets, r.sets.filter(isValidSet).length);
  }
  return Math.min(1, done / totalPlanned);
}

/**
 * Durée estimée (min) : 8 min d'échauffement, ~50 s par série, repos entre séries,
 * 2 min d'installation/transition par exercice (incluant 1 à 2 séries d'approche).
 */
export function estimateMinutes(day: { items: { sets: number; rest: number }[] }): number {
  let s = day.items.length ? 8 * 60 : 0;
  for (const i of day.items) s += i.sets * 50 + Math.max(0, i.sets - 1) * i.rest + 120;
  return Math.round(s / 60);
}
