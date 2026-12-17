import { useEffect, useState, type ReactNode } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useRoute, go } from './router';
import { useSettings } from './hooks';
import { ensureSeeded, requestPersistentStorage } from './db/seed';
import { cx, ToastHost } from './components/ui';
import { IconChart, IconDumbbell, IconList, IconSystem, IconUser } from './components/icons';
import { LevelUpHost, setAnimationsEnabled } from './components/LevelUp';
import { SystemScreen } from './screens/SystemScreen';
import { TrainingScreen } from './screens/TrainingScreen';
import { WorkoutScreen } from './screens/WorkoutScreen';
import { SummaryScreen } from './screens/SummaryScreen';
import { ProgramScreen, DayEditor } from './screens/ProgramScreen';
import { LibraryScreen, ExerciseEditor } from './screens/LibraryScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { HistoryDetail } from './screens/HistoryDetail';
import { WeightScreen } from './screens/WeightScreen';
import { ProfileScreen } from './screens/ProfileScreen';

const TABS = [
  { id: 'system', label: 'System', icon: IconSystem },
  { id: 'training', label: 'Entraînement', icon: IconDumbbell },
  { id: 'program', label: 'Programme', icon: IconList },
  { id: 'progress', label: 'Progression', icon: IconChart },
  { id: 'profile', label: 'Profil', icon: IconUser },
] as const;

function tabFor(first: string | undefined) {
  if (!first) return 'system';
  if (['workout', 'summary', 'training'].includes(first)) return 'training';
  if (['program', 'library', 'exercise'].includes(first)) return 'program';
  if (['progress', 'history', 'weight'].includes(first)) return first === 'weight' ? 'progress' : 'progress';
  return first;
}

function BottomNav({ active }: { active: string }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-void/92 backdrop-blur-md safe-bottom" aria-label="Navigation principale">
      <div className="mx-auto grid max-w-xl grid-cols-5">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => go(`/${id}`)} aria-current={active === id ? 'page' : undefined}
            className={cx('relative flex min-h-[62px] flex-col items-center justify-center gap-1 text-[10.5px] font-medium transition-colors',
              active === id ? 'text-volt-glow' : 'text-dim')}>
            {active === id && <span className="absolute top-0 h-0.5 w-10 rounded-full bg-volt shadow-glow" />}
            <Icon size={22} />
            <span className="leading-none">{label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

function UpdateBanner() {
  const { needRefresh: [needRefresh, setNeedRefresh], offlineReady: [offlineReady, setOfflineReady], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // Vérifie les mises à jour toutes les heures quand l'app est ouverte
      if (reg) setInterval(() => { if (navigator.onLine) reg.update().catch(() => {}); }, 60 * 60 * 1000);
    },
  });
  useEffect(() => { if (offlineReady) { const id = setTimeout(() => setOfflineReady(false), 4000); return () => clearTimeout(id); } }, [offlineReady, setOfflineReady]);
  if (!needRefresh && !offlineReady) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-[65] flex justify-center px-3 pt-3 safe-top" role="status">
      <div className="panel-system flex w-full max-w-xl items-center gap-3 px-4 py-3 text-sm animate-rise">
        {needRefresh ? (
          <>
            <span className="flex-1">Mise à jour disponible. Vos données sont conservées.</span>
            <button className="btn-ghost min-h-[40px] px-3 text-sm" onClick={() => setNeedRefresh(false)}>Plus tard</button>
            <button id="sw-update" className="btn-primary min-h-[40px] px-3 text-sm" onClick={() => updateServiceWorker(true)}>Mettre à jour</button>
          </>
        ) : (
          <span className="flex-1 text-ok">Application prête hors ligne.</span>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const route = useRoute();
  const settings = useSettings();

  useEffect(() => {
    ensureSeeded().then(() => { setReady(true); requestPersistentStorage(); })
      .catch((e) => setError(String(e?.message ?? e)));
  }, []);
  useEffect(() => {
    const on = settings?.animations ?? true;
    setAnimationsEnabled(on);
    document.documentElement.classList.toggle('reduce-motion', !on);
  }, [settings?.animations]);

  if (error) return <div className="p-6 text-bad">Impossible d'ouvrir la base locale : {error}</div>;
  if (!ready || !settings) {
    return <div className="grid min-h-screen place-items-center"><div className="sys-title animate-pulse">[ SYSTEM ] initialisation…</div></div>;
  }

  const [first, second, third, fourth] = route.parts;
  let screen: ReactNode;
  switch (first) {
    case 'training': screen = <TrainingScreen />; break;
    case 'workout': screen = <WorkoutScreen id={second} />; break;
    case 'summary': screen = <SummaryScreen id={second} />; break;
    case 'program':
      screen = second && third === 'day' && fourth ? <DayEditor programId={second} dayId={fourth} /> : <ProgramScreen />; break;
    case 'library': screen = <LibraryScreen pick={route.query.get('pick')} />; break;
    case 'exercise': screen = <ExerciseEditor id={second} />; break;
    case 'progress': screen = <ProgressScreen tab={route.query.get('tab')} exercise={route.query.get('ex')} />; break;
    case 'history': screen = <HistoryDetail id={second} />; break;
    case 'weight': screen = <WeightScreen />; break;
    case 'profile': screen = <ProfileScreen />; break;
    default: screen = <SystemScreen />;
  }
  const inWorkout = first === 'workout';

  return (
    <>
      <UpdateBanner />
      <main key={route.path} className={settings.animations ? 'animate-rise' : undefined}>{screen}</main>
      {!inWorkout && <BottomNav active={tabFor(first)} />}
      <ToastHost />
      <LevelUpHost />
    </>
  );
}
