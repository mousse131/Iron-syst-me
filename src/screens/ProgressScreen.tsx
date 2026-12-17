import { useMemo, useState } from 'react';
import { useDoneWorkouts, useExerciseMap, useFmt, useHunter, useLedger, useSettings, useWorkouts } from '../hooks';
import { Card, Empty, ProgressBar, RankBadge, Stat, cx } from '../components/ui';
import { IconChart, IconChevron, IconTrophy } from '../components/icons';
import { BarChart, LineChart } from '../components/charts';
import { go } from '../router';
import { WeightPanel } from './WeightScreen';
import { formatSet, workoutLabel } from './shared';
import { addDays, formatDate, parseISODate, startOfWeek, toISODate } from '../domain/dates';
import { computeRecords, exerciseSeries, recordsTimeline } from '../domain/records';
import { workoutSetCount, workoutVolume } from '../domain/volume';
import { fmtNum, toUnit } from '../domain/units';
import { RANK_TITLES, RANKS, nextRank } from '../domain/xp';
import { weeklyQuests } from '../domain/quests';

type Tab = 'overview' | 'exercises' | 'history' | 'weight' | 'hunter';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Aperçu' }, { id: 'exercises', label: 'Exercices' }, { id: 'history', label: 'Historique' },
  { id: 'weight', label: 'Poids' }, { id: 'hunter', label: 'Hunter' },
];

export function ProgressScreen({ tab, exercise }: { tab: string | null; exercise: string | null }) {
  const current = (TABS.find((t) => t.id === tab)?.id ?? 'overview') as Tab;
  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-28 safe-top">
      <header className="sticky top-0 z-20 -mx-4 bg-void/90 px-4 pb-2 pt-4 backdrop-blur-md">
        <div className="sys-title">Suivi sportif</div>
        <h1 className="text-xl font-bold">Progression</h1>
        <div className="no-scrollbar -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={current === t.id} onClick={() => go(`/progress?tab=${t.id}`, true)}
              className={cx('shrink-0 rounded-lg px-3.5 py-2 text-sm font-semibold', current === t.id ? 'bg-volt/15 text-volt-glow ring-1 ring-volt/40' : 'text-mute')}>{t.label}</button>
          ))}
        </div>
      </header>
      <div className="mt-3 space-y-4">
        {current === 'overview' && <Overview />}
        {current === 'exercises' && <Exercises selected={exercise} />}
        {current === 'history' && <History />}
        {current === 'weight' && <WeightPanel />}
        {current === 'hunter' && <Hunter />}
      </div>
    </div>
  );
}

function weeks(n: number) {
  const start = startOfWeek(new Date());
  return Array.from({ length: n }, (_, i) => {
    const s = addDays(start, -7 * (n - 1 - i));
    return { from: toISODate(s), to: toISODate(addDays(s, 7)) };
  });
}

