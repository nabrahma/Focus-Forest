import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, animate, motion, useInView } from 'framer-motion';
import { X } from 'lucide-react';
import { TitleBar } from '../retro';

/**
 * FocusForest UI kit — retro-desktop primitives shared by every page.
 * Visual rules live in index.css (.ff-*); these components add behaviour.
 */

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

// ── Button ────────────────────────────────────────────────────────────────────
type ButtonVariant = 'primary' | 'secondary' | 'gold' | 'danger' | 'dark';
type ButtonSize = 'sm' | 'md' | 'lg';

// Literal class names — Tailwind only keeps component classes it can see
// verbatim in source, so these must not be built with template strings.
const BTN_VARIANT: Record<ButtonVariant, string> = {
  primary: 'ff-btn-primary',
  secondary: 'ff-btn-secondary',
  gold: 'ff-btn-gold',
  danger: 'ff-btn-danger',
  dark: 'ff-btn-dark',
};
const BTN_SIZE: Record<ButtonSize, string> = { sm: 'ff-btn-sm', md: 'ff-btn-md', lg: 'ff-btn-lg' };

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon, block, className, children, disabled, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      className={cx('ff-btn', BTN_VARIANT[variant], BTN_SIZE[size], block && 'w-full', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  );
});

export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="animate-spin" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" fill="none" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

// ── Card ──────────────────────────────────────────────────────────────────────
interface CardProps extends HTMLAttributes<HTMLDivElement> {
  flat?: boolean;
  large?: boolean;
  padded?: boolean;
}

export function Card({ flat, large, padded = true, className, children, ...rest }: CardProps) {
  return (
    <div className={cx(flat ? 'ff-card-flat' : 'ff-card', large && 'ff-card-lg', padded && 'p-4 md:p-5', className)} {...rest}>
      {children}
    </div>
  );
}

export function SectionHeader({ title, right, className }: { title: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-center justify-between gap-4 mb-4', className)}>
      <h2 className="ff-h2">{title}</h2>
      {right && <div className="flex items-center gap-2 shrink-0">{right}</div>}
    </div>
  );
}

// ── Animated number ──────────────────────────────────────────────────────────
/** Counts up from 0 the first time it scrolls into view, and tweens on change. */
export function CountUp({ value, decimals = 0, suffix = '', duration = 1.1 }: { value: number; decimals?: number; suffix?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const from = useRef(0);
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const controls = animate(from.current, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: v => setDisplay(v),
    });
    from.current = value;
    return () => controls.stop();
  }, [inView, value, duration]);

  return (
    <span ref={ref} className="tabular-nums">
      {display.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {suffix}
    </span>
  );
}

// ── Stat tile ─────────────────────────────────────────────────────────────────
type StatAccent = 'none' | 'teal' | 'gold' | 'peach' | 'sage' | 'green';
const STAT_BG: Record<StatAccent, string | undefined> = {
  none: undefined,
  teal: 'var(--teal)',
  gold: 'var(--mustard-soft)',
  peach: 'var(--orange-soft)',
  sage: 'var(--sage-soft)',
  green: 'var(--sage-soft)',
};

interface StatTileProps {
  label: string;
  value: number;
  suffix?: string;
  decimals?: number;
  accent?: StatAccent;
  hint?: ReactNode;
  icon?: ReactNode;
  className?: string;
  compact?: boolean;
}

/** Long numbers ("18,240") step down in size so they never overflow a tile. */
function statSize(value: number, suffix = '', compact?: boolean) {
  const len = Math.round(value).toLocaleString().length + suffix.length;
  if (compact) return len >= 6 ? 'text-[20px] md:text-[22px]' : 'text-[24px] md:text-[28px]';
  if (len >= 7) return 'text-[24px] md:text-[28px]';
  if (len >= 5) return 'text-[28px] md:text-[34px]';
  return 'text-[32px] md:text-[40px]';
}

export function StatTile({ label, value, suffix, decimals, accent = 'none', hint, icon, className, compact }: StatTileProps) {
  return (
    <div
      className={cx('ff-tile relative !items-start !text-left overflow-hidden', compact ? 'px-3.5 py-3' : 'px-4 py-4', className)}
      style={{ background: STAT_BG[accent] }}
    >
      {icon && <div className="absolute top-3 right-3 text-ink/50">{icon}</div>}
      <div className="ff-label !text-ink/70">{label}</div>
      <div className={cx('ff-display font-bold leading-none whitespace-nowrap', compact ? 'mt-2' : 'mt-3', statSize(value, suffix, compact))}>
        <CountUp value={value} suffix={suffix} decimals={decimals} />
      </div>
      {hint && <div className="text-[11px] mt-1.5 text-ink/60">{hint}</div>}
    </div>
  );
}

