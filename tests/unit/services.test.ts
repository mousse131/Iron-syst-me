import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, test } from 'vitest';
import { IronDB, useDatabase, db } from '../../src/db/database';
import { ensureSeeded } from '../../src/db/seed';
import { backToActive, correctWorkout, deleteWorkout, finalizeWorkout, getOpenWorkout, goToReview, NothingToSaveError, saveDraft, startWorkout, toggleChecked } from '../../src/services/workouts';
import { addWeight, deleteWeight, totalXp, updateWeight } from '../../src/services/data';
import { exportBackup, restoreBackup } from '../../src/services/backup';
import { validateBackup } from '../../src/domain/backup';
import { computeRecords } from '../../src/domain/records';
import { levelFromXp, rankForLevel } from '../../src/domain/xp';
import type { DraftEntry } from '../../src/types';

let n = 0;
beforeEach(async () => {
  useDatabase(new IronDB(`test-${++n}`));
  await ensureSeeded();
});

const day = (i: number) => ['day_push_a', 'day_pull_a', 'day_push_b', 'day_pull_b'][i];

/** Fait une séance complète : coche tout, confirme des valeurs, finalise. */
async function doSession(dayIdx: number, date: Date, weight = 40, reps = 12) {
  const w = await startWorkout('prog_initial', day(dayIdx), date);
  for (const p of w.planned) await toggleChecked(w.id, p.itemId);
  await goToReview(w.id);
  const cur = (await db.workouts.get(w.id))!;
  const draft: DraftEntry[] = cur.draft.map((d) => ({
    ...d, confirmed: true, sets: cur.planned.find((p) => p.itemId === d.itemId)!.sets === 0 ? [] :
      Array.from({ length: cur.planned.find((p) => p.itemId === d.itemId)!.sets }, () => ({ weight: String(weight), reps: String(reps) })),
  }));
  await saveDraft(w.id, draft);
  return finalizeWorkout(w.id, undefined, date);
}

describe('initialisation', () => {
  test('programme et profil initiaux, aucune pesée datée créée', async () => {
    const p = await db.programs.get('prog_initial');
    expect(p?.days.map((d) => d.weekday)).toEqual([1, 2, 4, 5]);
    expect((await db.profile.get('me'))?.startWeight).toBe(87);
    expect(await db.bodyweights.count()).toBe(0);
  });
  test('mise à jour de l\'application avec base remplie : rien n\'est écrasé', async () => {
    await db.profile.update('me', { hunterName: 'Sung' });
    await db.programs.update('prog_initial', { name: 'Modifié' });
    await doSession(0, new Date(2026, 11, 14, 18));
    expect(await ensureSeeded()).toBe('existing');
    expect((await db.profile.get('me'))?.hunterName).toBe('Sung');
    expect((await db.programs.get('prog_initial'))?.name).toBe('Modifié');
    expect(await db.workouts.count()).toBe(1);
  });
});

