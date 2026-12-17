import { useMemo, useState } from 'react';
import { useBodyweights, useFmt, useProfile } from '../hooks';
import type { BodyWeight } from '../types';
import { Card, Confirm, Empty, Field, Screen, Segmented, Sheet, cx, toast } from '../components/ui';
import { IconEdit, IconPlus, IconScale } from '../components/icons';
import { LineChart } from '../components/charts';
import { filterRange, MIN_POINTS_FOR_AVERAGE, movingAverage7, RANGE_LABELS, sortByDate, weightStats, type WeightRange } from '../domain/weight';
import { formatDate, toISODate } from '../domain/dates';
import { fmtNum, fromUnit, parseNum, toUnit } from '../domain/units';
import { addWeight, deleteWeight, updateProfile, updateWeight } from '../services/data';

export function WeightScreen() {
  return (
    <Screen title="Poids corporel" sys="Suivi" onBack>
      <WeightPanel />
    </Screen>
  );
}

const signed = (n: number, unit: string) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${fmtNum(Math.abs(n), 1)} ${unit}`;

export function WeightPanel() {
  const list = useBodyweights();
  const profile = useProfile();
  const { unit } = useFmt();
  const [range, setRange] = useState<WeightRange>('3m');
  const [edit, setEdit] = useState<BodyWeight | 'new' | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const [goal, setGoal] = useState('');
  const conv = (kg: number) => toUnit(kg, unit);

  const stats = useMemo(() => weightStats(list ?? []), [list]);
  const visible = useMemo(() => filterRange(list ?? [], range), [list, range]);
  const avg = useMemo(() => (list && list.length >= MIN_POINTS_FOR_AVERAGE ? movingAverage7(list, visible) : []), [list, visible]);
  if (!list || !profile) return null;

  const g = profile.weightGoal;
  const cur = stats.current?.weight ?? null;

  return (
    <div className="space-y-4">
      <QuickAdd onAdded={() => toast('Mesure enregistrée', 'ok')} />

      {!stats.count ? (
        <Empty icon={<IconScale />} title="Aucune mesure" text={`Le poids initial du profil (${profile.startWeight ?? '–'} kg) n'est pas une mesure datée. Ajoutez votre première pesée ci-dessus.`} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="panel-system col-span-2 p-4">
              <div className="label">Poids actuel</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-4xl font-bold tabular-nums" data-testid="current-weight">{fmtNum(conv(cur!), 1)}</span>
                <span className="text-mute">{unit}</span>
                <span className="ml-auto text-xs text-mute">au {formatDate(stats.current!.date, true)}</span>
              </div>
            </div>
            <MiniStat label="Depuis la 1ʳᵉ mesure" value={stats.sinceFirst == null ? '–' : signed(conv(stats.sinceFirst), unit)} sub={stats.first ? `${fmtNum(conv(stats.first.weight), 1)} ${unit} le ${formatDate(stats.first.date)}` : ''} testId="since-first" />
            <MiniStat label="Sur 30 jours" value={stats.change30 == null ? '–' : signed(conv(stats.change30), unit)} sub={stats.change30From ? `depuis le ${formatDate(stats.change30From.date)}` : 'Pas assez de mesures'} testId="change-30" />
            <MiniStat label="Dernière saisie" value={stats.lastRecorded ? `${fmtNum(conv(stats.lastRecorded.weight), 1)} ${unit}` : '–'} sub={stats.lastRecorded ? `mesure du ${formatDate(stats.lastRecorded.date)}` : ''} />
            <button className="panel p-3 text-left" onClick={() => { setGoal(g != null ? fmtNum(conv(g), 1) : ''); setGoalOpen(true); }}>
              <div className="label">Objectif (facultatif)</div>
              <div className="mt-1 text-xl font-bold">{g != null ? `${fmtNum(conv(g), 1)} ${unit}` : <span className="text-base font-medium text-dim">Définir</span>}</div>
              {g != null && cur != null && <div className="text-xs text-mute">Reste {signed(conv(g - cur), unit).replace(/^[+−±]/, '')}</div>}
            </button>
          </div>

          <Card>
            <Segmented size="sm" value={range} onChange={setRange} options={(Object.keys(RANGE_LABELS) as WeightRange[]).map((r) => ({ value: r, label: RANGE_LABELS[r] }))} />
            <div className="mt-3">
              <LineChart format={(v) => fmtNum(v, 1)}
                series={[
                  { name: 'Mesures', points: visible.map((b) => ({ date: b.date, value: conv(b.weight) })) },
                  ...(avg.length >= 2 ? [{ name: 'Moyenne 7 jours', dashed: true, dots: false, points: avg.map((a) => ({ date: a.date, value: conv(a.value) })) }] : []),
                ]}
                target={g != null ? { value: conv(g), label: 'objectif' } : undefined}
                empty={<p className="py-8 text-center text-sm text-dim">Aucune mesure sur cette période.</p>} />
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-dim">
              Le poids varie d'un jour à l'autre (eau, repas, glycogène). Une baisse de poids n'indique pas à elle seule une perte de graisse,
              surtout en recomposition corporelle. Comparez plutôt la tendance sur plusieurs semaines.
            </p>
          </Card>

          <Card>
            <div className="label mb-2">Historique ({stats.count})</div>
            <ul className="divide-y divide-line" data-testid="weight-list">
              {sortByDate(list).reverse().map((b) => (
                <li key={b.id}>
                  <button className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => setEdit(b)}>
                    <span className="w-24 text-sm text-mute">{formatDate(b.date, true)}</span>
                    <span className="flex-1 font-mono font-semibold">{fmtNum(conv(b.weight), 1)} {unit}</span>
                    {b.comment && <span className="max-w-[35%] truncate text-xs italic text-dim">{b.comment}</span>}
                    <IconEdit size={16} className="text-dim" />
                  </button>
                </li>
              ))}
            </ul>
            <button className="btn-ghost mt-2 w-full text-sm" onClick={() => setEdit('new')}><IconPlus size={16} /> Ajouter une ancienne mesure</button>
          </Card>
        </>
      )}

      <WeightEditor entry={edit} onClose={() => setEdit(null)} />
      <Sheet open={goalOpen} onClose={() => setGoalOpen(false)} title="Objectif de poids"
        footer={<div className="grid grid-cols-2 gap-2">
          <button className="btn-ghost" onClick={async () => { await updateProfile({ weightGoal: null }); setGoalOpen(false); }}>Aucun objectif</button>
          <button className="btn-primary" onClick={async () => {
            const v = parseNum(goal);
            if (v == null || fromUnit(v, unit) < 20 || fromUnit(v, unit) > 400) { toast('Valeur invalide', 'bad'); return; }
            await updateProfile({ weightGoal: Math.round(fromUnit(v, unit) * 10) / 10 }); setGoalOpen(false);
          }}>Enregistrer</button>
        </div>}>
        <Field label={`Objectif (${unit})`} hint="Facultatif. Il n'est jamais imposé et n'influence pas l'XP.">
          <input className="field" inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value)} />
        </Field>
      </Sheet>
    </div>
  );
}

