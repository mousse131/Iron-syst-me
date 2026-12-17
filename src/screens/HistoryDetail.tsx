import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import type { ExerciseResult, ResultStatus } from '../types';
import { useFmt, useLedger } from '../hooks';
import { Card, Confirm, Empty, NumInput, Screen, Segmented, toast } from '../components/ui';
import { IconEdit, IconPlus, IconX } from '../components/icons';
import { formatSet } from './shared';
import { durationMinutes, formatDateLong, toISODate } from '../domain/dates';
import { performedResults, resultVolume, workoutSetCount, workoutVolume } from '../domain/volume';
import { fmtNum, fromUnit, inputValue, parseNum } from '../domain/units';
import { correctWorkout, deleteWorkout } from '../services/workouts';
import { back } from '../router';

interface EditRow { itemId: string; exerciseId: string; exerciseName: string; status: ResultStatus; comment: string; sets: { weight: string; reps: string }[] }

export function HistoryDetail({ id }: { id?: string }) {
  const w = useLiveQuery(() => (id ? db.workouts.get(id) : undefined), [id], null);
  const ledger = useLedger();
  const { unit } = useFmt();
  const [editing, setEditing] = useState(false);
  const [rows, setRows] = useState<EditRow[]>([]);
  const [date, setDate] = useState('');
  const [del, setDel] = useState(false);

  useEffect(() => {
    if (!w || editing) return;
    setDate(w.date);
    setRows(w.results.map((r) => ({ ...r, sets: r.sets.map((s) => ({ weight: inputValue(s.weight, unit), reps: String(s.reps) })) })));
  }, [w, editing, unit]);

  if (w === null) return null;
  if (!w || w.status !== 'done') return <Screen title="Séance" onBack><Empty title="Séance introuvable" /></Screen>;
  const xp = (ledger ?? []).filter((x) => x.refId === w.id).reduce((a, x) => a + x.amount, 0);
  const missing = w.planned.filter((p) => !rows.some((r) => r.itemId === p.itemId));

  const save = async () => {
    const results: ExerciseResult[] = rows.map((r) => ({
      itemId: r.itemId, exerciseId: r.exerciseId, exerciseName: r.exerciseName, status: r.status, comment: r.comment.trim(),
      sets: r.status === 'skipped' ? [] : r.sets.map((s) => ({ weight: Math.max(0, fromUnit(parseNum(s.weight) ?? 0, unit)), reps: Math.round(parseNum(s.reps) ?? 0) }))
        .map((s) => ({ weight: Math.round(s.weight * 1000) / 1000, reps: s.reps })).filter((s) => s.reps > 0),
    })).filter((r) => r.status !== 'skipped' && r.sets.length > 0);
    if (!results.length) { toast('Une séance doit contenir au moins un exercice réalisé. Supprimez-la plutôt.', 'bad'); return; }
    await correctWorkout(w.id, results, date && date !== w.date ? date : undefined);
    setEditing(false);
    toast('Séance corrigée. Records et graphiques recalculés.', 'ok');
  };
  const patch = (itemId: string, fn: (r: EditRow) => EditRow) => setRows(rows.map((r) => (r.itemId === itemId ? fn(r) : r)));

  return (
    <Screen title={`${w.dayLabel || 'Séance'}`} sys={formatDateLong(w.date)} onBack
      action={!editing && <button className="btn-ghost min-h-[42px] px-3 text-sm" onClick={() => setEditing(true)} data-testid="edit-session"><IconEdit size={16} /> Corriger</button>}>
      {!editing ? (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Card className="p-3"><div className="label">Durée</div><div className="mt-1 font-mono font-semibold">{w.endedAt ? `${durationMinutes(w.startedAt, w.reviewAt ?? w.endedAt)} min` : '–'}</div></Card>
            <Card className="p-3"><div className="label">Séries</div><div className="mt-1 font-mono font-semibold">{workoutSetCount(w)}</div></Card>
            <Card className="p-3"><div className="label">Volume</div><div className="mt-1 font-mono font-semibold" data-testid="detail-volume">{fmtNum(Math.round(workoutVolume(w)))} kg</div></Card>
          </div>
          <Card>
            <ul className="divide-y divide-line">
              {performedResults(w).map((r) => (
                <li key={r.itemId} className="py-3">
                  <div className="flex justify-between gap-2"><span className="font-semibold">{r.exerciseName}{r.status === 'partial' && <span className="ml-2 chip">partiel</span>}</span><span className="font-mono text-xs text-mute">{fmtNum(Math.round(resultVolume(r)))} kg</span></div>
                  <div className="mt-1 text-xs text-mute">{r.sets.length} série{r.sets.length > 1 ? 's' : ''}</div>
                  <div className="mt-0.5 font-mono text-[13px]">{r.sets.map((s) => formatSet(s, unit)).join(' · ')}</div>
                  {r.comment && <div className="mt-1 text-xs italic text-mute">« {r.comment} »</div>}
                </li>
              ))}
            </ul>
          </Card>
          <Card className="text-sm text-mute">
            XP obtenue pour cette séance : <b className="font-mono text-volt-glow">{xp} XP</b>
            {w.editedAt && <div className="mt-1 text-xs">Corrigée le {formatDateLong(toISODate(new Date(w.editedAt)))}. Une correction ne modifie jamais l'XP.</div>}
          </Card>
          <button className="btn-danger w-full" onClick={() => setDel(true)}>Supprimer la séance</button>
        </>
      ) : (
        <>
          <div className="panel-system p-3 text-sm text-mute">Mode correction : les records et graphiques seront recalculés. <b className="text-ink">Aucune XP supplémentaire</b> n'est attribuée.</div>
          <label className="block"><span className="label mb-1 block">Date de la séance</span>
            <input type="date" className="field" value={date} max={toISODate(new Date())} onChange={(e) => setDate(e.target.value)} /></label>
          {rows.map((r) => (
            <section key={r.itemId} className="panel p-3.5" data-testid="edit-card">
              <div className="font-bold">{r.exerciseName}</div>
              <div className="mt-2"><Segmented size="sm" value={r.status} onChange={(v) => patch(r.itemId, (x) => ({ ...x, status: v }))}
                options={[{ value: 'done', label: 'Réalisé' }, { value: 'partial', label: 'Partiel' }, { value: 'skipped', label: 'Non réalisé' }]} /></div>
              {r.status !== 'skipped' && (
                <>
                  <div className="mt-3 space-y-2">
                    {r.sets.map((s, i) => (
                      <div key={i} className="grid grid-cols-[28px_1fr_1fr_40px] items-center gap-2">
                        <span className="text-center font-mono text-mute">{i + 1}</span>
                        <NumInput value={s.weight} ariaLabel={`Charge série ${i + 1}`} onChange={(v) => patch(r.itemId, (x) => ({ ...x, sets: x.sets.map((y, j) => (j === i ? { ...y, weight: v } : y)) }))} />
                        <NumInput value={s.reps} decimal={false} ariaLabel={`Répétitions série ${i + 1}`} onChange={(v) => patch(r.itemId, (x) => ({ ...x, sets: x.sets.map((y, j) => (j === i ? { ...y, reps: v } : y)) }))} />
                        <button className="grid h-11 w-10 place-items-center text-dim" aria-label="Supprimer la série" onClick={() => patch(r.itemId, (x) => ({ ...x, sets: x.sets.filter((_, j) => j !== i) }))}><IconX size={18} /></button>
                      </div>
                    ))}
                  </div>
                  <button className="btn-ghost mt-2 min-h-[42px] w-full text-sm" onClick={() => patch(r.itemId, (x) => ({ ...x, sets: [...x.sets, { ...(x.sets[x.sets.length - 1] ?? { weight: '', reps: '' }) }] }))}><IconPlus size={16} /> Ajouter une série</button>
                  <input className="field mt-2 py-2.5 text-sm" placeholder="Commentaire" value={r.comment} onChange={(e) => patch(r.itemId, (x) => ({ ...x, comment: e.target.value }))} />
                </>
              )}
            </section>
          ))}
          {missing.length > 0 && (
            <div className="panel p-3.5">
              <div className="label mb-2">Exercices prévus non enregistrés</div>
              {missing.map((p) => (
                <button key={p.itemId} className="btn-ghost mb-2 w-full justify-start text-sm" onClick={() => setRows([...rows, { itemId: p.itemId, exerciseId: p.exerciseId, exerciseName: p.exerciseName, status: 'done', comment: '', sets: Array.from({ length: p.sets }, () => ({ weight: '', reps: '' })) }])}>
                  <IconPlus size={16} /> {p.exerciseName}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-ghost" onClick={() => setEditing(false)}>Annuler</button>
            <button className="btn-primary" onClick={save} data-testid="save-correction">Enregistrer</button>
          </div>
        </>
      )}
      <Confirm open={del} danger title="Supprimer cette séance ?" confirmLabel="Supprimer"
        text="Elle sera retirée de l'historique, des records et des graphiques. L'XP déjà gagnée est conservée."
        onCancel={() => setDel(false)} onConfirm={async () => { await deleteWorkout(w.id); setDel(false); back('/progress?tab=history'); }} />
    </Screen>
  );
}
