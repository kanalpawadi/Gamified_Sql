import { useEffect } from 'react';

// Title, description and main address of each page, for the browser tab and for Google.
export function usePageInfo(path: string, title: string, description: string) {
  useEffect(() => {
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
    const link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]') ?? document.createElement('link');
    link.rel = 'canonical';
    link.href = 'https://sqlquestbykp.in' + path; // also when opened on the old vercel.app address
    document.head.append(link);
    return () => link.remove();
  }, [path, title, description]);
}
