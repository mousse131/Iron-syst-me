import type { BodyWeight } from '../types';
import { addDays, daysBetween, parseISODate, toISODate } from './dates';

export type WeightRange = '1m' | '3m' | '6m' | '1y' | 'all';
export const RANGE_DAYS: Record<WeightRange, number | null> = { '1m': 30, '3m': 91, '6m': 182, '1y': 365, all: null };
export const RANGE_LABELS: Record<WeightRange, string> = { '1m': '1 mois', '3m': '3 mois', '6m': '6 mois', '1y': '1 an', all: 'Tout' };

export const sortByDate = (list: BodyWeight[]) =>
  [...list].sort((a, b) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date)));

export interface WeightStats {
  current: BodyWeight | null;      // mesure la plus récente en date
  lastRecorded: BodyWeight | null; // dernière mesure saisie (peut être une date passée)
  first: BodyWeight | null;
  sinceFirst: number | null;
  change30: number | null;         // variation sur les 30 jours précédant la mesure actuelle
  change30From: BodyWeight | null;
  count: number;
}

export function weightStats(list: BodyWeight[]): WeightStats {
  const s = sortByDate(list);
  if (!s.length) return { current: null, lastRecorded: null, first: null, sinceFirst: null, change30: null, change30From: null, count: 0 };
  const current = s[s.length - 1];
  const first = s[0];
  const lastRecorded = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  // Référence à 30 jours : la mesure la plus ancienne dans la fenêtre [actuelle − 30 j ; actuelle[
  const from = toISODate(addDays(parseISODate(current.date), -30));
  const ref = s.find((x) => x.date >= from && x.id !== current.id && x.date < current.date) ?? null;
  return {
    current, lastRecorded, first,
    sinceFirst: s.length > 1 ? current.weight - first.weight : null,
    change30: ref ? current.weight - ref.weight : null,
    change30From: ref,
    count: s.length,
  };
}

export function filterRange(list: BodyWeight[], range: WeightRange, now = new Date()): BodyWeight[] {
  const days = RANGE_DAYS[range];
  const s = sortByDate(list);
  if (days == null) return s;
  const from = toISODate(addDays(now, -days));
  return s.filter((x) => x.date >= from);
}

/**
 * Moyenne mobile sur 7 jours calendaires (mesure du jour + 6 jours précédents).
 * Un point n'est produit que si la fenêtre contient au moins 2 mesures.
 * Le calcul utilise tout l'historique, même hors de la plage affichée.
 */
export function movingAverage7(all: BodyWeight[], visible: BodyWeight[]): { date: string; value: number }[] {
  const s = sortByDate(all);
  const out: { date: string; value: number }[] = [];
  const seen = new Set<string>();
  for (const v of sortByDate(visible)) {
    if (seen.has(v.date)) continue;
    seen.add(v.date);
    const win = s.filter((x) => x.date <= v.date && daysBetween(x.date, v.date) <= 6);
    if (win.length >= 2) out.push({ date: v.date, value: win.reduce((a, x) => a + x.weight, 0) / win.length });
  }
  return out;
}

export const MIN_POINTS_FOR_AVERAGE = 4;
