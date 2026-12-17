import { describe, expect, test } from 'vitest';
import type { BodyWeight, Workout } from '../../src/types';
import { setsVolume } from '../../src/domain/volume';
import { computeRecords, estimate1RM, exerciseSeries, lastPerformance, recordsForWorkout, recordsTimeline } from '../../src/domain/records';
import { levelCost, levelFromXp, prBonus, rankForLevel, sessionXp, xpToReach, DEFAULT_XP_RULES, DEFAULT_RANK_LEVELS, levelChange } from '../../src/domain/xp';
import { filterRange, movingAverage7, weightStats } from '../../src/domain/weight';
import { completionRatio, createWorkout, buildDraft, draftToResults, draftWarnings, estimateMinutes } from '../../src/domain/workout';
import { fmtNum, fromUnit, parseNum, toUnit } from '../../src/domain/units';
import { isoWeekday, startOfWeek, toISODate } from '../../src/domain/dates';
import { weeklyQuests } from '../../src/domain/quests';
import { initialProgram } from '../../src/data/program';
import { DEFAULT_EXERCISES } from '../../src/data/exercises';

const exById = Object.fromEntries(DEFAULT_EXERCISES.map((e) => [e.id, e]));
const done = (id: string, date: string, exerciseId: string, sets: [number, number][], extra: Partial<Workout> = {}): Workout => ({
  id, programId: 'p', dayId: 'd', dayLabel: '', dayName: '', date, startedAt: `${date}T10:00:00.000Z`, reviewAt: null,
  endedAt: `${date}T11:00:00.000Z`, status: 'done', checked: [], draft: [], editedAt: null,
  planned: [{ itemId: 'i1', exerciseId, exerciseName: exerciseId, sets: 3, repMin: 8, repMax: 12, rest: 90, notes: '' }],
  results: [{ itemId: 'i1', exerciseId, exerciseName: exerciseId, status: 'done', comment: '', sets: sets.map(([weight, reps]) => ({ weight, reps })) }],
  ...extra,
});

describe('volume', () => {
  test('exemple du cahier des charges : 45×12 + 45×10 + 45×9 = 1395', () => {
    expect(setsVolume([{ weight: 45, reps: 12 }, { weight: 45, reps: 10 }, { weight: 45, reps: 9 }])).toBe(1395);
  });
  test('série sans répétition ignorée, charge nulle = volume nul', () => {
    expect(setsVolume([{ weight: 45, reps: 0 }, { weight: 0, reps: 15 }])).toBe(0);
  });
});

describe('records', () => {
  const h = [
    done('a', '2026-12-07', 'chest_press', [[40, 12], [40, 11], [40, 10]]),
    done('b', '2026-12-14', 'chest_press', [[45, 12], [45, 10], [45, 9]]),
  ];
  test('pas de record à la première séance (pas de faux record)', () => {
    expect(recordsForWorkout(h, h[0])).toEqual([]);
  });
  test('charge max et volume battus', () => {
    const kinds = recordsForWorkout(h, h[1]).map((r) => r.kind).sort();
    expect(kinds).toEqual(['volume', 'weight']);
  });
  test('meilleures répétitions à une charge déjà utilisée', () => {
    const c = done('c', '2026-12-17', 'chest_press', [[45, 13], [45, 11], [45, 10]]);
    const ev = recordsForWorkout([...h, c], c);
    expect(ev.find((e) => e.kind === 'reps')?.label).toContain('13 rép. à 45 kg (avant 12)');
  });
  test('records courants + estimation séparée', () => {
    const r = computeRecords(h, 'chest_press');
    expect(r.maxWeight).toMatchObject({ weight: 45, reps: 12 });
    expect(r.bestVolume?.volume).toBe(1395);
    expect(r.bestRepsAt['40'].reps).toBe(12);
    expect(r.estimated1RM?.value).toBeCloseTo(estimate1RM(45, 12));
  });
  test('correction d\'une séance : records recalculés', () => {
    const corrected = [h[0], { ...h[1], results: [{ ...h[1].results[0], sets: [{ weight: 42.5, reps: 8 }] }] }];
    expect(computeRecords(corrected, 'chest_press').maxWeight?.weight).toBe(42.5);
  });
  test('exercice absent du programme mais dans l\'historique : toujours lisible', () => {
    const old = done('z', '2026-11-01', 'ex_supprime', [[20, 10]]);
    expect(lastPerformance([old], 'ex_supprime')?.sets).toEqual([{ weight: 20, reps: 10 }]);
    expect(exerciseSeries([old], 'ex_supprime')).toHaveLength(1);
  });
  test('séances non terminées ignorées', () => {
    const open = { ...done('o', '2026-12-20', 'chest_press', [[100, 10]]), status: 'review' as const };
    expect(lastPerformance([...h, open], 'chest_press')?.workoutId).toBe('b');
  });
  test('chronologie des records', () => {
    expect(recordsTimeline(h).every((r) => r.workoutId === 'b')).toBe(true);
  });
});

