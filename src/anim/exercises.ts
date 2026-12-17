// Poses des illustrations animées. Vue de profil : la silhouette regarde vers la droite.
// Angles des membres en degrés : 0 = vers le bas, 90 = vers l'avant (profil) ou l'extérieur (face), 180 = vers le haut.
import { C, G, type ExerciseAnim, type Joints, type Pose, type Pt } from './engine';

const SEATED = { th: 90, sh: 0 };
const STAND = { th: 0, sh: 0 };
const FRONT_SEAT = { th: 22, sh: 2 };
const FRONT_STAND = { th: 6, sh: 2 };

const P = (root: Pt, t: number, near: Pose['near'], legs: Pose['legs'] = SEATED, extra: Partial<Pose> = {}): Pose => ({ root, t, near, legs, ...extra });

// ---------- Matériel réutilisable
const seat = (x: number, y = 126, w = 30) => G.rect(x - w / 2, y, w, 6, C.gearSoft, 2) + G.line({ x, y: y + 6 }, { x, y: 150 }, 4, C.gearSoft);
const backrest = (a: Pt, b: Pt) => G.line(a, b, 7, C.gearSoft);
const handle = (h: Pt) => `<rect x="${h.x - 1.6}" y="${h.y - 5}" width="3.2" height="10" rx="1.5" fill="${C.gear}"/>`;
const ropeEnds = (h: Pt) => `<circle cx="${h.x}" cy="${h.y + 4}" r="2.4" fill="${C.gear}"/>` + G.line(h, { x: h.x, y: h.y + 4 }, 2, C.gear);
const frontSeat = (j: Joints) => G.rect(j.pelvis.x - 20, j.pelvis.y - 2, 40, 7, C.gearSoft, 3) + G.line({ x: j.pelvis.x, y: j.pelvis.y + 5 }, { x: j.pelvis.x, y: 150 }, 4, C.gearSoft);
const backPad = (j: Joints) => G.rect(j.pelvis.x - 17, j.neck.y - 4, 34, j.pelvis.y - j.neck.y + 2, '#151a23', 4);
const lever = (pivot: Pt, h: Pt) => G.line(pivot, h, 3.4, C.gear) + `<circle cx="${pivot.x}" cy="${pivot.y}" r="3" fill="${C.gearSoft}" stroke="${C.gear}"/>`;

