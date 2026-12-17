import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconBack, IconX } from './icons';
import { back } from '../router';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

export function Screen({ title, sys, onBack, action, children }: { title: string; sys?: string; onBack?: boolean | (() => void); action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-28 safe-top">
      <header className="sticky top-0 z-20 -mx-4 mb-3 flex items-center gap-2 bg-void/85 px-4 pb-3 pt-4 backdrop-blur-md">
        {onBack && (
          <button aria-label="Retour" className="-ml-2 grid h-11 w-11 place-items-center rounded-xl text-mute active:bg-raised"
            onClick={() => (typeof onBack === 'function' ? onBack() : back())}>
            <IconBack />
          </button>
        )}
        <div className="min-w-0 flex-1">
          {sys && <div className="sys-title">{sys}</div>}
          <h1 className="truncate text-xl font-bold tracking-tight">{title}</h1>
        </div>
        {action}
      </header>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

export function Card({ children, className, system, onClick }: { children: ReactNode; className?: string; system?: boolean; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={cx(system ? 'panel-system' : 'panel', 'block w-full p-4 text-left', onClick && 'transition active:scale-[.99]', className)}>
      {children}
    </Tag>
  );
}

export function ProgressBar({ value, className, thin, glow = true }: { value: number; className?: string; thin?: boolean; glow?: boolean }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className={cx('w-full overflow-hidden rounded-full bg-raised', thin ? 'h-1.5' : 'h-2.5', className)}
      role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
      <div className={cx('h-full rounded-full transition-[width] duration-500', glow ? 'xp-bar' : 'bg-volt')} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Stat({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: ReactNode; accent?: boolean }) {
  return (
    <div className="panel p-3">
      <div className="label">{label}</div>
      <div className={cx('mt-1 text-xl font-bold tabular-nums', accent && 'text-volt-glow')}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-mute">{sub}</div>}
    </div>
  );
}

export function Empty({ title, text, action, icon }: { title: string; text?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="panel flex flex-col items-center px-6 py-10 text-center">
      {icon && <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl border border-volt/30 bg-volt/10 text-volt-glow">{icon}</div>}
      <div className="font-semibold">{title}</div>
      {text && <p className="mt-1 max-w-xs text-sm text-mute">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, size = 'md' }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; size?: 'sm' | 'md' }) {
  return (
    <div className="flex rounded-xl border border-line bg-base p-1" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={o.value === value} onClick={() => onChange(o.value)}
          className={cx('flex-1 rounded-lg font-semibold transition', size === 'sm' ? 'min-h-[36px] px-2 text-xs' : 'min-h-[42px] px-3 text-sm',
            o.value === value ? 'bg-volt/15 text-volt-glow ring-1 ring-volt/40' : 'text-mute')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3">
      <span>
        <span className="block text-[15px]">{label}</span>
        {hint && <span className="block text-xs text-mute">{hint}</span>}
      </span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
        className={cx('relative h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-volt' : 'bg-line')}>
        <span className={cx('absolute top-1 h-5 w-5 rounded-full bg-white transition-all', checked ? 'left-6' : 'left-1')} />
      </button>
    </label>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label mb-1.5 block">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-dim">{hint}</span>}
    </label>
  );
}

/** Feuille modale ancrée en bas (consultation sans quitter l'écran). */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', esc); };
  }, [open, onClose]);
  if (!open) return null;
  // Portail vers <body> : la feuille passe toujours au-dessus de la navigation
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm animate-rise" onClick={onClose} />
      <div className="panel-system relative flex max-h-[90vh] w-full max-w-xl flex-col rounded-b-none animate-rise safe-bottom">
        <div className="flex items-center gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0 flex-1 font-semibold">{title}</div>
          <button aria-label="Fermer" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl text-mute active:bg-raised"><IconX /></button>
        </div>
        <div className="overflow-y-auto px-4 py-4">{children}</div>
        {footer && <div className="border-t border-line px-4 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Confirm({ open, title, text, confirmLabel = 'Confirmer', danger, onConfirm, onCancel, children, busy }: {
  open: boolean; title: string; text?: ReactNode; confirmLabel?: string; danger?: boolean; busy?: boolean;
  onConfirm: () => void; onCancel: () => void; children?: ReactNode;
}) {
  return (
    <Sheet open={open} onClose={onCancel} title={title}
      footer={<div className="grid grid-cols-2 gap-2">
        <button className="btn-ghost" onClick={onCancel}>Annuler</button>
        <button className={danger ? 'btn-danger' : 'btn-primary'} disabled={busy} onClick={onConfirm}>{confirmLabel}</button>
      </div>}>
      {text && <div className="text-sm text-mute">{text}</div>}
      {children}
    </Sheet>
  );
}

let toastSet: ((t: { id: number; text: string; tone?: 'ok' | 'bad' } | null) => void) | null = null;
export function toast(text: string, tone?: 'ok' | 'bad') {
  toastSet?.({ id: Date.now(), text, tone });
}
export function ToastHost() {
  const [t, setT] = useState<{ id: number; text: string; tone?: 'ok' | 'bad' } | null>(null);
  const timer = useRef<number>();
  useEffect(() => { toastSet = setT; return () => { toastSet = null; }; }, []);
  useEffect(() => {
    if (!t) return;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setT(null), 2600);
  }, [t]);
  if (!t) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4" role="status">
      <div key={t.id} className={cx('panel-system animate-rise px-4 py-3 text-sm font-medium',
        t.tone === 'bad' && 'border-bad/50 text-bad', t.tone === 'ok' && 'text-ok')}>{t.text}</div>
    </div>
  );
}

