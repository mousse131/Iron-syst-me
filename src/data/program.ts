import type { Program, ProgramItem } from '../types';

const it = (id: string, exerciseId: string, sets: number, repMin: number, repMax: number, rest: number, notes = ''): ProgramItem =>
  ({ id, exerciseId, sets, repMin, repMax, rest, notes });

/** Programme initial. Identifiants fixes pour rester stables entre installations. */
export function initialProgram(now = new Date().toISOString()): Program {
  return {
    id: 'prog_initial',
    name: 'Haut du corps — 4 jours',
    createdAt: now,
    days: [
      { id: 'day_push_a', label: 'PUSH A', name: 'Pectoraux · Triceps · Épaules latérales', weekday: 1, items: [
        it('pa1', 'chest_press', 3, 8, 12, 120),
        it('pa2', 'incline_press_machine', 2, 10, 12, 90),
        it('pa3', 'db_lateral_raise', 4, 12, 15, 90),
        it('pa4', 'triceps_rope', 2, 10, 15, 90),
      ] },
      { id: 'day_pull_a', label: 'PULL A', name: 'Dos · Biceps · Épaules postérieures', weekday: 2, items: [
        it('pla1', 'lat_pulldown', 3, 8, 12, 120),
        it('pla2', 'seated_cable_row', 3, 10, 12, 90),
        it('pla3', 'reverse_pec_deck', 2, 12, 15, 90),
        it('pla4', 'machine_curl', 2, 10, 12, 90),
        it('pla5', 'cable_crunch', 2, 12, 15, 90, 'Abdos'),
      ] },
      { id: 'day_push_b', label: 'PUSH B', name: 'Pectoraux · Épaules · Triceps', weekday: 4, items: [
        it('pb1', 'incline_press_machine', 3, 8, 12, 120),
        it('pb2', 'pec_deck', 2, 12, 15, 90),
        it('pb3', 'machine_lateral_raise', 4, 12, 15, 90, 'Charge légère, mouvement contrôlé, pause d\'1 s en haut'),
        it('pb4', 'triceps_rope', 3, 10, 15, 90, 'Variante plus efficace à tester : extension au-dessus de la tête, charge très légère'),
        it('pb5', 'machine_ab_crunch', 3, 12, 15, 90),
      ] },
      { id: 'day_pull_b', label: 'PULL B', name: 'Dos · Biceps · Épaules postérieures', weekday: 5, items: [
        it('plb1', 'chest_supported_row', 3, 8, 12, 120),
        it('plb2', 'lat_pulldown_neutral', 2, 10, 12, 90),
        it('plb3', 'face_pull', 2, 12, 15, 90),
        it('plb4', 'incline_db_curl', 2, 10, 12, 90),
        it('plb5', 'knee_raise', 2, 10, 15, 90, 'Abdos'),
      ] },
    ],
  };
}
