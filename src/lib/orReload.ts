// A tab opened before a new version went live asks for files that are gone.
// Reload once to pick up the new version instead of showing a blank page.
export function orReload<T>(load: () => Promise<T>): () => Promise<T> {
  return () => load().catch((err) => {
    const last = Number(sessionStorage.getItem('sqlquest-reloaded') ?? 0);
    if (Math.abs(Date.now() - last) < 60_000) throw err;
    sessionStorage.setItem('sqlquest-reloaded', String(Date.now()));
    window.location.reload();
    return new Promise<T>(() => {});
  });
}