function Overview() {
  const done = useDoneWorkouts();
  const settings = useSettings();
  const { w: fw } = useFmt();
  const records = useMemo(() => (done ? recordsTimeline(done, (kg) => fw(kg)) : []), [done, fw]);
  if (!done || !settings) return null;
  if (!done.length) return <Empty icon={<IconChart />} title="Aucune séance enregistrée" text="Vos statistiques apparaîtront après votre première séance validée." action={<button className="btn-primary" onClick={() => go('/training')}>S'entraîner</button>} />;

  const ws = weeks(12);
  const freq = ws.map((w) => ({ label: formatDate(w.from).replace(/\s.*/, ''), title: `Semaine du ${formatDate(w.from)}`, value: done.filter((x) => x.date >= w.from && x.date < w.to).length }));
  const vol = ws.map((w) => ({ label: formatDate(w.from).replace(/\s.*/, ''), title: `Semaine du ${formatDate(w.from)}`, value: Math.round(done.filter((x) => x.date >= w.from && x.date < w.to).reduce((a, x) => a + workoutVolume(x), 0)) }));
  const thisWeek = freq[freq.length - 1].value;
  const activeWeeks = freq.filter((f) => f.value > 0).length;
  const totalVolume = done.reduce((a, x) => a + workoutVolume(x), 0);

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Séances" value={done.length} sub="au total" accent />
        <Stat label="Cette semaine" value={`${thisWeek} / ${settings.xp.weeklyTarget}`} sub="séances" />
        <Stat label="Moyenne" value={fmtNum(freq.reduce((a, f) => a + f.value, 0) / 12, 1)} sub="séances / semaine (12 sem.)" />
        <Stat label="Volume cumulé" value={`${fmtNum(Math.round(totalVolume / 1000), 1)} t`} sub={`${activeWeeks} semaine(s) active(s)`} />
      </div>
      <Card>
        <div className="label mb-2">Fréquence hebdomadaire</div>
        <BarChart data={freq} format={(v) => fmtNum(v, 0)} target={settings.xp.weeklyTarget} highlightLast />
        <div className="mt-1 text-[11px] text-dim">Ligne pointillée : objectif de {settings.xp.weeklyTarget} séances.</div>
      </Card>
      <Card>
        <div className="label mb-2">Volume par semaine (kg)</div>
        <BarChart data={vol} format={(v) => (v >= 1000 ? `${fmtNum(v / 1000, 1)}k` : fmtNum(v, 0))} highlightLast />
        <div className="mt-1 text-[11px] text-dim">Volume = Σ charge × répétitions. Indicateur de suivi, pas une mesure directe de la croissance musculaire.</div>
      </Card>
      <Card>
        <div className="label mb-2 flex items-center gap-1.5"><IconTrophy size={14} /> Records récents</div>
        {records.length ? (
          <ul className="divide-y divide-line">
            {[...records].reverse().slice(0, 8).map((r, i) => (
              <li key={i}><button className="flex w-full items-center gap-2 py-2.5 text-left" onClick={() => go(`/progress?tab=exercises&ex=${r.exerciseId}`, true)}>
                <div className="min-w-0 flex-1"><div className="truncate font-medium">{r.exerciseName}</div><div className="text-xs text-mute">{r.label}</div></div>
                <span className="text-xs text-dim">{formatDate(r.date)}</span>
              </button></li>
            ))}
          </ul>
        ) : <p className="text-sm text-dim">Un record nécessite au moins deux séances du même exercice.</p>}
      </Card>
    </>
  );
}

