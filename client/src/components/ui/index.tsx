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

/**
 * FocusForest UI kit — night-garden primitives shared by every page.
 * Visual rules live in index.css (.ff-*); these components add behaviour.
 */

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

// ── Button ────────────────────────────────────────────────────────────────────
type ButtonVariant = 'primary' | 'secondary' | 'gold' | 'danger' | 'dark' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

// Literal class names — Tailwind only keeps classes it can see verbatim.
const BTN_VARIANT: Record<ButtonVariant, string> = {
  primary: 'ff-btn-primary',
  secondary: 'ff-btn-secondary',
  gold: 'ff-btn-gold',
  danger: 'ff-btn-danger',
  dark: 'ff-btn-dark',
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

/** One number with a label — used in a single stats strip, never as a wall of tiles. */
export function Stat({ label, value, suffix, decimals, hint, tone = 'fog', className }: {
  label: string;
  value: number;
  suffix?: string;
  decimals?: number;
  hint?: ReactNode;
  tone?: 'fog' | 'mint' | 'gold' | 'ember';
  className?: string;
}) {
  const color = { fog: 'text-fog', mint: 'text-mint', gold: 'text-gold', ember: 'text-ember' }[tone];
  return (
    <div className={cx('min-w-0', className)}>
      <div className="ff-label">{label}</div>
      <div className={cx('ff-num text-[20px] sm:text-[24px] mt-3 whitespace-nowrap', color)}>
        <CountUp value={value} suffix={suffix} decimals={decimals} />
      </div>
      {hint && <div className="text-[12px] text-fog-dim mt-1.5 truncate">{hint}</div>}
    </div>
  );
}

// ── Chip ──────────────────────────────────────────────────────────────────────
type ChipTone = 'neutral' | 'mint' | 'gold' | 'ember' | 'rose' | 'solid';
const CHIP_TONE: Record<ChipTone, string> = {
  neutral: 'border-night-600 text-fog-muted bg-night-800',
  mint: 'border-mint/50 text-mint bg-mint/10',
  gold: 'border-gold/50 text-gold bg-gold/10',
  ember: 'border-ember/50 text-ember bg-ember/10',
  rose: 'border-rose/50 text-rose bg-rose/10',
  solid: 'border-night-900 text-night-900 bg-mint',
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
        <label htmlFor={htmlFor} className="ff-label !text-fog">
          {label}
        </label>
        {right}
      </div>
      {children}
      <AnimatePresence initial={false}>
        {error ? (
          <motion.p key="err" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-[12px] font-semibold text-rose pt-0.5" role="alert">
            {error}
          </motion.p>
        ) : hint ? (
          <p className="text-[12px] text-fog-dim pt-0.5">{hint}</p>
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
    <div className={cx('inline-flex bg-night-900 border-2 border-night-600 rounded-px p-1 gap-1', className)} role="tablist">
      {options.map(o => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cx(
              'relative font-pixel font-medium whitespace-nowrap rounded-[4px] transition-colors',
              size === 'sm' ? 'h-7 px-2.5 text-[13px]' : 'h-8 px-3.5 text-[15px]',
              active ? 'text-night-900' : 'text-fog-muted hover:text-fog'
            )}
          >
            {active && <motion.span layoutId={layoutId} className="absolute inset-0 bg-mint rounded-[4px]" transition={{ type: 'spring', stiffness: 520, damping: 38 }} />}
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

const AVATAR_BG = ['#30e1b9', '#f9c22b', '#f57d4a', '#8ff8e2', '#91db69', '#f68181'];

export function Avatar({ name, url, size = 40, ring }: { name?: string | null; url?: string | null; size?: number; ring?: boolean }) {
  const [broken, setBroken] = useState(false);
  const bg = AVATAR_BG[[...(name ?? '?')].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR_BG.length];
  return (
    <span
      className={cx('relative shrink-0 inline-flex items-center justify-center overflow-hidden rounded-px border-2 border-night-900 text-night-900 font-pixel font-semibold', ring && 'outline outline-2 outline-offset-2 outline-mint')}
      style={{ width: size, height: size, background: bg, fontSize: Math.round(size * 0.38) }}
    >
      {url && !broken ? <img src={url} alt="" className="w-full h-full object-cover" onError={() => setBroken(true)} /> : initialsOf(name)}
    </span>
  );
}

// ── Growth bar ────────────────────────────────────────────────────────────────
/** Four chunky pixel segments — one per growth point toward a full tree. */
export function StageBar({ value, max = 4, projected, golden, dark }: { value: number; max?: number; projected?: number; golden?: boolean; dark?: boolean }) {
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${max}, minmax(0, 1fr))` }}>
      {Array.from({ length: max }, (_, i) => {
        const fill = Math.max(0, Math.min(1, value - i));
        const proj = projected !== undefined ? Math.max(0, Math.min(1, projected - i)) : 0;
        return (
          <div key={i} className={cx('relative h-3 rounded-[3px] border-2 overflow-hidden', dark ? 'border-night-900 bg-mint-dark/40' : 'border-night-600 bg-night-900')}>
            {proj > fill && <div className="absolute inset-y-0 left-0 bg-gold/35" style={{ width: `${proj * 100}%` }} />}
            <motion.div
              className={cx('absolute inset-y-0 left-0', golden ? 'bg-gold' : dark ? 'bg-night-900' : 'bg-mint')}
              initial={false}
              animate={{ width: `${fill * 100}%` }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
        );
      })}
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
      {body && <p className="text-[13px] text-fog-muted mt-2 max-w-sm leading-relaxed">{body}</p>}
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
  /** Render children edge to edge (no padding, no header) — for card views. */
  bare?: boolean;
}

export function Modal({ open, onClose, title, eyebrow, children, width = 480, dismissible = true, footer, bare }: ModalProps) {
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
          transition={{ duration: 0.16 }}
        >
          <div className="absolute inset-0 bg-night-900/80 backdrop-blur-[3px]" onClick={() => dismissible && onClose?.()} aria-hidden />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            className={cx('relative w-full max-h-[92dvh] flex flex-col', bare ? '' : 'ff-card !border-night-500 shadow-px')}
            style={{ maxWidth: width }}
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
          >
            {closable && (
              <button
                data-close
                onClick={onClose}
                className={cx(
                  'absolute z-10 w-9 h-9 inline-flex items-center justify-center rounded-px transition-colors',
                  bare ? '-top-11 right-0 text-fog hover:bg-night-700' : 'top-3 right-3 text-fog-muted hover:text-fog hover:bg-night-700'
                )}
                aria-label="Close"
              >
                <X size={19} strokeWidth={2.6} />
              </button>
            )}
            {bare ? (
              children
            ) : (
              <div className="overflow-y-auto ff-scroll min-h-0">
                {(eyebrow || title) && (
                  <div className="px-5 sm:px-6 pt-5 pr-14">
                    {eyebrow && <div className="ff-label text-mint mb-2">{eyebrow}</div>}
                    {title && <h2 className="ff-h2 text-[22px] sm:text-[24px]">{title}</h2>}
                  </div>
                )}
                <div className={cx('px-5 sm:px-6 pb-5 sm:pb-6', eyebrow || title ? 'pt-4' : 'pt-6')}>{children}</div>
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
      className={cx(
        'relative shrink-0 w-[52px] h-7 rounded-px border-2 transition-colors disabled:opacity-40',
        checked ? 'bg-mint border-night-900' : 'bg-night-900 border-night-500'
      )}
    >
      <motion.span
        className={cx('absolute top-[3px] w-[18px] h-[18px] rounded-[3px]', checked ? 'bg-night-900' : 'bg-fog-dim')}
        initial={false}
        animate={{ left: checked ? 27 : 3 }}
        transition={{ type: 'spring', stiffness: 700, damping: 40 }}
      />
    </button>
  );
}

export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex items-center gap-3 cursor-pointer select-none text-[14px] text-fog">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx('w-6 h-6 shrink-0 rounded-[4px] border-2 inline-flex items-center justify-center transition-colors', checked ? 'bg-mint border-night-900 text-night-900' : 'bg-night-900 border-night-500')}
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
