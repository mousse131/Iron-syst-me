import type { ExerciseResult, SetResult, Workout } from '../types';

/**
 * Volume = somme (charge × répétitions) de chaque série.
 * Indicateur de suivi, pas une mesure directe de la croissance musculaire.
 */
export const isValidSet = (s: SetResult) => Number.isFinite(s.reps) && s.reps > 0 && Number.isFinite(s.weight) && s.weight >= 0;

export const validSets = (r: ExerciseResult) => r.sets.filter(isValidSet);

export const setsVolume = (sets: SetResult[]) => sets.filter(isValidSet).reduce((a, s) => a + s.weight * s.reps, 0);

export const resultVolume = (r: ExerciseResult) => (r.status === 'skipped' ? 0 : setsVolume(r.sets));

export const workoutVolume = (w: Workout) => w.results.reduce((a, r) => a + resultVolume(r), 0);

export const workoutSetCount = (w: Workout) =>
  w.results.reduce((a, r) => a + (r.status === 'skipped' ? 0 : validSets(r).length), 0);

export const performedResults = (w: Workout) => w.results.filter((r) => r.status !== 'skipped' && validSets(r).length > 0);
