import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, type MotionStyle } from 'framer-motion';
import { DriftingClouds } from '../forest/Ambient';

/**
 * Retro-desktop building blocks: the wavy wallpaper, rounded ink windows with
 * two-dot title bars, system meters, desktop icons, and the riso-print
 * landscape every tree stands in.
 */

function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

const INK = '#1E1E1C';

// ── Wallpaper ────────────────────────────────────────────────────────────────
/** Cream desktop with sweeping teal waves. Fills its positioned parent. */
export function Wallpaper({ className }: { className?: string }) {
  return (
    <svg className={cx('absolute inset-0 w-full h-full pointer-events-none', className)} viewBox="0 0 1000 700" preserveAspectRatio="none" aria-hidden>
      <rect width="1000" height="700" fill="#F1E9D8" />
      <path d="M-40 150 C 180 60, 330 300, 590 210 S 880 40, 1040 120 L1040 330 C 860 250, 720 440, 460 410 S 110 300, -40 380 Z" fill="#A8D5D3" />
      <path d="M-40 580 C 160 500, 360 660, 610 570 S 900 450, 1040 520 L1040 740 L-40 740 Z" fill="#A8D5D3" />
      <path d="M720 -20 C 770 70, 900 100, 1040 50 L1040 -20 Z" fill="#A8D5D3" />
    </svg>
  );
}

// ── Window ───────────────────────────────────────────────────────────────────
interface WindowProps {
  title?: ReactNode;
  /** Right side of the title bar. */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Delay for the pop-in, so windows open one after another. */
  delay?: number;
  style?: CSSProperties;
  id?: string;
}

/** A desktop window: rounded ink frame, two dots, centred title, hard shadow. */
export function Window({ title, actions, children, className, bodyClassName, delay = 0, style, id }: WindowProps) {
  return (
    <motion.section
      id={id}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay, ease: [0.22, 1, 0.36, 1] }}
      className={cx('ff-window', className)}
      style={style as MotionStyle}
    >
      <TitleBar title={title} actions={actions} />
      <div className={cx('flex-1 min-h-0', bodyClassName)}>{children}</div>
    </motion.section>
  );
}

export function TitleBar({ title, actions, onClose }: { title?: ReactNode; actions?: ReactNode; onClose?: () => void }) {
  return (
    <div className="ff-titlebar">
      <div className="flex items-center gap-1.5">
        {onClose ? (
          <button onClick={onClose} className="ff-titlebar-dot hover:bg-orange transition-colors" aria-label="Close" data-close />
        ) : (
          <span className="ff-titlebar-dot" />
        )}
        <span className="ff-titlebar-dot" />
      </div>
      <div className="absolute left-[60px] right-[60px] text-center truncate ff-display text-[12px] sm:text-[13px] pointer-events-none">{title}</div>
      <div className="ml-auto flex items-center gap-2 relative">{actions}</div>
    </div>
  );
}

// ── Meter ────────────────────────────────────────────────────────────────────
/** A system-monitor bar ("vol / cpu / ram"): label, rounded pill, flat fill. */
export function Meter({ label, value, color = '#A8D5D3', right, title }: { label: string; value: number; color?: string; right?: ReactNode; title?: string }) {
  const pct = Math.max(0, Math.min(1, value));
  return (
    <div className="grid grid-cols-[52px_1fr_auto] items-center gap-2.5" title={title}>
      <span className="ff-display text-[13px]">{label}</span>
      <div className="ff-meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)} aria-label={label}>
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ background: color, borderRight: pct > 0 && pct < 1 ? `2px solid ${INK}` : undefined }}
          initial={{ width: 0 }}
          animate={{ width: `${pct * 100}%` }}
          transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      {right !== undefined ? <span className="ff-display text-[11px] tabular-nums w-10 text-right">{right}</span> : <span />}
    </div>
  );
}