function Exercises({ selected }: { selected: string | null }) {
  const done = useDoneWorkouts();
  const exMap = useExerciseMap();
  const { unit, w: fw } = useFmt();
  const [metric, setMetric] = useState<'weight' | 'reps' | 'volume'>('weight');
  const available = useMemo(() => {
    const m = new Map<string, { id: string; name: string; count: number; last: string }>();
    for (const w of done ?? []) for (const r of w.results) {
      if (r.status === 'skipped' || !r.sets.length) continue;
      const e = m.get(r.exerciseId) ?? { id: r.exerciseId, name: exMap[r.exerciseId]?.name ?? r.exerciseName, count: 0, last: '' };
      e.count++; if (w.date > e.last) e.last = w.date;
      m.set(r.exerciseId, e);
    }
    return [...m.values()].sort((a, b) => b.last.localeCompare(a.last));
  }, [done, exMap]);
  if (!done) return null;
  if (!available.length) return <Empty icon={<IconChart />} title="Aucune donnée" text="Les graphiques par exercice apparaissent après la saisie de vos performances." />;

  const id = selected && available.some((a) => a.id === selected) ? selected : available[0].id;
  const series = exerciseSeries(done, id);
  const rec = computeRecords(done, id);
  const conv = (kg: number) => toUnit(kg, unit);
  const name = available.find((a) => a.id === id)?.name;

  return (
    <>
      <select className="field" value={id} onChange={(e) => go(`/progress?tab=exercises&ex=${e.target.value}`, true)} aria-label="Exercice">
        {available.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.count})</option>)}
      </select>

      <div className="grid grid-cols-2 gap-3">
        <div className="panel p-3">
          <div className="label">Charge max réalisée</div>
          <div className="mt-1 text-xl font-bold">{rec.maxWeight ? fw(rec.maxWeight.weight) : '–'}</div>
          <div className="text-xs text-mute">{rec.maxWeight ? `× ${rec.maxWeight.reps} · ${formatDate(rec.maxWeight.date)}` : ''}</div>
        </div>
        <div className="panel p-3">
          <div className="label">Meilleur volume</div>
          <div className="mt-1 text-xl font-bold">{rec.bestVolume ? `${fmtNum(Math.round(rec.bestVolume.volume))} kg` : '–'}</div>
          <div className="text-xs text-mute">{rec.bestVolume ? formatDate(rec.bestVolume.date) : ''}</div>
        </div>
        <div className="panel col-span-2 border-dashed p-3">
          <div className="label">1RM estimé — estimation, pas une performance réalisée</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="whitespace-nowrap text-xl font-bold text-mute">≈ {rec.estimated1RM ? fw(rec.estimated1RM.value) : '–'}</span>
            {rec.estimated1RM && <span className="text-xs text-dim">calculé (Epley) depuis {fw(rec.estimated1RM.weight)} × {rec.estimated1RM.reps}</span>}
          </div>
        </div>
      </div>

      <Card>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="label truncate">{name}</div>
          <div className="flex rounded-lg border border-line bg-base p-0.5 text-xs">
            {([['weight', 'Charge'], ['reps', 'Rép.'], ['volume', 'Volume']] as const).map(([k, l]) => (
              <button key={k} onClick={() => setMetric(k)} className={cx('rounded-md px-2.5 py-1.5 font-semibold', metric === k ? 'bg-volt/15 text-volt-glow' : 'text-mute')}>{l}</button>
            ))}
          </div>
        </div>
        {metric === 'weight' && (
          <LineChart format={(v) => fmtNum(v, 1)} series={[
            { name: `Charge max (${unit})`, points: series.map((s) => ({ date: s.date, value: conv(s.maxWeight) })) },
            { name: '1RM estimé', dashed: true, dots: false, points: series.filter((s) => s.est1RM > 0).map((s) => ({ date: s.date, value: conv(s.est1RM) })) },
          ]} />
        )}
        {metric === 'reps' && (
          <LineChart format={(v) => fmtNum(v, 0)} series={[{ name: 'Répétitions totales', points: series.map((s) => ({ date: s.date, value: s.totalReps })) }]} />
        )}
        {metric === 'volume' && (
          <BarChart data={series.slice(-16).map((s) => ({ label: formatDate(s.date).replace(/\s.*/, ''), title: formatDate(s.date, true), value: Math.round(s.volume) }))} format={(v) => fmtNum(v, 0)} highlightLast />
        )}
        {series.length === 1 && <p className="mt-2 text-xs text-dim">Une seule séance enregistrée : la courbe apparaîtra à partir de la deuxième.</p>}
      </Card>

      <Card>
        <div className="label mb-1">Séances</div>
        <ul className="divide-y divide-line">
          {[...series].reverse().map((s) => (
            <li key={s.workoutId}><button className="w-full py-2.5 text-left" onClick={() => go(`/history/${s.workoutId}`)}>
              <div className="flex justify-between text-sm"><span>{formatDate(s.date, true)}</span><span className="font-mono text-xs text-mute">{fmtNum(Math.round(s.volume))} kg</span></div>
              <div className="font-mono text-xs text-mute">{s.sets.map((x) => formatSet(x, unit)).join(' · ')}</div>
            </button></li>
          ))}
        </ul>
      </Card>
    </>
  );
}

