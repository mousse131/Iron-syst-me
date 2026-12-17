import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { useExercises } from '../hooks';
import type { Exercise, MuscleGroup, MuscleId } from '../types';
import { Card, Empty, Field, Screen, Sheet, cx, toast } from '../components/ui';
import { IconChevron, IconPlus, IconSearch } from '../components/icons';
import { ExerciseThumb, MuscleMap } from '../components/MuscleMap';
import { GROUPS, MUSCLE_LABELS } from '../data/exercises';
import { archiveExercise, createExercise, saveExercise } from '../services/data';
import { back, go } from '../router';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function useFiltered(list: Exercise[] | undefined, q: string, group: MuscleGroup | 'all', showArchived: boolean) {
  return useMemo(() => (list ?? [])
    .filter((e) => showArchived || !e.archived)
    .filter((e) => group === 'all' || e.group === group)
    .filter((e) => !q || norm(e.name).includes(norm(q)) || norm(e.equipment).includes(norm(q)))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr')), [list, q, group, showArchived]);
}

function Filters({ q, setQ, group, setGroup }: { q: string; setQ: (v: string) => void; group: MuscleGroup | 'all'; setGroup: (g: MuscleGroup | 'all') => void }) {
  return (
    <div className="space-y-2">
      <div className="relative">
        <IconSearch size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-dim" />
        <input className="field pl-10" placeholder="Rechercher un exercice" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {(['all', ...GROUPS] as const).map((g) => (
          <button key={g} onClick={() => setGroup(g)} className={cx('chip shrink-0 px-3 py-1.5 text-[13px]', group === g && 'border-volt/50 bg-volt/15 text-volt-glow')}>
            {g === 'all' ? 'Tous' : g}
          </button>
        ))}
      </div>
    </div>
  );
}

export function LibraryScreen(_: { pick?: string | null }) {
  const list = useExercises();
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<MuscleGroup | 'all'>('all');
  const [showArchived, setShowArchived] = useState(false);
  const items = useFiltered(list, q, group, showArchived);
  return (
    <Screen title="Bibliothèque" sys="Exercices" onBack
      action={<button className="btn-primary min-h-[42px] px-3 text-sm" onClick={() => go('/exercise/new')}><IconPlus size={16} /> Nouveau</button>}>
      <Filters q={q} setQ={setQ} group={group} setGroup={setGroup} />
      <label className="flex items-center gap-2 text-sm text-mute">
        <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="h-4 w-4 accent-volt" /> Afficher les exercices archivés
      </label>
      {!items.length && <Empty title="Aucun exercice" text="Modifiez la recherche ou créez un exercice." />}
      <div className="space-y-2">
        {items.map((e) => (
          <Card key={e.id} onClick={() => go(`/exercise/${e.id}`)} className="p-3">
            <div className="flex items-center gap-3">
              <ExerciseThumb id={e.id} image={e.image} primary={e.primary} secondary={e.secondary} className="h-12 w-12 shrink-0 rounded-lg border border-line" />
              <div className="min-w-0 flex-1">
                <div className={cx('truncate font-semibold', e.archived && 'text-dim line-through')}>{e.name}</div>
                <div className="truncate text-xs text-mute">{e.group} · {e.equipment}{e.custom ? ' · personnalisé' : ''}</div>
              </div>
              <IconChevron className="text-dim" />
            </div>
          </Card>
        ))}
      </div>
    </Screen>
  );
}

/** Sélecteur d'exercice (ajout / remplacement dans une séance). */
export function ExercisePicker({ open, onClose, onPick, title }: { open: boolean; onClose: () => void; onPick: (e: Exercise) => void; title: string }) {
  const list = useExercises();
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<MuscleGroup | 'all'>('all');
  const items = useFiltered(list, q, group, false);
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <Filters q={q} setQ={setQ} group={group} setGroup={setGroup} />
      <div className="mt-3 space-y-1.5">
        {items.map((e) => (
          <button key={e.id} className="flex w-full items-center gap-3 rounded-xl border border-line bg-base p-2.5 text-left active:border-volt/50" onClick={() => onPick(e)}>
            <ExerciseThumb id={e.id} image={e.image} primary={e.primary} secondary={e.secondary} className="h-10 w-10 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1"><div className="truncate font-medium">{e.name}</div><div className="text-xs text-mute">{e.group} · {e.equipment}</div></div>
          </button>
        ))}
        <button className="btn-ghost mt-2 w-full" onClick={() => { onClose(); go('/exercise/new'); }}><IconPlus size={16} /> Créer un exercice</button>
      </div>
    </Sheet>
  );
}

async function resizeImage(file: File, max = 720): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  } finally { URL.revokeObjectURL(url); }
}

const MUSCLES = Object.keys(MUSCLE_LABELS) as MuscleId[];

