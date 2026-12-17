import { useEffect, useState } from 'react';
import { useExerciseMap, usePrograms, useSettings } from '../hooks';
import type { Program, ProgramDay, ProgramItem } from '../types';
import { Card, Confirm, Empty, Field, Screen, Sheet, Stepper, cx, toast } from '../components/ui';
import { IconBook, IconChevron, IconDown, IconEdit, IconPlus, IconTrash, IconUp } from '../components/icons';
import { ExerciseThumb } from '../components/MuscleMap';
import { ExercisePicker } from './LibraryScreen';
import { WEEKDAYS } from '../domain/dates';
import { estimateMinutes } from '../domain/workout';
import { createProgram, deleteProgram, newDay, newItem, saveProgram, updateSettings } from '../services/data';
import { back, go } from '../router';

export function ProgramScreen() {
  const programs = usePrograms();
  const settings = useSettings();
  const exMap = useExerciseMap();
  const [selected, setSelected] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [rename, setRename] = useState<string | null>(null);
  const [create, setCreate] = useState<null | 'blank' | 'copy'>(null);
  const [name, setName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!programs || !settings) return null;
  const program = programs.find((p) => p.id === (selected ?? settings.activeProgramId)) ?? programs[0];
  const isActive = program?.id === settings.activeProgramId;

  const addDay = async () => {
    const used = new Set(program.days.map((d) => d.weekday));
    const free = [1, 2, 3, 4, 5, 6, 7].find((d) => !used.has(d)) ?? null;
    const d = newDay(free);
    await saveProgram({ ...program, days: [...program.days, d] });
    go(`/program/${program.id}/day/${d.id}`);
  };

  return (
    <Screen title="Programme" sys="Gestion du programme"
      action={<button className="btn-ghost min-h-[42px] px-3 text-sm" onClick={() => go('/library')}><IconBook size={16} /> Bibliothèque</button>}>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {programs.map((p) => (
          <button key={p.id} onClick={() => setSelected(p.id)}
            className={cx('chip shrink-0 px-3 py-2 text-[13px]', p.id === program?.id && 'border-volt/50 bg-volt/15 text-ink')}>
            {p.id === settings.activeProgramId && <span className="h-1.5 w-1.5 rounded-full bg-volt shadow-glow" />}{p.name}
          </button>
        ))}
        <button className="chip shrink-0 px-3 py-2 text-[13px]" onClick={() => { setName(''); setCreate('blank'); }}><IconPlus size={14} /> Nouveau</button>
      </div>

      {program && (
        <Card system>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="sys-title">{isActive ? 'Programme actif' : 'Programme inactif'}</div>
              <div className="text-lg font-bold">{program.name}</div>
              <div className="text-sm text-mute">{program.days.length} séance{program.days.length > 1 ? 's' : ''} · {program.days.filter((d) => d.weekday).map((d) => WEEKDAYS[d.weekday!].slice(0, 3)).join(', ') || 'aucun jour fixé'}</div>
            </div>
            <button className="btn-ghost min-h-[40px] px-3 text-sm" onClick={() => setMenu(true)}>Options</button>
          </div>
          {!isActive && <button className="btn-primary mt-3 w-full" onClick={async () => { await updateSettings({ activeProgramId: program.id }); toast('Programme activé', 'ok'); }}>Activer ce programme</button>}
        </Card>
      )}

      {program && !program.days.length && <Empty title="Programme vide" text="Ajoutez une première séance." />}
      {program?.days.map((d) => (
        <Card key={d.id} onClick={() => go(`/program/${program.id}/day/${d.id}`)}>
          <div className="flex items-center gap-3">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-line bg-base font-mono text-xs text-volt-glow">{d.weekday ? WEEKDAYS[d.weekday].slice(0, 3).toUpperCase() : 'LIBRE'}</div>
            <div className="min-w-0 flex-1">
              <div className="font-bold">{d.label}</div>
              <div className="truncate text-sm text-mute">{d.name || '—'}</div>
              <div className="mt-1 truncate text-xs text-dim">{d.items.map((i) => exMap[i.exerciseId]?.name ?? '?').join(' · ') || 'Aucun exercice'}</div>
            </div>
            <div className="text-right text-xs text-mute">≈ {estimateMinutes(d)} min<IconChevron className="ml-auto mt-1 text-dim" size={18} /></div>
          </div>
        </Card>
      ))}
      {program && <button className="btn-ghost w-full" onClick={addDay}><IconPlus size={16} /> Créer une séance</button>}

      <Sheet open={menu} onClose={() => setMenu(false)} title={program?.name}>
        <div className="space-y-2">
          <button className="btn-ghost w-full" onClick={() => { setMenu(false); setName(program.name); setRename(program.id); }}><IconEdit size={16} /> Renommer</button>
          <button className="btn-ghost w-full" onClick={() => { setMenu(false); setName(`${program.name} (copie)`); setCreate('copy'); }}>Dupliquer</button>
          <button className="btn-danger w-full" disabled={isActive} onClick={() => { setMenu(false); setConfirmDelete(true); }}><IconTrash size={16} /> Supprimer</button>
          {isActive && <p className="text-xs text-dim">Le programme actif ne peut pas être supprimé. L'historique des séances n'est jamais supprimé avec un programme.</p>}
        </div>
      </Sheet>
      <Sheet open={!!rename || !!create} onClose={() => { setRename(null); setCreate(null); }} title={rename ? 'Renommer' : create === 'copy' ? 'Dupliquer le programme' : 'Nouveau programme'}
        footer={<button className="btn-primary w-full" disabled={!name.trim()} onClick={async () => {
          if (rename) await saveProgram({ ...program, name: name.trim() });
          else { const p = await createProgram(name.trim(), create === 'copy' ? program : undefined); setSelected(p.id); }
          setRename(null); setCreate(null);
        }}>Valider</button>}>
        <Field label="Nom du programme"><input className="field" autoFocus value={name} onChange={(e) => setName(e.target.value)} /></Field>
      </Sheet>
      <Confirm open={confirmDelete} danger title="Supprimer ce programme ?" confirmLabel="Supprimer"
        text="Le programme sera supprimé. Les séances déjà réalisées restent dans l'historique."
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => { try { await deleteProgram(program.id); setSelected(null); } catch (e: any) { toast(e.message, 'bad'); } setConfirmDelete(false); }} />
    </Screen>
  );
}

