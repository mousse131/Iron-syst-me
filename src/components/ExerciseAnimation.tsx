import { useEffect, useMemo, useRef, useState } from 'react';
import { phase, renderFrame } from '../anim/engine';
import { exerciseAnimation } from '../anim/exercises';

const reducedMotion = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion'));

/**
 * Illustration originale d'un exercice (SVG). `animate` : boucle du mouvement ;
 * sinon image fixe (vignettes). Renvoie null si l'exercice n'a pas d'illustration.
 */
export function ExerciseAnimation({ id, animate = false, className, still = 0.85 }: { id: string; animate?: boolean; className?: string; still?: number }) {
  const def = exerciseAnimation(id);
  const [k, setK] = useState(animate ? 0 : still);
  const ref = useRef<SVGSVGElement>(null);
  const staticSvg = useMemo(() => (def ? renderFrame(def, still) : ''), [def, still]);

  useEffect(() => {
    if (!def || !animate || reducedMotion()) { setK(still); return; }
    let raf = 0;
    let visible = true;
    const io = 'IntersectionObserver' in window && ref.current
      ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; })
      : null;
    if (io && ref.current) io.observe(ref.current);
    const t0 = performance.now();
    const loop = (now: number) => {
      if (visible && document.visibilityState === 'visible') setK(phase(now - t0, 2800, def.hold ?? 0.22));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); io?.disconnect(); };
  }, [def, animate, still]);

  if (!def) return null;
  const html = animate ? renderFrame(def, k) : staticSvg;
  return (
    <svg ref={ref} viewBox="0 6 200 150" className={className} role="img" aria-label="Illustration du mouvement"
      dangerouslySetInnerHTML={{ __html: html }} />
  );
}

export const hasAnimation = (id: string) => !!exerciseAnimation(id);
