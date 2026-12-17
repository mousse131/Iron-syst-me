// Moteur d'illustrations animées (SVG) des exercices — dessins originaux, 100 % hors ligne.
// Une silhouette articulée (cinématique directe) est interpolée entre deux poses A et B.

export type Pt = { x: number; y: number };
export type Part = 'chest' | 'abs' | 'back' | 'delt' | 'upper' | 'fore' | 'legs';

export interface Arm { u: number; f: number; us?: number; fs?: number }
export interface Leg { th: number; sh: number }
export interface Pose {
  root: Pt;      // bassin
  t: number;     // inclinaison du buste (0 = vertical, + = vers l'avant)
  near: Arm;     // bras proche (vue de profil) ou bras droit de l'écran (vue de face)
  far?: Arm;     // bras éloigné / gauche ; par défaut identique (miroir en vue de face)
  legs: Leg;
  farLegs?: Leg;
}

export interface Joints {
  pelvis: Pt; neck: Pt; head: Pt; shoulder: Pt;
  nearElbow: Pt; nearHand: Pt; farElbow: Pt; farHand: Pt;
  nearHip: Pt; farHip: Pt; nearKnee: Pt; nearFoot: Pt; farKnee: Pt; farFoot: Pt;
  shoulderL: Pt; shoulderR: Pt; tdir: Pt;
}

export interface ExerciseAnim {
  view: 'side' | 'front';
  a: Pose;
  b: Pose;
  hold?: number;           // part de la boucle passée immobile à chaque extrémité (0–0.4)
  parts: Part[];
  props?: (j: Joints, k: number) => string; // dessin du matériel (k = progression 0→1)
  back?: (j: Joints, k: number) => string;  // matériel dessiné derrière la silhouette
}

export const L = { torso: 40, upper: 22, fore: 21, thigh: 27, shin: 27, head: 7.5 };
const rad = (d: number) => (d * Math.PI) / 180;
const limb = (a: number): Pt => ({ x: Math.sin(rad(a)), y: Math.cos(rad(a)) });
const add = (p: Pt, v: Pt, s = 1): Pt => ({ x: p.x + v.x * s, y: p.y + v.y * s });
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const f1 = (n: number) => Math.round(n * 10) / 10;

function lerpArm(a: Arm, b: Arm, k: number): Arm {
  return { u: lerp(a.u, b.u, k), f: lerp(a.f, b.f, k), us: lerp(a.us ?? 1, b.us ?? 1, k), fs: lerp(a.fs ?? 1, b.fs ?? 1, k) };
}
const lerpLeg = (a: Leg, b: Leg, k: number): Leg => ({ th: lerp(a.th, b.th, k), sh: lerp(a.sh, b.sh, k) });

export function lerpPose(a: Pose, b: Pose, k: number): Pose {
  return {
    root: { x: lerp(a.root.x, b.root.x, k), y: lerp(a.root.y, b.root.y, k) },
    t: lerp(a.t, b.t, k),
    near: lerpArm(a.near, b.near, k),
    far: lerpArm(a.far ?? a.near, b.far ?? b.near, k),
    legs: lerpLeg(a.legs, b.legs, k),
    farLegs: lerpLeg(a.farLegs ?? a.legs, b.farLegs ?? b.legs, k),
  };
}

