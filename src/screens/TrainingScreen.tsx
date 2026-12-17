import { useExerciseMap, useOpenWorkout, usePrograms, useSettings } from '../hooks';
import { Card, Empty, Screen, cx, toast } from '../components/ui';
import { IconChevron, IconPlay } from '../components/icons';
import { go } from '../router';
import { activeProgram, workoutLabel } from './shared';
import { isoWeekday, WEEKDAYS } from '../domain/dates';
import { estimateMinutes } from '../domain/workout';
import { startWorkout } from '../services/workouts';
import type { ProgramDay } from '../types';

export function TrainingScreen() {
  const settings = useSettings();
  const programs = usePrograms();
  const open = useOpenWorkout();
  const exMap = useExerciseMap();
  const program = activeProgram(programs, settings?.activeProgramId);
  const wd = isoWeekday(new Date());

  const start = async (day: ProgramDay) => {
    if (!program) return;
    if (open) { toast('Une séance est déjà en cours : reprise.'); go(`/workout/${open.id}`); return; }
    if (!day.items.length) { toast('Cette séance ne contient aucun exercice.', 'bad'); return; }
    try { const w = await startWorkout(program.id, day.id); go(`/workout/${w.id}`); }
    catch (e: any) { toast(e.message, 'bad'); }
  };

  const days = [...(program?.days ?? [])].sort((a, b) => (a.weekday ?? 99) - (b.weekday ?? 99));

  return (
    <Screen title="Entraînement" sys={program?.name}>
      {open && (
        <Card system className="border-warn/50" onClick={() => go(`/workout/${open.id}`)}>
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-warn/15 text-warn"><IconPlay size={18} /></div>
            <div className="flex-1">
              <div className="font-semibold">Reprendre · {workoutLabel(open)}</div>
              <div className="text-xs text-mute">{open.status === 'review' ? 'Saisie de fin de séance en cours' : `${open.checked.length}/${open.planned.length} exercices terminés`}</div>
            </div>
            <IconChevron className="text-mute" />
          </div>
        </Card>
      )}
      {!days.length && <Empty title="Aucune séance" text="Ajoutez des séances dans l'onglet Programme." action={<button className="btn-primary" onClick={() => go('/program')}>Ouvrir le programme</button>} />}
      {days.map((d) => {
        const isToday = d.weekday === wd;
        return (
          <div key={d.id} className={cx(isToday ? 'panel-system' : 'panel', 'overflow-hidden')}>
            <div className="p-4">
              <div className="flex items-center justify-between">
                <span className={cx('font-mono text-[11px] uppercase tracking-widest', isToday ? 'text-volt-glow' : 'text-dim')}>
                  {d.weekday ? WEEKDAYS[d.weekday] : 'Séance libre'}{isToday ? ' · aujourd\'hui' : ''}
                </span>
                <span className="text-xs text-mute">≈ {estimateMinutes(d)} min</span>
              </div>
              <div className="mt-1 text-lg font-bold">{d.label}</div>
              <div className="text-sm text-mute">{d.name}</div>
              <ol className="mt-3 space-y-1.5 text-sm">
                {d.items.map((i, n) => (
                  <li key={i.id} className="flex gap-2">
                    <span className="w-5 font-mono text-dim">{n + 1}</span>
                    <span className="flex-1">{exMap[i.exerciseId]?.name ?? 'Exercice inconnu'}</span>
                    <span className="font-mono text-mute">{i.sets} × {i.repMin}–{i.repMax}</span>
                  </li>
                ))}
              </ol>
            </div>
            <button className={cx('w-full rounded-none border-t border-line', isToday ? 'btn-primary rounded-b-2xl' : 'btn-ghost rounded-b-2xl border-x-0 border-b-0')}
              onClick={() => start(d)} data-testid={`start-${d.id}`}>
              <IconPlay size={16} /> Démarrer {d.label}
            </button>
          </div>
        );
      })}
    </Screen>
  );
}
