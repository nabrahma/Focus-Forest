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
import type { NavIconName } from '../../world/icons';
import { Stamp, Tape } from '../pixel/Decor';
import { createPortal } from 'react-dom';
import { AnimatePresence, animate, motion, useInView } from 'framer-motion';
import { X } from 'lucide-react';

/**
 * FocusForest UI kit — poster primitives shared by every page.
 * Visual rules live in index.css (.ff-*); these components add behaviour.
 */

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

// ── Button ────────────────────────────────────────────────────────────────────
type ButtonVariant = 'primary' | 'secondary' | 'cobalt' | 'danger' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

// Literal class names — Tailwind only keeps classes it can see verbatim.
const BTN_VARIANT: Record<ButtonVariant, string> = {
  primary: 'ff-btn-primary',
  secondary: 'ff-btn-secondary',
  cobalt: 'ff-btn-cobalt',
  danger: 'ff-btn-danger',
  ghost: 'ff-btn-ghost',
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

/** Pixel spinner: four squares stepping round a 2×2 grid. */
export function Spinner({ size = 16 }: { size?: number }) {
  const cell = Math.max(3, Math.round(size / 2.6));
  return (
    <span className="inline-grid grid-cols-2 gap-[2px]" style={{ width: cell * 2 + 2, height: cell * 2 + 2 }} aria-hidden>
      {[0, 1, 3, 2].map(i => (
        <motion.span
          key={i}
          className="bg-current"
          style={{ width: cell, height: cell, order: i }}
          animate={{ opacity: [0.25, 1, 0.25] }}
          transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.2, ease: 'linear' }}
        />
      ))}
    </span>
  );
}

// ── Panels ────────────────────────────────────────────────────────────────────
interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  flat?: boolean;
  padded?: boolean;
}

export function Panel({ flat, padded = true, className, children, ...rest }: PanelProps) {
  return (
    <div className={cx(flat ? 'ff-panel-flat' : 'ff-panel', padded && 'p-4 md:p-5', className)} {...rest}>
      {children}
    </div>
  );
}
/** Back-compat alias. */
export const Card = Panel;

/**
 * Poster header: a big title, and a lime band underneath with
 * the one line that matters — like the top of a risograph poster.
 */
export function PosterHead({ title, icon, band, right, className }: { title: ReactNode; icon?: NavIconName; band?: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cx('ff-panel-flat relative', className)}>
      <Tape />
      <div className="flex items-center md:items-start justify-between gap-4 px-4 sm:px-5 pt-3 pb-2 md:pt-4 md:pb-2.5">
        <h1 className="ff-title max-md:!text-[28px] min-w-0">{title}</h1>
        <div className="flex items-center gap-3 shrink-0">
          {right}
          {icon && <Stamp icon={icon} tilt={4} className="-my-1" />}
        </div>
      </div>
      {band && <Band>{band}</Band>}
    </div>
  );
}

export function Band({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('ff-band border-t-[3px] flex items-center gap-3 px-4 sm:px-5 py-2 text-[17px] leading-tight', className)}>
      <span className="ff-checker text-cobalt w-[18px] h-3 shrink-0" aria-hidden />
      <span className="min-w-0">{children}</span>
    </div>
  );
}

export function SectionHeader({ title, right, className }: { title: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-center justify-between gap-4 mb-3', className)}>
      <h2 className="ff-h2">{title}</h2>
      {right && <div className="flex items-center gap-2 shrink-0">{right}</div>}
    </div>
  );
}

