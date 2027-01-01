import type { MouseEvent, ReactNode } from 'react';
import { navigate } from './nav';

/** In-app link: normal clicks stay in the app, Ctrl/middle click opens a tab. */
export function Link({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to);
  };
  return <a href={to} className={className} onClick={onClick}>{children}</a>;
}

export function SiteHeader() {
  return (
    <header className="lp-header">
      <div className="lp-wrap lp-header-row">
        <Link to="/" className="lp-logo">SQLQuestByKP</Link>
        <nav className="lp-nav" aria-label="Main">
          <Link to="/questions">Questions</Link>
          <a href="/#inside" onClick={(e) => {
            const el = document.getElementById('inside');
            if (el) { e.preventDefault(); el.scrollIntoView(); }
          }}>What’s inside</a>
        </nav>
        <Link to="/login" className="lp-btn lp-btn-gold">Log in</Link>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="lp-footer">
      <div className="lp-wrap lp-footer-row">
        <span>SQLQuestByKP</span>
        <span>Free SQL practice for everyone</span>
        <Link to="/privacy">Privacy</Link>
        <Link to="/login/teacher">Teacher login</Link>
      </div>
    </footer>
  );
}
