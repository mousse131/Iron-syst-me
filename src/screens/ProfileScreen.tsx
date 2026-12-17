import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { useProfile, usePrograms, useSettings, useWorkouts } from '../hooks';
import type { Profile, Rank, XpRules } from '../types';
import { Card, Field, Screen, Segmented, Sheet, Toggle, cx, toast } from '../components/ui';
import { IconChevron, IconDownload, IconScale, IconUpload } from '../components/icons';
import { go } from '../router';
import { backupFileName, validateBackup, type ValidationResult } from '../domain/backup';
import { DEFAULT_RANK_LEVELS, DEFAULT_XP_RULES, RANKS } from '../domain/xp';
import { formatDate, toISODate } from '../domain/dates';
import { fmtNum, parseNum } from '../domain/units';
import { updateProfile, updateSettings } from '../services/data';
import { exportBackup, markExported, restoreBackup, restoreSnapshot } from '../services/backup';

declare const __APP_VERSION__: string;
declare const __BUILD_TIME__: string;

export function ProfileScreen() {
  const profile = useProfile();
  const settings = useSettings();
  const programs = usePrograms();
  if (!profile || !settings || !programs) return null;
  return (
    <Screen title="Profil" sys="Chasseur">
      <ProfileForm profile={profile} />
      <Card onClick={() => go('/weight')}>
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-volt/15 text-volt-glow"><IconScale size={20} /></div>
          <div className="flex-1"><div className="font-semibold">Suivi du poids corporel</div><div className="text-xs text-mute">Mesures, graphique, objectif</div></div>
          <IconChevron className="text-dim" />
        </div>
      </Card>

      <section className="panel p-4">
        <div className="label mb-2">Paramètres</div>
        <div className="space-y-3">
          <Field label="Programme actif">
            <select className="field" value={settings.activeProgramId} onChange={(e) => updateSettings({ activeProgramId: e.target.value })}>
              {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <div>
            <div className="label mb-1.5">Unité de poids</div>
            <Segmented value={settings.unit} onChange={(v) => updateSettings({ unit: v })} options={[{ value: 'kg', label: 'Kilogrammes (kg)' }, { value: 'lb', label: 'Livres (lb)' }]} />
            <p className="mt-1 text-[11px] text-dim">Les données restent stockées en kg : changer d'unité ne modifie que l'affichage.</p>
          </div>
          <Field label="Repos par défaut (nouveaux exercices)">
            <select className="field" value={settings.defaultRest} onChange={(e) => updateSettings({ defaultRest: Number(e.target.value) })}>
              {[45, 60, 75, 90, 120, 150, 180].map((r) => <option key={r} value={r}>{Math.floor(r / 60)}:{String(r % 60).padStart(2, '0')}</option>)}
            </select>
          </Field>
        </div>
        <div className="mt-2 divide-y divide-line">
          <Toggle label="Sons" hint="Signal sonore en fin de repos" checked={settings.sound} onChange={(v) => updateSettings({ sound: v })} />
          <Toggle label="Vibrations" hint="Retour haptique et fin de repos" checked={settings.vibrate} onChange={(v) => updateSettings({ vibrate: v })} />
          <Toggle label="Animations" hint="Transitions et annonces de niveau" checked={settings.animations} onChange={(v) => updateSettings({ animations: v })} />
        </div>
      </section>

      <XpSettings rules={settings.xp} ranks={settings.rankLevels} />
      <BackupSection lastExportAt={settings.lastExportAt} />
      <AppInfo />
    </Screen>
  );
}

function ProfileForm({ profile }: { profile: Profile }) {
  const [p, setP] = useState(profile);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (!dirty) setP(profile); }, [profile, dirty]);
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => { setP({ ...p, [k]: v }); setDirty(true); };
  const num = (s: string) => parseNum(s);
  return (
    <section className="panel-system space-y-3 p-4">
      <Field label="Nom du chasseur"><input className="field text-lg font-semibold" value={p.hunterName} onChange={(e) => set('hunterName', e.target.value)} data-testid="hunter-name" /></Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Âge"><input className="field" inputMode="numeric" value={p.age ?? ''} onChange={(e) => set('age', num(e.target.value))} /></Field>
        <Field label="Taille (cm)"><input className="field" inputMode="numeric" value={p.height ?? ''} onChange={(e) => set('height', num(e.target.value))} /></Field>
        <Field label="Poids initial"><input className="field" inputMode="decimal" value={p.startWeight != null ? String(p.startWeight).replace('.', ',') : ''} onChange={(e) => set('startWeight', num(e.target.value))} /></Field>
      </div>
      <p className="-mt-1 text-[11px] text-dim">Le poids initial (kg) est une information déclarative, sans date : il n'apparaît pas dans l'historique des pesées.</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Niveau"><input className="field" value={p.level} onChange={(e) => set('level', e.target.value)} /></Field>
        <Field label="Salle"><input className="field" value={p.gym} onChange={(e) => set('gym', e.target.value)} /></Field>
      </div>
      <Field label="Objectif"><input className="field" value={p.goal} onChange={(e) => set('goal', e.target.value)} /></Field>
      {dirty && <button className="btn-primary w-full" data-testid="save-profile" onClick={async () => { await updateProfile(p); setDirty(false); toast('Profil enregistré', 'ok'); }}>Enregistrer le profil</button>}
    </section>
  );
}

