import { useEffect, useState } from 'react';

// Tiny path router for the signed-out pages (/, /questions, /questions/<id>,
// /login). Signed-in users always get their dashboard, whatever the path.
export function navigate(path: string, replace = false) {
  if (path !== window.location.pathname + window.location.search) {
    window.history[replace ? 'replaceState' : 'pushState'](null, '', path);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo(0, 0);
}

/** Goes up on every navigation, so a page can start fresh when its own link is clicked. */
export function useVisit(): number {
  const [visit, setVisit] = useState(0);
  useEffect(() => {
    const bump = () => setVisit((v) => v + 1);
    window.addEventListener('popstate', bump);
    return () => window.removeEventListener('popstate', bump);
  }, []);
  return visit;
}

export function usePath(): string {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const sync = () => setPath(window.location.pathname);
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  return path.replace(/\/+$/, '') || '/';
}