describe('XP, niveaux, rangs', () => {
  test('coût progressif des niveaux', () => {
    expect(levelCost(1)).toBe(100);
    expect(levelCost(2)).toBe(140);
    expect(xpToReach(3)).toBe(240);
    expect(levelFromXp(0)).toMatchObject({ level: 1, intoLevel: 0, needed: 100 });
    expect(levelFromXp(239).level).toBe(2);
    expect(levelFromXp(240).level).toBe(3);
  });
  test('progression étalée sur plusieurs mois (~500 XP/semaine)', () => {
    expect(xpToReach(20) / 500).toBeGreaterThan(14);
    expect(xpToReach(50) / 500).toBeGreaterThan(80);
  });
  test('rangs E→S selon seuils configurables', () => {
    expect(rankForLevel(1)).toBe('E');
    expect(rankForLevel(5)).toBe('D');
    expect(rankForLevel(50)).toBe('S');
    expect(rankForLevel(5, { ...DEFAULT_RANK_LEVELS, D: 6 })).toBe('E');
  });
  test('barème : séance proportionnelle, plafonnée ; bonus record plafonné à 20', () => {
    expect(sessionXp(1, DEFAULT_XP_RULES)).toBe(100);
    expect(sessionXp(0.5, DEFAULT_XP_RULES)).toBe(50);
    expect(sessionXp(1.6, DEFAULT_XP_RULES)).toBe(100);
    expect(prBonus(1, DEFAULT_XP_RULES)).toBe(10);
    expect(prBonus(5, DEFAULT_XP_RULES)).toBe(20);
  });
  test('détection de montée de niveau et de rang', () => {
    expect(levelChange(90, 120, { rankLevels: DEFAULT_RANK_LEVELS })).toMatchObject({ fromLevel: 1, toLevel: 2 });
    const c = levelChange(xpToReach(5) - 1, xpToReach(5), { rankLevels: DEFAULT_RANK_LEVELS });
    expect(c).toMatchObject({ fromRank: 'E', toRank: 'D' });
    expect(levelChange(50, 60, { rankLevels: DEFAULT_RANK_LEVELS })).toBeNull();
  });
});

describe('séance', () => {
  const program = initialProgram('2026-01-01T00:00:00Z');
  const day = program.days[0];
  test('durée estimée de chaque séance ≤ 60 min', () => {
    for (const d of program.days) expect(estimateMinutes(d)).toBeLessThanOrEqual(60);
  });
  test('création à partir du programme', () => {
    const w = createWorkout(program, day, exById, new Date(2026, 11, 14, 18));
    expect(w.planned.map((p) => p.exerciseName)).toEqual(['Chest Press', 'Développé incliné machine', 'Élévations latérales haltères', 'Extension triceps à la corde']);
    expect(w.date).toBe('2026-12-14');
  });
  test('brouillon prérempli = suggestions NON confirmées', () => {
    const hist = [done('a', '2026-12-07', 'chest_press', [[40, 12], [40, 11], [40, 10]])];
    const w = { ...createWorkout(program, day, exById), checked: [day.items[0].id] };
    const draft = buildDraft(w, hist, 'kg');
    expect(draft[0]).toMatchObject({ status: 'done', confirmed: false });
    expect(draft[0].sets).toEqual([{ weight: '40', reps: '12' }, { weight: '40', reps: '11' }, { weight: '40', reps: '10' }]);
    expect(draft[1]).toMatchObject({ status: 'skipped' });
    expect(draftToResults({ ...w, draft }, 'kg')).toEqual([]); // rien n'est enregistré sans confirmation
  });
  test('saisie confirmée, série vide ignorée, charge 0 acceptée', () => {
    const w = createWorkout(program, day, exById);
    w.draft = [
      { itemId: day.items[0].id, status: 'done', confirmed: true, comment: ' ok ', sets: [{ weight: '45', reps: '12' }, { weight: '45,5', reps: '10' }, { weight: '45', reps: '' }] },
      { itemId: day.items[1].id, status: 'partial', confirmed: true, comment: '', sets: [{ weight: '0', reps: '10' }] },
      { itemId: day.items[2].id, status: 'skipped', confirmed: true, comment: '', sets: [{ weight: '8', reps: '15' }] },
    ];
    const r = draftToResults(w, 'kg');
    expect(r).toHaveLength(2);
    expect(r[0].sets).toEqual([{ weight: 45, reps: 12 }, { weight: 45.5, reps: 10 }]);
    expect(r[0].comment).toBe('ok');
    expect(r[1]).toMatchObject({ status: 'partial', sets: [{ weight: 0, reps: 10 }] });
    expect(draftWarnings(w).join(' ')).toContain('sans répétition');
  });
  test('saisie en livres convertie en kg', () => {
    const w = createWorkout(program, day, exById);
    w.draft = [{ itemId: day.items[0].id, status: 'done', confirmed: true, comment: '', sets: [{ weight: '100', reps: '10' }] }];
    expect(draftToResults(w, 'lb')[0].sets[0].weight).toBeCloseTo(45.359, 2);
  });
  test('ratio de complétion : partiel et plafonné', () => {
    const w = createWorkout(program, day, exById); // 3+2+4+2 = 11 séries prévues
    const res = (itemId: string, n: number) => ({ itemId, exerciseId: 'x', exerciseName: 'x', status: 'done' as const, comment: '', sets: Array.from({ length: n }, () => ({ weight: 10, reps: 10 })) });
    expect(completionRatio(w.planned, [res(day.items[0].id, 3), res(day.items[1].id, 2)])).toBeCloseTo(5 / 11);
    expect(completionRatio(w.planned, w.planned.map((p) => res(p.itemId, 8)))).toBe(1);
  });
});

