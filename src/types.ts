// Types partagés du modèle de données. Toutes les charges sont stockées en kg.

export type MuscleId =
  | 'pecs' | 'delt_front' | 'delt_side' | 'delt_rear' | 'triceps'
  | 'lats' | 'upper_back' | 'biceps' | 'forearms' | 'abs' | 'obliques';

export type MuscleGroup = 'Pectoraux' | 'Épaules' | 'Triceps' | 'Dos' | 'Biceps' | 'Abdos' | 'Autre';

export interface Exercise {
  id: string;
  name: string;
  group: MuscleGroup;
  primary: MuscleId[];
  secondary: MuscleId[];
  equipment: string;
  description: string;
  cues: string[];
  image?: string;          // data URL locale (photo ou illustration ajoutée par l'utilisateur)
  custom: boolean;
  archived: boolean;
}

export interface ProgramItem {
  id: string;
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
  rest: number;            // secondes
  notes: string;
}

export interface ProgramDay {
  id: string;
  label: string;           // ex. PUSH A
  name: string;            // ex. Pectoraux · Triceps · Épaules latérales
  weekday: number | null;  // 1 = lundi … 7 = dimanche, null = séance libre
  items: ProgramItem[];
}

export interface Program {
  id: string;
  name: string;
  createdAt: string;
  days: ProgramDay[];
}

export interface Profile {
  id: 'me';
  hunterName: string;
  age: number | null;
  height: number | null;     // cm
  startWeight: number | null; // kg — valeur déclarative, sans date
  level: string;
  goal: string;
  gym: string;
  weightGoal: number | null;  // kg, facultatif
}

export interface XpRules {
  sessionComplete: number;
  prBonusMax: number;
  weeklyGoalBonus: number;
  weeklyTarget: number;
}

export type Rank = 'E' | 'D' | 'C' | 'B' | 'A' | 'S';

export interface Settings {
  id: 'app';
  unit: 'kg' | 'lb';
  defaultRest: number;
  sound: boolean;
  vibrate: boolean;
  animations: boolean;
  activeProgramId: string;
  xp: XpRules;
  rankLevels: Record<Rank, number>; // niveau minimal pour chaque rang
  lastExportAt: string | null;
}

export interface SetResult { weight: number; reps: number }

export type ResultStatus = 'done' | 'partial' | 'skipped';

export interface ExerciseResult {
  itemId: string;
  exerciseId: string;
  exerciseName: string;
  status: ResultStatus;
  sets: SetResult[];
  comment: string;
}

export interface PlannedItem {
  itemId: string;
  exerciseId: string;
  exerciseName: string;
  sets: number;
  repMin: number;
  repMax: number;
  rest: number;
  notes: string;
}

/** Brouillon de saisie de fin de séance (phase B). */
export interface DraftEntry {
  itemId: string;
  status: ResultStatus;
  sets: { weight: string; reps: string }[];
  confirmed: boolean;
  comment: string;
}

export type WorkoutStatus = 'active' | 'review' | 'done';

export interface Workout {
  id: string;
  programId: string;
  dayId: string;
  dayLabel: string;
  dayName: string;
  date: string;              // AAAA-MM-JJ (date locale du début)
  startedAt: string;         // ISO
  reviewAt: string | null;
  endedAt: string | null;
  status: WorkoutStatus;
  planned: PlannedItem[];
  checked: string[];         // itemIds cochés en phase A
  draft: DraftEntry[];       // phase B
  results: ExerciseResult[]; // résultats confirmés (status = done)
  editedAt: string | null;
}

export interface BodyWeight {
  id: string;
  date: string;   // AAAA-MM-JJ
  weight: number; // kg
  comment: string;
  createdAt: string;
}

export interface XpEntry {
  id: string;     // clé déterministe : session:<id>, pr:<id>, week:<lundi>
  kind: 'session' | 'pr' | 'week';
  amount: number;
  label: string;
  date: string;
  refId: string;
}

export interface Snapshot {
  id: string;
  createdAt: string;
  reason: string;
  payload: string; // JSON de sauvegarde
}
