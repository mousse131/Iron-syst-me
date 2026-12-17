import Dexie, { type Table } from 'dexie';
import type { BodyWeight, Exercise, Profile, Program, Settings, Snapshot, Workout, XpEntry } from '../types';

/**
 * Base IndexedDB « iron-system ».
 * RÈGLE : ne jamais modifier une version existante. Pour faire évoluer le schéma,
 * ajouter `this.version(n + 1).stores({...}).upgrade(tx => ...)` : Dexie applique les
 * migrations dans l'ordre et conserve les données existantes.
 */
export class IronDB extends Dexie {
  profile!: Table<Profile, string>;
  settings!: Table<Settings, string>;
  exercises!: Table<Exercise, string>;
  programs!: Table<Program, string>;
  workouts!: Table<Workout, string>;
  bodyweights!: Table<BodyWeight, string>;
  xpLedger!: Table<XpEntry, string>;
  snapshots!: Table<Snapshot, string>;

  constructor(name = 'iron-system') {
    super(name);
    this.version(1).stores({
      profile: 'id',
      settings: 'id',
      exercises: 'id, group, archived',
      programs: 'id',
      workouts: 'id, date, status',
      bodyweights: 'id, date',
      xpLedger: 'id, kind, date',
      snapshots: 'id, createdAt',
    });
  }
}

export let db = new IronDB();

/** Pour les tests : utiliser une base isolée. */
export function useDatabase(instance: IronDB) {
  db = instance;
}