/** Counts up from 0 the first time it scrolls into view, and tweens on change. */
export function CountUp({ value, decimals = 0, suffix = '', duration = 1 }: { value: number; decimals?: number; suffix?: string; duration?: number }) {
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

/** One number with a label. */
export function Stat({ label, value, suffix, decimals, hint, tone = 'ink', className }: {
  label: string;
  value: number;
  suffix?: string;
  decimals?: number;
  hint?: ReactNode;
  tone?: 'ink' | 'cobalt' | 'lime';
  className?: string;
}) {
  const color = { ink: 'text-ink', cobalt: 'text-cobalt', lime: 'text-lime-deep' }[tone];
  return (
    <div className={cx('min-w-0', className)}>
      <div className="ff-label text-ink-muted">{label}</div>
      <div className={cx('ff-num text-[28px] sm:text-[32px] mt-2 whitespace-nowrap', color)}>
        <CountUp value={value} suffix={suffix} decimals={decimals} />
      </div>
      {hint && <div className="text-[13px] text-ink-muted mt-1 truncate">{hint}</div>}
    </div>
  );
}

/** Segmented battery meter, 0–1. */
export function Meter({ value, segments = 8, className, label }: { value: number; segments?: number; className?: string; label?: string }) {
  const on = Math.round(Math.max(0, Math.min(1, value)) * segments);
  return (
    <span className={cx('ff-meter', className)} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-label={label}>
      {Array.from({ length: segments }, (_, i) => (
        <span key={i} data-on={i < on} />
      ))}
    </span>
  );
}

// ── Chip ──────────────────────────────────────────────────────────────────────
type ChipTone = 'neutral' | 'lime' | 'cobalt' | 'ink';
const CHIP_TONE: Record<ChipTone, string> = {
  neutral: 'bg-paper text-ink',
  lime: 'bg-lime text-ink',
  cobalt: 'bg-cobalt text-paper',
  ink: 'bg-ink text-lime',
};

export function Chip({ tone = 'neutral', className, children, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: ChipTone }) {
  return (
    <span className={cx('ff-chip', CHIP_TONE[tone], className)} {...rest}>
      {children}
    </span>
  );
}

// ── Form ──────────────────────────────────────────────────────────────────────
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input(
  { invalid, className, ...rest },
  ref
) {
  return <input ref={ref} className={cx('ff-input', className)} aria-invalid={invalid || undefined} {...rest} />;
});

