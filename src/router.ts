import { useEffect, useState } from 'react';

/** Routeur par hash : aucune configuration serveur, compatible hors ligne et GitHub Pages. */
export function parseHash(hash = location.hash) {
  const raw = hash.replace(/^#/, '') || '/system';
  const [path, query = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  return { path, parts, query: new URLSearchParams(query) };
}

export function useRoute() {
  const [route, setRoute] = useState(() => parseHash());
  useEffect(() => {
    const on = () => { setRoute(parseHash()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function go(path: string, replace = false) {
  const h = `#${path}`;
  if (replace) location.replace(h);
  else location.hash = h;
}

export function back(fallback = '/system') {
  if (history.length > 1) history.back();
  else go(fallback, true);
}
