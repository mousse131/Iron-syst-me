import type { Rank, Settings, XpRules } from '../types';

export const DEFAULT_XP_RULES: XpRules = { sessionComplete: 100, prBonusMax: 20, weeklyGoalBonus: 50, weeklyTarget: 4 };
export const PR_BONUS_EACH = 10;

/** Niveau minimal de chaque rang (configurable). Rangs symboliques. */
export const DEFAULT_RANK_LEVELS: Record<Rank, number> = { E: 1, D: 5, C: 12, B: 22, A: 35, S: 50 };
export const RANKS: Rank[] = ['E', 'D', 'C', 'B', 'A', 'S'];

export const RANK_TITLES: Record<Rank, string> = {
  E: 'Chasseur de rang E', D: 'Chasseur de rang D', C: 'Chasseur de rang C',
  B: 'Chasseur de rang B', A: 'Chasseur de rang A', S: 'Chasseur de rang S',
};

/**
 * Coût pour passer du niveau n au niveau n+1 : 100 + 40 × (n − 1).
 * ~500 XP/semaine → niveau 10 en ~5 semaines, 20 en ~4 mois, 30 en ~9 mois, 50 en ~2 ans.
 */
export const levelCost = (n: number) => 100 + 40 * (n - 1);

export function xpToReach(level: number): number {
  let t = 0;
  for (let n = 1; n < level; n++) t += levelCost(n);
  return t;
}

export function levelFromXp(totalXp: number) {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalXp));
  while (remaining >= levelCost(level)) { remaining -= levelCost(level); level++; }
  const needed = levelCost(level);
  return { level, intoLevel: remaining, needed, pct: remaining / needed, total: Math.max(0, Math.floor(totalXp)) };
}

export function rankForLevel(level: number, thresholds: Record<Rank, number> = DEFAULT_RANK_LEVELS): Rank {
  let r: Rank = 'E';
  for (const k of RANKS) if (level >= thresholds[k]) r = k;
  return r;
}

export function nextRank(rank: Rank): Rank | null {
  const i = RANKS.indexOf(rank);
  return i >= 0 && i < RANKS.length - 1 ? RANKS[i + 1] : null;
}

export const sessionXp = (ratio: number, rules: XpRules) => Math.round(rules.sessionComplete * Math.min(1, Math.max(0, ratio)));
export const prBonus = (records: number, rules: XpRules) => Math.min(rules.prBonusMax, Math.max(0, records) * PR_BONUS_EACH);

export interface LevelChange { fromLevel: number; toLevel: number; fromRank: Rank; toRank: Rank }

export function levelChange(before: number, after: number, s: Pick<Settings, 'rankLevels'>): LevelChange | null {
  const a = levelFromXp(before).level;
  const b = levelFromXp(after).level;
  if (b <= a) return null;
  return { fromLevel: a, toLevel: b, fromRank: rankForLevel(a, s.rankLevels), toRank: rankForLevel(b, s.rankLevels) };
}