export function solve(p: Pose, view: 'side' | 'front'): Joints {
  const tdir = { x: Math.sin(rad(p.t)), y: -Math.cos(rad(p.t)) };
  const pelvis = p.root;
  const neck = add(pelvis, tdir, L.torso);
  const shoulder = add(pelvis, tdir, L.torso - 5);
  const head = add(neck, tdir, L.head + 3);
  const far = p.far ?? p.near;
  const farLegs = p.farLegs ?? p.legs;
  if (view === 'side') {
    const arm = (a: Arm, s: Pt) => {
      const e = add(s, limb(a.u), L.upper * (a.us ?? 1));
      return [e, add(e, limb(a.f), L.fore * (a.fs ?? 1))];
    };
    const [nearElbow, nearHand] = arm(p.near, shoulder);
    const [farElbow, farHand] = arm(far, { x: shoulder.x - 2, y: shoulder.y - 1 });
    const nearKnee = add(pelvis, limb(p.legs.th), L.thigh);
    const farKnee = add({ x: pelvis.x - 2, y: pelvis.y }, limb(farLegs.th), L.thigh);
    return {
      pelvis, neck, head, shoulder, nearElbow, nearHand, farElbow, farHand,
      nearHip: pelvis, farHip: { x: pelvis.x - 2, y: pelvis.y },
      nearKnee, nearFoot: add(nearKnee, limb(p.legs.sh), L.shin),
      farKnee, farFoot: add(farKnee, limb(farLegs.sh), L.shin),
      shoulderL: shoulder, shoulderR: shoulder, tdir,
    };
  }
  // Vue de face : bras droit (écran) = near, gauche = far, angles en miroir (+ = vers l'extérieur)
  const shoulderR = { x: shoulder.x + 15, y: shoulder.y + 1 };
  const shoulderL = { x: shoulder.x - 15, y: shoulder.y + 1 };
  const mirror = (v: Pt): Pt => ({ x: -v.x, y: v.y });
  const eR = add(shoulderR, limb(p.near.u), L.upper * (p.near.us ?? 1));
  const hR = add(eR, limb(p.near.f), L.fore * (p.near.fs ?? 1));
  const eL = add(shoulderL, mirror(limb(far.u)), L.upper * (far.us ?? 1));
  const hL = add(eL, mirror(limb(far.f)), L.fore * (far.fs ?? 1));
  const hipR = { x: pelvis.x + 8, y: pelvis.y }, hipL = { x: pelvis.x - 8, y: pelvis.y };
  const kR = add(hipR, limb(p.legs.th), L.thigh), kL = add(hipL, mirror(limb(farLegs.th)), L.thigh);
  return {
    pelvis, neck, head, shoulder, nearElbow: eR, nearHand: hR, farElbow: eL, farHand: hL,
    nearHip: hipR, farHip: hipL, nearKnee: kR, nearFoot: add(kR, limb(p.legs.sh), L.shin),
    farKnee: kL, farFoot: add(kL, mirror(limb(farLegs.sh)), L.shin), shoulderL, shoulderR, tdir,
  };
}

// ---------- Rendu

export const C = {
  line: '#6cbcff', fill: 'rgba(108,188,255,0.10)', dim: 'rgba(108,188,255,0.45)',
  hot: '#2f7cf6', hotGlow: 'rgba(47,124,246,0.55)', gear: '#5d6779', gearSoft: '#3a4352', floor: '#232a37',
};

const seg = (a: Pt, b: Pt, w: number, stroke: string, fill: string, sw = 1.1) => {
  // capsule = trait épais (contour) + trait intérieur (remplissage)
  return `<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="${stroke}" stroke-width="${w + sw * 2}" stroke-linecap="round"/>`
    + `<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="${fill}" stroke-width="${w}" stroke-linecap="round"/>`;
};

const BG = '#0b0e14';
function limbSvg(a: Pt, b: Pt, w: number, hot: boolean, dim = false) {
  const stroke = hot ? C.hot : dim ? C.dim : C.line;
  const fill = hot ? '#1f5fd0' : BG;
  return seg(a, b, w, stroke, fill, hot ? 1.3 : 1);
}

