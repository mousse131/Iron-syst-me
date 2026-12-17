import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { db } from './db/database';
import type { Exercise } from './types';
import { levelFromXp, rankForLevel } from './domain/xp';
import { fmtWeight, type Unit } from './domain/units';

export const useSettings = () => useLiveQuery(() => db.settings.get('app'), []);
export const useProfile = () => useLiveQuery(() => db.profile.get('me'), []);
export const usePrograms = () => useLiveQuery(() => db.programs.toArray(), []);
export const useExercises = () => useLiveQuery(() => db.exercises.toArray(), []);
export const useWorkouts = () => useLiveQuery(() => db.workouts.toArray(), []);
export const useDoneWorkouts = () => useLiveQuery(() => db.workouts.where('status').equals('done').toArray(), []);
export const useBodyweights = () => useLiveQuery(() => db.bodyweights.toArray(), []);
export const useLedger = () => useLiveQuery(() => db.xpLedger.toArray(), []);
export const useOpenWorkout = () =>
  useLiveQuery(async () => (await db.workouts.where('status').anyOf('active', 'review').sortBy('startedAt')).pop() ?? null, []);

export function useExerciseMap(): Record<string, Exercise> {
  const list = useExercises();
  return useMemo(() => Object.fromEntries((list ?? []).map((e) => [e.id, e])), [list]);
}

export function useHunter() {
  const ledger = useLedger();
  const settings = useSettings();
  return useMemo(() => {
    if (!ledger || !settings) return null;
    const xp = ledger.reduce((a, x) => a + x.amount, 0);
    const lvl = levelFromXp(xp);
    return { ...lvl, rank: rankForLevel(lvl.level, settings.rankLevels), xp };
  }, [ledger, settings]);
}

/** Formatteur de charge selon l'unité choisie. */
export function useFmt() {
  const s = useSettings();
  const unit: Unit = s?.unit ?? 'kg';
  return useMemo(() => ({ unit, w: (kg: number | null | undefined, d = 1) => fmtWeight(kg, unit, d) }), [unit]);
}

/** Horloge qui se met à jour (pour le chrono). */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    const vis = () => setNow(Date.now());
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis); };
  }, [intervalMs]);
  return now;
}
