import { useMemo } from 'react';
import { useDoneWorkouts, useFmt, useHunter, useOpenWorkout, useProfile, usePrograms, useSettings, useWorkouts } from '../hooks';
import { Card, Empty, ProgressBar, RankBadge, cx, toast } from '../components/ui';
import { IconBolt, IconCheck, IconChevron, IconPlay, IconTrophy } from '../components/icons';
import { go } from '../router';
import { activeProgram, todayAndNext, workoutLabel } from './shared';
import { addDays, formatDate, isoWeekday, toISODate, weekKey, WEEKDAYS, WEEKDAYS_SHORT, parseISODate } from '../domain/dates';
import { recordsTimeline } from '../domain/records';
import { weeklyQuests } from '../domain/quests';
import { RANK_TITLES, nextRank } from '../domain/xp';
import { workoutVolume, workoutSetCount } from '../domain/volume';
import { fmtNum } from '../domain/units';
import { startWorkout } from '../services/workouts';
import { estimateMinutes } from '../domain/workout';

export function SystemScreen() {
  const hunter = useHunter();
  const profile = useProfile();
  const settings = useSettings();
  const programs = usePrograms();
  const done = useDoneWorkouts();
  const all = useWorkouts();
  const open = useOpenWorkout();
  const { w: fw } = useFmt();
  const program = activeProgram(programs, settings?.activeProgramId);
  const now = new Date();
  const todayIso = toISODate(now);
  const { today, next, nextIn } = todayAndNext(program, now);

  const records = useMemo(() => (done ? recordsTimeline(done, (kg) => fw(kg)) : []), [done, fw]);
  const quests = useMemo(() => (all && settings ? weeklyQuests(all, records, settings.xp) : []), [all, records, settings]);

  if (!hunter || !settings || !done) return null;

  const wk = weekKey(now);
  const weekDone = done.filter((w) => w.date >= wk && w.date < toISODate(addDays(parseISODate(wk), 7)));
  const doneToday = done.some((w) => w.date === todayIso && w.dayId === today?.id);
  const last = [...done].sort((a, b) => (b.endedAt ?? '').localeCompare(a.endedAt ?? ''))[0];
  const lastRecord = records[records.length - 1];
  const nr = nextRank(hunter.rank);

  const start = async (dayId: string) => {
    if (!program) return;
    try { const w = await startWorkout(program.id, dayId); go(`/workout/${w.id}`); }
    catch (e: any) { toast(e.message, 'bad'); }
  };

  return (
    <div className="mx-auto w-full max-w-xl space-y-4 px-4 pb-28 pt-5 safe-top">
      <div className="flex items-center justify-between">
        <div className="sys-title">[ SYSTEM ] · Hunter Progression</div>
        <div className="font-mono text-[11px] text-dim">{formatDate(todayIso, true)}</div>
      </div>

      {open && (
        <Card system className="border-warn/50" onClick={() => go(`/workout/${open.id}`)}>
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-warn/15 text-warn"><IconPlay size={18} /></div>
            <div className="flex-1">
              <div className="font-semibold">Séance en cours · {workoutLabel(open)}</div>
              <div className="text-xs text-mute">{open.status === 'review' ? 'Saisie des performances à terminer' : `${open.checked.length}/${open.planned.length} exercices terminés`} — reprendre</div>
            </div>
            <IconChevron className="text-mute" />
          </div>
        </Card>
      )}

      {/* 1-2. Rang, niveau, XP */}
      <Card system onClick={() => go('/progress?tab=hunter')}>
        <div className="flex items-center gap-4">
          <RankBadge rank={hunter.rank} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-bold">{profile?.hunterName || 'Chasseur'}</div>
            <div className="text-sm text-mute">{RANK_TITLES[hunter.rank]}</div>
          </div>
          <div className="text-right">
            <div className="label">Niveau</div>
            <div className="font-mono text-3xl font-bold leading-none text-volt-glow" data-testid="level">{hunter.level}</div>
          </div>
        </div>
        <div className="mt-4">
          <ProgressBar value={hunter.pct} />
          <div className="mt-1.5 flex justify-between font-mono text-[11px] text-mute">
            <span data-testid="xp">{fmtNum(hunter.intoLevel)} / {fmtNum(hunter.needed)} XP</span>
            <span>{nr ? `Rang ${nr} au niveau ${settings.rankLevels[nr]}` : 'Rang maximal'}</span>
          </div>
        </div>
      </Card>

      {/* 3. Séance du jour (élément principal) */}
      {program ? (
        today && !doneToday ? (
          <div className="panel-system overflow-hidden">
            <div className="p-4">
              <div className="sys-title">Séance du jour</div>
              <div className="mt-1 text-2xl font-bold tracking-tight">{today.label}</div>
              <div className="text-sm text-mute">{today.name}</div>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="chip">{today.items.length} exercices</span>
                <span className="chip">{today.items.reduce((a, i) => a + i.sets, 0)} séries</span>
                <span className="chip">≈ {estimateMinutes(today)} min</span>
              </div>
            </div>
            <button className="btn-primary w-full rounded-none rounded-b-2xl py-4 text-base" onClick={() => (open ? go(`/workout/${open.id}`) : start(today.id))} data-testid="start-today">
              <IconPlay size={18} /> {open ? 'REPRENDRE LA SÉANCE' : 'DÉMARRER LA SÉANCE'}
            </button>
          </div>
        ) : (
          <Card>
            <div className="flex items-center gap-3">
              <div className={cx('grid h-11 w-11 place-items-center rounded-xl', doneToday ? 'bg-ok/15 text-ok' : 'bg-raised text-mute')}>
                {doneToday ? <IconCheck /> : <IconBolt />}
              </div>
              <div className="flex-1">
                <div className="font-semibold">{doneToday ? 'Séance du jour validée' : 'Jour de repos'}</div>
                <div className="text-sm text-mute">
                  {next ? `Prochaine : ${WEEKDAYS[next.weekday!]}${nextIn === 1 ? ' (demain)' : ''} · ${next.label}` : 'Aucune séance planifiée'}
                </div>
              </div>
            </div>
            <button className="btn-ghost mt-3 w-full" onClick={() => go('/training')}>Choisir une autre séance</button>
          </Card>
        )
      ) : (
        <Empty title="Aucun programme" action={<button className="btn-primary" onClick={() => go('/program')}>Créer un programme</button>} />
      )}

      {/* 4. Progression hebdomadaire */}
      <Card>
        <div className="flex items-baseline justify-between">
          <div className="label">Cette semaine</div>
          <div className="font-mono text-sm"><span className="text-volt-glow">{weekDone.length}</span><span className="text-mute"> / {settings.xp.weeklyTarget} séances</span></div>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1.5">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => {
            const date = toISODate(addDays(parseISODate(wk), d - 1));
            const planned = program?.days.some((x) => x.weekday === d);
            const did = weekDone.some((w) => w.date === date);
            const isToday = d === isoWeekday(now);
            return (
              <div key={d} className="flex flex-col items-center gap-1.5">
                <span className={cx('text-[10px]', isToday ? 'text-ink' : 'text-dim')}>{WEEKDAYS_SHORT[d]}</span>
                <span className={cx('grid h-8 w-8 place-items-center rounded-lg border text-xs',
                  did ? 'border-volt bg-volt/20 text-volt-glow' : planned ? 'border-line bg-raised text-mute' : 'border-transparent text-dim',
                  isToday && !did && 'ring-1 ring-volt/50')}>
                  {did ? <IconCheck size={16} /> : planned ? '•' : ''}
                </span>
              </div>
            );
          })}
        </div>
        <div className="mt-4 space-y-2.5">
          {quests.map((q) => (
            <div key={q.id} className="flex items-center gap-3">
              <span className={cx('grid h-5 w-5 shrink-0 place-items-center rounded-md border', q.done ? 'border-volt bg-volt text-white' : 'border-line')}>
                {q.done && <IconCheck size={13} />}
              </span>
              <div className="min-w-0 flex-1">
                <div className={cx('text-sm', q.done && 'text-mute')}>{q.label}</div>
                <div className="text-[11px] text-dim">{q.detail}</div>
              </div>
              <span className="font-mono text-xs text-mute">{q.xp ? `+${q.xp} XP` : `${q.progress}/${q.target}`}</span>
            </div>
          ))}
        </div>
      </Card>

      {/* 5-6. Dernière séance, dernier record */}
      <div className="grid grid-cols-2 gap-3">
        <Card onClick={last ? () => go(`/history/${last.id}`) : undefined}>
          <div className="label">Dernière séance</div>
          {last ? (
            <>
              <div className="mt-1 font-semibold">{workoutLabel(last)}</div>
              <div className="text-xs text-mute">{formatDate(last.date)} · {workoutSetCount(last)} séries</div>
              <div className="mt-1 font-mono text-xs text-volt-glow">{fmtNum(Math.round(workoutVolume(last)))} kg</div>
            </>
          ) : <div className="mt-1 text-sm text-dim">Aucune pour l'instant</div>}
        </Card>
        <Card onClick={lastRecord ? () => go(`/progress?tab=exercises&ex=${lastRecord.exerciseId}`) : undefined}>
          <div className="label flex items-center gap-1"><IconTrophy size={13} /> Dernier record</div>
          {lastRecord ? (
            <>
              <div className="mt-1 truncate font-semibold">{lastRecord.exerciseName}</div>
              <div className="text-xs text-mute">{lastRecord.label}</div>
              <div className="mt-1 text-xs text-dim">{formatDate(lastRecord.date)}</div>
            </>
          ) : <div className="mt-1 text-sm text-dim">Les records apparaissent dès la 2ᵉ séance d'un exercice.</div>}
        </Card>
      </div>

      {/* 7. Accès rapide */}
      <button className="btn-ghost w-full" onClick={() => go('/training')}><IconPlay size={16} /> Toutes les séances</button>
    </div>
  );
}