const RESTS = [30, 45, 60, 75, 90, 120, 150, 180, 240];

export function DayEditor({ programId, dayId }: { programId: string; dayId: string }) {
  const programs = usePrograms();
  const exMap = useExerciseMap();
  const program = programs?.find((p) => p.id === programId);
  const day = program?.days.find((d) => d.id === dayId);
  const [picker, setPicker] = useState<null | { mode: 'add' } | { mode: 'replace'; itemId: string }>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [head, setHead] = useState({ label: '', name: '' });
  useEffect(() => { if (day) setHead({ label: day.label, name: day.name }); }, [day?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!programs) return null;
  if (!program || !day) return <Screen title="Séance introuvable" onBack><Empty title="Cette séance n'existe plus." /></Screen>;

  const saveDay = (patch: Partial<ProgramDay>) =>
    saveProgram({ ...program, days: program.days.map((d) => (d.id === day.id ? { ...d, ...patch } : d)) } as Program);
  const setItems = (items: ProgramItem[]) => saveDay({ items });
  const patchItem = (id: string, patch: Partial<ProgramItem>) => setItems(day.items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const move = (idx: number, dir: -1 | 1) => {
    const items = [...day.items];
    const j = idx + dir;
    if (j < 0 || j >= items.length) return;
    [items[idx], items[j]] = [items[j], items[idx]];
    setItems(items);
  };
  const conflict = day.weekday && program.days.some((d) => d.id !== day.id && d.weekday === day.weekday);

  return (
    <Screen title={day.label || 'Séance'} sys={program.name} onBack>
      <div className="panel space-y-3 p-4">
        <div className="grid grid-cols-[1fr_1.2fr] gap-3">
          <Field label="Nom court"><input className="field" value={head.label} onChange={(e) => setHead({ ...head, label: e.target.value })} onBlur={() => saveDay({ label: head.label.trim() })} /></Field>
          <Field label="Jour">
            <select className="field" value={day.weekday ?? ''} onChange={(e) => saveDay({ weekday: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Aucun (séance libre)</option>
              {[1, 2, 3, 4, 5, 6, 7].map((d) => <option key={d} value={d}>{WEEKDAYS[d]}</option>)}
            </select>
          </Field>
        </div>
        {conflict && <p className="text-xs text-warn">Une autre séance est déjà prévue ce jour-là.</p>}
        <Field label="Description"><input className="field" value={head.name} placeholder="Ex. Pectoraux · Triceps" onChange={(e) => setHead({ ...head, name: e.target.value })} onBlur={() => saveDay({ name: head.name.trim() })} /></Field>
        <div className="text-xs text-mute">Durée estimée : ≈ {estimateMinutes(day)} min</div>
      </div>

      {day.items.map((it, idx) => {
        const ex = exMap[it.exerciseId];
        return (
          <div key={it.id} className="panel p-3.5" data-testid="day-item">
            <div className="flex items-center gap-3">
              <ExerciseThumb id={it.exerciseId} image={ex?.image} primary={ex?.primary ?? []} secondary={ex?.secondary} className="h-11 w-11 shrink-0 rounded-lg border border-line" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{idx + 1}. {ex?.name ?? 'Exercice inconnu'}</div>
                <div className="text-xs text-mute">{ex?.group}</div>
              </div>
              <div className="flex">
                <button aria-label="Monter" className="grid h-10 w-9 place-items-center text-mute disabled:opacity-25" disabled={idx === 0} onClick={() => move(idx, -1)}><IconUp size={18} /></button>
                <button aria-label="Descendre" className="grid h-10 w-9 place-items-center text-mute disabled:opacity-25" disabled={idx === day.items.length - 1} onClick={() => move(idx, 1)}><IconDown size={18} /></button>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div><div className="label mb-1">Séries</div><Stepper label="Séries" value={it.sets} min={1} max={10} onChange={(v) => patchItem(it.id, { sets: v })} /></div>
              <div><div className="label mb-1">Rép. min</div><Stepper label="Répétitions min" value={it.repMin} min={1} max={it.repMax} onChange={(v) => patchItem(it.id, { repMin: v })} /></div>
              <div><div className="label mb-1">Rép. max</div><Stepper label="Répétitions max" value={it.repMax} min={it.repMin} max={100} onChange={(v) => patchItem(it.id, { repMax: v })} /></div>
            </div>
            <div className="mt-2 grid grid-cols-[auto_1fr] items-center gap-2">
              <select aria-label="Repos" className="field h-11 w-28 py-0 text-sm" value={it.rest} onChange={(e) => patchItem(it.id, { rest: Number(e.target.value) })}>
                {[...new Set([...RESTS, it.rest])].sort((a, b) => a - b).map((r) => <option key={r} value={r}>Repos {Math.floor(r / 60)}:{String(r % 60).padStart(2, '0')}</option>)}
              </select>
              <input className="field h-11 py-0 text-sm" placeholder="Note (facultative)" defaultValue={it.notes} onBlur={(e) => e.target.value !== it.notes && patchItem(it.id, { notes: e.target.value })} />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button className="btn-ghost min-h-[42px] text-sm" onClick={() => setPicker({ mode: 'replace', itemId: it.id })}>Remplacer</button>
              <button className="btn-ghost min-h-[42px] text-sm text-bad" onClick={() => setItems(day.items.filter((i) => i.id !== it.id))}><IconTrash size={16} /> Retirer</button>
            </div>
          </div>
        );
      })}
      <button className="btn-primary w-full" onClick={() => setPicker({ mode: 'add' })} data-testid="add-exercise"><IconPlus size={16} /> Ajouter un exercice</button>
      <p className="text-center text-xs text-dim">Les modifications sont enregistrées automatiquement. L'historique des séances passées n'est jamais modifié.</p>
      <button className="btn-danger w-full" onClick={() => setConfirmDelete(true)}><IconTrash size={16} /> Supprimer cette séance</button>

      <ExercisePicker open={!!picker} onClose={() => setPicker(null)} title={picker?.mode === 'replace' ? 'Remplacer par…' : 'Ajouter un exercice'}
        onPick={(e) => {
          if (picker?.mode === 'replace') patchItem(picker.itemId, { exerciseId: e.id });
          else setItems([...day.items, newItem(e.id)]);
          setPicker(null);
        }} />
      <Confirm open={confirmDelete} danger title="Supprimer cette séance ?" confirmLabel="Supprimer"
        text="La séance sera retirée du programme. Les séances déjà réalisées restent dans l'historique."
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => { await saveProgram({ ...program, days: program.days.filter((d) => d.id !== day.id) }); back('/program'); }} />
    </Screen>
  );
}
