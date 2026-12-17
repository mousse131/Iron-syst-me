import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import type { DraftEntry, PlannedItem, ResultStatus, Workout } from '../types';
import { useDoneWorkouts, useExerciseMap, useFmt, useNow, useSettings } from '../hooks';
import { Confirm, NumInput, ProgressBar, Segmented, cx, toast } from '../components/ui';
import { IconBack, IconCheck, IconInfo, IconPlus, IconTimer, IconTrash, IconX } from '../components/icons';
import { ExerciseThumb } from '../components/MuscleMap';
import { ExerciseSheet, formatSet } from './shared';
import { go } from '../router';
import { formatDate, formatDuration } from '../domain/dates';
import { lastPerformance, recordsForWorkout } from '../domain/records';
import { completionRatio, draftToResults, draftWarnings, phaseAProgress } from '../domain/workout';
import { workoutSetCount, workoutVolume } from '../domain/volume';
import { levelChange, prBonus, sessionXp } from '../domain/xp';
import { fmtNum } from '../domain/units';
import { backToActive, discardWorkout, finalizeWorkout, goToReview, NothingToSaveError, saveDraft, toggleChecked } from '../services/workouts';
import { announceLevel } from '../components/LevelUp';

export function WorkoutScreen({ id }: { id?: string }) {
  const w = useLiveQuery(() => (id ? db.workouts.get(id) : undefined), [id], null as Workout | null | undefined);
  useEffect(() => { if (w && w.status === 'done') go(`/summary/${w.id}`, true); }, [w]);
  if (w === null) return null; // chargement
  if (!w) {
    return (
      <div className="mx-auto max-w-xl p-6 text-center">
        <p className="text-mute">Cette séance n'existe plus.</p>
        <button className="btn-primary mt-4" onClick={() => go('/training', true)}>Retour</button>
      </div>
    );
  }
  if (w.status === 'active') return <PhaseA w={w} />;
  if (w.status === 'review') return <PhaseB w={w} />;
  return null;
}

function Header({ w, title, onBack, right }: { w: Workout; title: string; onBack: () => void; right?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 -mx-4 mb-3 flex items-center gap-2 bg-void/90 px-4 pb-3 pt-4 backdrop-blur-md safe-top">
      <button aria-label="Retour" className="-ml-2 grid h-11 w-11 place-items-center rounded-xl text-mute active:bg-raised" onClick={onBack}><IconBack /></button>
      <div className="min-w-0 flex-1">
        <div className="sys-title">{w.dayLabel}</div>
        <h1 className="truncate text-lg font-bold">{title}</h1>
      </div>
      {right}
    </header>
  );
}