export function Field({ label, error, hint, htmlFor, children, right }: { label: string; error?: string; hint?: ReactNode; htmlFor?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label htmlFor={htmlFor} className="ff-label">
          {label}
        </label>
        {right}
      </div>
      {children}
      <AnimatePresence initial={false}>
        {error ? (
          <motion.p key="err" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-[14px] text-cobalt pt-0.5" role="alert">
            ▲ {error}
          </motion.p>
        ) : hint ? (
          <p className="text-[13px] text-ink-muted pt-0.5">{hint}</p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

// ── Segmented (tabs) ──────────────────────────────────────────────────────────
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
    <div className={cx('inline-flex bg-paper border-[3px] border-ink p-[3px] gap-[3px]', className)} role="tablist">
      {options.map(o => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cx(
              'relative font-dot whitespace-nowrap transition-colors',
              size === 'sm' ? 'h-7 px-2.5 text-[15px]' : 'h-9 px-3.5 max-[400px]:px-2.5 text-[17px]',
              active ? 'text-lime' : 'text-ink hover:bg-paper-2'
            )}
          >
            {active && <motion.span layoutId={layoutId} className="absolute inset-0 bg-ink" transition={{ type: 'spring', stiffness: 600, damping: 40 }} />}
            <span className="relative inline-flex items-center gap-1.5">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ── Avatar ────────────────────────────────────────────────────────────────────
export function initialsOf(name?: string | null) {
  return (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('') || '?';
}

const AVATAR_BG = [
  ['#84EE3E', '#0D0D14'],
  ['#2244F2', '#EEEDE3'],
  ['#D7FBA3', '#1529B0'],
  ['#8096FF', '#0D0D14'],
  ['#EEEDE3', '#2244F2'],
];

export function Avatar({ name, url, size = 40, ring }: { name?: string | null; url?: string | null; size?: number; ring?: boolean }) {
  const [broken, setBroken] = useState(false);
  const [bg, fg] = AVATAR_BG[[...(name ?? '?')].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR_BG.length];
  return (
    <span
      className={cx('relative shrink-0 inline-flex items-center justify-center overflow-hidden border-[3px] border-ink font-dot', ring && 'shadow-[3px_3px_0_0_#84EE3E]')}
      style={{ width: size, height: size, background: bg, color: fg, fontSize: Math.round(size * 0.42) }}
    >
      {url && !broken ? <img src={url} alt="" className="w-full h-full object-cover" onError={() => setBroken(true)} /> : initialsOf(name)}
    </span>
  );
}

// ── Growth bar ────────────────────────────────────────────────────────────────
/** Segmented growth toward a full tree (4 points), with an optional projection. */
export function StageBar({ value, max = 4, projected }: { value: number; max?: number; projected?: number }) {
  const segs = max * 3;
  const on = Math.round(Math.min(max, value) * 3);
  const proj = projected !== undefined ? Math.round(Math.min(max, projected) * 3) : on;
  return (
    <div className="flex gap-[3px] p-[3px] border-[3px] border-ink bg-paper" role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label="Growth">
      {Array.from({ length: segs }, (_, i) => (
        <span key={i} className={cx('flex-1 h-3.5', i < on ? 'bg-cobalt' : i < proj ? 'bg-lime' : 'bg-paper-3')} />
      ))}
    </div>
  );
}

export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={cx('ff-skeleton', className)} style={style} />;
}

export function EmptyState({ art, title, body, action, className }: { art?: ReactNode; title: string; body?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center text-center px-6 py-10', className)}>
      {art}
      <h3 className="ff-h2 mt-3">{title}</h3>
      {body && <p className="text-[15px] text-ink-muted mt-2 max-w-sm leading-relaxed">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

// ── Modal ─────────────────────────────────────────────────────────────────────
interface ModalProps {
  open: boolean;
  onClose?: () => void;
  title?: ReactNode;
  eyebrow?: ReactNode;
  children: ReactNode;
  width?: number;
  dismissible?: boolean;
  footer?: ReactNode;
  /** A stamp beside the title. */
  icon?: NavIconName;
  /** Render children edge to edge (no padding, no header) — for card views. */
  bare?: boolean;
}

export function Modal({ open, onClose, title, eyebrow, icon, children, width = 480, dismissible = true, footer, bare }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) onClose?.();
      // a key still held from before the popup must not press its buttons
      if (e.repeat && (e.key === ' ' || e.key === 'Enter') && e.target instanceof HTMLButtonElement) e.preventDefault();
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
          transition={{ duration: 0.14 }}
        >
          <div className="absolute inset-0 bg-cobalt-night/70" onClick={() => dismissible && onClose?.()} aria-hidden />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            className={cx('relative w-full max-h-[92dvh] flex flex-col', bare ? '' : 'ff-panel !shadow-hard-lg')}
            style={{ maxWidth: width }}
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 16, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 520, damping: 36 }}
          >
            {closable && (
              <button
                data-close
                onClick={onClose}
                className={cx(
                  'absolute z-10 w-9 h-9 inline-flex items-center justify-center border-[3px] transition-colors',
                  bare ? '-top-12 right-0 bg-paper border-ink text-ink hover:bg-lime' : 'top-2.5 right-2.5 border-transparent hover:border-ink hover:bg-lime'
                )}
                aria-label="Close"
              >
                <X size={19} strokeWidth={3} />
              </button>
            )}
            {bare ? (
              children
            ) : (
              <div className="overflow-y-auto ff-scroll min-h-0">
                {(eyebrow || title) && (
                  <div className="px-5 sm:px-6 pt-4 pb-3 !pr-[60px] border-b-[3px] border-ink flex items-center gap-4">
                    {icon && <Stamp icon={icon} tone="lime" tilt={-4} className="shrink-0" />}
                    <div className="min-w-0">
                      {eyebrow && <div className="ff-label text-cobalt mb-1.5">{eyebrow}</div>}
                      {title && <h2 className="font-dot text-[26px] max-[380px]:text-[22px] sm:text-[28px] leading-none">{title}</h2>}
                    </div>
                  </div>
                )}
                <div className="px-5 sm:px-6 py-4 sm:py-5">{children}</div>
                {footer && <div className="px-5 sm:px-6 pb-6 -mt-2">{footer}</div>}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

// ── Toggle & checkbox ─────────────────────────────────────────────────────────
export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx('relative shrink-0 w-[56px] h-8 border-[3px] border-ink transition-colors disabled:opacity-40', checked ? 'bg-lime' : 'bg-paper-3')}
    >
      <motion.span
        className={cx('absolute top-[3px] w-[18px] h-[20px]', checked ? 'bg-ink' : 'bg-paper border-2 border-ink')}
        initial={false}
        animate={{ left: checked ? 29 : 3 }}
        transition={{ type: 'spring', stiffness: 700, damping: 40 }}
      />
    </button>
  );
}

export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex items-center gap-3 cursor-pointer select-none text-[16px]">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx('w-7 h-7 shrink-0 border-[3px] border-ink inline-flex items-center justify-center transition-colors', checked ? 'bg-lime text-ink' : 'bg-paper')}
      >
        {checked && (
          <svg width="14" height="14" viewBox="0 0 7 7" shapeRendering="crispEdges" fill="currentColor" aria-hidden>
            <rect x="0" y="3" width="1" height="1" /><rect x="1" y="4" width="1" height="1" /><rect x="2" y="5" width="1" height="1" />
            <rect x="3" y="4" width="1" height="1" /><rect x="4" y="3" width="1" height="1" /><rect x="5" y="2" width="1" height="1" /><rect x="6" y="1" width="1" height="1" />
          </svg>
        )}
      </button>
      <span onClick={() => onChange(!checked)}>{children}</span>
    </label>
  );
}
