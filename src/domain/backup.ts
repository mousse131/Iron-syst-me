import type { BodyWeight, Exercise, Profile, Program, Settings, Workout, XpEntry } from '../types';
import { DEFAULT_RANK_LEVELS, DEFAULT_XP_RULES, sessionXp } from './xp';
import { completionRatio } from './workout';

/** Version du format de sauvegarde. Incrémenter à chaque changement de structure et ajouter une migration. */
export const BACKUP_FORMAT = 1;
export const APP_ID = 'iron-system';

export interface BackupData {
  profile: Profile[];
  settings: Settings[];
  exercises: Exercise[];
  programs: Program[];
  workouts: Workout[];
  bodyweights: BodyWeight[];
  xpLedger: XpEntry[];
}

export interface BackupFile {
  app: typeof APP_ID;
  format: number;
  appVersion: string;
  exportedAt: string;
  data: BackupData;
  derived?: Record<string, unknown>; // informatif (records, XP, niveau, rang) : recalculé à l'import
}

export const TABLES: (keyof BackupData)[] = ['profile', 'settings', 'exercises', 'programs', 'workouts', 'bodyweights', 'xpLedger'];

export function buildBackup(data: BackupData, appVersion: string, derived?: Record<string, unknown>): BackupFile {
  return { app: APP_ID, format: BACKUP_FORMAT, appVersion, exportedAt: new Date().toISOString(), data, derived };
}

export const DEFAULT_PROFILE: Profile = {
  id: 'me', hunterName: 'Chasseur', age: 31, height: 177, startWeight: 87,
  level: 'Débutant', goal: 'Recomposition corporelle', gym: 'Fitness Park', weightGoal: null,
};

export function defaultSettings(activeProgramId: string): Settings {
  return {
    id: 'app', unit: 'kg', defaultRest: 90, sound: true, vibrate: true, animations: true,
    activeProgramId, xp: { ...DEFAULT_XP_RULES }, rankLevels: { ...DEFAULT_RANK_LEVELS }, lastExportAt: null,
  };
}

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/**
 * Migrations du format de sauvegarde : MIGRATIONS[n] transforme un fichier au format n en format n+1.
 * (Format actuel : 1. Aucune migration structurelle n'est encore nécessaire.)
 */
const MIGRATIONS: Record<number, (f: any) => any> = {};

