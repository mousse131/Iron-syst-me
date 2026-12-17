import type { MuscleId } from '../types';
import { ExerciseAnimation, hasAnimation } from './ExerciseAnimation';

/**
 * Schéma anatomique local (SVG) : face et dos, muscles ciblés surlignés.
 * Aucune image distante : fonctionne hors ligne.
 */
type Region = { id: MuscleId; d: string };

const FRONT: Region[] = [
  { id: 'pecs', d: 'M38 40 Q44 37 49 40 L49 54 Q42 57 36 52 Q35 45 38 40Z M62 40 Q56 37 51 40 L51 54 Q58 57 64 52 Q65 45 62 40Z' },
  { id: 'delt_front', d: 'M33 38 Q28 39 27 46 L31 49 Q34 44 37 41Z M67 38 Q72 39 73 46 L69 49 Q66 44 63 41Z' },
  { id: 'delt_side', d: 'M27 46 Q24 42 28 37 Q31 36 33 38 Q29 41 27 46Z M73 46 Q76 42 72 37 Q69 36 67 38 Q71 41 73 46Z' },
  { id: 'biceps', d: 'M27 50 Q24 58 26 67 L31 67 Q33 58 31 50Z M73 50 Q76 58 74 67 L69 67 Q67 58 69 50Z' },
  { id: 'forearms', d: 'M25 70 Q22 80 23 90 L27 90 Q30 80 30 70Z M75 70 Q78 80 77 90 L73 90 Q70 80 70 70Z' },
  { id: 'abs', d: 'M44 58 L56 58 L56 90 Q50 93 44 90Z' },
  { id: 'obliques', d: 'M38 58 L43 59 L43 88 L39 84 Q37 70 38 58Z M62 58 L57 59 L57 88 L61 84 Q63 70 62 58Z' },
];

const BACK: Region[] = [
  { id: 'upper_back', d: 'M138 35 L150 31 L162 35 L160 52 L150 56 L140 52Z' },
  { id: 'delt_rear', d: 'M133 38 Q128 40 127 47 L131 49 Q134 44 138 40Z M167 38 Q172 40 173 47 L169 49 Q166 44 162 40Z' },
  { id: 'delt_side', d: 'M127 46 Q124 42 128 37 Q131 36 133 38 Q129 41 127 46Z M173 46 Q176 42 172 37 Q169 36 167 38 Q171 41 173 46Z' },
  { id: 'lats', d: 'M139 53 L149 57 L149 80 Q142 78 139 70 Q137 60 139 53Z M161 53 L151 57 L151 80 Q158 78 161 70 Q163 60 161 53Z' },
  { id: 'triceps', d: 'M127 50 Q124 58 126 67 L131 67 Q133 58 131 50Z M173 50 Q176 58 174 67 L169 67 Q167 58 169 50Z' },
  { id: 'forearms', d: 'M125 70 Q122 80 123 90 L127 90 Q130 80 130 70Z M175 70 Q178 80 177 90 L173 90 Q170 80 170 70Z' },
];

const SILHOUETTE = (cx: number) =>
  `M${cx - 6} 28 Q${cx - 7} 32 ${cx - 12} 34 L${cx - 20} 36 Q${cx - 27} 38 ${cx - 27} 48 L${cx - 28} 92 L${cx - 22} 92 L${cx - 19} 60 L${cx - 13} 62 L${cx - 13} 96 L${cx + 13} 96 L${cx + 13} 62 L${cx + 19} 60 L${cx + 22} 92 L${cx + 28} 92 L${cx + 27} 48 Q${cx + 27} 38 ${cx + 20} 36 L${cx + 12} 34 Q${cx + 7} 32 ${cx + 6} 28Z`;

export function MuscleMap({ primary, secondary = [], className, compact }: { primary: MuscleId[]; secondary?: MuscleId[]; className?: string; compact?: boolean }) {
  const fill = (id: MuscleId) => (primary.includes(id) ? '#2f7cf6' : secondary.includes(id) ? 'rgba(108,188,255,.38)' : 'rgba(139,149,167,.10)');
  const stroke = (id: MuscleId) => (primary.includes(id) ? '#6cbcff' : 'rgba(139,149,167,.22)');
  const regions = (list: Region[]) => list.map((r, i) => <path key={r.id + i} d={r.d} fill={fill(r.id)} stroke={stroke(r.id)} strokeWidth={0.6} />);
  return (
    <svg viewBox="10 6 180 94" className={className} role="img"
      aria-label={`Muscles ciblés : ${primary.join(', ') || 'aucun'}`}>
      {[50, 150].map((x) => (
        <g key={x}>
          <circle cx={x} cy={18} r={9} fill="rgba(139,149,167,.10)" stroke="rgba(139,149,167,.25)" strokeWidth={0.6} />
          <path d={SILHOUETTE(x)} fill="rgba(139,149,167,.05)" stroke="rgba(139,149,167,.25)" strokeWidth={0.6} />
        </g>
      ))}
      {regions(FRONT)}
      {regions(BACK)}
      {!compact && (
        <g fill="#5d6779" fontSize="5.5" fontFamily="ui-monospace, monospace" textAnchor="middle" letterSpacing=".6">
          <text x={50} y={99.5}>FACE</text>
          <text x={150} y={99.5}>DOS</text>
        </g>
      )}
    </svg>
  );
}

/** Vignette d'exercice : photo de l'utilisateur, sinon illustration du mouvement, sinon schéma musculaire. */
export function ExerciseThumb({ id, image, primary, secondary, className }: { id?: string; image?: string; primary: MuscleId[]; secondary?: MuscleId[]; className?: string }) {
  if (image) return <img src={image} alt="" className={`${className} object-cover`} />;
  if (id && hasAnimation(id)) return <div className={`${className} grid place-items-center overflow-hidden bg-base`}><ExerciseAnimation id={id} className="h-full w-full scale-[1.35]" /></div>;
  return (
    <div className={`${className} grid place-items-center bg-base`}>
      <MuscleMap primary={primary} secondary={secondary} compact className="h-full w-full p-1" />
    </div>
  );
}
