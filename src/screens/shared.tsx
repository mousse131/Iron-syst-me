import type { Exercise, Program, ProgramDay, SetResult, Workout } from '../types';
import { MUSCLE_LABELS } from '../data/exercises';
import { MuscleMap } from '../components/MuscleMap';
import { ExerciseAnimation, hasAnimation } from '../components/ExerciseAnimation';
import { Sheet } from '../components/ui';
import { isoWeekday } from '../domain/dates';
import { fmtNum, toUnit, type Unit } from '../domain/units';

export function formatSet(s: SetResult, unit: Unit) {
  return `${fmtNum(toUnit(s.weight, unit), 1)} ${unit} × ${s.reps}`;
}

export function activeProgram(programs: Program[] | undefined, id: string | undefined) {
  return programs?.find((p) => p.id === id) ?? programs?.[0];
}

/** Séance prévue aujourd'hui, sinon la prochaine séance planifiée. */
export function todayAndNext(program: Program | undefined, now = new Date()) {
  if (!program) return { today: null as ProgramDay | null, next: null as ProgramDay | null, nextIn: 0 };
  const wd = isoWeekday(now);
  const today = program.days.find((d) => d.weekday === wd) ?? null;
  for (let i = 1; i <= 7; i++) {
    const w = ((wd - 1 + i) % 7) + 1;
    const d = program.days.find((x) => x.weekday === w);
    if (d) return { today, next: d, nextIn: i };
  }
  return { today, next: null, nextIn: 0 };
}

export function ExerciseSheet({ exercise, open, onClose, notes }: { exercise: Exercise | undefined; open: boolean; onClose: () => void; notes?: string }) {
  if (!exercise) return null;
  return (
    <Sheet open={open} onClose={onClose} title={exercise.name}>
      <div className="space-y-4">
        {hasAnimation(exercise.id) && (
          <div className="overflow-hidden rounded-xl border border-volt/25 bg-base" data-testid="exercise-animation">
            <ExerciseAnimation id={exercise.id} animate className="h-56 w-full" />
            <div className="border-t border-line px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest text-dim">Démonstration · muscle travaillé en bleu</div>
          </div>
        )}
        {exercise.image && <img src={exercise.image} alt={exercise.name} className="max-h-64 w-full rounded-xl object-cover" />}
        <div className="rounded-xl border border-line bg-base p-3">
          <MuscleMap primary={exercise.primary} secondary={exercise.secondary} className="mx-auto h-40 w-full" />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {exercise.primary.map((m) => <span key={m} className="chip border-volt/40 text-volt-glow">{MUSCLE_LABELS[m]}</span>)}
            {exercise.secondary.map((m) => <span key={m} className="chip">{MUSCLE_LABELS[m]}</span>)}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 text-xs"><span className="chip">{exercise.group}</span>{exercise.equipment && <span className="chip">{exercise.equipment}</span>}</div>
        {exercise.description && <p className="text-[15px] leading-relaxed text-ink/90">{exercise.description}</p>}
        {exercise.cues.length > 0 && (
          <div>
            <div className="label mb-2">Consignes</div>
            <ul className="space-y-2">
              {exercise.cues.map((c, i) => (
                <li key={i} className="flex gap-3 text-[15px]"><span className="font-mono text-volt-glow">{String(i + 1).padStart(2, '0')}</span><span>{c}</span></li>
              ))}
            </ul>
          </div>
        )}
        {notes && <div className="rounded-xl border border-line bg-base p-3 text-sm"><span className="label">Note du programme</span><p className="mt-1">{notes}</p></div>}
      </div>
    </Sheet>
  );
}

export function workoutLabel(w: Workout) {
  return w.dayLabel || w.dayName || 'Séance';
}