describe('poids corporel', () => {
  const bw = (date: string, weight: number, createdAt = `${date}T08:00:00Z`): BodyWeight => ({ id: date + weight, date, weight, comment: '', createdAt });
  const list = [bw('2026-12-16', 87), bw('2026-12-23', 86.6), bw('2026-12-30', 86.9)];
  test('statistiques de l\'exemple', () => {
    const s = weightStats(list);
    expect(s.current?.weight).toBe(86.9);
    expect(s.first?.weight).toBe(87);
    expect(s.sinceFirst).toBeCloseTo(-0.1);
    expect(s.change30).toBeCloseTo(-0.1);
  });
  test('mesure ancienne ajoutée : actuel = plus récent en date, dernier saisi distinct', () => {
    const s = weightStats([...list, bw('2026-12-01', 88, '2027-01-02T08:00:00Z')]);
    expect(s.current?.date).toBe('2026-12-30');
    expect(s.lastRecorded?.date).toBe('2026-12-01');
    expect(s.first?.weight).toBe(88);
  });
  test('aucune donnée', () => {
    expect(weightStats([])).toMatchObject({ current: null, count: 0, change30: null });
  });
  test('variation 30 j absente si une seule mesure', () => {
    expect(weightStats([list[0]]).change30).toBeNull();
  });
  test('filtres de période', () => {
    expect(filterRange(list, '1m', new Date(2027, 0, 10))).toHaveLength(3);
    expect(filterRange(list, '1m', new Date(2027, 0, 20))).toHaveLength(2);
    expect(filterRange(list, 'all', new Date(2030, 0, 1))).toHaveLength(3);
  });
  test('moyenne mobile 7 jours (au moins 2 mesures dans la fenêtre)', () => {
    const daily = [bw('2026-12-01', 88), bw('2026-12-02', 87), bw('2026-12-03', 86), bw('2026-12-20', 85)];
    const ma = movingAverage7(daily, daily);
    expect(ma.map((m) => m.date)).toEqual(['2026-12-02', '2026-12-03']);
    expect(ma[1].value).toBeCloseTo(87);
  });
});

describe('quêtes hebdomadaires', () => {
  test('progression et aucune pénalité', () => {
    const now = new Date(2026, 11, 17);
    const ws = [done('a', '2026-12-14', 'x', [[1, 1]]), done('b', '2026-12-15', 'x', [[1, 1]]), done('c', '2026-12-08', 'x', [[1, 1]]), done('d', '2026-12-09', 'x', [[1, 1]])];
    const q = weeklyQuests(ws, [], DEFAULT_XP_RULES, now);
    expect(q.find((x) => x.id === 'sessions')).toMatchObject({ progress: 2, target: 4, done: false });
    expect(q.find((x) => x.id === 'regularity')?.done).toBe(true);
    expect(q.find((x) => x.id === 'log')?.done).toBe(true);
    expect(q.find((x) => x.id === 'record')?.done).toBe(false);
    expect(q.every((x) => x.progress >= 0)).toBe(true);
  });
});

describe('unités et dates', () => {
  test('conversions', () => {
    expect(toUnit(100, 'lb')).toBeCloseTo(220.46, 1);
    expect(fromUnit(toUnit(42.5, 'lb'), 'lb')).toBeCloseTo(42.5);
    expect(parseNum('42,5')).toBe(42.5);
    expect(parseNum('')).toBeNull();
    expect(parseNum('abc')).toBeNull();
    expect(fmtNum(1395)).toMatch(/1\s?395/);
  });
  test('semaines ISO (lundi)', () => {
    expect(isoWeekday(new Date(2026, 11, 16))).toBe(3);
    expect(toISODate(startOfWeek(new Date(2026, 11, 20)))).toBe('2026-12-14');
  });
});