/** Complète les champs absents (fichiers produits par des versions antérieures ou partiels). */
function normalize(data: any): BackupData {
  const programs: Program[] = (data.programs ?? []).map((p: any) => ({
    id: p.id, name: p.name ?? 'Programme', createdAt: p.createdAt ?? new Date(0).toISOString(),
    days: (p.days ?? []).map((d: any) => ({
      id: d.id, label: d.label ?? '', name: d.name ?? '', weekday: d.weekday ?? null,
      items: (d.items ?? []).map((i: any) => ({ id: i.id, exerciseId: i.exerciseId, sets: i.sets, repMin: i.repMin, repMax: i.repMax, rest: i.rest ?? 90, notes: i.notes ?? '' })),
    })),
  }));
  const profile = [{ ...DEFAULT_PROFILE, ...(data.profile?.[0] ?? {}), id: 'me' as const }];
  const s0 = data.settings?.[0] ?? {};
  const settings = [{
    ...defaultSettings(programs[0]?.id ?? ''),
    ...s0,
    id: 'app' as const,
    xp: { ...DEFAULT_XP_RULES, ...(s0.xp ?? {}) },
    rankLevels: { ...DEFAULT_RANK_LEVELS, ...(s0.rankLevels ?? {}) },
  }];
  if (!programs.some((p) => p.id === settings[0].activeProgramId) && programs[0]) settings[0].activeProgramId = programs[0].id;

  const exercises: Exercise[] = (data.exercises ?? []).map((e: any) => ({
    id: e.id, name: e.name, group: e.group ?? 'Autre', primary: e.primary ?? [], secondary: e.secondary ?? [],
    equipment: e.equipment ?? '', description: e.description ?? '', cues: e.cues ?? [],
    ...(e.image ? { image: e.image } : {}), custom: !!e.custom, archived: !!e.archived,
  }));
  const workouts: Workout[] = (data.workouts ?? []).map((w: any) => ({
    id: w.id, programId: w.programId ?? '', dayId: w.dayId ?? '', dayLabel: w.dayLabel ?? '', dayName: w.dayName ?? '',
    date: w.date, startedAt: w.startedAt ?? `${w.date}T00:00:00.000Z`, reviewAt: w.reviewAt ?? null, endedAt: w.endedAt ?? null,
    status: w.status ?? 'done', planned: w.planned ?? [], checked: w.checked ?? [], draft: w.draft ?? [],
    results: (w.results ?? []).map((r: any) => ({
      itemId: r.itemId ?? r.exerciseId, exerciseId: r.exerciseId, exerciseName: r.exerciseName ?? r.exerciseId,
      status: r.status ?? 'done', comment: r.comment ?? '',
      sets: (r.sets ?? []).map((s: any) => ({ weight: Number(s.weight) || 0, reps: Number(s.reps) || 0 })),
    })),
    editedAt: w.editedAt ?? null,
  }));
  const bodyweights: BodyWeight[] = (data.bodyweights ?? []).map((b: any) => ({
    id: b.id, date: b.date, weight: b.weight, comment: b.comment ?? '', createdAt: b.createdAt ?? `${b.date}T12:00:00.000Z`,
  }));

  let xpLedger: XpEntry[] = data.xpLedger ?? [];
  if (data.xpLedger === undefined) {
    // Fichier sans registre XP : on reconstruit uniquement l'XP de séance (pas de bonus inventés).
    xpLedger = workouts.filter((w) => w.status === 'done').map((w) => ({
      id: `session:${w.id}`, kind: 'session' as const, refId: w.id, date: w.date, label: 'Séance (reconstruit)',
      amount: sessionXp(completionRatio(w.planned, w.results), settings[0].xp),
    }));
  }
  return { profile, settings, exercises, programs, workouts, bodyweights, xpLedger };
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  summary: null | { exportedAt: string | null; appVersion: string | null; format: number; workouts: number; sets: number; exercises: number; programs: number; bodyweights: number; xp: number };
  data: BackupData | null;
}

