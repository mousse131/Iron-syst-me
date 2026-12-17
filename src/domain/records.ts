import type { SetResult, Workout } from '../types';
import { setsVolume, validSets } from './volume';

/** 1RM estimé (Epley). Toujours présenté comme une ESTIMATION, jamais comme un record réalisé. */
export function estimate1RM(weight: number, reps: number): number {
  if (!(weight > 0) || !(reps > 0)) return 0;
  if (reps === 1) return weight;
  return weight * (1 + reps / 30);
}

export interface ExerciseRecords {
  maxWeight: { weight: number; reps: number; date: string; workoutId: string } | null;
  bestVolume: { volume: number; date: string; workoutId: string } | null;
  bestRepsAt: Record<string, { reps: number; date: string; workoutId: string }>; // clé = charge en kg
  estimated1RM: { value: number; weight: number; reps: number; date: string } | null;
  sessions: number;
}

export interface RecordEvent {
  kind: 'weight' | 'reps' | 'volume';
  exerciseId: string;
  exerciseName: string;
  label: string;
  workoutId: string;
  date: string;
}

const weightKey = (w: number) => String(Math.round(w * 100) / 100);

export const emptyRecords = (): ExerciseRecords =>
  ({ maxWeight: null, bestVolume: null, bestRepsAt: {}, estimated1RM: null, sessions: 0 });

/** Séances terminées triées chronologiquement. */
export function chronological(workouts: Workout[]): Workout[] {
  return workouts
    .filter((w) => w.status === 'done')
    .sort((a, b) => (a.date === b.date ? a.startedAt.localeCompare(b.startedAt) : a.date.localeCompare(b.date)));
}

function sessionSets(w: Workout, exerciseId: string): SetResult[] {
  return w.results
    .filter((r) => r.exerciseId === exerciseId && r.status !== 'skipped')
    .flatMap((r) => validSets(r));
}

/** Applique une séance aux records et renvoie les records RÉELLEMENT battus (pas de record à la première séance). */
function apply(rec: ExerciseRecords, w: Workout, exerciseId: string, exerciseName: string, fmt: (kg: number) => string): RecordEvent[] {
  const sets = sessionSets(w, exerciseId);
  if (!sets.length) return [];
  const events: RecordEvent[] = [];
  const hadHistory = rec.sessions > 0;
  const ev = (kind: RecordEvent['kind'], label: string) =>
    events.push({ kind, exerciseId, exerciseName, label, workoutId: w.id, date: w.date });

  // Charge maximale
  const top = sets.reduce((a, s) => (s.weight > a.weight || (s.weight === a.weight && s.reps > a.reps) ? s : a), sets[0]);
  if (!rec.maxWeight || top.weight > rec.maxWeight.weight) {
    if (hadHistory && top.weight > 0 && rec.maxWeight && top.weight > rec.maxWeight.weight) ev('weight', `Charge max ${fmt(top.weight)} × ${top.reps}`);
    rec.maxWeight = { weight: top.weight, reps: top.reps, date: w.date, workoutId: w.id };
  } else if (top.weight === rec.maxWeight.weight && top.reps > rec.maxWeight.reps) {
    rec.maxWeight = { weight: top.weight, reps: top.reps, date: w.date, workoutId: w.id };
  }

  // Répétitions à une charge donnée : uniquement si cette charge a déjà été utilisée
  const bestHere: Record<string, number> = {};
  for (const s of sets) bestHere[weightKey(s.weight)] = Math.max(bestHere[weightKey(s.weight)] ?? 0, s.reps);
  for (const [k, reps] of Object.entries(bestHere)) {
    const prev = rec.bestRepsAt[k];
    if (prev && reps > prev.reps) ev('reps', `${reps} rép. à ${fmt(Number(k))} (avant ${prev.reps})`);
    if (!prev || reps > prev.reps) rec.bestRepsAt[k] = { reps, date: w.date, workoutId: w.id };
  }

  // Volume de la séance pour cet exercice
  const vol = setsVolume(sets);
  if (!rec.bestVolume || vol > rec.bestVolume.volume) {
    if (hadHistory && rec.bestVolume && vol > rec.bestVolume.volume && rec.bestVolume.volume > 0) ev('volume', `Volume ${Math.round(vol)} kg`);
    rec.bestVolume = { volume: vol, date: w.date, workoutId: w.id };
  }

  // Estimation (informative)
  for (const s of sets) {
    const e = estimate1RM(s.weight, s.reps);
    if (e > 0 && (!rec.estimated1RM || e > rec.estimated1RM.value)) rec.estimated1RM = { value: e, weight: s.weight, reps: s.reps, date: w.date };
  }

  rec.sessions++;
  // Une séance = au plus un événement par type
  const seen = new Set<string>();
  return events.filter((e) => (seen.has(e.kind) ? false : (seen.add(e.kind), true)));
}

