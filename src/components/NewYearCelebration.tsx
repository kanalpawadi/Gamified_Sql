// New Year greeting for students: fireworks over the page, shown once a day
// from 31 Dec to 7 Jan. It closes on its own, and any click or key skips it.
import { useCallback, useEffect, useRef, useState } from 'react';

const SHOW_MS = 9000;
const FADE_MS = 500;
const COLORS = ['#F2CF5B', '#C9A227', '#FFFFFF', '#8FA6E8', '#F08A7B', '#7CC48D'];

/** The year being welcomed, or null outside 31 Dec – 7 Jan. */
export function newYearFor(d: Date): number | null {
  if (d.getMonth() === 11 && d.getDate() === 31) return d.getFullYear() + 1;
  if (d.getMonth() === 0 && d.getDate() <= 7) return d.getFullYear();
  return null;
}

const seenKey = (userId: string) => `sqlquest-newyear:${userId}`;

function alreadySeenToday(userId: string): boolean {
  try { return localStorage.getItem(seenKey(userId)) === new Date().toDateString(); } catch { return false; }
}

interface Spark { x: number; y: number; vx: number; vy: number; life: number; fade: number; color: string; size: number }
interface Rocket { x: number; y: number; vy: number; targetY: number; color: string }

/** Runs the fireworks on a canvas; returns a stop function. */
function startFireworks(canvas: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  let w = 0;
  let h = 0;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const pick = () => COLORS[Math.floor(Math.random() * COLORS.length)];
  const rockets: Rocket[] = [];
  let sparks: Spark[] = [];
  let nextLaunch = 0;
  let last = performance.now();
  let raf = 0;

  const burst = (x: number, y: number, color: string) => {
    const count = w < 600 ? 45 : 80;
    const power = 130 + Math.random() * 130;
    const second = pick();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const speed = power * (0.35 + Math.random() * 0.65);
      sparks.push({
        x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        life: 1, fade: 0.5 + Math.random() * 0.4,
        color: Math.random() < 0.7 ? color : second, size: 1.4 + Math.random() * 1.6,
      });
    }
  };

  const frame = (t: number) => {
    const dt = Math.min((t - last) / 1000, 0.05);
    last = t;

    if (t >= nextLaunch) {
      rockets.push({
        x: w * (0.1 + Math.random() * 0.8), y: h,
        vy: -h * (0.75 + Math.random() * 0.25), targetY: h * (0.12 + Math.random() * 0.35), color: pick(),
      });
      nextLaunch = t + 300 + Math.random() * 450;
    }

    // Fade the previous frame instead of clearing it, which leaves light trails.
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 9)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';

    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.y += r.vy * dt;
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = r.color;
      ctx.fillRect(r.x - 1.5, r.y, 3, 10);
      if (r.y <= r.targetY) { burst(r.x, r.y, r.color); rockets.splice(i, 1); }
    }

    const drag = Math.pow(0.35, dt);
    for (const s of sparks) {
      s.vx *= drag;
      s.vy = s.vy * drag + 70 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= s.fade * dt;
      if (s.life <= 0) continue;
      ctx.globalAlpha = s.life;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    sparks = sparks.filter((s) => s.life > 0);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
}

export function NewYearCelebration({ userId, name }: { userId: string; name?: string | null }) {
  const [year] = useState(() => newYearFor(new Date()));
  const [phase, setPhase] = useState<'show' | 'leaving' | 'done'>(
    () => (year && !alreadySeenToday(userId) ? 'show' : 'done'),
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const close = useCallback(() => setPhase((p) => (p === 'show' ? 'leaving' : p)), []);

  useEffect(() => {
    if (phase !== 'show') return;
    try { localStorage.setItem(seenKey(userId), new Date().toDateString()); } catch { /* storage blocked */ }
    const timer = window.setTimeout(close, SHOW_MS);
    window.addEventListener('keydown', close);
    return () => { window.clearTimeout(timer); window.removeEventListener('keydown', close); };
  }, [phase, userId, close]);

  useEffect(() => {
    if (phase !== 'leaving') return;
    const timer = window.setTimeout(() => setPhase('done'), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const visible = phase !== 'done';
  useEffect(() => {
    if (!visible || !canvasRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    return startFireworks(canvasRef.current);
  }, [visible]);

  if (!visible || !year) return null;
  const firstName = name?.trim().split(/\s+/)[0];

  return (
    <div className={`ny-overlay ${phase === 'leaving' ? 'ny-leaving' : ''}`} onClick={close}>
      <canvas ref={canvasRef} className="ny-canvas" aria-hidden />
      <div className="ny-message" role="status">
        <p className="ny-hello">Happy New Year{firstName ? `, ${firstName}` : ''}!</p>
        <p className="ny-year" aria-label={String(year)}>
          {String(year).split('').map((d, i) => (
            <span key={i} aria-hidden style={{ animationDelay: `${0.35 + i * 0.14}s` }}>{d}</span>
          ))}
        </p>
        <p className="ny-sql" aria-hidden>
          UPDATE you SET skills = skills + 1 WHERE year = {year};
        </p>
        <button type="button" className="btn btn-gold btn-sm ny-btn" onClick={close}>Start learning</button>
      </div>
    </div>
  );
}