const DEFS: Record<string, ExerciseAnim> = {
  // ----- Pectoraux
  chest_press: {
    view: 'side', parts: ['chest', 'delt', 'upper'],
    a: P({ x: 96, y: 122 }, -6, { u: -80, f: 90, us: 0.6 }),
    b: P({ x: 96, y: 122 }, -6, { u: 88, f: 90 }),
    back: () => seat(98) + backrest({ x: 82, y: 124 }, { x: 77, y: 74 }),
    props: (j) => lever({ x: 150, y: 46 }, j.nearHand) + handle(j.nearHand),
  },
  incline_press_machine: {
    view: 'side', parts: ['chest', 'delt', 'upper'],
    a: P({ x: 102, y: 122 }, -26, { u: -75, f: 118, us: 0.7 }),
    b: P({ x: 102, y: 122 }, -26, { u: 120, f: 120 }),
    back: () => seat(104) + backrest({ x: 92, y: 124 }, { x: 70, y: 80 }),
    props: (j) => lever({ x: 150, y: 128 }, j.nearHand) + handle(j.nearHand),
  },
  incline_db_press: {
    view: 'side', parts: ['chest', 'delt', 'upper'],
    a: P({ x: 112, y: 120 }, -60, { u: -25, f: 150, us: 0.7 }, { th: 78, sh: 0 }),
    b: P({ x: 112, y: 120 }, -60, { u: 150, f: 150 }, { th: 78, sh: 0 }),
    back: () => G.line({ x: 104, y: 127 }, { x: 64, y: 104 }, 7, C.gearSoft) + G.line({ x: 104, y: 127 }, { x: 126, y: 127 }, 7, C.gearSoft) + G.line({ x: 112, y: 130 }, { x: 112, y: 150 }, 4, C.gearSoft),
    props: (j) => G.dumbbell(j.nearHand),
  },
  flat_db_press: {
    view: 'side', parts: ['chest', 'delt', 'upper'],
    a: P({ x: 120, y: 110 }, -90, { u: 0, f: 180, us: 0.5 }, { th: 62, sh: 0 }),
    b: P({ x: 120, y: 110 }, -90, { u: 180, f: 180 }, { th: 62, sh: 0 }),
    back: () => G.line({ x: 58, y: 120 }, { x: 128, y: 120 }, 7, C.gearSoft) + G.line({ x: 92, y: 123 }, { x: 92, y: 150 }, 4, C.gearSoft),
    props: (j) => G.dumbbell(j.nearHand),
  },
  pec_deck: {
    view: 'front', parts: ['chest', 'delt'],
    a: P({ x: 100, y: 104 }, 0, { u: 90, f: 84 }, FRONT_SEAT),
    b: P({ x: 100, y: 104 }, 0, { u: 92, f: -92, us: 0.3, fs: 0.8 }, FRONT_SEAT),
    back: (j) => backPad(j) + frontSeat(j) + G.line({ x: 30, y: 40 }, { x: 30, y: 150 }, 4, C.gearSoft) + G.line({ x: 170, y: 40 }, { x: 170, y: 150 }, 4, C.gearSoft) + G.line({ x: 30, y: 42 }, { x: 170, y: 42 }, 4, C.gearSoft),
    props: (j) => G.line({ x: 30, y: 52 }, j.farHand, 2.6, C.gear) + G.line({ x: 170, y: 52 }, j.nearHand, 2.6, C.gear) + handle(j.nearHand) + handle(j.farHand),
  },
  cable_fly: {
    view: 'front', parts: ['chest', 'delt'],
    a: P({ x: 100, y: 96 }, 0, { u: 112, f: 102 }, FRONT_STAND),
    b: P({ x: 100, y: 96 }, 0, { u: 60, f: -35, us: 0.75, fs: 0.95 }, FRONT_STAND),
    back: () => G.column(22) + G.column(178),
    props: (j) => G.pulley({ x: 26, y: 26 }) + G.pulley({ x: 174, y: 26 }) + G.cable({ x: 26, y: 26 }, j.farHand) + G.cable({ x: 174, y: 26 }, j.nearHand) + handle(j.nearHand) + handle(j.farHand),
  },
  dips_assisted: {
    view: 'side', parts: ['chest', 'upper', 'delt'],
    a: P({ x: 99, y: 79 }, 14, { u: 4, f: 4 }, { th: 12, sh: -88 }),
    b: P({ x: 112, y: 99 }, 26, { u: -84, f: 8 }, { th: 18, sh: -84 }),
    back: (j) => G.line({ x: 138, y: j.nearHand.y + 3 }, { x: 138, y: 150 }, 4, C.gearSoft),
    props: (j) => G.line({ x: 100, y: j.nearHand.y + 3 }, { x: 140, y: j.nearHand.y + 3 }, 4, C.gear) + G.rect(j.farFoot.x - 4, j.nearKnee.y + 3, j.nearKnee.x - j.farFoot.x + 8, 5, C.gear, 2),
  },
  // ----- Épaules
  db_lateral_raise: {
    view: 'front', parts: ['delt'],
    a: P({ x: 100, y: 96 }, 0, { u: 10, f: 8 }, FRONT_STAND),
    b: P({ x: 100, y: 96 }, 0, { u: 86, f: 90 }, FRONT_STAND),
    props: (j) => G.dumbbell(j.nearHand, true) + G.dumbbell(j.farHand, true),
  },
  cable_lateral_raise: {
    view: 'front', parts: ['delt'],
    a: P({ x: 104, y: 96 }, 0, { u: -14, f: -18 }, FRONT_STAND, { far: { u: 8, f: 4 } }),
    b: P({ x: 104, y: 96 }, 0, { u: 86, f: 90 }, FRONT_STAND, { far: { u: 8, f: 4 } }),
    back: () => G.column(34),
    props: (j) => G.pulley({ x: 38, y: 142 }) + G.cable({ x: 38, y: 142 }, j.nearHand) + handle(j.nearHand),
  },
  machine_lateral_raise: {
    view: 'front', parts: ['delt'],
    a: P({ x: 100, y: 104 }, 0, { u: 8, f: 20, fs: 0.55 }, FRONT_SEAT),
    b: P({ x: 100, y: 104 }, 0, { u: 86, f: 70, fs: 0.55 }, FRONT_SEAT),
    back: (j) => backPad(j) + frontSeat(j),
    props: (j) => [[j.nearElbow, j.shoulderR], [j.farElbow, j.shoulderL]].map(([e, s]) =>
      G.line(s, e, 2.5, C.gear) + `<circle cx="${e.x}" cy="${e.y}" r="5.5" fill="${C.gearSoft}" stroke="${C.gear}"/>`).join(''),
  },
  shoulder_press_machine: {
    view: 'side', parts: ['delt', 'upper'],
    a: P({ x: 96, y: 122 }, -5, { u: 20, f: 178, us: 0.55 }),
    b: P({ x: 96, y: 122 }, -5, { u: 176, f: 176 }),
    back: () => seat(98) + backrest({ x: 82, y: 124 }, { x: 78, y: 70 }),
    props: (j) => lever({ x: 60, y: 40 }, j.nearHand) + handle(j.nearHand),
  },
  reverse_pec_deck: {
    view: 'front', parts: ['delt', 'back'],
    a: P({ x: 100, y: 104 }, 0, { u: 92, f: -92, us: 0.3, fs: 0.8 }, FRONT_SEAT),
    b: P({ x: 100, y: 104 }, 0, { u: 90, f: 90 }, FRONT_SEAT),
    back: (j) => frontSeat(j) + G.line({ x: 30, y: 40 }, { x: 30, y: 150 }, 4, C.gearSoft) + G.line({ x: 170, y: 40 }, { x: 170, y: 150 }, 4, C.gearSoft) + G.line({ x: 30, y: 42 }, { x: 170, y: 42 }, 4, C.gearSoft),
    props: (j) => G.line({ x: 30, y: 60 }, j.farHand, 2.6, C.gear) + G.line({ x: 170, y: 60 }, j.nearHand, 2.6, C.gear) + handle(j.nearHand) + handle(j.farHand),
  },
  face_pull: {
    view: 'side', parts: ['delt', 'back'],
    a: P({ x: 84, y: 96 }, -6, { u: 84, f: 84 }, STAND, { farLegs: { th: -10, sh: -4 }, legs: { th: 12, sh: 4 } }),
    b: P({ x: 84, y: 96 }, -6, { u: 120, f: -40, us: 0.8, fs: 0.75 }, STAND, { farLegs: { th: -10, sh: -4 }, legs: { th: 12, sh: 4 } }),
    back: () => G.column(170),
    props: (j) => G.pulley({ x: 166, y: 58 }) + G.cable({ x: 166, y: 58 }, j.nearHand) + ropeEnds(j.nearHand),
  },
  rear_delt_db: {
    view: 'front', parts: ['delt', 'back'],
    a: P({ x: 100, y: 96 }, 0, { u: 6, f: 4 }, FRONT_STAND),
    b: P({ x: 100, y: 96 }, 0, { u: 80, f: 84 }, FRONT_STAND),
    props: (j) => G.dumbbell(j.nearHand, true) + G.dumbbell(j.farHand, true),
  },
  // ----- Triceps
  triceps_rope: {
    view: 'side', parts: ['upper'],
    a: P({ x: 92, y: 96 }, 8, { u: 8, f: 160 }, STAND),
    b: P({ x: 92, y: 96 }, 8, { u: 8, f: 6 }, STAND),
    back: () => G.column(160),
    props: (j) => G.pulley({ x: 156, y: 24 }) + G.cable({ x: 156, y: 24 }, j.nearHand) + ropeEnds(j.nearHand),
  },
  overhead_triceps: {
    view: 'side', parts: ['upper'],
    a: P({ x: 104, y: 96 }, 22, { u: 160, f: -30 }, { th: 22, sh: 4 }, { farLegs: { th: -16, sh: -6 } }),
    b: P({ x: 104, y: 96 }, 22, { u: 160, f: 162 }, { th: 22, sh: 4 }, { farLegs: { th: -16, sh: -6 } }),
    back: () => G.column(36),
    props: (j) => G.pulley({ x: 40, y: 38 }) + G.cable({ x: 40, y: 38 }, j.nearHand) + ropeEnds(j.nearHand),
  },
  triceps_bar_pushdown: {
    view: 'side', parts: ['upper'],
    a: P({ x: 92, y: 96 }, 8, { u: 8, f: 160 }, STAND),
    b: P({ x: 92, y: 96 }, 8, { u: 8, f: 6 }, STAND),
    back: () => G.column(160),
    props: (j) => G.pulley({ x: 156, y: 24 }) + G.cable({ x: 156, y: 24 }, j.nearHand) + G.line({ x: j.nearHand.x - 4, y: j.nearHand.y }, { x: j.nearHand.x + 4, y: j.nearHand.y }, 3, C.gear),
  },
  skull_crusher: {
    view: 'side', parts: ['upper'],
    a: P({ x: 120, y: 110 }, -90, { u: 168, f: 168 }, { th: 62, sh: 0 }),
    b: P({ x: 120, y: 110 }, -90, { u: 168, f: 262 }, { th: 62, sh: 0 }),
    back: () => G.line({ x: 58, y: 120 }, { x: 128, y: 120 }, 7, C.gearSoft) + G.line({ x: 92, y: 123 }, { x: 92, y: 150 }, 4, C.gearSoft),
    props: (j) => G.plate(j.nearHand, 4),
  },
  // ----- Dos
  lat_pulldown: {
    view: 'front', parts: ['back'],
    a: P({ x: 100, y: 104 }, 0, { u: 160, f: 170 }, FRONT_SEAT),
    b: P({ x: 100, y: 104 }, 0, { u: 58, f: 160 }, FRONT_SEAT),
    back: (j) => frontSeat(j),
    props: (j) => {
      const y = (j.nearHand.y + j.farHand.y) / 2;
      return G.pulley({ x: 100, y: 14 }) + G.cable({ x: 100, y: 14 }, { x: 100, y }) + G.line({ x: j.farHand.x - 10, y }, { x: j.nearHand.x + 10, y }, 3, C.gear)
        + G.rect(84, j.nearKnee.y - 8, 32, 6, C.gear, 3);
    },
  },
  lat_pulldown_neutral: {
    view: 'front', parts: ['back'],
    a: P({ x: 100, y: 104 }, 0, { u: 172, f: 182 }, FRONT_SEAT),
    b: P({ x: 100, y: 104 }, 0, { u: 22, f: 172, us: 0.85 }, FRONT_SEAT),
    back: (j) => frontSeat(j),
    props: (j) => {
      const y = (j.nearHand.y + j.farHand.y) / 2;
      return G.pulley({ x: 100, y: 14 }) + G.cable({ x: 100, y: 14 }, { x: 100, y: y - 6 }) + `<path d="M${j.farHand.x} ${y} L100 ${y - 6} L${j.nearHand.x} ${y}" fill="none" stroke="${C.gear}" stroke-width="3"/>`
        + G.rect(84, j.nearKnee.y - 8, 32, 6, C.gear, 3);
    },
  },
  assisted_pullup: {
    view: 'front', parts: ['back'],
    a: P({ x: 100, y: 98 }, 0, { u: 160, f: 170 }, { th: 6, sh: 0 }),
    b: P({ x: 100, y: 64 }, 0, { u: 58, f: 160 }, { th: 6, sh: 0 }),
    back: () => G.line({ x: 40, y: 16 }, { x: 40, y: 150 }, 4, C.gearSoft) + G.line({ x: 160, y: 16 }, { x: 160, y: 150 }, 4, C.gearSoft),
    props: (j) => G.line({ x: 40, y: j.nearHand.y }, { x: 160, y: j.nearHand.y }, 3.4, C.gear) + G.rect(82, j.nearFoot.y - 4, 36, 6, C.gear, 3),
  },
  seated_cable_row: {
    view: 'side', parts: ['back', 'upper'],
    a: P({ x: 74, y: 122 }, 24, { u: 86, f: 90 }, { th: 76, sh: 100 }),
    b: P({ x: 74, y: 122 }, -4, { u: -62, f: 88 }, { th: 76, sh: 100 }),
    back: () => G.rect(50, 126, 50, 6, C.gearSoft, 2) + G.line({ x: 75, y: 132 }, { x: 75, y: 150 }, 4, C.gearSoft) + G.rect(134, 112, 6, 30, C.gearSoft, 2) + G.column(178),
    props: (j) => G.pulley({ x: 174, y: 116 }) + G.cable({ x: 174, y: 116 }, j.nearHand) + handle(j.nearHand),
  },
  chest_supported_row: {
    view: 'side', parts: ['back', 'upper'],
    a: P({ x: 88, y: 112 }, 38, { u: 12, f: 12 }, { th: 70, sh: 8 }),
    b: P({ x: 88, y: 112 }, 38, { u: -78, f: 18 }, { th: 70, sh: 8 }),
    back: (j) => {
      const n = { x: -j.tdir.y, y: j.tdir.x };
      const at = (k: number) => ({ x: j.pelvis.x + j.tdir.x * 40 * k + n.x * 11, y: j.pelvis.y + j.tdir.y * 40 * k + n.y * 11 });
      return G.rect(70, 116, 30, 6, C.gearSoft, 2) + G.line({ x: 85, y: 122 }, { x: 85, y: 150 }, 4, C.gearSoft)
        + G.line(at(0.35), at(0.95), 7, C.gearSoft) + G.line(at(0.4), { x: at(0.4).x + 6, y: 150 }, 4, C.gearSoft);
    },
    props: (j) => lever({ x: 150, y: 70 }, j.nearHand) + handle(j.nearHand),
  },
  one_arm_db_row: {
    view: 'side', parts: ['back', 'upper'],
    a: P({ x: 78, y: 100 }, 82, { u: 4, f: 2 }, { th: 24, sh: 0 }, { far: { u: 2, f: 2, us: 0.7, fs: 0.7 }, farLegs: { th: 40, sh: -90 } }),
    b: P({ x: 78, y: 100 }, 82, { u: -78, f: 10 }, { th: 24, sh: 0 }, { far: { u: 2, f: 2, us: 0.7, fs: 0.7 }, farLegs: { th: 40, sh: -90 } }),
    back: () => G.line({ x: 56, y: 127 }, { x: 128, y: 127 }, 7, C.gearSoft) + G.line({ x: 70, y: 130 }, { x: 70, y: 150 }, 4, C.gearSoft) + G.line({ x: 120, y: 130 }, { x: 120, y: 150 }, 4, C.gearSoft),
    props: (j) => G.dumbbell(j.nearHand),
  },
  straight_arm_pulldown: {
    view: 'side', parts: ['back'],
    a: P({ x: 86, y: 96 }, 24, { u: 150, f: 150 }, { th: 10, sh: -4 }),
    b: P({ x: 86, y: 96 }, 24, { u: 8, f: 8 }, { th: 10, sh: -4 }),
    back: () => G.column(162),
    props: (j) => G.pulley({ x: 158, y: 22 }) + G.cable({ x: 158, y: 22 }, j.nearHand) + G.line({ x: j.nearHand.x - 4, y: j.nearHand.y }, { x: j.nearHand.x + 4, y: j.nearHand.y }, 3, C.gear),
  },
  // ----- Biceps
  machine_curl: {
    view: 'side', parts: ['upper', 'fore'],
    a: P({ x: 90, y: 122 }, 12, { u: 58, f: 64 }),
    b: P({ x: 90, y: 122 }, 12, { u: 58, f: 196 }),
    back: (j) => seat(92) + G.line({ x: j.shoulder.x + 6, y: j.shoulder.y + 14 }, { x: j.nearElbow.x + 4, y: j.nearElbow.y + 6 }, 7, C.gearSoft) + G.line({ x: j.nearElbow.x, y: j.nearElbow.y + 8 }, { x: j.nearElbow.x, y: 150 }, 4, C.gearSoft),
    props: (j) => lever(j.nearElbow, j.nearHand) + handle(j.nearHand),
  },
  incline_db_curl: {
    view: 'side', parts: ['upper', 'fore'],
    a: P({ x: 112, y: 118 }, -38, { u: -6, f: -6 }, { th: 82, sh: 0 }),
    b: P({ x: 112, y: 118 }, -38, { u: -6, f: 150 }, { th: 82, sh: 0 }),
    back: () => G.line({ x: 102, y: 126 }, { x: 74, y: 84 }, 7, C.gearSoft) + G.line({ x: 102, y: 126 }, { x: 126, y: 126 }, 7, C.gearSoft) + G.line({ x: 110, y: 129 }, { x: 110, y: 150 }, 4, C.gearSoft),
    props: (j) => G.dumbbell(j.nearHand),
  },
  ez_curl: {
    view: 'side', parts: ['upper', 'fore'],
    a: P({ x: 96, y: 96 }, 0, { u: 2, f: 6 }, STAND),
    b: P({ x: 96, y: 96 }, 0, { u: 8, f: 160 }, STAND),
    props: (j) => G.plate(j.nearHand, 6),
  },
  hammer_curl: {
    view: 'side', parts: ['upper', 'fore'],
    a: P({ x: 96, y: 96 }, 0, { u: 2, f: 4 }, STAND),
    b: P({ x: 96, y: 96 }, 0, { u: 6, f: 155 }, STAND),
    props: (j) => G.dumbbell(j.nearHand, true),
  },
  // ----- Abdos
  cable_crunch: {
    view: 'side', parts: ['abs'],
    a: P({ x: 88, y: 120 }, 12, { u: 150, f: 230, us: 0.9, fs: 0.8 }, { th: 0, sh: -90 }),
    b: P({ x: 88, y: 120 }, 72, { u: 200, f: 280, us: 0.9, fs: 0.8 }, { th: 6, sh: -90 }),
    back: () => G.column(150),
    props: (j) => G.pulley({ x: 146, y: 20 }) + G.cable({ x: 146, y: 20 }, j.nearHand) + ropeEnds(j.nearHand),
  },
  machine_ab_crunch: {
    view: 'side', parts: ['abs'],
    a: P({ x: 96, y: 122 }, -4, { u: 30, f: 160, us: 0.8, fs: 0.7 }),
    b: P({ x: 96, y: 122 }, 34, { u: 70, f: 200, us: 0.8, fs: 0.7 }),
    back: () => seat(98) + backrest({ x: 82, y: 124 }, { x: 80, y: 96 }),
    props: (j) => lever({ x: 72, y: 56 }, j.nearHand) + handle(j.nearHand),
  },
  knee_raise: {
    view: 'side', parts: ['abs'],
    a: P({ x: 100, y: 96 }, -2, { u: 0, f: 90, us: 0.9 }, { th: 2, sh: 0 }),
    b: P({ x: 100, y: 96 }, -6, { u: 0, f: 90, us: 0.9 }, { th: 104, sh: 12 }),
    back: () => backrest({ x: 92, y: 100 }, { x: 92, y: 52 }) + G.line({ x: 92, y: 52 }, { x: 92, y: 150 }, 4, C.gearSoft),
    props: (j) => G.line({ x: j.nearElbow.x - 4, y: j.nearElbow.y + 5 }, { x: j.nearHand.x + 4, y: j.nearHand.y + 5 }, 5, C.gearSoft),
  },
  plank: {
    view: 'side', parts: ['abs'],
    a: P({ x: 74, y: 128 }, 80, { u: 0, f: 90 }, { th: -79, sh: -79 }),
    b: P({ x: 74, y: 127 }, 80, { u: 0, f: 90 }, { th: -79, sh: -79 }),
  },
};

export function exerciseAnimation(id: string): ExerciseAnim | null {
  return DEFS[id] ?? null;
}
export const ANIMATED_IDS = Object.keys(DEFS);