export function drawFigure(j: Joints, view: 'side' | 'front', parts: Part[]): string {
  const has = (p: Part) => parts.includes(p);
  let s = '';
  if (view === 'side') {
    // membres éloignés (atténués)
    s += limbSvg(j.farHip, j.farKnee, 9, false, true) + limbSvg(j.farKnee, j.farFoot, 7.5, false, true);
    s += limbSvg(j.shoulder, j.farElbow, 7.5, has('upper'), true) + limbSvg(j.farElbow, j.farHand, 6.5, has('fore'), true);
    // buste
    s += seg(j.pelvis, j.neck, 15, C.line, BG, 1.1);
    const n = { x: -j.tdir.y, y: j.tdir.x }; // normale (vers l'avant quand le buste est vertical)
    const at = (k: number, off: number) => add(add(j.pelvis, j.tdir, L.torso * k), n, off);
    if (has('chest')) s += `<path d="M${pt(at(0.62, 1))} L${pt(at(0.92, 1))} L${pt(at(0.92, 7.2))} Q${pt(at(0.78, 9))} ${pt(at(0.62, 7))}Z" fill="${C.hot}" opacity=".95"/>`;
    if (has('abs')) s += `<path d="M${pt(at(0.12, 1))} L${pt(at(0.58, 1))} L${pt(at(0.58, 6.8))} L${pt(at(0.12, 6.8))}Z" fill="${C.hot}" opacity=".95"/>`;
    if (has('back')) s += `<path d="M${pt(at(0.3, -1))} L${pt(at(0.95, -1))} L${pt(at(0.95, -7))} Q${pt(at(0.6, -8.5))} ${pt(at(0.3, -6.5))}Z" fill="${C.hot}" opacity=".95"/>`;
    // tête
    s += `<circle cx="${f1(j.head.x)}" cy="${f1(j.head.y)}" r="${L.head}" fill="${BG}" stroke="${C.line}" stroke-width="1.1"/>`;
    // membres proches
    s += limbSvg(j.nearHip, j.nearKnee, 10, has('legs')) + limbSvg(j.nearKnee, j.nearFoot, 8, has('legs'));
    s += `<line x1="${f1(j.nearFoot.x)}" y1="${f1(j.nearFoot.y)}" x2="${f1(j.nearFoot.x + 7)}" y2="${f1(j.nearFoot.y)}" stroke="${C.line}" stroke-width="4" stroke-linecap="round"/>`;
    if (has('delt')) s += `<circle cx="${f1(j.shoulder.x)}" cy="${f1(j.shoulder.y)}" r="6" fill="${C.hot}"/>`;
    s += limbSvg(j.shoulder, j.nearElbow, 8, has('upper')) + limbSvg(j.nearElbow, j.nearHand, 7, has('fore'));
    s += `<circle cx="${f1(j.nearHand.x)}" cy="${f1(j.nearHand.y)}" r="3.2" fill="${BG}" stroke="${C.line}" stroke-width="1"/>`;
    return s;
  }
  // ----- vue de face
  s += limbSvg(j.nearHip, j.nearKnee, 10, has('legs')) + limbSvg(j.nearKnee, j.nearFoot, 8, has('legs'));
  s += limbSvg(j.farHip, j.farKnee, 10, has('legs')) + limbSvg(j.farKnee, j.farFoot, 8, has('legs'));
  const top = j.neck, bot = j.pelvis;
  const w = 15;
  s += `<path d="M${f1(top.x - w)} ${f1(top.y + 3)} Q${f1(top.x)} ${f1(top.y - 2)} ${f1(top.x + w)} ${f1(top.y + 3)} L${f1(bot.x + 10)} ${f1(bot.y + 2)} Q${f1(bot.x)} ${f1(bot.y + 5)} ${f1(bot.x - 10)} ${f1(bot.y + 2)}Z" fill="${BG}" stroke="${C.line}" stroke-width="1.1"/>`;
  const y0 = top.y, h = bot.y - top.y;
  if (has('chest')) for (const sx of [-1, 1]) s += `<path d="M${f1(top.x + sx * 1.2)} ${f1(y0 + h * 0.16)} L${f1(top.x + sx * 12.5)} ${f1(y0 + h * 0.14)} Q${f1(top.x + sx * 12)} ${f1(y0 + h * 0.42)} ${f1(top.x + sx * 1.2)} ${f1(y0 + h * 0.44)}Z" fill="${C.hot}"/>`;
  if (has('back')) for (const sx of [-1, 1]) s += `<path d="M${f1(top.x + sx * 13)} ${f1(y0 + h * 0.2)} L${f1(top.x + sx * 15)} ${f1(y0 + h * 0.25)} L${f1(bot.x + sx * 10.5)} ${f1(y0 + h * 0.85)} L${f1(bot.x + sx * 8)} ${f1(y0 + h * 0.6)}Z" fill="${C.hot}"/>`;
  if (has('abs')) s += `<rect x="${f1(bot.x - 6)}" y="${f1(y0 + h * 0.48)}" width="12" height="${f1(h * 0.44)}" rx="3" fill="${C.hot}"/>`;
  s += `<circle cx="${f1(j.head.x)}" cy="${f1(j.head.y)}" r="${L.head}" fill="${BG}" stroke="${C.line}" stroke-width="1.1"/>`;
  for (const [sh, el, ha] of [[j.shoulderR, j.nearElbow, j.nearHand], [j.shoulderL, j.farElbow, j.farHand]] as const) {
    if (has('delt')) s += `<circle cx="${f1(sh.x)}" cy="${f1(sh.y)}" r="6.2" fill="${C.hot}"/>`;
    s += limbSvg(sh, el, 8, has('upper')) + limbSvg(el, ha, 7, has('fore'));
    s += `<circle cx="${f1(ha.x)}" cy="${f1(ha.y)}" r="3.2" fill="${BG}" stroke="${C.line}" stroke-width="1"/>`;
  }
  return s;
}