function XpSettings({ rules, ranks }: { rules: XpRules; ranks: Record<Rank, number> }) {
  const [open, setOpen] = useState(false);
  const [r, setR] = useState(rules);
  const [k, setK] = useState(ranks);
  useEffect(() => { if (open) { setR(rules); setK(ranks); } }, [open, rules, ranks]);
  const ok = RANKS.every((x, i) => i === 0 || k[x] > k[RANKS[i - 1]]) && k.E === 1;
  const row = (label: string, key: keyof XpRules) => (
    <Field label={label}><input className="field" inputMode="numeric" value={r[key]} onChange={(e) => setR({ ...r, [key]: Math.max(0, Math.round(parseNum(e.target.value) ?? 0)) })} /></Field>
  );
  return (
    <>
      <Card onClick={() => setOpen(true)}>
        <div className="flex items-center gap-3">
          <div className="flex-1"><div className="font-semibold">Système RPG</div><div className="text-xs text-mute">Barème XP : séance {rules.sessionComplete} · record ≤ {rules.prBonusMax} · semaine {rules.weeklyGoalBonus}</div></div>
          <IconChevron className="text-dim" />
        </div>
      </Card>
      <Sheet open={open} onClose={() => setOpen(false)} title="Barème XP et rangs"
        footer={<div className="grid grid-cols-2 gap-2">
          <button className="btn-ghost" onClick={() => { setR({ ...DEFAULT_XP_RULES }); setK({ ...DEFAULT_RANK_LEVELS }); }}>Valeurs par défaut</button>
          <button className="btn-primary" disabled={!ok || r.weeklyTarget < 1} onClick={async () => { await updateSettings({ xp: r, rankLevels: k }); setOpen(false); toast('Barème enregistré', 'ok'); }}>Enregistrer</button>
        </div>}>
        <div className="grid grid-cols-2 gap-3">
          {row('Séance complète (XP)', 'sessionComplete')}
          {row('Bonus record max (XP)', 'prBonusMax')}
          {row('Bonus hebdomadaire (XP)', 'weeklyGoalBonus')}
          {row('Séances / semaine', 'weeklyTarget')}
        </div>
        <p className="mt-2 text-[11px] text-dim">Séance partielle : XP proportionnelle aux séries prévues réalisées (plafonnée). Record : 10 XP par record, plafonné. Les changements ne s'appliquent qu'aux prochaines séances : l'XP déjà gagnée n'est jamais retirée.</p>
        <div className="label mb-2 mt-4">Niveau requis par rang</div>
        <div className="grid grid-cols-6 gap-2">
          {RANKS.map((x) => (
            <label key={x} className="text-center"><span className="font-mono font-bold">{x}</span>
              <input className="field mt-1 px-1 text-center" inputMode="numeric" disabled={x === 'E'} value={k[x]} onChange={(e) => setK({ ...k, [x]: Math.max(1, Math.round(parseNum(e.target.value) ?? 1)) })} />
            </label>
          ))}
        </div>
        {!ok && <p className="mt-2 text-xs text-bad">Les seuils doivent être strictement croissants (E = 1).</p>}
      </Sheet>
    </>
  );
}