const defaultFmt = (kg: number) => `${Math.round(kg * 100) / 100} kg`;

/** Records actuels d'un exercice, recalculés depuis tout l'historique. */
export function computeRecords(workouts: Workout[], exerciseId: string, excludeWorkoutId?: string): ExerciseRecords {
  const rec = emptyRecords();
  for (const w of chronological(workouts)) {
    if (w.id === excludeWorkoutId) continue;
    apply(rec, w, exerciseId, '', defaultFmt);
  }
  return rec;
}

/** Records battus par une séance donnée, comparés à toutes les séances antérieures. */
export function recordsForWorkout(workouts: Workout[], target: Workout, fmt = defaultFmt): RecordEvent[] {
  const prior = chronological(workouts).filter((w) => w.id !== target.id && (w.date < target.date || (w.date === target.date && w.startedAt < target.startedAt)));
  const out: RecordEvent[] = [];
  const ids = [...new Set(target.results.map((r) => r.exerciseId))];
  for (const id of ids) {
    const rec = emptyRecords();
    for (const w of prior) apply(rec, w, id, '', fmt);
    const name = target.results.find((r) => r.exerciseId === id)?.exerciseName ?? id;
    out.push(...apply(rec, target, id, name, fmt));
  }
  return out;
}

/** Chronologie complète des records (pour « dernier record » et les quêtes). */
export function recordsTimeline(workouts: Workout[], fmt = defaultFmt): RecordEvent[] {
  const recs = new Map<string, ExerciseRecords>();
  const out: RecordEvent[] = [];
  for (const w of chronological(workouts)) {
    for (const id of [...new Set(w.results.map((r) => r.exerciseId))]) {
      if (!recs.has(id)) recs.set(id, emptyRecords());
      const name = w.results.find((r) => r.exerciseId === id)?.exerciseName ?? id;
      out.push(...apply(recs.get(id)!, w, id, name, fmt));
    }
  }
  return out;
}

/** Dernière performance réalisée pour un exercice (référence pour la séance suivante). */
export function lastPerformance(workouts: Workout[], exerciseId: string, excludeWorkoutId?: string) {
  const list = chronological(workouts).filter((w) => w.id !== excludeWorkoutId);
  for (let i = list.length - 1; i >= 0; i--) {
    const sets = sessionSets(list[i], exerciseId);
    if (sets.length) return { date: list[i].date, workoutId: list[i].id, sets };
  }
  return null;
}

/** Historique d'un exercice pour les graphiques (données réelles uniquement). */
export function exerciseSeries(workouts: Workout[], exerciseId: string) {
  return chronological(workouts)
    .map((w) => ({ w, sets: sessionSets(w, exerciseId) }))
    .filter((x) => x.sets.length > 0)
    .map(({ w, sets }) => ({
      date: w.date,
      workoutId: w.id,
      maxWeight: Math.max(...sets.map((s) => s.weight)),
      totalReps: sets.reduce((a, s) => a + s.reps, 0),
      bestReps: Math.max(...sets.map((s) => s.reps)),
      volume: setsVolume(sets),
      est1RM: Math.max(...sets.map((s) => estimate1RM(s.weight, s.reps))),
      sets,
    }));
}