describe('séance en deux phases', () => {
  test('démarrage, cocher, persistance (reprise), une seule séance ouverte', async () => {
    const w = await startWorkout('prog_initial', day(0));
    await toggleChecked(w.id, w.planned[0].itemId);
    // « fermeture » de l'application : nouvelle connexion à la même base
    const name = db.name; db.close(); useDatabase(new IronDB(name));
    const open = await getOpenWorkout();
    expect(open?.id).toBe(w.id);
    expect(open?.checked).toEqual([w.planned[0].itemId]);
    expect((await startWorkout('prog_initial', day(1))).id).toBe(w.id);
  });

  test('phase B : suggestions non confirmées non enregistrées', async () => {
    await doSession(0, new Date(2026, 11, 7, 18), 40, 12);
    const w = await startWorkout('prog_initial', day(0), new Date(2026, 11, 14, 18));
    await toggleChecked(w.id, w.planned[0].itemId);
    await goToReview(w.id);
    const cur = (await db.workouts.get(w.id))!;
    expect(cur.draft[0].sets[0]).toEqual({ weight: '40', reps: '12' });
    expect(cur.draft[0].confirmed).toBe(false);
    await expect(finalizeWorkout(w.id)).rejects.toBeInstanceOf(NothingToSaveError);
    expect((await db.workouts.get(w.id))?.status).toBe('review'); // brouillon conservé
  });

  test('retour en phase A conserve le brouillon', async () => {
    const w = await startWorkout('prog_initial', day(0));
    await toggleChecked(w.id, w.planned[0].itemId);
    await goToReview(w.id);
    const d = (await db.workouts.get(w.id))!.draft;
    d[0] = { ...d[0], sets: [{ weight: '50', reps: '9' }], confirmed: true };
    await saveDraft(w.id, d);
    await backToActive(w.id);
    await goToReview(w.id);
    expect((await db.workouts.get(w.id))!.draft[0].sets).toEqual([{ weight: '50', reps: '9' }]);
  });

  test('séance partielle : volume, séries, XP proportionnelle', async () => {
    const w = await startWorkout('prog_initial', day(0), new Date(2026, 11, 14, 18));
    await toggleChecked(w.id, w.planned[0].itemId);
    await goToReview(w.id);
    const d = (await db.workouts.get(w.id))!.draft;
    d[0] = { ...d[0], confirmed: true, sets: [{ weight: '45', reps: '12' }, { weight: '45', reps: '10' }, { weight: '45', reps: '9' }] };
    await saveDraft(w.id, d);
    const r = await finalizeWorkout(w.id);
    expect(r.volume).toBe(1395);
    expect(r.sets).toBe(3);
    expect(r.awarded.map((a) => [a.kind, a.amount])).toEqual([['session', 27]]); // 3 séries / 11 prévues
  });

  test('double appui sur Terminer : une seule attribution d\'XP', async () => {
    const w = await startWorkout('prog_initial', day(0), new Date(2026, 11, 14, 18));
    for (const p of w.planned) await toggleChecked(w.id, p.itemId);
    await goToReview(w.id);
    const d = (await db.workouts.get(w.id))!.draft.map((x) => ({ ...x, confirmed: true, sets: x.sets.map(() => ({ weight: '20', reps: '10' })) }));
    await saveDraft(w.id, d);
    const [a, b] = await Promise.all([finalizeWorkout(w.id), finalizeWorkout(w.id)]);
    expect([a.alreadyDone, b.alreadyDone].sort()).toEqual([false, true]);
    expect(await totalXp()).toBe(100);
    expect(await db.xpLedger.count()).toBe(1);
  });
});

describe('records, corrections, XP', () => {
  test('record détecté et bonus, correction sans double XP, records recalculés', async () => {
    await doSession(0, new Date(2026, 11, 7, 18), 40, 12);
    const r2 = await doSession(0, new Date(2026, 11, 14, 18), 45, 12);
    expect(r2.records.length).toBeGreaterThan(0);
    expect(r2.awarded.find((a) => a.kind === 'pr')?.amount).toBeLessThanOrEqual(20);
    const xp = await totalXp();

    const w = r2.workout;
    const corrected = w.results.map((r) => ({ ...r, sets: r.sets.map((s) => ({ ...s, weight: 50 })) }));
    await correctWorkout(w.id, corrected);
    expect(await totalXp()).toBe(xp);
    const done = await db.workouts.where('status').equals('done').toArray();
    expect(computeRecords(done, 'chest_press').maxWeight?.weight).toBe(50);
    expect((await db.workouts.get(w.id))?.editedAt).not.toBeNull();
  });

  test('objectif hebdomadaire : bonus une seule fois par semaine', async () => {
    for (const [i, d] of [[0, 14], [1, 15], [2, 17], [3, 18]] as const) await doSession(i, new Date(2026, 11, d, 18));
    let weeks = await db.xpLedger.where('kind').equals('week').toArray();
    expect(weeks).toHaveLength(1);
    expect(weeks[0]).toMatchObject({ id: 'week:2026-12-14', amount: 50 });
    await doSession(0, new Date(2026, 11, 19, 18)); // 5e séance la même semaine
    weeks = await db.xpLedger.where('kind').equals('week').toArray();
    expect(weeks).toHaveLength(1);
  });

  test('montée de niveau et rang, sans perte d\'XP à la suppression', async () => {
    for (let i = 0; i < 4; i++) await doSession(i % 4, new Date(2026, 11, 14 + i, 18));
    const xp = await totalXp();
    expect(levelFromXp(xp).level).toBeGreaterThan(1);
    expect(rankForLevel(levelFromXp(xp).level)).toBe('E');
    const any = (await db.workouts.toArray())[0];
    await deleteWorkout(any.id);
    expect(await totalXp()).toBe(xp);
  });

  test('séance sans exercice réalisé : refusée proprement', async () => {
    const w = await startWorkout('prog_initial', day(0));
    await goToReview(w.id);
    await expect(finalizeWorkout(w.id)).rejects.toBeInstanceOf(NothingToSaveError);
    expect(await totalXp()).toBe(0);
  });

  test('exercice supprimé du programme : historique intact', async () => {
    await doSession(0, new Date(2026, 11, 14, 18));
    const p = (await db.programs.get('prog_initial'))!;
    p.days[0].items = p.days[0].items.filter((i) => i.exerciseId !== 'chest_press');
    await db.programs.put(p);
    const done = await db.workouts.where('status').equals('done').toArray();
    expect(done[0].results.find((r) => r.exerciseId === 'chest_press')?.exerciseName).toBe('Chest Press');
  });
});

