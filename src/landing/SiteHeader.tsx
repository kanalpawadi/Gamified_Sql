import type { MouseEvent, ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { navigate, usePath } from './nav';
import logoImg from '../assets/images/logo.webp';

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
  const path = usePath();
  const signedIn = !!useAuth().session;
  return (
    <header className="lp-header">
      <div className="lp-wrap lp-header-row">
        <Link to="/" className="lp-logo">
          <img src={logoImg} alt="" width={36} height={36} className="lp-logo-mark" />
          <span>SQLQuest<em>ByKP</em></span>
        </Link>
        <nav className="lp-nav" aria-label="Main">
          <Link to="/learn" className={path.startsWith('/learn') ? 'active' : undefined}>Learn</Link>
          {!signedIn && <>
          <Link to="/questions" className={path.startsWith('/questions') ? 'active' : undefined}>Questions</Link>
          <a href="/#domains-heading" onClick={(e) => {
            const el = document.getElementById('domains-heading');
            if (el) { e.preventDefault(); el.scrollIntoView({ behavior: 'smooth' }); }
          }}>Databases</a>
          <a href="/#inside" onClick={(e) => {
            const el = document.getElementById('inside');
            if (el) { e.preventDefault(); el.scrollIntoView({ behavior: 'smooth' }); }
          }}>Features</a>
          </>}
        </nav>
        <div className="lp-header-actions">
          {signedIn ? <Link to="/" className="lp-nav-login">My page</Link> : <>
            <Link to="/login" className="lp-nav-login">Log in</Link>
            <Link to="/login/new" className="lp-btn lp-btn-gold lp-btn-header">
              Start free
            </Link>
          </>}
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="lp-footer">
      <div className="lp-wrap lp-footer-row">
        <span className="lp-footer-brand">SQLQuestByKP</span>
        <span>Free SQL practice for everyone</span>
        <Link to="/privacy">Privacy</Link>
        <Link to="/login/teacher">Teacher login</Link>
      </div>
    </footer>
  );
}
