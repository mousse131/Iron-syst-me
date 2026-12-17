import { db } from '../db/database';
import { buildBackup, TABLES, validateBackup, type BackupData, type BackupFile, type ValidationResult } from '../domain/backup';
import { computeRecords } from '../domain/records';
import { levelFromXp, rankForLevel } from '../domain/xp';
import { uid } from '../domain/workout';

declare const __APP_VERSION__: string;
const version = () => (typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev');

export async function readAll(): Promise<BackupData> {
  const [profile, settings, exercises, programs, workouts, bodyweights, xpLedger] = await Promise.all([
    db.profile.toArray(), db.settings.toArray(), db.exercises.toArray(), db.programs.toArray(),
    db.workouts.toArray(), db.bodyweights.toArray(), db.xpLedger.toArray(),
  ]);
  return { profile, settings, exercises, programs, workouts, bodyweights, xpLedger };
}

/** Export complet. `derived` contient records, XP, niveau et rang (informatif : recalculés à l'import). */
export async function exportBackup(): Promise<BackupFile> {
  const data = await readAll();
  const xp = data.xpLedger.reduce((a, x) => a + x.amount, 0);
  const lvl = levelFromXp(xp);
  const done = data.workouts.filter((w) => w.status === 'done');
  const exerciseIds = [...new Set(done.flatMap((w) => w.results.map((r) => r.exerciseId)))];
  const records = Object.fromEntries(exerciseIds.map((id) => {
    const r = computeRecords(done, id);
    return [id, { maxWeight: r.maxWeight, bestVolume: r.bestVolume, bestRepsAt: r.bestRepsAt, estimated1RM: r.estimated1RM }];
  }));
  const rank = rankForLevel(lvl.level, data.settings[0]?.rankLevels);
  return buildBackup(data, version(), { xp, level: lvl.level, rank, records });
}

export async function markExported() {
  await db.settings.update('app', { lastExportAt: new Date().toISOString() });
}

/** Instantané interne des données actuelles (conservé sur l'appareil, 5 derniers). */
export async function snapshot(reason: string) {
  const payload = JSON.stringify(await exportBackup());
  await db.snapshots.add({ id: uid('snap'), createdAt: new Date().toISOString(), reason, payload });
  const all = await db.snapshots.orderBy('createdAt').toArray();
  if (all.length > 5) await db.snapshots.bulkDelete(all.slice(0, all.length - 5).map((s) => s.id));
}

/**
 * Restauration complète. N'accepte qu'un résultat de validation correct.
 * Un instantané des données actuelles est pris AVANT le remplacement, puis tout est remplacé
 * dans une transaction unique (tout ou rien).
 */
export async function restoreBackup(v: ValidationResult) {
  if (!v.ok || !v.data) throw new Error('Sauvegarde non valide : restauration refusée.');
  await snapshot('Avant import');
  const data = v.data;
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear();
      await db.table(t).bulkPut(data[t] as any[]);
    }
  });
}

export async function restoreSnapshot(id: string) {
  const s = await db.snapshots.get(id);
  if (!s) throw new Error('Instantané introuvable.');
  const v = validateBackup(JSON.parse(s.payload));
  await restoreBackup(v);
}