export function ExerciseEditor({ id }: { id?: string }) {
  const isNew = id === 'new';
  const existing = useLiveQuery(() => (id && !isNew ? db.exercises.get(id) : undefined), [id]);
  const [e, setE] = useState<Omit<Exercise, 'id' | 'custom' | 'archived'> & Partial<Exercise>>({
    name: '', group: 'Pectoraux', primary: [], secondary: [], equipment: '', description: '', cues: [],
  });
  const [cuesText, setCuesText] = useState('');
  useEffect(() => { if (existing) { setE(existing); setCuesText(existing.cues.join('\n')); } }, [existing]);
  if (!isNew && !existing) return null;

  const toggleMuscle = (m: MuscleId, key: 'primary' | 'secondary') => {
    const other = key === 'primary' ? 'secondary' : 'primary';
    setE((x) => ({ ...x, [key]: x[key].includes(m) ? x[key].filter((y) => y !== m) : [...x[key], m], [other]: x[other].filter((y) => y !== m) }));
  };

  const save = async () => {
    if (!e.name.trim()) { toast('Le nom est obligatoire.', 'bad'); return; }
    const cues = cuesText.split('\n').map((s) => s.trim()).filter(Boolean);
    if (isNew) { await createExercise({ ...e, name: e.name.trim(), cues }); toast('Exercice créé', 'ok'); }
    else await saveExercise({ ...(e as Exercise), name: e.name.trim(), cues });
    back('/library');
  };

  return (
    <Screen title={isNew ? 'Nouvel exercice' : e.name} sys="Bibliothèque" onBack>
      <div className="panel space-y-4 p-4">
        <Field label="Nom"><input className="field" value={e.name} onChange={(v) => setE({ ...e, name: v.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Groupe">
            <select className="field" value={e.group} onChange={(v) => setE({ ...e, group: v.target.value as MuscleGroup })}>
              {GROUPS.map((g) => <option key={g}>{g}</option>)}
            </select>
          </Field>
          <Field label="Matériel"><input className="field" value={e.equipment} onChange={(v) => setE({ ...e, equipment: v.target.value })} /></Field>
        </div>
        <Field label="Description"><textarea className="field min-h-[80px]" value={e.description} onChange={(v) => setE({ ...e, description: v.target.value })} /></Field>
        <Field label="Consignes" hint="Une consigne par ligne."><textarea className="field min-h-[90px]" value={cuesText} onChange={(v) => setCuesText(v.target.value)} /></Field>
      </div>

      <div className="panel space-y-3 p-4">
        <div className="label">Muscles</div>
        <MuscleMap primary={e.primary} secondary={e.secondary} className="mx-auto h-36 w-full" />
        <div className="text-xs text-mute">Première liste : muscles principaux (bleu). Seconde liste : muscles secondaires.</div>
        <div className="flex flex-wrap gap-1.5">
          {MUSCLES.map((m) => (
            <button key={m} onClick={() => toggleMuscle(m, 'primary')} className={cx('chip px-3 py-1.5 text-[13px]', e.primary.includes(m) && 'border-volt bg-volt/20 text-volt-glow')}>{MUSCLE_LABELS[m]}</button>
          ))}
        </div>
        <div className="label pt-1">Secondaires</div>
        <div className="flex flex-wrap gap-1.5">
          {MUSCLES.map((m) => (
            <button key={m} onClick={() => toggleMuscle(m, 'secondary')} className={cx('chip px-3 py-1.5 text-[13px]', e.secondary.includes(m) && 'border-volt-glow/50 bg-volt-glow/10 text-ink')}>{MUSCLE_LABELS[m]}</button>
          ))}
        </div>
      </div>

      <div className="panel space-y-3 p-4">
        <div className="label">Illustration locale (facultative)</div>
        {e.image ? <img src={e.image} alt="" className="max-h-56 w-full rounded-xl object-cover" /> : <p className="text-sm text-mute">Ajoutez une photo de la machine ou du mouvement. Elle est stockée sur le téléphone et disponible hors ligne.</p>}
        <div className="grid grid-cols-2 gap-2">
          <label className="btn-ghost cursor-pointer text-sm">
            Choisir une image
            <input type="file" accept="image/*" className="hidden" onChange={async (v) => {
              const f = v.target.files?.[0]; if (!f) return;
              try { setE({ ...e, image: await resizeImage(f) }); } catch { toast('Image illisible.', 'bad'); }
            }} />
          </label>
          <button className="btn-ghost text-sm" disabled={!e.image} onClick={() => setE({ ...e, image: undefined })}>Retirer</button>
        </div>
      </div>

      <button className="btn-primary w-full" onClick={save}>Enregistrer</button>
      {!isNew && existing && (
        <button className={existing.archived ? 'btn-ghost w-full' : 'btn-danger w-full'} onClick={async () => {
          await archiveExercise(existing.id, !existing.archived);
          toast(existing.archived ? 'Exercice restauré' : 'Exercice archivé : son historique est conservé.');
          back('/library');
        }}>{existing.archived ? 'Restaurer l\'exercice' : 'Archiver l\'exercice'}</button>
      )}
    </Screen>
  );
}