function MiniStat({ label, value, sub, testId }: { label: string; value: string; sub?: string; testId?: string }) {
  return (
    <div className="panel p-3">
      <div className="label">{label}</div>
      <div className="mt-1 text-xl font-bold tabular-nums" data-testid={testId}>{value}</div>
      {sub && <div className="text-xs text-mute">{sub}</div>}
    </div>
  );
}

function QuickAdd({ onAdded }: { onAdded: () => void }) {
  const { unit } = useFmt();
  const [v, setV] = useState('');
  const [date, setDate] = useState(toISODate(new Date()));
  const [comment, setComment] = useState('');
  const [more, setMore] = useState(false);
  const submit = async () => {
    const n = parseNum(v);
    if (n == null) { toast('Saisissez un poids', 'bad'); return; }
    try {
      await addWeight(date, fromUnit(n, unit), comment);
      setV(''); setComment(''); setMore(false); setDate(toISODate(new Date()));
      onAdded();
    } catch (e: any) { toast(e.message, 'bad'); }
  };
  return (
    <div className="panel-system p-3.5">
      <div className="label mb-2">Nouvelle pesée</div>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input className="field h-14 pr-12 text-2xl font-bold tabular-nums" inputMode="decimal" placeholder="0,0" value={v} aria-label="Poids"
            onChange={(e) => setV(e.target.value.replace(/[^0-9.,]/g, ''))} onKeyDown={(e) => e.key === 'Enter' && submit()} data-testid="weight-input" />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-mute">{unit}</span>
        </div>
        <button className="btn-primary h-14 px-5" onClick={submit} data-testid="weight-add">Ajouter</button>
      </div>
      <button className={cx('mt-2 text-xs', more ? 'text-mute' : 'text-volt-glow')} onClick={() => setMore(!more)}>
        {more ? 'Masquer' : `Date : ${date === toISODate(new Date()) ? 'aujourd\'hui' : formatDate(date, true)} · commentaire`}
      </button>
      {more && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <input type="date" className="field" value={date} max={toISODate(new Date())} onChange={(e) => setDate(e.target.value)} aria-label="Date de mesure" data-testid="weight-date" />
          <input className="field" placeholder="Commentaire" value={comment} onChange={(e) => setComment(e.target.value)} />
        </div>
      )}
    </div>
  );
}