// ── Chip / pill tag ──────────────────────────────────────────────────────────
type ChipTone = 'neutral' | 'green' | 'mint' | 'gold' | 'red' | 'dark' | 'teal' | 'sky';
const CHIP_TONE: Record<ChipTone, string> = {
  neutral: 'bg-panel text-ink',
  green: 'bg-sage text-ink',
  mint: 'bg-sage-soft text-ink',
  gold: 'bg-mustard-soft text-ink',
  red: 'bg-orange-soft text-ink',
  dark: 'bg-ink text-cream',
  teal: 'bg-teal text-ink',
  sky: 'bg-sky text-ink',
};

export function Chip({ tone = 'neutral', className, children, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: ChipTone }) {
  return (
    <span className={cx('ff-chip', CHIP_TONE[tone], className)} {...rest}>
      {children}
    </span>
  );
}

// ── Form fields ───────────────────────────────────────────────────────────────
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input(
  { invalid, className, ...rest },
  ref
) {
  return <input ref={ref} className={cx('ff-input', className)} aria-invalid={invalid || undefined} {...rest} />;
});

export function Field({ label, error, hint, htmlFor, children, right }: { label: string; error?: string; hint?: ReactNode; htmlFor?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={htmlFor} className="ff-label !text-ink">
          {label}
        </label>
        {right}
      </div>
      {children}
      <AnimatePresence initial={false}>
        {error ? (
          <motion.p key="err" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-[12px] font-semibold text-[#B23A20] pt-1" role="alert">
            {error}
          </motion.p>
        ) : hint ? (
          <p className="text-[12px] text-ink/55 pt-1">{hint}</p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

// ── Segmented control ─────────────────────────────────────────────────────────
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  className,
  layoutId,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
  className?: string;
  layoutId: string;
}) {
  return (
    <div className={cx('inline-flex border-[2.5px] border-ink rounded-box bg-panel p-1 gap-1 shadow-neo-sm', className)} role="tablist">
      {options.map(o => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cx(
              'relative ff-display font-bold whitespace-nowrap rounded-md transition-colors',
              size === 'sm' ? 'h-7 px-2.5 text-[11px]' : 'h-8 px-3.5 text-[12px]',
              active ? 'text-ink' : 'text-ink/60 hover:text-ink'
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 bg-teal border-2 border-ink rounded-md"
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ── Avatar ────────────────────────────────────────────────────────────────────
const AVATAR_BG = ['#A8D5D3', '#F4BFA2', '#F8E4AE', '#DCE6C4', '#B9D2EE'];

export function initialsOf(name?: string | null) {
  return (name || '?').trim().split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase();
}

export function Avatar({ name, url, size = 40, ring }: { name?: string | null; url?: string | null; size?: number; ring?: boolean }) {
  const [failed, setFailed] = useState(false);
  const hue = (name || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_BG.length;
  return (
    <span
      className={cx('inline-flex items-center justify-center shrink-0 border-[2.5px] border-ink rounded-full overflow-hidden ff-display font-bold', ring && 'ring-[2.5px] ring-orange ring-offset-2 ring-offset-cream')}
      style={{ width: size, height: size, background: AVATAR_BG[hue], fontSize: Math.max(10, size * 0.34) }}
      aria-hidden
    >
      {url && !failed ? <img src={url} alt="" className="w-full h-full object-cover" onError={() => setFailed(true)} /> : initialsOf(name)}
    </span>
  );
}

// ── Progress bar ─────────────────────────────────────────────────────────────
/** Segmented pill bar — one segment per tree stage. */
export function StageBar({ value, max = 4, projected, golden }: { value: number; max?: number; projected?: number; golden?: boolean }) {
  return (
    <div className="flex gap-1.5 w-full" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)}>
      {Array.from({ length: max }, (_, i) => {
        const fill = Math.max(0, Math.min(1, value - i));
        const ghost = projected !== undefined ? Math.max(0, Math.min(1, projected - i)) : 0;
        return (
          <div key={i} className="relative h-4 flex-1 border-2 border-ink rounded-full bg-panel overflow-hidden">
            {ghost > fill && (
              <motion.div
                className="absolute inset-y-0 left-0 ff-hatch ff-ring-breathe"
                initial={false}
                animate={{ width: `${ghost * 100}%` }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
              />
            )}
            <motion.div
              className="absolute inset-y-0 left-0"
              style={{ background: golden ? 'var(--mustard)' : 'var(--sage)' }}
              initial={{ width: 0 }}
              animate={{ width: `${fill * 100}%` }}
              transition={{ duration: 0.9, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
        );
      })}
    </div>
  );
}

// ── Skeleton ─────────────────────────────────────────────────────────────────
export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={cx('ff-skeleton', className)} style={style} aria-hidden />;
}

// ── Empty state ──────────────────────────────────────────────────────────────
export function EmptyState({ art, title, body, action, className }: { art?: ReactNode; title: string; body?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center text-center py-8 px-4', className)}>
      {art && <div className="mb-3">{art}</div>}
      <h3 className="ff-display text-[18px] font-bold">{title}</h3>
      {body && <p className="text-[13px] text-ink/60 mt-2 max-w-sm">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

// ── Modal ─────────────────────────────────────────────────────────────────────
interface ModalProps {
  open: boolean;
  onClose?: () => void;
  title?: ReactNode;
  /** Text in the window's title bar. */
  eyebrow?: ReactNode;
  children: ReactNode;
  width?: number;
  /** Block closing via backdrop/escape — for decisions the user must make. */
  dismissible?: boolean;
  footer?: ReactNode;
}

/** A dialog, drawn as a desktop window popping open over a dimmed screen. */
export function Modal({ open, onClose, title, eyebrow, children, width = 480, dismissible = true, footer }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) onClose?.();
    };
    document.addEventListener('keydown', onKey);
    const t = setTimeout(() => {
      const focusable = panelRef.current?.querySelector<HTMLElement>('[data-autofocus], input, button:not([data-close])');
      focusable?.focus();
    }, 60);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      clearTimeout(t);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [open, dismissible, onClose]);

  const closable = dismissible && !!onClose;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-3 sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={() => dismissible && onClose?.()} aria-hidden />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            className="relative w-full ff-window max-h-[92dvh]"
            style={{ maxWidth: width }}
            initial={{ y: 40, scale: 0.94, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 24, scale: 0.97, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          >
            <TitleBar
              title={eyebrow ?? ''}
              onClose={closable ? onClose : undefined}
              actions={
                closable ? (
                  <button data-close onClick={onClose} className="w-7 h-7 -mr-1 inline-flex items-center justify-center rounded-md hover:bg-orange-soft transition-colors" aria-label="Close">
                    <X size={17} strokeWidth={2.6} />
                  </button>
                ) : undefined
              }
            />
            <div className="overflow-y-auto min-h-0">
              {title && (
                <div className="px-5 sm:px-6 pt-5">
                  <h2 className="ff-display text-[21px] sm:text-[22px] font-bold leading-tight">{title}</h2>
                </div>
              )}
              <div className={cx('px-5 sm:px-6 pb-5 sm:pb-6', title ? 'pt-4' : 'pt-5')}>{children}</div>
              {footer && <div className="px-5 sm:px-6 pb-6 -mt-2">{footer}</div>}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

// ── Toggle ────────────────────────────────────────────────────────────────────
export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx('relative w-14 h-8 border-[2.5px] border-ink rounded-full transition-colors shrink-0 disabled:opacity-50', checked ? 'bg-teal' : 'bg-panel')}
    >
      <motion.span
        className="absolute top-[3px] w-[21px] h-[21px] rounded-full border-[2.5px] border-ink"
        style={{ background: checked ? '#1E1E1C' : '#FCF8F0' }}
        animate={{ left: checked ? 27 : 3 }}
        transition={{ type: 'spring', stiffness: 600, damping: 34 }}
      />
    </button>
  );
}

// ── Checkbox ──────────────────────────────────────────────────────────────────
export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="inline-flex items-center gap-3 cursor-pointer select-none group">
      <span className={cx('w-6 h-6 border-[2.5px] border-ink rounded-md inline-flex items-center justify-center transition-colors', checked ? 'bg-teal' : 'bg-panel group-hover:bg-teal-soft')}>
        <motion.svg viewBox="0 0 24 24" width="16" height="16" initial={false} animate={{ opacity: checked ? 1 : 0, scale: checked ? 1 : 0.5 }}>
          <path d="M5 12.5 L10 17 L19 7" stroke="#1E1E1C" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </motion.svg>
      </span>
      <input type="checkbox" className="sr-only" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span className="text-[13px] font-medium">{children}</span>
    </label>
  );
}
