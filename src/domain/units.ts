// Conversions et formatage. La base stocke toujours des kg.

export type Unit = 'kg' | 'lb';
export const LB_PER_KG = 2.2046226218;

export function toUnit(kg: number, unit: Unit): number {
  return unit === 'kg' ? kg : kg * LB_PER_KG;
}

export function fromUnit(v: number, unit: Unit): number {
  return unit === 'kg' ? v : v / LB_PER_KG;
}

/** Nombre à la française, max 2 décimales, sans zéros inutiles. */
export function fmtNum(n: number | null | undefined, maxDecimals = 2): string {
  if (n == null || !Number.isFinite(n)) return '–';
  const f = Number(n.toFixed(maxDecimals));
  return f.toLocaleString('fr-FR', { maximumFractionDigits: maxDecimals }).replace(/ /g, ' ');
}

export function fmtWeight(kg: number | null | undefined, unit: Unit, decimals = 1): string {
  if (kg == null || !Number.isFinite(kg)) return '–';
  return `${fmtNum(toUnit(kg, unit), decimals)} ${unit}`;
}

/** Lit une saisie utilisateur (« 42,5 » ou « 42.5 »). Renvoie null si vide ou invalide. */
export function parseNum(s: string | number | null | undefined): number | null {
  if (s == null) return null;
  if (typeof s === 'number') return Number.isFinite(s) ? s : null;
  const t = s.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Arrondi pour l'affichage dans les champs de saisie (évite 42.49999). */
export function inputValue(kg: number, unit: Unit): string {
  const v = toUnit(kg, unit);
  return String(Number(v.toFixed(2))).replace('.', ',');
}