function WeightEditor({ entry, onClose }: { entry: BodyWeight | 'new' | null; onClose: () => void }) {
  const { unit } = useFmt();
  const isNew = entry === 'new';
  const [v, setV] = useState('');
  const [date, setDate] = useState('');
  const [comment, setComment] = useState('');
  const [del, setDel] = useState(false);
  const [key, setKey] = useState<string | null>(null);
  const id = entry === 'new' ? 'new' : entry?.id ?? null;
  if (id !== key) {
    setKey(id);
    if (entry && entry !== 'new') { setV(fmtNum(toUnit(entry.weight, unit), 2)); setDate(entry.date); setComment(entry.comment); }
    else { setV(''); setDate(toISODate(new Date())); setComment(''); }
  }
  if (!entry) return null;
  const save = async () => {
    const n = parseNum(v.replace(/\s/g, ''));
    if (n == null) { toast('Poids invalide', 'bad'); return; }
    try {
      if (isNew) await addWeight(date, fromUnit(n, unit), comment);
      else await updateWeight(entry.id, { weight: Math.round(fromUnit(n, unit) * 100) / 100, date, comment });
      onClose();
    } catch (e: any) { toast(e.message, 'bad'); }
  };
  return (
    <>
      <Sheet open={!!entry && !del} onClose={onClose} title={isNew ? 'Ajouter une mesure' : 'Modifier la mesure'}
        footer={<div className={cx('grid gap-2', isNew ? 'grid-cols-1' : 'grid-cols-2')}>
          {!isNew && <button className="btn-danger" onClick={() => setDel(true)}>Supprimer</button>}
          <button className="btn-primary" onClick={save}>Enregistrer</button>
        </div>}>
        <div className="space-y-3">
          <Field label={`Poids (${unit})`}><input className="field" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} /></Field>
          <Field label="Date de mesure"><input type="date" className="field" value={date} max={toISODate(new Date())} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Commentaire"><input className="field" value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
        </div>
      </Sheet>
      <Confirm open={del} danger title="Supprimer cette mesure ?" confirmLabel="Supprimer" text="Cette mesure sera définitivement retirée de l'historique."
        onCancel={() => setDel(false)} onConfirm={async () => { if (entry !== 'new') await deleteWeight(entry.id); setDel(false); onClose(); }} />
    </>
  );
}