// ── Clock ────────────────────────────────────────────────────────────────────
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function clockText(d: Date) {
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function dateText(d: Date) {
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

// ── Retro icons ──────────────────────────────────────────────────────────────
// Chunky outlined desktop icons: cream fill, ink line, a teal accent.
const ic = { stroke: INK, strokeWidth: 2.6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

export function IconComputer({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <rect x="6" y="5" width="36" height="28" rx="4" fill="#F7F0E3" {...ic} />
      <rect x="11" y="10" width="26" height="18" rx="2" fill="#A8D5D3" {...ic} strokeWidth={2} />
      <path d="M22 26 L22 22 M22 22 C 17 22 17 16 20.5 16 C 21 13 26 13 26.5 16 C 30 16 30 22 25 22 Z" fill="#9DB36E" {...ic} strokeWidth={1.8} />
      <path d="M17 33 L15 41 L33 41 L31 33" fill="#F7F0E3" {...ic} />
      <path d="M12 43 L36 43" {...ic} />
    </svg>
  );
}

export function IconFolder({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <path d="M5 14 L5 39 C5 40.5 6 41.5 7.5 41.5 L40.5 41.5 C42 41.5 43 40.5 43 39 L43 17 C43 15.5 42 14.5 40.5 14.5 L22 14.5 L18.5 9.5 L7.5 9.5 C6 9.5 5 10.5 5 12 Z" fill="#F7F0E3" {...ic} />
      <path d="M11 20 L37 16 L38 26" fill="#FCF8F0" {...ic} strokeWidth={2} />
      <path d="M13 23 L35 20" {...ic} strokeWidth={1.6} />
      <path d="M5 22 L43 22 L40 41.5 L8 41.5 Z" fill="#A8D5D3" {...ic} />
    </svg>
  );
}

export function IconGlobe({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <circle cx="24" cy="24" r="17" fill="#A8D5D3" {...ic} />
      <path d="M13 17 C 17 18 18 13 22 14 C 25 15 23 20 27 21 C 30 22 30 27 26 29 C 23 31 25 36 21 38 C 17 34 18 30 14 28 C 10 26 10 20 13 17 Z" fill="#9DB36E" {...ic} strokeWidth={1.8} />
      <path d="M30 10 C 33 12 35 10 37 13" fill="none" {...ic} strokeWidth={1.8} />
      <path d="M8 30 C 18 36, 34 36, 44 24" fill="none" {...ic} strokeWidth={2} />
    </svg>
  );
}

export function IconBag({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <path d="M9 15 L39 15 L36 43 L12 43 Z" fill="#F7F0E3" {...ic} />
      <path d="M9 15 L13 8 L35 8 L39 15" fill="#A8D5D3" {...ic} />
      <circle cx="24" cy="29" r="7" fill="none" {...ic} strokeWidth={2} />
      <circle cx="21.5" cy="27.5" r="1" fill={INK} />
      <circle cx="26.5" cy="27.5" r="1" fill={INK} />
      <path d="M21 31 C 22.5 32.6 25.5 32.6 27 31" fill="none" {...ic} strokeWidth={1.6} />
    </svg>
  );
}

export function IconPeople({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <circle cx="17" cy="16" r="6" fill="#F4BFA2" {...ic} />
      <circle cx="32" cy="18" r="5.5" fill="#A8D5D3" {...ic} />
      <path d="M5 40 C 5 30, 11 25, 17 25 C 23 25, 29 30, 29 40 Z" fill="#F7F0E3" {...ic} />
      <path d="M26 27 C 28 25.5, 30 25, 32 25 C 38 25, 43 30, 43 38 L30 38" fill="#F7F0E3" {...ic} />
    </svg>
  );
}

export function IconTrophy({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <path d="M14 8 L34 8 L34 20 C34 26 29.5 30 24 30 C18.5 30 14 26 14 20 Z" fill="#EAB43E" {...ic} />
      <path d="M14 12 C 6 12 6 22 14 22 M34 12 C 42 12 42 22 34 22" fill="none" {...ic} />
      <path d="M24 30 L24 36 M16 42 L32 42 L30 36 L18 36 Z" fill="#F7F0E3" {...ic} />
      <path d="M20 14 L20 20" {...ic} strokeWidth={2} stroke="#F7DA7C" />
    </svg>
  );
}

export function IconCalendar({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <rect x="6" y="9" width="36" height="32" rx="4" fill="#F7F0E3" {...ic} />
      <path d="M6 18 L42 18" {...ic} />
      <rect x="6" y="9" width="36" height="9" rx="4" fill="#EE7B4E" {...ic} />
      <path d="M15 5 L15 12 M33 5 L33 12" {...ic} />
      {[[13, 24], [21, 24], [29, 24], [13, 32], [21, 32]].map(([x, y], i) => (
        <rect key={i} x={x} y={y} width="5" height="5" rx="1.2" fill={i === 4 ? '#9DB36E' : '#A8D5D3'} stroke={INK} strokeWidth={1.4} />
      ))}
    </svg>
  );
}

export function IconSprout({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <path d="M8 40 C 12 33, 36 33, 40 40 Z" fill="#9DB36E" {...ic} />
      <path d="M24 36 C 24 30 23 26 24 20" fill="none" {...ic} strokeWidth={3} />
      <path d="M24 24 C 16 25 11 19 12 12 C 19 12 24 17 24 24 Z" fill="#A6C877" {...ic} />
      <path d="M24 21 C 30 22 36 17 36 10 C 29 10 24 14 24 21 Z" fill="#6F9E4E" {...ic} />
    </svg>
  );
}

/** A clickable desktop shortcut: big icon over a mono label. */
export function DesktopIcon({ to, label, icon, onClick, active, onPreload }: { to?: string; label: string; icon: ReactNode; onClick?: () => void; active?: boolean; onPreload?: () => void }) {
  const body = (
    <>
      <span className={cx('p-1.5 rounded-box transition-colors', active ? 'bg-teal/70' : 'group-hover:bg-teal/40')}>{icon}</span>
      <span className={cx('ff-display text-[12px] font-bold px-1.5 rounded', active && 'bg-ink text-cream')}>{label}</span>
    </>
  );
  const cls = 'group flex flex-col items-center gap-1 w-[88px] text-center select-none';
  return to ? (
    <Link to={to} className={cls} aria-label={label} onMouseEnter={onPreload} onFocus={onPreload} onTouchStart={onPreload}>
      {body}
    </Link>
  ) : (
    <button onClick={onClick} className={cls} aria-label={label}>
      {body}
    </button>
  );
}

// ── Riso landscape ───────────────────────────────────────────────────────────
function rnd(i: number, seed: number) {
  const v = Math.sin(i * 91.17 + seed * 17.31) * 43758.5453;
  return v - Math.floor(v);
}

/** A bumpy top edge from x0 to x1 around baseline y, closed down to `bottom`. */
function bumpyBand(x0: number, x1: number, y: number, amp: number, step: number, seed: number, bottom: number) {
  let d = `M${x0} ${bottom} L${x0} ${y}`;
  let x = x0;
  let i = 0;
  while (x < x1) {
    const w = step * (0.7 + rnd(i, seed) * 0.8);
    const h = amp * (0.5 + rnd(i + 50, seed));
    const nx = Math.min(x1, x + w);
    d += ` Q${(x + nx) / 2} ${y - h * 1.9} ${nx} ${y - (rnd(i + 90, seed) - 0.5) * amp * 0.4}`;
    x = nx;
    i++;
  }
  return d + ` L${x1} ${bottom} Z`;
}

const CLOUD_BANK = bumpyBand(-40, 840, 300, 26, 70, 3, 520);
const CLOUD_BANK_2 = bumpyBand(380, 840, 258, 30, 80, 8, 520);
const BUSHES = bumpyBand(-40, 840, 402, 9, 22, 5, 520);
const BUSHES_R = bumpyBand(430, 840, 392, 11, 20, 11, 520);

export interface LandscapeProps {
  children?: ReactNode;
  className?: string;
  /** Show drifting clouds in the sky. */
  clouds?: boolean;
  /** A distant blue tree on the left, like a riso poster. */
  accentTree?: boolean;
  /** Where (0–1 of the height) the field starts. */
  style?: CSSProperties;
  /** Warmer, golden-hour sky. */
  golden?: boolean;
}

/**
 * A riso-print countryside: flat blue sky, cream cloud banks with sky-blue
 * streaks, an orange hedge and a striped green field. Children render on top,
 * so trees can stand in the field.
 */
export function Landscape({ children, className, clouds = true, accentTree = false, style, golden = false }: LandscapeProps) {
  const uid = useId().replace(/:/g, '');
  const sky = golden ? '#F0C77A' : '#6FA3DA';
  const streak = golden ? '#E9A94D' : '#6FA3DA';
  return (
    <div className={cx(/\b(absolute|fixed)\b/.test(className ?? '') ? '' : 'relative', 'overflow-hidden isolate', className)} style={{ background: sky, ...style }}>
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 800 500" preserveAspectRatio="xMidYMax slice" aria-hidden>
        <defs>
          <filter id={`g${uid}`} x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="4" />
            <feColorMatrix values="0 0 0 0 0.1  0 0 0 0 0.08  0 0 0 0 0.05  0 0 0 0.9 0" />
            <feComposite in2="SourceGraphic" operator="in" />
          </filter>
        </defs>
        <rect width="800" height="500" fill={sky} />
        {/* Cloud banks with sky streaks cut through them */}
        <path d={CLOUD_BANK_2} fill="#F7F0E3" />
        <path d={CLOUD_BANK} fill="#F7F0E3" />
        {[[70, 332, 150], [240, 318, 110], [520, 300, 170], [610, 336, 120], [120, 360, 90]].map(([x, y, w], i) => (
          <path key={i} d={`M${x} ${y} L${x + w} ${y - 4}`} stroke={streak} strokeWidth={i % 2 ? 7 : 9} strokeLinecap="round" />
        ))}
        {/* Hedge */}
        <path d={BUSHES} fill="#EE7B4E" />
        <path d={BUSHES_R} fill="#EE7B4E" />
        {accentTree && (
          <g>
            <path d="M238 412 L241 360 L247 360 L251 412 Z" fill={golden ? '#B5822E' : '#3F79BE'} />
            <path d={bumpyBand(190, 300, 360, 10, 14, 21, 380)} fill={golden ? '#C9923A' : '#5A8FD0'} />
            <path d="M198 368 C 180 330, 210 290, 244 292 C 280 290, 308 330, 292 368 Z" fill={golden ? '#C9923A' : '#5A8FD0'} />
          </g>
        )}
        {/* Field */}
        <path d="M-40 412 C 160 398, 420 402, 840 408 L840 520 L-40 520 Z" fill="#9DB36E" />
        {[
          'M-20 432 C 180 420, 460 424, 820 430',
          'M-20 456 C 200 440, 420 446, 820 452',
          'M-20 486 C 160 466, 480 470, 820 480',
          'M300 520 C 360 470, 470 440, 620 424',
          'M470 520 C 540 480, 640 452, 820 440',
          'M-20 506 C 100 488, 180 474, 260 470',
        ].map((d, i) => (
          <path key={i} d={d} stroke="#EFE7CB" strokeWidth={i < 3 ? 4 : 5} fill="none" strokeLinecap="round" opacity={0.9} />
        ))}
        <rect width="800" height="500" filter={`url(#g${uid})`} opacity={0.22} style={{ mixBlendMode: 'multiply' }} />
      </svg>
      {clouds && <DriftingClouds top="6%" />}
      <div className="relative h-full">{children}</div>
    </div>
  );
}

// ── Standalone desktop screen ────────────────────────────────────────────────
/** A full-screen desktop (frame + wallpaper) with content centred on it. */
export function DesktopScreen({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="min-h-[100dvh] h-[100dvh] bg-paper md:p-2.5">
      <div className="relative h-full overflow-y-auto md:rounded-[22px] md:border-[3px] md:border-ink">
        <Wallpaper className="fixed md:absolute" />
        <div className={cx('relative min-h-full flex flex-col items-center justify-center px-4 py-10', className)}>{children}</div>
      </div>
    </div>
  );
}
