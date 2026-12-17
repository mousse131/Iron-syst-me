import { db } from '../db/database';
import type { DraftEntry, ExerciseResult, Workout, XpEntry } from '../types';
import { buildDraft, completionRatio, createWorkout, draftToResults } from '../domain/workout';
import { recordsForWorkout, type RecordEvent } from '../domain/records';
import { prBonus, sessionXp } from '../domain/xp';
import { addDays, parseISODate, toISODate, weekKey } from '../domain/dates';
import { workoutSetCount, workoutVolume } from '../domain/volume';

export async function getOpenWorkout(): Promise<Workout | undefined> {
  const list = await db.workouts.where('status').anyOf('active', 'review').toArray();
  return list.sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
}

/** Démarre une séance. S'il en existe déjà une non terminée, elle est renvoyée (une seule à la fois). */
export async function startWorkout(programId: string, dayId: string, now = new Date()): Promise<Workout> {
  return db.transaction('rw', [db.workouts, db.programs, db.exercises], async () => {
    const open = await getOpenWorkout();
    if (open) return open;
    const program = await db.programs.get(programId);
    const day = program?.days.find((d) => d.id === dayId);
    if (!program || !day) throw new Error('Séance introuvable dans le programme.');
    const exs = await db.exercises.toArray();
    const w = createWorkout(program, day, Object.fromEntries(exs.map((e) => [e.id, e])), now);
    await db.workouts.add(w);
    return w;
  });
}

export async function toggleChecked(id: string, itemId: string): Promise<void> {
  await db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(id);
    if (!w || w.status !== 'active') return;
    const checked = w.checked.includes(itemId) ? w.checked.filter((x) => x !== itemId) : [...w.checked, itemId];
    await db.workouts.update(id, { checked });
  });
}

/** Passe en phase B (saisie). Le brouillon existant est conservé ; sinon il est préparé avec des suggestions. */
export async function goToReview(id: string): Promise<void> {
  await db.transaction('rw', [db.workouts, db.settings], async () => {
    const w = await db.workouts.get(id);
    if (!w || w.status === 'done') return;
    const unit = (await db.settings.get('app'))?.unit ?? 'kg';
    let draft = w.draft;
    if (!draft.length) {
      const history = await db.workouts.where('status').equals('done').toArray();
      draft = buildDraft(w, history, unit);
    } else {
      // Synchronise avec les coches modifiées entre-temps (sans toucher aux saisies confirmées)
      draft = draft.map((d) => (d.confirmed ? d : { ...d, status: w.checked.includes(d.itemId) ? (d.status === 'skipped' ? 'done' : d.status) : 'skipped' }));
    }
    await db.workouts.update(id, { status: 'review', reviewAt: w.reviewAt ?? new Date().toISOString(), draft });
  });
}

export async function backToActive(id: string): Promise<void> {
  await db.workouts.where({ id, status: 'review' }).modify({ status: 'active' });
}

export async function saveDraft(id: string, draft: DraftEntry[]): Promise<void> {
  await db.workouts.where({ id }).and((w) => w.status === 'review').modify({ draft });
}

export async function discardWorkout(id: string): Promise<void> {
  await db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(id);
    if (w && w.status !== 'done') await db.workouts.delete(id);
  });
}

export interface FinalizeResult {
  workout: Workout;
  records: RecordEvent[];
  awarded: XpEntry[];
  xpBefore: number;
  xpAfter: number;
  volume: number;
  sets: number;
  alreadyDone: boolean;
}

export class NothingToSaveError extends Error {
  constructor() { super('Aucun exercice confirmé : rien à enregistrer.'); }
}

/**
 * Enregistrement définitif, en une seule transaction.
 * - Idempotent : un second appel (double appui) ne fait rien et n'attribue aucune XP.
 * - L'XP est inscrite dans un registre à clés déterministes : impossible de la gagner deux fois.
 */
export async function finalizeWorkout(id: string, fmt?: (kg: number) => string, now = new Date()): Promise<FinalizeResult> {
  return db.transaction('rw', [db.workouts, db.xpLedger, db.settings], async () => {
    const w = await db.workouts.get(id);
    if (!w) throw new Error('Séance introuvable.');
    const xpBefore = (await db.xpLedger.toArray()).reduce((a, x) => a + x.amount, 0);
    if (w.status === 'done') {
      return { workout: w, records: [], awarded: [], xpBefore, xpAfter: xpBefore, volume: workoutVolume(w), sets: workoutSetCount(w), alreadyDone: true };
    }
    const settings = await db.settings.get('app');
    if (!settings) throw new Error('Paramètres absents.');
    const results = draftToResults(w, settings.unit);
    if (!results.length) throw new NothingToSaveError();

    const done: Workout = { ...w, status: 'done', results, endedAt: now.toISOString(), draft: [] };
    const all = await db.workouts.where('status').equals('done').toArray();
    const records = recordsForWorkout([...all, done], done, fmt);

    const awarded: XpEntry[] = [];
    const tryAward = async (e: XpEntry) => {
      if (e.amount <= 0) return;
      if (await db.xpLedger.get(e.id)) return; // déjà attribuée
      await db.xpLedger.add(e);
      awarded.push(e);
    };
    const ratio = completionRatio(w.planned, results);
    await tryAward({ id: `session:${w.id}`, kind: 'session', refId: w.id, date: w.date,
      amount: sessionXp(ratio, settings.xp), label: ratio >= 1 ? 'Séance complète' : `Séance partielle (${Math.round(ratio * 100)} %)` });
    if (records.length) {
      await tryAward({ id: `pr:${w.id}`, kind: 'pr', refId: w.id, date: w.date,
        amount: prBonus(records.length, settings.xp), label: `${records.length} record${records.length > 1 ? 's' : ''} personnel${records.length > 1 ? 's' : ''}` });
    }
    await db.workouts.put(done);

    // Objectif hebdomadaire (une seule fois par semaine)
    const wk = weekKey(parseISODate(w.date));
    const end = toISODate(addDays(parseISODate(wk), 7));
    const count = await db.workouts.where('date').between(wk, end, true, false).and((x) => x.status === 'done').count();
    if (count >= settings.xp.weeklyTarget) {
      await tryAward({ id: `week:${wk}`, kind: 'week', refId: wk, date: w.date, amount: settings.xp.weeklyGoalBonus,
        label: `Objectif hebdomadaire (${settings.xp.weeklyTarget} séances)` });
    }
    const xpAfter = xpBefore + awarded.reduce((a, x) => a + x.amount, 0);
    return { workout: done, records, awarded, xpBefore, xpAfter, volume: workoutVolume(done), sets: workoutSetCount(done), alreadyDone: false };
  });
}

/**
 * Correction d'une séance passée : met à jour les résultats (records et graphiques sont recalculés
 * automatiquement), sans jamais toucher au registre XP.
 */
export async function correctWorkout(id: string, results: ExerciseResult[], date?: string): Promise<void> {
  await db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(id);
    if (!w || w.status !== 'done') throw new Error('Seules les séances terminées peuvent être corrigées.');
    await db.workouts.update(id, { results, editedAt: new Date().toISOString(), ...(date ? { date } : {}) });
  });
}

/** Suppression d'une séance de l'historique. L'XP déjà gagnée est conservée (aucune perte d'XP). */
export async function deleteWorkout(id: string): Promise<void> {
  await db.workouts.delete(id);
}
