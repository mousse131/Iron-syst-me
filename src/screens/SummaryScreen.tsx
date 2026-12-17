import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { useDoneWorkouts, useFmt, useHunter, useLedger } from '../hooks';
import { Card, ProgressBar, RankBadge, Screen } from '../components/ui';
import { IconTrophy } from '../components/icons';
import { go } from '../router';
import { durationMinutes, formatDateLong } from '../domain/dates';
import { recordsForWorkout } from '../domain/records';
import { performedResults, resultVolume, workoutSetCount, workoutVolume } from '../domain/volume';
import { fmtNum } from '../domain/units';
import { formatSet } from './shared';

export function SummaryScreen({ id }: { id?: string }) {
  const w = useLiveQuery(() => (id ? db.workouts.get(id) : undefined), [id]);
  const done = useDoneWorkouts();
  const ledger = useLedger();
  const hunter = useHunter();
  const { unit, w: fw } = useFmt();
  const records = useMemo(() => (w && done ? recordsForWorkout(done, w, (kg) => fw(kg)) : []), [w, done, fw]);
  if (!w || !ledger || !hunter) return null;
  const xp = ledger.filter((x) => x.refId === w.id || (x.kind === 'week' && x.date === w.date));

  return (
    <Screen title="Séance terminée" sys="[ SYSTEM ] · Quête accomplie">
      <Card system>
        <div className="text-sm text-mute">{formatDateLong(w.date)}</div>
        <div className="text-xl font-bold">{w.dayLabel} · {w.dayName}</div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Mini label="Durée" value={w.endedAt ? `${durationMinutes(w.startedAt, w.reviewAt ?? w.endedAt)} min` : '–'} />
          <Mini label="Exercices" value={`${performedResults(w).length}`} />
          <Mini label="Séries" value={`${workoutSetCount(w)}`} />
          <Mini label="Volume" value={`${fmtNum(Math.round(workoutVolume(w)))} kg`} testId="summary-volume" />
        </div>
      </Card>

      <Card>
        <div className="label">Expérience gagnée</div>
        <ul className="mt-2 space-y-1.5" data-testid="xp-awarded">
          {xp.length ? xp.map((x) => (
            <li key={x.id} className="flex justify-between text-sm"><span className="text-mute">{x.label}</span><span className="font-mono font-semibold text-volt-glow">+{x.amount} XP</span></li>
          )) : <li className="text-sm text-dim">Aucune XP pour cette séance.</li>}
        </ul>
        <div className="mt-4 flex items-center gap-3">
          <RankBadge rank={hunter.rank} size="sm" />
          <div className="flex-1">
            <ProgressBar value={hunter.pct} />
            <div className="mt-1 flex justify-between font-mono text-[11px] text-mute"><span>Niveau {hunter.level}</span><span>{hunter.intoLevel}/{hunter.needed} XP</span></div>
          </div>
        </div>
      </Card>

      {records.length > 0 && (
        <Card system>
          <div className="label flex items-center gap-1.5 text-volt-glow"><IconTrophy size={14} /> Records personnels</div>
          <ul className="mt-2 space-y-1.5 text-sm">{records.map((r, i) => <li key={i}><b>{r.exerciseName}</b> — {r.label}</li>)}</ul>
        </Card>
      )}

      <Card>
        <div className="label">Détail</div>
        <ul className="mt-2 divide-y divide-line">
          {w.results.map((r) => (
            <li key={r.itemId} className="py-2.5">
              <div className="flex justify-between gap-2"><span className="font-semibold">{r.exerciseName}{r.status === 'partial' && <span className="ml-2 chip">partiel</span>}</span><span className="font-mono text-xs text-mute">{fmtNum(Math.round(resultVolume(r)))} kg</span></div>
              <div className="mt-0.5 font-mono text-xs text-mute">{r.sets.map((s) => formatSet(s, unit)).join(' · ')}</div>
              {r.comment && <div className="mt-0.5 text-xs italic text-mute">« {r.comment} »</div>}
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid grid-cols-2 gap-2">
        <button className="btn-ghost" onClick={() => go(`/history/${w.id}`)}>Corriger</button>
        <button className="btn-primary" onClick={() => go('/system', true)}>Retour au SYSTEM</button>
      </div>
    </Screen>
  );
}

function Mini({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="rounded-xl border border-line bg-base p-3">
      <div className="label">{label}</div>
      <div className="mt-0.5 font-mono text-lg font-semibold" data-testid={testId}>{value}</div>
    </div>
  );
}
