import { useEffect, useState } from 'react';
import type { LevelChange } from '../domain/xp';
import { RANK_TITLES } from '../domain/xp';
import { RankBadge, toast } from './ui';

let emit: ((c: LevelChange) => void) | null = null;
let animationsEnabled = true;

export function setAnimationsEnabled(v: boolean) { animationsEnabled = v; }

/** Notifie une montée de niveau (animation courte, désactivable). */
export function announceLevel(c: LevelChange | null) {
  if (!c) return;
  if (!animationsEnabled || !emit) {
    toast(c.toRank !== c.fromRank ? `Rang ${c.toRank} débloqué · niveau ${c.toLevel}` : `Niveau ${c.toLevel} atteint`, 'ok');
    return;
  }
  emit(c);
}

export function LevelUpHost() {
  const [c, setC] = useState<LevelChange | null>(null);
  useEffect(() => { emit = setC; return () => { emit = null; }; }, []);
  useEffect(() => {
    if (!c) return;
    const id = setTimeout(() => setC(null), c.toRank !== c.fromRank ? 3600 : 2400);
    return () => clearTimeout(id);
  }, [c]);
  if (!c) return null;
  const rankUp = c.toRank !== c.fromRank;
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/75 px-6 backdrop-blur-sm" onClick={() => setC(null)} role="alertdialog" aria-label="Progression">
      <div className={`panel-system relative w-full max-w-sm overflow-hidden p-6 text-center animate-pop ${rankUp ? 'shadow-glow' : ''}`}>
        <div className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-volt-glow/15 to-transparent animate-scan" />
        <div className="sys-title">[ SYSTEM ]</div>
        {rankUp ? (
          <>
            <div className="mt-3 text-sm text-mute">Nouveau rang débloqué</div>
            <div className="my-4 flex justify-center"><RankBadge rank={c.toRank} size="lg" /></div>
            <div className="text-xl font-bold">{RANK_TITLES[c.toRank]}</div>
            <div className="mt-1 text-sm text-mute">Niveau {c.toLevel}</div>
          </>
        ) : (
          <>
            <div className="mt-3 text-sm text-mute">Niveau supérieur</div>
            <div className="my-3 font-mono text-5xl font-bold text-volt-glow">{c.toLevel}</div>
            <div className="text-sm text-mute">Niveau {c.fromLevel} → {c.toLevel}</div>
          </>
        )}
        <div className="mt-5 text-xs text-dim">Touchez pour continuer</div>
      </div>
    </div>
  );
}
