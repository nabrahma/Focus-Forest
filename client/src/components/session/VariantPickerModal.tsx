import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button, Modal, Toggle, cx } from '../ui';
import { useSessionStore } from '../../stores/sessionStore';
import { growthPreview, POINTS_PER_TREE } from '../../lib/forest';

/**
 * Timer settings — the presets live on the Focus screen; this holds what they
 * don't cover: a custom length, and Deep Focus.
 */
interface Props {
  open: boolean;
  onClose: () => void;
}

export default function VariantPickerModal({ open, onClose }: Props) {
  const store = useSessionStore();
  const [useCustom, setUseCustom] = useState(store.variant === 'custom');
  const [focus, setFocus] = useState(store.customFocus);
  const [brk, setBrk] = useState(store.customBreak);
  const [strict, setStrict] = useState(store.strictMode);

  useEffect(() => {
    if (!open) return;
    setUseCustom(store.variant === 'custom');
    setFocus(store.customFocus);
    setBrk(store.customBreak);
    setStrict(store.strictMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = () => {
    store.set({
      customFocus: focus,
      customBreak: brk,
      strictMode: strict,
      ...(useCustom ? { variant: 'custom' as const, alwaysUseVariant: true } : store.variant === 'custom' ? { variant: 'classic' as const } : {}),
    });
    onClose();
  };

  const perSession = growthPreview(focus);
  const toTree = Math.ceil(POINTS_PER_TREE / perSession);

  return (
    <Modal open={open} onClose={onClose} width={500} icon="gear" eyebrow="Timer settings" title="Make it yours">
      <div
        className={cx('border-[3px] border-ink p-4 transition-colors', useCustom ? 'bg-lime-light' : 'bg-paper')}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[20px] leading-none">Custom length</div>
            <p className="text-[14px] text-ink-muted mt-1.5">
              +{perSession} growth a session · {toTree} session{toTree === 1 ? '' : 's'} for a full tree
            </p>
          </div>
          <Toggle checked={useCustom} onChange={setUseCustom} label="Use custom length" />
        </div>
        <div className="flex gap-4 mt-4">
          <Stepper label="Focus" value={focus} min={5} max={180} step={5} onChange={v => { setFocus(v); setUseCustom(true); }} />
          <Stepper label="Break" value={brk} min={1} max={60} step={1} onChange={v => { setBrk(v); setUseCustom(true); }} />
        </div>
      </div>

      <div className="flex items-start justify-between gap-4 border-[3px] border-ink bg-paper p-4 mt-3">
        <div>
          <div className="text-[20px] leading-none">Deep Focus</div>
          <p className="text-[14px] text-ink-muted mt-1.5">Optional. Spend more than a fifth of a session in other apps or tabs and it wilts. Phone down is fine: the screen stays awake.</p>
        </div>
        <Toggle checked={strict} onChange={setStrict} label="Deep Focus" />
      </div>

      <div className="flex justify-end gap-3 mt-6">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={save} data-autofocus>
          Save
        </Button>
      </div>
    </Modal>
  );
}

function Stepper({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  return (
    <div className="flex-1">
      <div className="ff-label mb-2">{label}</div>
      <div className="flex items-center border-[3px] border-ink bg-white/70 overflow-hidden">
        <button type="button" className="w-10 h-10 inline-flex items-center justify-center hover:bg-lime disabled:opacity-30" onClick={() => onChange(clamp(value - step))} disabled={value <= min} aria-label={`Less ${label.toLowerCase()} time`}>
          <Minus size={16} />
        </button>
        <span className="flex-1 text-center ff-num text-[20px]">{value}m</span>
        <button type="button" className="w-10 h-10 inline-flex items-center justify-center hover:bg-lime disabled:opacity-30" onClick={() => onChange(clamp(value + step))} disabled={value >= max} aria-label={`More ${label.toLowerCase()} time`}>
          <Plus size={16} />
        </button>
      </div>
    </div>
  );
}