export const pt = (p: Pt) => `${f1(p.x)} ${f1(p.y)}`;

// ---------- Accessoires

export const G = {
  line: (a: Pt, b: Pt, w = 3, c = C.gear) => `<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`,
  rect: (x: number, y: number, w: number, h: number, c = C.gearSoft, r = 2) => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" rx="${r}" fill="${c}"/>`,
  cable: (a: Pt, b: Pt) => `<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="#8b95a7" stroke-width="0.8" stroke-dasharray="0"/>`,
  pulley: (p: Pt) => `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="3.5" fill="none" stroke="${C.gear}" stroke-width="1.6"/>`,
  dumbbell: (p: Pt, vertical = false) => vertical
    ? `<g fill="${C.gear}"><rect x="${f1(p.x - 1.4)}" y="${f1(p.y - 8)}" width="2.8" height="16" rx="1"/><rect x="${f1(p.x - 4)}" y="${f1(p.y - 10)}" width="8" height="5" rx="1.5"/><rect x="${f1(p.x - 4)}" y="${f1(p.y + 5)}" width="8" height="5" rx="1.5"/></g>`
    : `<g fill="${C.gear}"><rect x="${f1(p.x - 8)}" y="${f1(p.y - 1.4)}" width="16" height="2.8" rx="1"/><rect x="${f1(p.x - 10)}" y="${f1(p.y - 4)}" width="5" height="8" rx="1.5"/><rect x="${f1(p.x + 5)}" y="${f1(p.y - 4)}" width="5" height="8" rx="1.5"/></g>`,
  plate: (p: Pt, r = 7) => `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${r}" fill="${C.gearSoft}" stroke="${C.gear}" stroke-width="1.4"/>`,
  floor: () => `<line x1="8" y1="150.5" x2="192" y2="150.5" stroke="${C.floor}" stroke-width="1.5"/>`,
  column: (x: number) => `<rect x="${x - 3}" y="18" width="6" height="132" rx="2" fill="${C.gearSoft}"/>`,
  stack: (x: number, y: number) => `<g fill="${C.gearSoft}" stroke="${C.gear}" stroke-width=".8">${[0, 1, 2, 3, 4].map((i) => `<rect x="${x - 7}" y="${y + i * 5}" width="14" height="4" rx="1"/>`).join('')}</g>`,
};

/** Courbe de mouvement : A → B → A avec pauses, adoucie. */
export function phase(time: number, period = 2600, hold = 0.18): number {
  const u = ((time % period) + period) % period / period; // 0..1
  const h = hold / 2;
  const m = (1 - 2 * h) / 2; // durée de chaque trajet
  let k: number;
  if (u < h) k = 0;
  else if (u < h + m) k = (u - h) / m;
  else if (u < 2 * h + m) k = 1;
  else k = 1 - (u - 2 * h - m) / m;
  return k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; // ease-in-out
}

export function renderFrame(def: ExerciseAnim, k: number): string {
  const pose = lerpPose(def.a, def.b, k);
  const j = solve(pose, def.view);
  return G.floor() + (def.back ? def.back(j, k) : '') + drawFigure(j, def.view, def.parts) + (def.props ? def.props(j, k) : '');
}