function History() {
  const done = useDoneWorkouts();
  if (!done) return null;
  if (!done.length) return <Empty title="Historique vide" text="Les séances validées apparaissent ici." />;
  const sorted = [...done].sort((a, b) => b.date.localeCompare(a.date) || b.startedAt.localeCompare(a.startedAt));
  return (
    <div className="space-y-2" data-testid="history-list">
      {sorted.map((w) => (
        <Card key={w.id} onClick={() => go(`/history/${w.id}`)} className="p-3.5">
          <div className="flex items-center gap-3">
            <div className="w-12 text-center">
              <div className="font-mono text-lg font-bold leading-none">{parseISODate(w.date).getDate()}</div>
              <div className="text-[10px] uppercase text-mute">{formatDate(w.date).split(' ')[1]}</div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{workoutLabel(w)}{w.editedAt && <span className="ml-2 chip">corrigée</span>}</div>
              <div className="text-xs text-mute">{w.results.length} exercices · {workoutSetCount(w)} séries · {fmtNum(Math.round(workoutVolume(w)))} kg</div>
            </div>
            <IconChevron className="text-dim" size={18} />
          </div>
        </Card>
      ))}
    </div>
  );
}

function Hunter() {
  const hunter = useHunter();
  const ledger = useLedger();
  const settings = useSettings();
  const all = useWorkouts();
  const { w: fw } = useFmt();
  const done = useDoneWorkouts();
  const records = useMemo(() => (done ? recordsTimeline(done, (kg) => fw(kg)) : []), [done, fw]);
  if (!hunter || !ledger || !settings || !all) return null;
  const quests = weeklyQuests(all, records, settings.xp);
  const nr = nextRank(hunter.rank);
  return (
    <>
      <Card system>
        <div className="flex items-center gap-4">
          <RankBadge rank={hunter.rank} size="lg" />
          <div className="flex-1">
            <div className="text-lg font-bold">{RANK_TITLES[hunter.rank]}</div>
            <div className="text-sm text-mute">Niveau {hunter.level} · {fmtNum(hunter.total)} XP au total</div>
          </div>
        </div>
        <ProgressBar value={hunter.pct} className="mt-4" />
        <div className="mt-1.5 flex justify-between font-mono text-[11px] text-mute"><span>{hunter.intoLevel} / {hunter.needed} XP</span><span>{hunter.needed - hunter.intoLevel} XP avant le niveau {hunter.level + 1}</span></div>
        <div className="mt-4 grid grid-cols-6 gap-1.5">
          {RANKS.map((r) => (
            <div key={r} className={cx('rounded-lg border p-1.5 text-center', r === hunter.rank ? 'border-volt bg-volt/15' : hunter.level >= settings.rankLevels[r] ? 'border-line bg-raised' : 'border-line/50 opacity-50')}>
              <div className="font-mono font-bold">{r}</div>
              <div className="text-[10px] text-mute">niv. {settings.rankLevels[r]}</div>
            </div>
          ))}
        </div>
        {nr && <p className="mt-3 text-xs text-mute">Prochain rang : {nr} au niveau {settings.rankLevels[nr]}.</p>}
        <p className="mt-2 text-[11px] text-dim">Les rangs sont symboliques : ils récompensent la régularité, pas une mesure de la force ou du développement musculaire.</p>
      </Card>
      <Card>
        <div className="label mb-2">Quêtes de la semaine</div>
        <ul className="space-y-2.5">
          {quests.map((q) => (
            <li key={q.id}>
              <div className="flex justify-between text-sm"><span className={cx(q.done && 'text-mute line-through')}>{q.label}</span><span className="font-mono text-xs text-mute">{q.progress}/{q.target}{q.xp ? ` · +${q.xp} XP` : ''}</span></div>
              <ProgressBar value={q.progress / q.target} thin glow={q.done} className="mt-1" />
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11px] text-dim">Aucune pénalité : les jours de repos et les pauses ne font jamais perdre d'XP.</p>
      </Card>
      <Card>
        <div className="label mb-2">Journal d'expérience</div>
        {ledger.length ? (
          <ul className="divide-y divide-line">
            {[...ledger].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).slice(0, 40).map((x) => (
              <li key={x.id} className="flex items-center justify-between py-2 text-sm">
                <span><span className="text-mute">{formatDate(x.date)}</span> · {x.label}</span>
                <span className="font-mono font-semibold text-volt-glow">+{x.amount}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-dim">Terminez une séance pour gagner vos premiers XP.</p>}
      </Card>
    </>
  );
}
