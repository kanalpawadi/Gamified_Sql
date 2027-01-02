declare global {
  interface Window { repairFiles?: () => Promise<boolean> }
}

// A tab opened before a new version went live asks for files that are gone.
// Reload once (see repairFiles in index.html) to pick up the new version
// instead of showing a blank page.
export function orReload<T>(load: () => Promise<T>): () => Promise<T> {
  return () => load().catch(async (err) => {
    if (!(await window.repairFiles?.())) throw err;
    return new Promise<T>(() => {});
  });
}
