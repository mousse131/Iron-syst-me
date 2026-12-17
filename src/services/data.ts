// Services profil, paramètres, programmes, exercices, poids et XP.
import { db } from '../db/database';
import type { BodyWeight, Exercise, Profile, Program, ProgramDay, ProgramItem, Settings } from '../types';
import { uid } from '../domain/workout';

// ---------- Profil & paramètres
export const updateProfile = (patch: Partial<Profile>) => db.profile.update('me', patch);
export const updateSettings = (patch: Partial<Settings>) => db.settings.update('app', patch);

// ---------- Programmes
export async function saveProgram(p: Program) { await db.programs.put(p); }

export async function createProgram(name: string, from?: Program): Promise<Program> {
  const p: Program = from
    ? { ...structuredClone(from), id: uid('prog'), name, createdAt: new Date().toISOString(),
        days: from.days.map((d) => ({ ...structuredClone(d), id: uid('day'), items: d.items.map((i) => ({ ...i, id: uid('it') })) })) }
    : { id: uid('prog'), name, createdAt: new Date().toISOString(), days: [] };
  await db.programs.add(p);
  return p;
}

export async function deleteProgram(id: string) {
  await db.transaction('rw', [db.programs, db.settings], async () => {
    const s = await db.settings.get('app');
    if (s?.activeProgramId === id) throw new Error('Impossible de supprimer le programme actif.');
    await db.programs.delete(id);
  });
}

export const newDay = (weekday: number | null): ProgramDay =>
  ({ id: uid('day'), label: 'NOUVELLE SÉANCE', name: '', weekday, items: [] });

export const newItem = (exerciseId: string, rest = 90): ProgramItem =>
  ({ id: uid('it'), exerciseId, sets: 3, repMin: 8, repMax: 12, rest, notes: '' });

// ---------- Bibliothèque d'exercices
export async function saveExercise(e: Exercise) { await db.exercises.put(e); }

export async function createExercise(partial: Omit<Exercise, 'id' | 'custom' | 'archived'>): Promise<Exercise> {
  const e: Exercise = { ...partial, id: uid('ex'), custom: true, archived: false };
  await db.exercises.add(e);
  return e;
}

/** « Supprimer » un exercice = l'archiver : l'historique qui le référence reste intact. */
export const archiveExercise = (id: string, archived = true) => db.exercises.update(id, { archived });

// ---------- Poids corporel (chaque mesure est une ligne : jamais d'écrasement)
export async function addWeight(date: string, weight: number, comment = ''): Promise<BodyWeight> {
  if (!(weight >= 20 && weight <= 400)) throw new Error('Poids invalide.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Date invalide.');
  const b: BodyWeight = { id: uid('bw'), date, weight: Math.round(weight * 100) / 100, comment: comment.trim(), createdAt: new Date().toISOString() };
  await db.bodyweights.add(b);
  return b;
}

export async function updateWeight(id: string, patch: Partial<Pick<BodyWeight, 'date' | 'weight' | 'comment'>>) {
  if (patch.weight != null && !(patch.weight >= 20 && patch.weight <= 400)) throw new Error('Poids invalide.');
  await db.bodyweights.update(id, patch);
}

export const deleteWeight = (id: string) => db.bodyweights.delete(id);

// ---------- XP
export async function totalXp(): Promise<number> {
  return (await db.xpLedger.toArray()).reduce((a, x) => a + x.amount, 0);
}
