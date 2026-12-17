import { db } from './database';
import { DEFAULT_EXERCISES } from '../data/exercises';
import { initialProgram } from '../data/program';
import { DEFAULT_PROFILE, defaultSettings } from '../domain/backup';

/**
 * Initialise la base au tout premier lancement uniquement.
 * Si des données existent déjà (mise à jour de l'application), rien n'est modifié,
 * sauf l'ajout éventuel de nouveaux exercices de la bibliothèque par défaut.
 */
export async function ensureSeeded(): Promise<'seeded' | 'existing'> {
  return db.transaction('rw', [db.profile, db.settings, db.exercises, db.programs], async () => {
    const settings = await db.settings.get('app');
    if (settings) {
      const known = new Set(await db.exercises.toCollection().primaryKeys());
      const missing = DEFAULT_EXERCISES.filter((e) => !known.has(e.id));
      if (missing.length) await db.exercises.bulkAdd(missing);
      return 'existing';
    }
    const program = initialProgram();
    await db.programs.put(program);
    await db.exercises.bulkPut(DEFAULT_EXERCISES);
    await db.profile.put({ ...DEFAULT_PROFILE });
    await db.settings.put(defaultSettings(program.id));
    // Le poids initial (87 kg) reste une info de profil : AUCUNE pesée datée n'est créée.
    return 'seeded';
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch { /* non disponible */ }
  return false;
}