function BackupSection({ lastExportAt }: { lastExportAt: string | null }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [check, setCheck] = useState<ValidationResult | null>(null);
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const workouts = useWorkouts();
  const snapshots = useLiveQuery(() => db.snapshots.orderBy('createdAt').reverse().toArray(), []);
  const days = lastExportAt ? Math.floor((Date.now() - new Date(lastExportAt).getTime()) / 86400000) : null;

  const makeFile = async () => {
    const data = await exportBackup();
    const json = JSON.stringify(data, null, 1);
    return new File([json], backupFileName(), { type: 'application/json' });
  };
  const download = async () => {
    const file = await makeFile();
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    await markExported();
    toast('Sauvegarde exportée', 'ok');
  };
  const share = async () => {
    const file = await makeFile();
    try { await navigator.share({ files: [file], title: 'Sauvegarde IRON SYSTEM' }); await markExported(); }
    catch (e: any) { if (e?.name !== 'AbortError') toast('Partage impossible, utilisez Télécharger.', 'bad'); }
  };
  const canShare = typeof navigator !== 'undefined' && !!navigator.canShare && (() => { try { return navigator.canShare({ files: [new File(['{}'], 'a.json', { type: 'application/json' })] }); } catch { return false; } })();

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    let parsed: unknown;
    try { parsed = JSON.parse(await f.text()); } catch { setCheck({ ok: false, errors: ['Fichier illisible : ce n\'est pas un JSON valide.'], warnings: [], summary: null, data: null }); return; }
    setAck(false);
    setCheck(validateBackup(parsed));
  };
  const restore = async () => {
    if (!check?.ok) return;
    setBusy(true);
    try { await restoreBackup(check); toast('Restauration terminée', 'ok'); setTimeout(() => location.reload(), 600); }
    catch (e: any) { toast(e.message, 'bad'); setBusy(false); }
  };
  const currentCount = workouts?.filter((w) => w.status === 'done').length ?? 0;

  return (
    <section className="panel p-4">
      <div className="label">Sauvegarde et restauration</div>
      <p className={cx('mt-1 text-sm', days == null || days > 14 ? 'text-warn' : 'text-mute')}>
        {days == null ? 'Aucun export pour l\'instant. Exportez régulièrement : effacer les données de Chrome efface aussi l\'application.' : `Dernier export : ${days === 0 ? 'aujourd\'hui' : `il y a ${days} jour${days > 1 ? 's' : ''}`}.`}
      </p>
      <div className={cx('mt-3 grid gap-2', canShare ? 'grid-cols-2' : 'grid-cols-1')}>
        <button className="btn-primary" onClick={download} data-testid="export"><IconDownload size={18} /> Exporter (JSON)</button>
        {canShare && <button className="btn-ghost" onClick={share}>Partager…</button>}
      </div>
      <button className="btn-ghost mt-2 w-full" onClick={() => fileRef.current?.click()}><IconUpload size={18} /> Importer une sauvegarde</button>
      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" data-testid="import-input"
        onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />

      {!!snapshots?.length && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-mute">Instantanés automatiques ({snapshots.length})</summary>
          <p className="mt-1 text-[11px] text-dim">Copie des données prise automatiquement avant chaque import.</p>
          <ul className="mt-2 space-y-1.5">
            {snapshots.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2">
                <span className="text-xs text-mute">{formatDate(toISODate(new Date(s.createdAt)), true)} {new Date(s.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} · {s.reason}</span>
                <button className="btn-ghost min-h-[36px] px-3 text-xs" onClick={async () => { if (confirm('Restaurer cet instantané ? Les données actuelles seront remplacées (un nouvel instantané est pris avant).')) { await restoreSnapshot(s.id); location.reload(); } }}>Restaurer</button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <Sheet open={!!check} onClose={() => setCheck(null)} title={check?.ok ? 'Vérification réussie' : 'Fichier refusé'}
        footer={check?.ok ? (
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-ghost" onClick={() => setCheck(null)}>Annuler</button>
            <button className="btn-danger" disabled={!ack || busy} onClick={restore} data-testid="confirm-import">Remplacer mes données</button>
          </div>
        ) : <button className="btn-ghost w-full" onClick={() => setCheck(null)}>Fermer</button>}>
        {check?.ok && check.summary ? (
          <div className="space-y-3 text-sm">
            <ul className="grid grid-cols-2 gap-2" data-testid="import-summary">
              <li className="rounded-xl border border-line bg-base p-2.5"><div className="label">Séances</div><div className="font-mono font-semibold">{check.summary.workouts}</div></li>
              <li className="rounded-xl border border-line bg-base p-2.5"><div className="label">Séries</div><div className="font-mono font-semibold">{check.summary.sets}</div></li>
              <li className="rounded-xl border border-line bg-base p-2.5"><div className="label">Pesées</div><div className="font-mono font-semibold">{check.summary.bodyweights}</div></li>
              <li className="rounded-xl border border-line bg-base p-2.5"><div className="label">XP</div><div className="font-mono font-semibold">{fmtNum(check.summary.xp)}</div></li>
            </ul>
            <p className="text-xs text-mute">Export du {check.summary.exportedAt ? new Date(check.summary.exportedAt).toLocaleString('fr-FR') : '?'} · version {check.summary.appVersion ?? '?'} · format {check.summary.format}</p>
            {check.warnings.length > 0 && <ul className="space-y-1 text-xs text-warn">{check.warnings.map((w, i) => <li key={i}>• {w}</li>)}</ul>}
            <div className="rounded-xl border border-bad/40 bg-bad/10 p-3 text-bad">
              ⚠ L'import <b>remplace toutes les données actuelles</b> de ce téléphone ({currentCount} séance{currentCount > 1 ? 's' : ''} actuellement). Un instantané de vos données actuelles est créé avant, par sécurité.
            </div>
            <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-volt" checked={ack} onChange={(e) => setAck(e.target.checked)} data-testid="import-ack" /> J'ai compris, remplacer mes données.</label>
          </div>
        ) : (
          <ul className="space-y-1 text-sm text-bad" data-testid="import-errors">{check?.errors.map((e, i) => <li key={i}>• {e}</li>)}</ul>
        )}
      </Sheet>
    </section>
  );
}

function AppInfo() {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<string>('');
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
    navigator.storage?.estimate?.().then((e) => setUsage(e.usage ? `${fmtNum((e.usage ?? 0) / 1024 / 1024, 1)} Mo utilisés` : '')).catch(() => {});
  }, []);
  return (
    <div className="px-1 text-center text-[11px] leading-relaxed text-dim">
      <div className="sys-title text-dim">IRON SYSTEM</div>
      Version {typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev'} · {typeof __BUILD_TIME__ !== 'undefined' ? new Date(__BUILD_TIME__).toLocaleDateString('fr-FR') : ''}<br />
      Données stockées uniquement sur ce téléphone{usage ? ` · ${usage}` : ''}<br />
      Stockage persistant : {persisted == null ? 'inconnu' : persisted ? 'activé' : 'non accordé (installez l\'application pour l\'obtenir)'}
    </div>
  );
}