describe('poids corporel', () => {
  test('ajout, ancienne mesure, modification, suppression — jamais d\'écrasement', async () => {
    const a = await addWeight('2026-12-16', 87);
    await addWeight('2026-12-16', 86.8, 'soir');
    const old = await addWeight('2026-11-01', 89);
    expect(await db.bodyweights.count()).toBe(3);
    await updateWeight(old.id, { weight: 88.5 });
    expect((await db.bodyweights.get(old.id))?.weight).toBe(88.5);
    await deleteWeight(a.id);
    expect(await db.bodyweights.count()).toBe(2);
    await expect(addWeight('2026-12-16', 5)).rejects.toThrow();
  });
});

describe('sauvegarde et restauration', () => {
  test('export → fichier invalide refusé → restauration complète sur un « autre téléphone »', async () => {
    await doSession(0, new Date(2026, 11, 14, 18), 45, 12);
    await addWeight('2026-12-16', 87);
    await db.profile.update('me', { hunterName: 'Jin' });
    const file = JSON.parse(JSON.stringify(await exportBackup()));
    expect(file.derived.level).toBe(2); // 100 XP = niveau 2
    expect(file.derived.rank).toBe('E');
    expect(file.derived.records.chest_press.maxWeight.weight).toBe(45);

    expect(validateBackup({ hello: 1 }).ok).toBe(false);
    expect(validateBackup('pas du json').ok).toBe(false);
    const broken = structuredClone(file); broken.data.workouts[0].results[0].sets[0].reps = -1;
    expect(validateBackup(broken).ok).toBe(false);
    const future = structuredClone(file); future.format = 99;
    expect(validateBackup(future).errors[0]).toMatch(/plus récente/);

    // Nouveau téléphone
    useDatabase(new IronDB(`phone2-${n}`));
    await ensureSeeded();
    const v = validateBackup(file);
    expect(v.ok).toBe(true);
    expect(v.summary).toMatchObject({ workouts: 1, bodyweights: 1, xp: 100 });
    await restoreBackup(v);
    expect((await db.profile.get('me'))?.hunterName).toBe('Jin');
    expect(await db.workouts.count()).toBe(1);
    expect(await totalXp()).toBe(100);
    expect(await db.snapshots.count()).toBe(1); // instantané pris avant l'écrasement
  });

  test('import d\'une sauvegarde ancienne/partielle : valeurs par défaut et XP reconstruite', async () => {
    await doSession(0, new Date(2026, 11, 14, 18));
    const file = JSON.parse(JSON.stringify(await exportBackup()));
    delete file.data.xpLedger;
    delete file.data.settings;
    delete file.data.bodyweights;
    delete file.data.workouts[0].editedAt;
    const v = validateBackup(file);
    expect(v.ok).toBe(true);
    expect(v.warnings.length).toBeGreaterThan(0);
    expect(v.data?.xpLedger).toHaveLength(1);
    expect(v.data?.xpLedger[0].amount).toBe(100);
    expect(v.data?.settings[0].xp.sessionComplete).toBe(100);
    await restoreBackup(v);
    expect(await totalXp()).toBe(100);
  });
});
