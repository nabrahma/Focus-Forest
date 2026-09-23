import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Brain, Minus, Plus, ShieldCheck, SlidersHorizontal, Timer, Waves, Zap } from 'lucide-react';
import { Button, Checkbox, Modal, Toggle, cx } from '../ui';
import { useSessionStore } from '../../stores/sessionStore';
import { VARIANTS, growthPreview, POINTS_PER_TREE } from '../../lib/forest';
import type { SessionVariant } from '../../types';

const ICONS: Record<SessionVariant, typeof Zap> = {
  sprint: Zap,
  classic: Timer,
  deep_work: Brain,
  flow: Waves,
  custom: SlidersHorizontal,
};

/** Sessions of this length needed for a full tree at 1.0× (PRD 3.4 table). */
function sessionsToTree(focus: number) {
  return Math.ceil(POINTS_PER_TREE / growthPreview(focus));
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Label for the confirm button — "Continue" inside the start flow. */
  confirmLabel?: string;
  onConfirm?: () => void;
}

export default function VariantPickerModal({ open, onClose, confirmLabel = 'Save', onConfirm }: Props) {
  const store = useSessionStore();
  const [variant, setVariant] = useState<SessionVariant>(store.variant);
  const [focus, setFocus] = useState(store.customFocus);
  const [brk, setBrk] = useState(store.customBreak);
  const [always, setAlways] = useState(store.alwaysUseVariant);
  const [strict, setStrict] = useState(store.strictMode);

  useEffect(() => {
    if (!open) return;
    setVariant(store.variant);
    setFocus(store.customFocus);
    setBrk(store.customBreak);
    setAlways(store.alwaysUseVariant);
    setStrict(store.strictMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const confirm = () => {
    store.set({ variant, customFocus: focus, customBreak: brk, alwaysUseVariant: always, strictMode: strict });
    onConfirm?.();
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} width={720} eyebrow="Step 1 of 2" title="Pick your timer">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {VARIANTS.map(v => {
          const Icon = ICONS[v.id];
          const active = variant === v.id;
          return (
            <motion.button
              key={v.id}
              onClick={() => setVariant(v.id)}
              whileTap={{ scale: 0.97 }}
              className={cx(
                'relative text-left border-[2.5px] border-ink rounded-box p-3 flex flex-col transition-colors',
                active ? 'bg-teal' : 'bg-panel hover:bg-teal-soft'
              )}
              style={{ boxShadow: active ? 'var(--shadow-neo)' : 'var(--shadow-neo-sm)' }}
              aria-pressed={active}
            >
              <div className="flex items-center justify-between">
                <span className="w-8 h-8 rounded-lg border-2 border-ink bg-cream inline-flex items-center justify-center">
                  <Icon size={16} strokeWidth={2.4} />
                </span>
                {v.id === 'classic' && <span className="ff-label !text-[10px]">Default</span>}
              </div>
              <div className="ff-display font-bold text-[15px] mt-2.5">{v.label}</div>
              <div className="ff-display font-bold text-[30px] leading-none mt-0.5 tabular-nums">
                {v.focus}
                <span className="text-[13px] ml-0.5">min</span>
              </div>
              <div className="text-[11px] mt-1.5 text-ink/65">
                {v.shortBreak}m break · {v.longBreak}m long
              </div>
              <div className="mt-2.5 pt-2 border-t-2 border-dashed border-ink/25 text-[11px] font-semibold">
                +{growthPreview(v.focus)} growth
                <span className="block font-normal text-ink/60">
                  {sessionsToTree(v.focus)} session{sessionsToTree(v.focus) > 1 ? 's' : ''} for a full tree
                </span>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Custom — a div, not a button: it contains the stepper buttons. */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setVariant('custom')}
        onKeyDown={e => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            setVariant('custom');
          }
        }}
        className={cx(
          'w-full mt-3 border-[2.5px] border-ink rounded-box p-3.5 flex flex-col sm:flex-row sm:items-center gap-4 text-left transition-colors cursor-pointer',
          variant === 'custom' ? 'bg-teal' : 'bg-panel hover:bg-teal-soft'
        )}
        style={{ boxShadow: variant === 'custom' ? 'var(--shadow-neo)' : 'var(--shadow-neo-sm)' }}
        aria-pressed={variant === 'custom'}
      >
        <div className="flex items-center gap-3 flex-1">
          <span className="w-8 h-8 rounded-lg border-2 border-ink bg-cream inline-flex items-center justify-center">
            <SlidersHorizontal size={16} />
          </span>
          <div>
            <div className="ff-display font-bold text-[15px]">Custom</div>
            <div className="text-[12px] text-ink/60">+{growthPreview(focus)} growth · focus minutes ÷ 25</div>
          </div>
        </div>
        <div className="flex gap-4" onClick={e => e.stopPropagation()}>
          <Stepper label="Focus" value={focus} min={5} max={180} step={5} onChange={v => { setFocus(v); setVariant('custom'); }} />
          <Stepper label="Break" value={brk} min={1} max={60} step={1} onChange={v => { setBrk(v); setVariant('custom'); }} />
        </div>
      </div>

      <div className="mt-5 space-y-3.5">
        <Checkbox checked={always} onChange={setAlways}>
          Always use this — skip this step next time
        </Checkbox>
        <div className="flex items-center justify-between gap-4 rounded-box border-[2.5px] border-ink bg-panel p-3">
          <div className="flex gap-3">
            <span className="w-8 h-8 shrink-0 rounded-lg border-2 border-ink bg-sage-soft inline-flex items-center justify-center">
              <ShieldCheck size={15} />
            </span>
            <div>
              <div className="ff-display font-bold text-[14px]">Deep Focus</div>
              <div className="text-[12px] text-ink/60">Leaving this tab for more than 10 seconds withers the session.</div>
            </div>
          </div>
          <Toggle checked={strict} onChange={setStrict} label="Deep Focus" />
        </div>
      </div>

      <div className="flex justify-end gap-3 mt-5">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={confirm} data-autofocus>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

function Stepper({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  return (
    <div>
      <div className="ff-label mb-1">{label}</div>
      <div className="flex items-center border-[2.5px] border-ink rounded-lg bg-panel overflow-hidden">
        <button type="button" className="w-8 h-8 inline-flex items-center justify-center hover:bg-teal-soft disabled:opacity-30" onClick={() => onChange(clamp(value - step))} disabled={value <= min} aria-label={`Less ${label.toLowerCase()} time`}>
          <Minus size={15} />
        </button>
        <span className="w-12 text-center ff-display font-bold text-[13px] tabular-nums">{value}m</span>
        <button type="button" className="w-8 h-8 inline-flex items-center justify-center hover:bg-teal-soft disabled:opacity-30" onClick={() => onChange(clamp(value + step))} disabled={value >= max} aria-label={`More ${label.toLowerCase()} time`}>
          <Plus size={15} />
        </button>
      </div>
    </div>
  );
}