// ---------------------------------------------------------------- PHASE A
function PhaseA({ w }: { w: Workout }) {
  const now = useNow();
  const exMap = useExerciseMap();
  const history = useDoneWorkouts();
  const settings = useSettings();
  const { unit } = useFmt();
  const [sheet, setSheet] = useState<PlannedItem | null>(null);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [rest, setRest] = useState<{ endAt: number; total: number } | null>(() => {
    try { const r = JSON.parse(localStorage.getItem('iron-rest') || 'null'); return r && r.endAt > Date.now() ? r : null; } catch { return null; }
  });
  const p = phaseAProgress(w);

  useEffect(() => {
    try { rest ? localStorage.setItem('iron-rest', JSON.stringify(rest)) : localStorage.removeItem('iron-rest'); } catch { /* ignoré */ }
  }, [rest]);

  const remaining = rest ? Math.max(0, rest.endAt - now) : 0;
  const fired = useRef(false);
  useEffect(() => {
    if (!rest) { fired.current = false; return; }
    if (remaining === 0 && !fired.current) {
      fired.current = true;
      if (settings?.vibrate) navigator.vibrate?.([200, 100, 200]);
      if (settings?.sound) beep();
    }
  }, [remaining, rest, settings]);

  const toggle = async (itemId: string) => {
    await toggleChecked(w.id, itemId);
    if (settings?.vibrate) navigator.vibrate?.(25);
  };
  const finish = async () => {
    if (!w.checked.length && !confirmEmpty) { setConfirmEmpty(true); return; }
    setConfirmEmpty(false);
    await goToReview(w.id);
  };

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-40">
      <Header w={w} title={w.dayName || 'Séance'} onBack={() => go('/system')}
        right={<button className="grid h-11 w-11 place-items-center rounded-xl text-dim active:bg-raised" aria-label="Abandonner la séance" onClick={() => setConfirmQuit(true)}><IconTrash size={20} /></button>} />

      <div className="panel-system p-4">
        <div className="flex items-end justify-between">
          <div>
            <div className="label">Progression</div>
            <div className="mt-0.5 text-sm"><span className="font-semibold text-ink" data-testid="done-count">{p.done}</span><span className="text-mute"> terminé{p.done > 1 ? 's' : ''} · {p.remaining} restant{p.remaining > 1 ? 's' : ''}</span></div>
          </div>
          <div className="text-right">
            <div className="label">Temps</div>
            <div className="font-mono text-2xl font-semibold tabular-nums" data-testid="elapsed">{formatDuration(now - new Date(w.startedAt).getTime())}</div>
          </div>
        </div>
        <ProgressBar value={p.pct} className="mt-3" />
      </div>

      <ol className="mt-4 space-y-3">
        {w.planned.map((it, idx) => {
          const ex = exMap[it.exerciseId];
          const checked = w.checked.includes(it.itemId);
          const last = history ? lastPerformance(history, it.exerciseId, w.id) : null;
          return (
            <li key={it.itemId} className={cx('panel overflow-hidden transition', checked && 'border-volt/40 opacity-80')} data-testid="exercise-card">
              <div className="flex gap-3 p-3.5">
                <button className="relative shrink-0" onClick={() => setSheet(it)} aria-label={`Fiche ${it.exerciseName}`}>
                  <ExerciseThumb id={it.exerciseId} image={ex?.image} primary={ex?.primary ?? []} secondary={ex?.secondary} className="h-20 w-20 rounded-xl border border-line" />
                  <span className="absolute -left-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full border border-line bg-panel font-mono text-[11px] text-mute">{idx + 1}</span>
                </button>
                <div className="min-w-0 flex-1">
                  <div className={cx('font-bold uppercase tracking-wide', checked && 'text-mute line-through decoration-volt/60')}>{it.exerciseName}</div>
                  <div className="mt-0.5 text-sm text-volt-glow">{it.sets} série{it.sets > 1 ? 's' : ''} — {it.repMin} à {it.repMax} répétitions</div>
                  <div className="mt-2 text-xs text-mute">
                    {last ? (
                      <>
                        <span className="text-dim">Dernière séance ({formatDate(last.date)}) :</span>
                        <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 font-mono text-[12.5px] text-ink/85">
                          {last.sets.map((s, i) => <span key={i}>{formatSet(s, unit)}</span>)}
                        </div>
                      </>
                    ) : <span className="text-dim">Pas encore de performance enregistrée</span>}
                  </div>
                  {it.notes && <div className="mt-1.5 text-xs italic text-mute">{it.notes}</div>}
                </div>
              </div>
              <div className="grid grid-cols-[auto_auto_1fr] gap-2 border-t border-line p-2.5">
                <button className="btn-ghost min-h-[46px] px-3" onClick={() => setSheet(it)} aria-label="Fiche exercice"><IconInfo size={19} /></button>
                <button className="btn-ghost min-h-[46px] px-3 font-mono text-sm" onClick={() => setRest({ endAt: Date.now() + it.rest * 1000, total: it.rest })} aria-label="Lancer le repos">
                  <IconTimer size={18} />{Math.floor(it.rest / 60)}:{String(it.rest % 60).padStart(2, '0')}
                </button>
                <button onClick={() => toggle(it.itemId)} data-testid="toggle-done"
                  className={cx('btn min-h-[46px] text-sm tracking-wide', checked ? 'border border-volt/50 bg-volt/15 text-volt-glow' : 'bg-volt text-white shadow-glow')}>
                  {checked ? <><IconCheck size={18} /> TERMINÉ</> : 'EXERCICE TERMINÉ'}
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      {rest && (
        <div className="fixed inset-x-0 bottom-[88px] z-30 flex justify-center px-4">
          <div className={cx('panel-system flex w-full max-w-xl items-center gap-3 px-4 py-2.5', remaining === 0 && 'border-ok/60 animate-pulse')}>
            <IconTimer className={remaining === 0 ? 'text-ok' : 'text-volt-glow'} />
            <div className="flex-1">
              <div className="label">{remaining === 0 ? 'Repos terminé' : 'Repos'}</div>
              <ProgressBar value={rest.total ? 1 - remaining / (rest.total * 1000) : 1} thin glow={false} className="mt-1" />
            </div>
            <div className="font-mono text-xl tabular-nums">{formatDuration(remaining)}</div>
            <button className="grid h-10 w-10 place-items-center rounded-lg text-mute" aria-label="Arrêter le repos" onClick={() => setRest(null)}><IconX size={18} /></button>
          </div>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-void/95 px-4 pb-3 pt-3 backdrop-blur-md safe-bottom">
        <div className="mx-auto max-w-xl">
          <button className="btn-primary w-full py-4 text-base tracking-wide" onClick={finish} data-testid="finish-session">TERMINER LA SÉANCE</button>
        </div>
      </div>

      <ExerciseSheet exercise={sheet ? exMap[sheet.exerciseId] : undefined} notes={sheet?.notes} open={!!sheet} onClose={() => setSheet(null)} />
      <Confirm open={confirmQuit} title="Abandonner la séance ?" danger confirmLabel="Abandonner"
        text="La séance en cours et les exercices cochés seront supprimés. L'historique et l'XP existants ne sont pas touchés."
        onCancel={() => setConfirmQuit(false)} onConfirm={async () => { await discardWorkout(w.id); go('/training', true); }} />
      <Confirm open={confirmEmpty} title="Aucun exercice coché" confirmLabel="Continuer"
        text="Vous pourrez quand même renseigner un travail partiel à l'étape suivante."
        onCancel={() => setConfirmEmpty(false)} onConfirm={finish} />
    </div>
  );
}

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.25].forEach((t) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = 880; g.gain.value = 0.12;
      o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.15);
    });
    setTimeout(() => ctx.close(), 800);
  } catch { /* audio indisponible */ }
}