export function validateBackup(input: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const fail = (m: string): ValidationResult => ({ ok: false, errors: [m], warnings, summary: null, data: null });

  if (!isObj(input)) return fail('Le fichier ne contient pas un objet JSON valide.');
  if (input.app !== APP_ID) return fail('Ce fichier n\'est pas une sauvegarde IRON SYSTEM.');
  if (!isNum(input.format)) return fail('Version du format absente.');
  if (input.format > BACKUP_FORMAT) return fail(`Sauvegarde créée par une version plus récente de l'application (format ${input.format}). Mets l'application à jour avant d'importer.`);
  let file: any = input;
  for (let v = input.format; v < BACKUP_FORMAT; v++) {
    if (!MIGRATIONS[v]) return fail(`Format ${v} non pris en charge.`);
    file = MIGRATIONS[v](file);
    warnings.push(`Sauvegarde au format ${v} convertie au format ${v + 1}.`);
  }
  const d = file.data;
  if (!isObj(d)) return fail('Section « data » absente.');

  for (const t of ['programs', 'exercises', 'workouts'] as const) {
    if (!Array.isArray(d[t])) errors.push(`Section « ${t} » absente ou invalide.`);
  }
  for (const t of ['profile', 'settings', 'bodyweights', 'xpLedger'] as const) {
    if (d[t] !== undefined && !Array.isArray(d[t])) errors.push(`Section « ${t} » invalide.`);
    if (d[t] === undefined) warnings.push(`Section « ${t} » absente : valeurs par défaut utilisées.`);
  }
  if (errors.length) return { ok: false, errors, warnings, summary: null, data: null };

  if (!d.programs.length) errors.push('Aucun programme dans la sauvegarde.');
  d.programs.forEach((p: any, i: number) => {
    if (!isStr(p?.id) || !Array.isArray(p?.days)) { errors.push(`Programme n°${i + 1} invalide.`); return; }
    p.days.forEach((day: any) => {
      if (!isStr(day?.id) || !Array.isArray(day?.items)) { errors.push(`Programme « ${p.name} » : séance invalide.`); return; }
      if (day.weekday != null && !(day.weekday >= 1 && day.weekday <= 7)) errors.push(`Séance « ${day.name} » : jour invalide.`);
      day.items.forEach((it: any) => {
        if (!isStr(it?.id) || !isStr(it?.exerciseId) || !isNum(it?.sets) || !isNum(it?.repMin) || !isNum(it?.repMax) || it.sets < 0 || it.repMin < 0 || it.repMax < it.repMin)
          errors.push(`Séance « ${day.name} » : exercice invalide.`);
      });
    });
  });

  const exIds = new Set<string>();
  d.exercises.forEach((e: any, i: number) => {
    if (!isStr(e?.id) || !isStr(e?.name)) errors.push(`Exercice n°${i + 1} invalide.`);
    else exIds.add(e.id);
  });
  d.programs.forEach((p: any) => (p.days ?? []).forEach((day: any) => (day.items ?? []).forEach((it: any) => {
    if (isStr(it?.exerciseId) && !exIds.has(it.exerciseId)) warnings.push(`Le programme « ${p.name} » utilise un exercice absent de la bibliothèque (${it.exerciseId}).`);
  })));

  let sets = 0;
  d.workouts.forEach((w: any, i: number) => {
    if (!isStr(w?.id) || !isDate(w?.date) || !Array.isArray(w?.results ?? [])) { errors.push(`Séance n°${i + 1} invalide.`); return; }
    (w.results ?? []).forEach((r: any) => {
      if (!isStr(r?.exerciseId) || !Array.isArray(r?.sets)) { errors.push(`Séance du ${w.date} : résultat invalide.`); return; }
      r.sets.forEach((s: any) => {
        const wt = Number(s?.weight); const reps = Number(s?.reps);
        if (!Number.isFinite(wt) || !Number.isFinite(reps) || wt < 0 || reps < 0 || wt > 2000 || reps > 10000) errors.push(`Séance du ${w.date} : série invalide.`);
        else if (reps > 0) sets++;
      });
    });
  });

  (d.bodyweights ?? []).forEach((b: any, i: number) => {
    if (!isStr(b?.id) || !isDate(b?.date) || !isNum(b?.weight) || b.weight < 20 || b.weight > 400) errors.push(`Pesée n°${i + 1} invalide.`);
  });
  (d.xpLedger ?? []).forEach((x: any, i: number) => {
    if (!isStr(x?.id) || !isNum(x?.amount) || x.amount < 0) errors.push(`Entrée XP n°${i + 1} invalide.`);
  });
  const ids = new Set<string>();
  for (const x of d.xpLedger ?? []) { if (ids.has(x.id)) errors.push('Registre XP : doublon détecté.'); ids.add(x.id); }

  const uniq = [...new Set(errors)];
  if (uniq.length) return { ok: false, errors: uniq.slice(0, 15), warnings: [...new Set(warnings)], summary: null, data: null };

  const data = normalize(d);
  return {
    ok: true, errors: [], warnings: [...new Set(warnings)], data,
    summary: {
      exportedAt: file.exportedAt ?? null, appVersion: file.appVersion ?? null, format: input.format,
      workouts: data.workouts.filter((w) => w.status === 'done').length, sets,
      exercises: data.exercises.length, programs: data.programs.length, bodyweights: data.bodyweights.length,
      xp: data.xpLedger.reduce((a, x) => a + x.amount, 0),
    },
  };
}

export function backupFileName(d = new Date()): string {
  const z = (n: number) => String(n).padStart(2, '0');
  return `iron-system-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.json`;
}