/** Champ numérique tolérant la virgule. */
export function NumInput({ value, onChange, placeholder, decimal = true, className, ariaLabel, muted }: {
  value: string; onChange: (v: string) => void; placeholder?: string; decimal?: boolean; className?: string; ariaLabel?: string; muted?: boolean;
}) {
  return (
    <input value={value} placeholder={placeholder} aria-label={ariaLabel}
      inputMode={decimal ? 'decimal' : 'numeric'} enterKeyHint="next" autoComplete="off"
      onChange={(e) => onChange(e.target.value.replace(/[^0-9.,]/g, ''))}
      onFocus={(e) => e.target.select()}
      className={cx('field h-12 px-2 text-center text-lg font-semibold tabular-nums', muted && 'text-dim', className)} />
  );
}

export function Stepper({ value, onChange, min = 0, max = 99, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string }) {
  return (
    <div className="flex items-center rounded-xl border border-line bg-base" aria-label={label}>
      <button type="button" aria-label={`${label} moins`} className="grid h-11 w-10 place-items-center text-mute active:text-ink" onClick={() => onChange(Math.max(min, value - 1))}>−</button>
      <span className="w-8 text-center font-semibold tabular-nums">{value}</span>
      <button type="button" aria-label={`${label} plus`} className="grid h-11 w-10 place-items-center text-mute active:text-ink" onClick={() => onChange(Math.min(max, value + 1))}>+</button>
    </div>
  );
}

export function RankBadge({ rank, size = 'md' }: { rank: string; size?: 'sm' | 'md' | 'lg' }) {
  const s = size === 'lg' ? 'h-16 w-16 text-3xl' : size === 'sm' ? 'h-8 w-8 text-sm' : 'h-12 w-12 text-xl';
  return (
    <div className={cx('relative grid shrink-0 place-items-center font-mono font-bold text-volt-glow', s)} aria-label={`Rang ${rank}`}>
      <svg viewBox="0 0 48 48" className="absolute inset-0 h-full w-full" aria-hidden>
        <path d="M24 2l19 11v22L24 46 5 35V13z" fill="rgba(47,124,246,.12)" stroke="rgba(108,188,255,.7)" strokeWidth="1.5" />
      </svg>
      <span className="relative">{rank}</span>
    </div>
  );
}