// ---------------------------------------------------------------- PHASE B
const STATUS_OPTIONS: { value: ResultStatus; label: string }[] = [
  { value: 'done', label: 'Réalisé' }, { value: 'partial', label: 'Partiel' }, { value: 'skipped', label: 'Non réalisé' },
];

function PhaseB({ w }: { w: Workout }) {
  const { unit, w: fw } = useFmt();
  const history = useDoneWorkouts();
  const settings = useSettings();
  const exMap = useExerciseMap();
  const [draft, setDraft] = useState<DraftEntry[]>(w.draft);
  const [recap, setRecap] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<PlannedItem | null>(null);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const timer = useRef<number>();
  const latest = useRef(draft);

  // Synchronise si le brouillon change ailleurs (retour depuis la phase A)
  useEffect(() => { setDraft(w.draft); latest.current = w.draft; }, [w.id, w.reviewAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const persist = (next: DraftEntry[]) => {
    setDraft(next);
    latest.current = next;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => saveDraft(w.id, next), 250);
  };
  useEffect(() => () => { clearTimeout(timer.current); saveDraft(w.id, latest.current); }, [w.id]);
  // Sauvegarde immédiate si l'app passe en arrière-plan
  useEffect(() => {
    const flush = () => { if (document.visibilityState === 'hidden') { clearTimeout(timer.current); saveDraft(w.id, latest.current); } };
    document.addEventListener('visibilitychange', flush);
    return () => document.removeEventListener('visibilitychange', flush);
  }, [w.id]);

  const update = (itemId: string, fn: (d: DraftEntry) => DraftEntry) => persist(draft.map((d) => (d.itemId === itemId ? fn(d) : d)));

  const preview = useMemo(() => {
    const cur = { ...w, draft };
    const results = draftToResults(cur, unit);
    const temp: Workout = { ...cur, status: 'done', results };
    const records = history && results.length ? recordsForWorkout([...history, temp], temp, (kg) => fw(kg)) : [];
    const ratio = completionRatio(w.planned, results);
    const xp = settings ? sessionXp(ratio, settings.xp) + (records.length ? prBonus(records.length, settings.xp) : 0) : 0;
    return { results, records, xp, ratio, warnings: draftWarnings(cur), volume: workoutVolume(temp), sets: workoutSetCount(temp) };
  }, [w, draft, unit, history, settings, fw]);

  const finalize = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await saveDraft(w.id, latest.current);
      const r = await finalizeWorkout(w.id, (kg) => fw(kg));
      setRecap(false);
      go(`/summary/${w.id}`, true);
      if (settings) announceLevel(levelChange(r.xpBefore, r.xpAfter, settings));
    } catch (e: any) {
      toast(e instanceof NothingToSaveError ? e.message : `Erreur : ${e.message}`, 'bad');
      setBusy(false);
    }
  };

  const duration = (w.reviewAt ? new Date(w.reviewAt).getTime() : Date.now()) - new Date(w.startedAt).getTime();

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-40">
      <Header w={w} title="Saisie des performances" onBack={async () => { await saveDraft(w.id, latest.current); await backToActive(w.id); }}
        right={<button className="grid h-11 w-11 place-items-center rounded-xl text-dim active:bg-raised" aria-label="Abandonner la séance" onClick={() => setConfirmQuit(true)}><IconTrash size={20} /></button>} />

      <div className="panel-system p-3.5 text-sm text-mute">
        Les valeurs <span className="text-dim">grisées</span> sont des <b className="text-ink">suggestions</b> reprises de votre dernière séance.
        Elles ne sont enregistrées que si vous appuyez sur <b className="text-ink">Confirmer</b>.
      </div>

      <div className="mt-4 space-y-3">
        {w.planned.map((p) => {
          const d = draft.find((x) => x.itemId === p.itemId);
          if (!d) return null;
          const last = history ? lastPerformance(history, p.exerciseId, w.id) : null;
          const skipped = d.status === 'skipped';
          return (
            <section key={p.itemId} className={cx('panel p-3.5', d.confirmed && !skipped && 'border-ok/40')} data-testid="review-card">
              <div className="flex items-start gap-2">
                <button className="min-w-0 flex-1 text-left" onClick={() => setSheet(p)}>
                  <div className="font-bold uppercase tracking-wide">{p.exerciseName}</div>
                  <div className="text-xs text-mute">Prévu : {p.sets} × {p.repMin}–{p.repMax}</div>
                </button>
                {d.confirmed && !skipped && <span className="chip border-ok/40 text-ok"><IconCheck size={13} /> Confirmé</span>}
                {!d.confirmed && !skipped && <span className="chip">Suggestion</span>}
              </div>
              <div className="mt-3">
                <Segmented size="sm" value={d.status} options={STATUS_OPTIONS}
                  onChange={(v) => update(p.itemId, (x) => ({ ...x, status: v, sets: x.sets.length ? x.sets : [{ weight: '', reps: '' }] }))} />
              </div>
              {skipped ? (
                <p className="mt-3 text-sm text-dim">Non réalisé : rien ne sera enregistré pour cet exercice.</p>
              ) : (
                <>
                  <div className="mt-3 text-xs text-mute">
                    {last ? <>Dernière fois ({formatDate(last.date)}) : <span className="font-mono text-ink/80">{last.sets.map((s) => formatSet(s, unit)).join(' · ')}</span></> : 'Aucune référence : première fois.'}
                  </div>
                  <div className="mt-3 grid grid-cols-[28px_1fr_1fr_40px] items-center gap-2 text-[11px] uppercase tracking-wider text-dim">
                    <span>Série</span><span className="text-center">Charge ({unit})</span><span className="text-center">Répétitions</span><span />
                  </div>
                  <div className="mt-1.5 space-y-2">
                    {d.sets.map((s, i) => (
                      <div key={i} className="grid grid-cols-[28px_1fr_1fr_40px] items-center gap-2">
                        <span className="text-center font-mono text-mute">{i + 1}</span>
                        <NumInput value={s.weight} muted={!d.confirmed} ariaLabel={`Charge série ${i + 1}`} placeholder="0"
                          onChange={(v) => update(p.itemId, (x) => ({ ...x, sets: x.sets.map((y, j) => (j === i ? { ...y, weight: v } : y)) }))} />
                        <NumInput value={s.reps} muted={!d.confirmed} decimal={false} ariaLabel={`Répétitions série ${i + 1}`} placeholder="—"
                          onChange={(v) => update(p.itemId, (x) => ({ ...x, sets: x.sets.map((y, j) => (j === i ? { ...y, reps: v } : y)) }))} />
                        <button className="grid h-11 w-10 place-items-center rounded-lg text-dim active:text-bad" aria-label={`Supprimer la série ${i + 1}`}
                          onClick={() => update(p.itemId, (x) => ({ ...x, sets: x.sets.filter((_, j) => j !== i) }))}><IconX size={18} /></button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2.5 flex items-center gap-2">
                    <button className="btn-ghost min-h-[42px] flex-1 text-sm" data-testid="add-set"
                      onClick={() => update(p.itemId, (x) => ({ ...x, sets: [...x.sets, { ...(x.sets[x.sets.length - 1] ?? { weight: '', reps: '' }) }] }))}>
                      <IconPlus size={16} /> Ajouter une série
                    </button>
                    <span className="text-xs text-mute">{d.sets.length} série{d.sets.length > 1 ? 's' : ''}</span>
                  </div>
                  <input className="field mt-2.5 py-2.5 text-sm" placeholder="Commentaire (facultatif)" value={d.comment}
                    onChange={(e) => update(p.itemId, (x) => ({ ...x, comment: e.target.value }))} />
                  <button data-testid="confirm-exercise"
                    className={cx('mt-2.5 w-full', d.confirmed ? 'btn-ghost text-sm text-mute' : 'btn border border-volt/60 bg-volt/10 text-volt-glow')}
                    onClick={() => update(p.itemId, (x) => ({ ...x, confirmed: !x.confirmed }))}>
                    {d.confirmed ? 'Modifier (annuler la confirmation)' : <><IconCheck size={18} /> Confirmer ces valeurs</>}
                  </button>
                </>
              )}
            </section>
          );
        })}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-void/95 px-4 pb-3 pt-3 backdrop-blur-md safe-bottom">
        <div className="mx-auto grid max-w-xl grid-cols-[auto_1fr] gap-2">
          <button className="btn-ghost px-4 text-sm" onClick={async () => { await saveDraft(w.id, latest.current); await backToActive(w.id); }}>Exercices</button>
          <button className="btn-primary py-4 text-base tracking-wide" onClick={() => setRecap(true)} data-testid="open-recap">TERMINER LA SÉANCE</button>
        </div>
      </div>

      <Confirm open={recap} title="Récapitulatif de la séance" confirmLabel={busy ? 'Enregistrement…' : 'Confirmer et enregistrer'} busy={busy || !preview.results.length}
        onCancel={() => setRecap(false)} onConfirm={finalize}>
        <div className="grid grid-cols-2 gap-2">
          <RecapStat label="Durée" value={formatDuration(duration)} />
          <RecapStat label="Exercices" value={`${preview.results.length} / ${w.planned.length}`} />
          <RecapStat label="Séries" value={String(preview.sets)} />
          <RecapStat label="Volume total" value={`${fmtNum(Math.round(preview.volume))} kg`} />
        </div>
        <p className="mt-2 text-[11px] text-dim">Volume = Σ charge × répétitions. Indicateur de suivi, pas une mesure directe de la croissance musculaire.</p>
        {preview.records.length > 0 && (
          <div className="mt-3 rounded-xl border border-volt/30 bg-volt/5 p-3">
            <div className="label text-volt-glow">Records personnels</div>
            <ul className="mt-1 space-y-1 text-sm">{preview.records.map((r, i) => <li key={i}><b>{r.exerciseName}</b> · {r.label}</li>)}</ul>
          </div>
        )}
        <div className="mt-3 flex items-center justify-between rounded-xl border border-line bg-base p-3">
          <span className="text-sm text-mute">XP à gagner {preview.ratio < 1 && preview.results.length ? `(séance à ${Math.round(preview.ratio * 100)} %)` : ''}</span>
          <span className="font-mono text-lg font-bold text-volt-glow">+{preview.xp} XP</span>
        </div>
        {preview.warnings.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs text-warn">{preview.warnings.map((x, i) => <li key={i}>⚠ {x}</li>)}</ul>
        )}
        {!preview.results.length && <p className="mt-3 text-sm text-bad">Aucun exercice confirmé : confirmez au moins un exercice, ou abandonnez la séance.</p>}
      </Confirm>
      <Confirm open={confirmQuit} title="Abandonner la séance ?" danger confirmLabel="Abandonner"
        text="Rien ne sera enregistré pour cette séance. L'historique et l'XP existants ne sont pas touchés."
        onCancel={() => setConfirmQuit(false)} onConfirm={async () => { await discardWorkout(w.id); go('/training', true); }} />
      <ExerciseSheet exercise={sheet ? exMap[sheet.exerciseId] : undefined} notes={sheet?.notes} open={!!sheet} onClose={() => setSheet(null)} />
    </div>
  );
}

function RecapStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-base p-3">
      <div className="label">{label}</div>
      <div className="mt-0.5 font-mono text-lg font-semibold">{value}</div>
    </div>
  );
}
